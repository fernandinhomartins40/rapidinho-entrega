import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AUDIT_ACTIONS, prisma, recordAudit, type Prisma } from '@rapidinho/database';
import { comoPainel } from './ator-do-painel';

/**
 * Conector Fuse Admin v1 (/api/fuse-admin/v1), para o super painel Fuse Control.
 *
 * Cada chamada vem assinada: X-Fuse-Signature = hex(HMAC-SHA256(FUSE_ADMIN_KEY,
 * ts \n MÉTODO \n caminho com query \n corpo cru)), com o caminho a partir de
 * /fuse-admin/v1. Sem chave de 32+ caracteres, responde 404.
 *
 * "Usuário" aqui é a LOJA, que é quem paga à plataforma. Cliente, entregador e
 * equipe da plataforma nunca saem por aqui.
 */

const PREFIXO_API = '/api';
const PREFIXO = '/fuse-admin/v1';
const JANELA_MS = 5 * 60_000;
const DIA_MS = 86_400_000;
/** Aparece no painel, mas nunca é derrubado por uma ação remota. */
const EQUIPE_DA_PLATAFORMA = ['ADMIN', 'SUPER_ADMIN'] as const;

export class ErroConector extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export function assinarFuse(
  chave: string,
  ts: string,
  metodo: string,
  caminho: string,
  corpo: string,
): string {
  return createHmac('sha256', chave).update(`${ts}\n${metodo}\n${caminho}\n${corpo}`).digest('hex');
}

function conferirAssinatura(chave: string, request: Request, caminho: string, corpo: string) {
  const ts = request.headers.get('x-fuse-timestamp') ?? '';
  if (!/^\d{13}$/.test(ts) || Math.abs(Date.now() - Number(ts)) > JANELA_MS) {
    throw new ErroConector(401, 'Assinatura expirada ou ausente');
  }
  const esperada = Buffer.from(assinarFuse(chave, ts, request.method, caminho, corpo));
  const recebida = Buffer.from(request.headers.get('x-fuse-signature') ?? '');
  if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) {
    throw new ErroConector(401, 'Assinatura inválida');
  }
}

const paginacao = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.string().optional(),
  page: z.coerce.number().int().min(1).catch(1),
  per_page: z.coerce.number().int().min(1).catch(50),
});
const periodo = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() });
const acaoSchema = z.object({
  action: z.string(),
  plan: z.string().trim().min(1).max(100).optional(),
  reason: z.string().trim().min(1).max(500),
  actor: z.string().trim().min(1).max(200),
});

const LOJA = {
  id: true,
  name: true,
  email: true,
  phone: true,
  segment: true,
  status: true,
  createdAt: true,
  orderCount: true,
  city: { select: { name: true } },
  subscription: { select: { status: true, plan: { select: { slug: true } } } },
} satisfies Prisma.StoreSelect;
type Loja = Prisma.StoreGetPayload<{ select: typeof LOJA }>;

const STATUS = {
  ACTIVE: 'active',
  PENDING_APPROVAL: 'pending',
  SUSPENDED: 'blocked',
  REJECTED: 'blocked',
} as const;
const STATUS_DA_ASSINATURA = {
  ACTIVE: 'active',
  TRIALING: 'trialing',
  PAST_DUE: 'past_due',
  CANCELLED: 'canceled',
} as const;

function filtroDeStatus(status?: string): Prisma.StoreWhereInput {
  const quais = (Object.keys(STATUS) as (keyof typeof STATUS)[]).filter(
    (s) => !status || STATUS[s] === status,
  );
  return { deletedAt: null, status: { in: quais } };
}

function paraUsuario(loja: Loja) {
  return {
    id: loja.id,
    name: loja.name,
    email: loja.email ?? '',
    phone: loja.phone,
    plan: loja.subscription?.plan.slug ?? null,
    status: STATUS[loja.status],
    created_at: loja.createdAt.toISOString(),
  };
}

async function buscarLoja(id: string): Promise<Loja> {
  const loja = await prisma.store.findFirst({ where: { id, deletedAt: null }, select: LOJA });
  if (!loja) throw new ErroConector(404, 'Loja não encontrada');
  return loja;
}

async function saude() {
  const ok = await prisma.$queryRaw`SELECT 1`.then(
    () => true,
    () => false,
  );
  return { ok, version: process.env.RELEASE_TAG ?? '', checks: { db: ok ? 'ok' : 'fail' } };
}

async function metricas(query: unknown) {
  const { from, to = new Date() } = periodo.parse(query);
  const de = from ?? new Date(to.getTime() - 30 * DIA_MS);
  // Loja ativa é a que recebeu pedido no período.
  const ativas = async (dias: number) =>
    (
      await prisma.order.groupBy({
        by: ['storeId'],
        where: { createdAt: { gte: new Date(to.getTime() - dias * DIA_MS), lte: to } },
      })
    ).length;

  const [signups, diarias, mensais, paying, receita] = await Promise.all([
    prisma.store.count({ where: { createdAt: { gte: de, lt: to } } }),
    ativas(1),
    ativas(30),
    prisma.storeSubscription.count({
      where: {
        status: { in: ['ACTIVE', 'PAST_DUE'] },
        plan: { monthlyPriceCents: { gt: 0 } },
        store: { deletedAt: null },
      },
    }),
    prisma.planInvoice.aggregate({
      where: { status: 'PAID', paidAt: { gte: de, lt: to } },
      _sum: { amountCents: true, commissionCents: true },
    }),
  ]);

  return {
    signups,
    active_daily: diarias,
    active_monthly: mensais,
    paying,
    revenue_cents: (receita._sum.amountCents ?? 0) + (receita._sum.commissionCents ?? 0),
    currency: 'BRL',
  };
}

async function listar(query: unknown) {
  const { q, status, page, per_page } = paginacao.parse(query);
  const digitos = q?.replace(/\D/g, '') ?? '';
  const where: Prisma.StoreWhereInput = {
    ...filtroDeStatus(status),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            ...(digitos.length >= 4 ? [{ phone: { contains: digitos } }] : []),
          ],
        }
      : {}),
  };
  const take = Math.min(per_page, 200);
  const [total, lojas] = await Promise.all([
    prisma.store.count({ where }),
    prisma.store.findMany({
      where,
      select: LOJA,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take,
      skip: (page - 1) * take,
    }),
  ]);
  return { total, page, users: lojas.map(paraUsuario) };
}

async function assinaturas(status: string | null) {
  // shortcut: o contrato não pagina; só as 1000 mais recentes.
  const linhas = await prisma.storeSubscription.findMany({
    where: { plan: { monthlyPriceCents: { gt: 0 } }, store: { deletedAt: null } },
    select: {
      storeId: true,
      status: true,
      currentPeriodEnd: true,
      plan: { select: { slug: true, monthlyPriceCents: true } },
    },
    orderBy: { updatedAt: 'desc' },
    take: 1000,
  });
  const subscriptions = linhas
    .map((a) => ({
      user_id: a.storeId,
      plan: a.plan.slug,
      status: STATUS_DA_ASSINATURA[a.status],
      amount_cents: a.plan.monthlyPriceCents,
      currency: 'BRL',
      interval: 'month',
      current_period_end: a.currentPeriodEnd.toISOString(),
    }))
    .filter((a) => !status || a.status === status);
  return { subscriptions };
}

async function trocarPlano(loja: Loja, plano?: string) {
  if (!plano) throw new ErroConector(400, 'Campo obrigatório: plan');
  if (!loja.subscription) throw new ErroConector(400, 'Esta loja ainda não assinou um plano');
  // Mesma regra do painel do lojista: só plano ativo e do segmento da loja.
  const novo = await prisma.plan.findFirst({
    where: {
      slug: plano,
      isActive: true,
      OR: [{ segments: { has: loja.segment } }, { segments: { isEmpty: true } }],
    },
    select: { id: true },
  });
  if (!novo) throw new ErroConector(400, 'Plano indisponível para esta loja');
  await prisma.storeSubscription.update({
    where: { storeId: loja.id },
    data: { planId: novo.id },
  });
}

async function agir(id: string, corpo: string) {
  let json: unknown;
  try {
    json = JSON.parse(corpo);
  } catch {
    throw new ErroConector(400, 'Corpo não é JSON válido');
  }
  const { action, plan, reason, actor } = acaoSchema.parse(json);
  const loja = await buscarLoja(id);
  let registro: string;

  if (action === 'approve') {
    if (loja.status !== 'PENDING_APPROVAL') {
      throw new ErroConector(400, 'Esta loja não está aguardando aprovação');
    }
    await prisma.store.update({
      where: { id },
      data: { status: 'ACTIVE', approvedAt: new Date() },
    });
    registro = AUDIT_ACTIONS.storeApproved;
  } else if (action === 'block') {
    if (loja.status !== 'ACTIVE') throw new ErroConector(400, 'Esta loja não está ativa');
    // Suspender derruba as sessões da equipe da loja, como no painel.
    await prisma.$transaction([
      prisma.store.update({
        where: { id },
        data: { status: 'SUSPENDED', suspendedForNonPaymentAt: null },
      }),
      prisma.session.deleteMany({
        where: {
          user: {
            storeStaff: { some: { storeId: id } },
            role: { notIn: [...EQUIPE_DA_PLATAFORMA] },
          },
        },
      }),
    ]);
    registro = AUDIT_ACTIONS.storeSuspended;
  } else if (action === 'unblock') {
    if (loja.status !== 'SUSPENDED') throw new ErroConector(400, 'Esta loja não está suspensa');
    await prisma.store.update({
      where: { id },
      data: { status: 'ACTIVE', suspendedForNonPaymentAt: null },
    });
    registro = AUDIT_ACTIONS.storeReactivated;
  } else if (action === 'set_plan') {
    await trocarPlano(loja, plan);
    registro = 'subscription.changed';
  } else {
    throw new ErroConector(400, 'Ação não suportada neste app');
  }

  const depois = await buscarLoja(id);
  await recordAudit({
    actorId: null,
    action: registro,
    entityType: 'Store',
    entityId: id,
    before: { status: loja.status, plan: loja.subscription?.plan.slug },
    after: {
      status: depois.status,
      plan: depois.subscription?.plan.slug,
      reason,
      via: 'fuse-control',
      ator: actor,
    },
    userAgent: 'fuse-control',
  });
  return { ok: true, user: paraUsuario(depois) };
}

/** Funções do painel da plataforma, só para o Fuse Control. */
async function interno(metodo: string, url: URL, corpo: string, quem: string) {
  const { rotearInterno } = await import('./fuse-admin-interno');
  const rota = url.pathname.slice((PREFIXO_API + PREFIXO + '/internal').length);
  const feito = await comoPainel(quem, () =>
    rotearInterno(metodo, rota, Object.fromEntries(url.searchParams), corpo),
  );
  if (!feito) throw new ErroConector(503, 'Nenhum super admin ativo neste app');
  return feito.valor;
}

async function rotear(metodo: string, url: URL, corpo: string): Promise<unknown> {
  const rota = url.pathname.slice((PREFIXO_API + PREFIXO).length + 1).split('/');
  const query = Object.fromEntries(url.searchParams);
  const caminho = `${metodo} ${rota.join('/')}`;

  if (caminho === 'GET capabilities') {
    return {
      version: '1',
      app: 'rapidinho',
      features: ['health', 'metrics', 'users', 'actions', 'pending', 'billing', 'internal'],
    };
  }
  if (caminho === 'GET health') return saude();
  if (caminho === 'GET metrics/summary') return metricas(query);
  if (caminho === 'GET billing/subscriptions') return assinaturas(query.status ?? null);
  if (caminho === 'GET users') return listar(query);
  if (caminho === 'GET users/pending') {
    const { users } = await listar({ status: 'pending', per_page: 200 });
    return { users };
  }

  const [recurso, id, sub, ...resto] = rota;
  if (recurso === 'users' && id && resto.length === 0) {
    if (metodo === 'GET' && !sub) {
      const loja = await buscarLoja(id);
      return {
        user: paraUsuario(loja),
        extra: {
          cidade: loja.city.name,
          segmento: loja.segment,
          pedidos: loja.orderCount,
          assinatura: loja.subscription?.status ?? null,
        },
      };
    }
    if (metodo === 'POST' && sub === 'actions') return agir(id, corpo);
  }
  throw new ErroConector(404, 'Rota não encontrada');
}

export async function atenderFuseAdmin(request: Request): Promise<Response> {
  try {
    const chave = process.env.FUSE_ADMIN_KEY ?? '';
    if (chave.length < 32) throw new ErroConector(404, 'Rota não encontrada');

    const url = new URL(request.url);
    const corpo = request.method === 'POST' ? await request.text() : '';
    const caminho = url.pathname.slice(PREFIXO_API.length) + url.search;
    conferirAssinatura(chave, request, caminho, corpo);

    if (url.pathname.startsWith(`${PREFIXO_API}${PREFIXO}/internal/`)) {
      const quem = (request.headers.get('x-fuse-actor') ?? '').slice(0, 200) || 'sem nome';
      return Response.json(await interno(request.method, url, corpo, quem));
    }
    return Response.json(await rotear(request.method, url, corpo));
  } catch (erro) {
    if (erro instanceof ErroConector) {
      return Response.json({ error: erro.message }, { status: erro.status });
    }
    if (erro instanceof z.ZodError) {
      const campo = erro.issues[0]?.path.join('.') ?? '';
      return Response.json({ error: `Campo inválido: ${campo}` }, { status: 400 });
    }
    console.error('[fuse-admin]', erro);
    return Response.json({ error: 'Erro interno' }, { status: 500 });
  }
}
