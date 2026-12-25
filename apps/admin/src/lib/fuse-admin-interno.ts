import {
  prisma,
  recordAudit,
  type CourierStatus,
  type Prisma,
  type StoreStatus,
} from '@rapidinho/database';
import { getStorage, lerChaveDoGoogleMaps, lerSinalDoGateway } from '@rapidinho/services';
import { InvalidImageError } from '@rapidinho/services/images';
import {
  COMISSAO_HABILITADA,
  descreverSegmento,
  inicioDoDia,
  inicioDoMes,
  isFinalStatus,
  MAX_UPLOAD_BYTES,
  parseServerEnv,
  type NotificationSegment,
  type OrderStatus,
  type UserRole,
} from '@rapidinho/shared';
import { alternarBanner, criarBanner, excluirBanner } from '@/app/admin/banners/actions';
import { alternarCidade, atualizarCidade, criarCidade } from '@/app/admin/cidades/actions';
import { alternarCupom, criarCupom } from '@/app/admin/cupons/actions';
import { alternarSuspensaoEntregador, decidirEntregador } from '@/app/admin/entregadores/actions';
import { marcarFaturaComoPaga } from '@/app/admin/financeiro/actions';
import { alternarPacote, salvarPacote } from '@/app/admin/impulsionamento/actions';
import { alternarSuspensao, decidirCadastro } from '@/app/admin/lojas/actions';
import { salvarChaveDoGoogleMaps } from '@/app/admin/mapas/actions';
import { contarAlcance, enviarCampanha } from '@/app/admin/notificacoes/actions';
import { cancelarPedidoPelaPlataforma, moderarAvaliacao } from '@/app/admin/pedidos/actions';
import { estaAtrasado, STATUS_EM_ANDAMENTO } from '@/app/admin/pedidos/formatos';
import { atualizarPlano, criarPlano, desativarPlano } from '@/app/admin/planos/actions';
import { RECURSOS_DO_PLANO } from '@/app/admin/planos/recursos';
import { alterarPapel, alternarBloqueio, gerarSenhaProvisoria } from '@/app/admin/usuarios/actions';
import { formatarEndereco, lerEndereco } from '@/app/loja/pedidos/tipos';
import { ACTION_IDLE, type ActionResult } from './action-state';
import { atorDoPainel } from './ator-do-painel';
import { ErroConector } from './fuse-admin';
import { guardarImagem } from './guardar-imagem';

/**
 * O painel da plataforma inteiro para o Fuse Control, em /internal/...
 *
 * As mudanças são as MESMAS Server Actions das telas de /admin: regra e
 * auditoria continuam em um lugar só. As leituras repetem as consultas das
 * telas. Ficam de fora o login e a senha da própria equipe e o "entrar como
 * lojista", que é uma sessão de navegador neste app.
 *
 * Hash de senha, chave Pix e receita médica nunca saem por aqui.
 */

type Params = Record<string, string>;
type Query = Record<string, string | undefined>;
type Leitura = (params: Params, query: Query) => Promise<unknown>;

const POR_PAGINA = 50;
const DIA_MS = 86_400_000;
const contem = (texto: string) => ({ contains: texto, mode: 'insensitive' as const });
const soDigitos = (texto = '') => texto.replace(/\D/g, '');
const numeroDaPagina = (query: Query) => Math.max(1, Math.floor(Number(query.page)) || 1);
const naoAchou = (oque: string): never => {
  throw new ErroConector(404, `${oque} não encontrado(a)`);
};

const cidadesAtivas = () =>
  prisma.city.findMany({
    where: { isActive: true },
    select: { id: true, name: true, state: true },
    orderBy: { name: 'asc' },
  });

// ---------- Leituras ----------

async function visao() {
  const desde = inicioDoMes();
  const noMes = { createdAt: { gte: desde } };

  const [
    cidades,
    lojasAtivas,
    lojasPendentes,
    clientes,
    entregadoresPendentes,
    pedidos,
    entregues,
    cancelados,
    porCidade,
    topLojas,
  ] = await Promise.all([
    prisma.city.count({ where: { isActive: true } }),
    prisma.store.count({ where: { status: 'ACTIVE', deletedAt: null } }),
    prisma.store.count({ where: { status: 'PENDING_APPROVAL' } }),
    prisma.user.count({ where: { role: 'CUSTOMER', status: 'ACTIVE' } }),
    prisma.courier.count({ where: { status: 'PENDING_APPROVAL' } }),
    prisma.order.count({ where: noMes }),
    prisma.order.aggregate({
      where: { ...noMes, status: 'DELIVERED' },
      _sum: { totalCents: true, commissionCents: true },
    }),
    prisma.order.count({ where: { ...noMes, status: { in: ['CANCELLED', 'REJECTED'] } } }),
    prisma.city.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        state: true,
        _count: {
          select: {
            stores: { where: { status: 'ACTIVE', deletedAt: null } },
            orders: { where: noMes },
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.store.findMany({
      where: { status: 'ACTIVE', deletedAt: null },
      select: { id: true, name: true, orderCount: true },
      orderBy: { orderCount: 'desc' },
      take: 5,
    }),
  ]);

  const gmvCents = entregues._sum.totalCents ?? 0;
  return {
    comissaoHabilitada: COMISSAO_HABILITADA,
    cidades,
    lojasAtivas,
    lojasPendentes,
    clientes,
    entregadoresPendentes,
    pedidos,
    cancelados,
    gmvCents,
    comissaoCents: entregues._sum.commissionCents ?? 0,
    ticketMedioCents: pedidos > 0 ? Math.round(gmvCents / pedidos) : 0,
    porCidade,
    topLojas,
  };
}

const ABAS = ['andamento', 'atrasados', 'entregues', 'cancelados', 'todos'];

function inicioDoPeriodo(periodo?: string): Date | null {
  const hoje = inicioDoDia();
  if (periodo === 'hoje') return hoje;
  if (periodo === '30d') return new Date(hoje.getTime() - 29 * DIA_MS);
  if (periodo === 'tudo') return null;
  return new Date(hoje.getTime() - 6 * DIA_MS);
}

async function pedidosDeHoje() {
  const hoje = { createdAt: { gte: inicioDoDia() } };
  const [total, cancelados, entregues, ativos] = await Promise.all([
    prisma.order.count({ where: hoje }),
    prisma.order.count({ where: { ...hoje, status: { in: ['CANCELLED', 'REJECTED'] } } }),
    prisma.order.aggregate({
      where: { ...hoje, status: 'DELIVERED' },
      _sum: { totalCents: true, commissionCents: true },
    }),
    prisma.order.findMany({
      where: { status: { in: STATUS_EM_ANDAMENTO } },
      select: { status: true, createdAt: true, estimatedPrepMinutes: true },
    }),
  ]);
  return {
    total,
    andamento: ativos.length,
    atrasados: ativos.filter((pedido) => estaAtrasado(pedido)).length,
    cancelados,
    faturamentoCents: entregues._sum.totalCents ?? 0,
    comissaoCents: entregues._sum.commissionCents ?? 0,
  };
}

async function pedidos(_: Params, query: Query) {
  const aba = ABAS.includes(query.aba ?? '') ? query.aba : 'andamento';
  const emCurso = aba === 'andamento' || aba === 'atrasados';
  // Em andamento é por definição agora: o período não se aplica.
  const desde = emCurso ? null : inicioDoPeriodo(query.periodo);
  const busca = query.q?.trim();
  const digitos = soDigitos(busca);
  const pagina = numeroDaPagina(query);

  const where: Prisma.OrderWhereInput = {
    ...(emCurso ? { status: { in: STATUS_EM_ANDAMENTO } } : {}),
    ...(aba === 'entregues' ? { status: 'DELIVERED' } : {}),
    ...(aba === 'cancelados' ? { status: { in: ['CANCELLED', 'REJECTED'] } } : {}),
    ...(desde ? { createdAt: { gte: desde } } : {}),
    ...(query.cidade ? { cityId: query.cidade } : {}),
    ...(query.loja ? { storeId: query.loja } : {}),
    ...(busca
      ? {
          OR: [
            ...(digitos ? [{ number: { contains: digitos } }] : []),
            ...(digitos.length >= 4 ? [{ customerPhone: { contains: digitos } }] : []),
            { customerName: contem(busca) },
            { store: { name: contem(busca) } },
          ],
        }
      : {}),
  };
  const select = {
    id: true,
    number: true,
    status: true,
    type: true,
    createdAt: true,
    estimatedPrepMinutes: true,
    customerName: true,
    customerPhone: true,
    totalCents: true,
    store: { select: { id: true, name: true } },
    city: { select: { name: true } },
    payment: { select: { method: true } },
  } satisfies Prisma.OrderSelect;

  const [linhas, contagem, cidades, loja, hoje] = await Promise.all([
    // "Atrasados" depende do preparo de cada loja, que o banco não compara sozinho.
    aba === 'atrasados'
      ? prisma.order
          .findMany({ where, orderBy: { createdAt: 'asc' }, select })
          .then((lista) => lista.filter((pedido) => estaAtrasado(pedido)))
      : prisma.order.findMany({
          where,
          orderBy: { createdAt: emCurso ? 'asc' : 'desc' },
          skip: (pagina - 1) * POR_PAGINA,
          take: POR_PAGINA,
          select,
        }),
    aba === 'atrasados' ? null : prisma.order.count({ where }),
    cidadesAtivas(),
    query.loja
      ? prisma.store.findUnique({ where: { id: query.loja }, select: { id: true, name: true } })
      : null,
    pedidosDeHoje(),
  ]);

  const total = contagem ?? linhas.length;
  return {
    comissaoHabilitada: COMISSAO_HABILITADA,
    aba,
    pagina: contagem === null ? 1 : pagina,
    paginas: contagem === null ? 1 : Math.max(1, Math.ceil(total / POR_PAGINA)),
    total,
    cidades,
    loja,
    hoje,
    pedidos: linhas.map((pedido) => ({ ...pedido, atrasado: estaAtrasado(pedido) })),
  };
}

async function pedido({ id }: Params) {
  const achado = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      number: true,
      status: true,
      type: true,
      createdAt: true,
      estimatedPrepMinutes: true,
      customerName: true,
      customerPhone: true,
      addressSnapshot: true,
      subtotalCents: true,
      deliveryFeeCents: true,
      discountCents: true,
      totalCents: true,
      commissionCents: true,
      commissionRate: true,
      notes: true,
      cancelReason: true,
      store: { select: { id: true, name: true, phone: true, whatsapp: true } },
      city: { select: { name: true, state: true } },
      coupon: { select: { code: true } },
      items: {
        orderBy: { id: 'asc' },
        select: {
          id: true,
          productName: true,
          pizzaExtraName: true,
          quantity: true,
          weightGrams: true,
          notes: true,
          totalCents: true,
          complements: { select: { optionName: true, priceCents: true } },
          flavors: { select: { flavorName: true } },
        },
      },
      payment: { select: { method: true, status: true, changeForCents: true } },
      delivery: {
        select: {
          status: true,
          courier: { select: { user: { select: { name: true, phone: true } } } },
        },
      },
      statusHistory: {
        orderBy: { createdAt: 'asc' },
        select: { id: true, status: true, note: true, createdAt: true },
      },
      reviews: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          storeId: true,
          courierId: true,
          rating: true,
          comment: true,
          replyText: true,
          hiddenAt: true,
        },
      },
    },
  });
  if (!achado) return naoAchou('Pedido');

  const { addressSnapshot, ...resto } = achado;
  const endereco = lerEndereco(addressSnapshot);
  return {
    pedido: {
      ...resto,
      endereco: endereco ? formatarEndereco(endereco) : null,
      atrasado: estaAtrasado(achado),
      podeCancelar: !isFinalStatus(achado.status as OrderStatus),
    },
  };
}

const SITUACOES = ['PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'REJECTED'];
const situacao = (query: Query) =>
  SITUACOES.includes(query.status ?? '') ? query.status : undefined;

async function lojas(_: Params, query: Query) {
  const status = situacao(query) as StoreStatus | undefined;
  const busca = query.q?.trim();
  const digitos = soDigitos(busca);

  return {
    lojas: await prisma.store.findMany({
      where: {
        deletedAt: null,
        ...(status ? { status } : {}),
        ...(busca
          ? {
              OR: [
                { name: contem(busca) },
                ...(digitos ? [{ document: { contains: digitos } }] : []),
              ],
            }
          : {}),
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 100,
      select: {
        id: true,
        name: true,
        phone: true,
        document: true,
        segment: true,
        status: true,
        city: { select: { name: true, state: true } },
        category: { select: { name: true } },
        _count: { select: { products: true, orders: true } },
      },
    }),
  };
}

async function loja({ id }: Params) {
  const achada = await prisma.store.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      segment: true,
      status: true,
      document: true,
      documentType: true,
      legalName: true,
      phone: true,
      whatsapp: true,
      email: true,
      street: true,
      number: true,
      neighborhood: true,
      referencePoint: true,
      deliveryFeeMode: true,
      deliveryFeeCents: true,
      pricePerKmCents: true,
      minOrderCents: true,
      avgPrepTimeMinutes: true,
      createdAt: true,
      suspendedForNonPaymentAt: true,
      city: { select: { name: true, state: true } },
      category: { select: { name: true } },
      subscription: {
        select: { status: true, plan: { select: { name: true, commissionRate: true } } },
      },
      hours: {
        orderBy: [{ weekday: 'asc' }, { opensAt: 'asc' }],
        select: { id: true, weekday: true, opensAt: true, closesAt: true },
      },
      staff: {
        orderBy: { role: 'asc' },
        select: {
          id: true,
          role: true,
          user: { select: { id: true, name: true, phone: true, passwordHash: true } },
        },
      },
      documents: { select: { id: true, label: true, isApproved: true } },
      _count: { select: { products: true, orders: true, couriers: true } },
    },
  });
  if (!achada) return naoAchou('Loja');

  const [entregue, ultimosPedidos] = await Promise.all([
    prisma.order.aggregate({
      where: { storeId: id, status: 'DELIVERED' },
      _sum: { totalCents: true, commissionCents: true },
    }),
    prisma.order.findMany({
      where: { storeId: id },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, number: true, status: true, totalCents: true, createdAt: true },
    }),
  ]);

  const dono = achada.staff.find((membro) => membro.role === 'OWNER');
  return {
    loja: {
      ...achada,
      // O hash fica aqui: só sai se existe ou não.
      staff: achada.staff.map(({ user: { passwordHash, ...user }, ...membro }) => ({
        ...membro,
        user,
        temSenha: Boolean(passwordHash),
      })),
    },
    donoSemSenha: dono && !dono.user.passwordHash ? dono.user.id : null,
    faturamentoCents: entregue._sum.totalCents ?? 0,
    comissaoCents: entregue._sum.commissionCents ?? 0,
    ultimosPedidos,
  };
}

async function entregadores(_: Params, query: Query) {
  const status = situacao(query) as CourierStatus | undefined;
  return {
    entregadores: await prisma.courier.findMany({
      where: status ? { status } : {},
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 100,
      select: {
        id: true,
        status: true,
        document: true,
        vehicleType: true,
        vehiclePlate: true,
        isOnline: true,
        user: { select: { name: true, phone: true } },
        city: { select: { name: true, state: true } },
        store: { select: { name: true } },
        documents: { select: { id: true, label: true, isApproved: true } },
        _count: { select: { deliveries: true } },
      },
    }),
  };
}

const PAPEIS = ['CUSTOMER', 'STORE_OWNER', 'STORE_STAFF', 'COURIER', 'ADMIN', 'SUPER_ADMIN'];

async function usuarios(_: Params, query: Query) {
  const papel = PAPEIS.includes(query.papel ?? '') ? (query.papel as UserRole) : undefined;
  const busca = query.q?.trim();
  const digitos = soDigitos(busca);

  return {
    usuarios: await prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(papel === 'ADMIN'
          ? { role: { in: ['ADMIN', 'SUPER_ADMIN'] } }
          : papel
            ? { role: papel }
            : {}),
        ...(busca
          ? {
              OR: [
                { name: contem(busca) },
                ...(digitos.length >= 4 ? [{ phone: { contains: digitos } }] : []),
                { email: contem(busca) },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        lastLoginAt: true,
        _count: { select: { orders: true } },
      },
    }),
  };
}

/** Pedidos de "Traga o Rapidinho para sua cidade", agrupados por cidade. */
async function demandaPorCidade() {
  const pedidosDeCidade = await prisma.cityInterest.findMany({
    orderBy: { createdAt: 'desc' },
    take: 2000,
    select: {
      cityKey: true,
      cityName: true,
      state: true,
      profile: true,
      name: true,
      phone: true,
      businessName: true,
      createdAt: true,
    },
  });

  const porCidade = new Map<string, typeof pedidosDeCidade>();
  for (const linha of pedidosDeCidade) {
    const lista = porCidade.get(linha.cityKey) ?? [];
    lista.push(linha);
    porCidade.set(linha.cityKey, lista);
  }

  return [...porCidade.values()]
    .map((lista) => {
      const quantos = (perfil: string) => lista.filter((linha) => linha.profile === perfil).length;
      return {
        nome: `${lista[0]!.cityName}/${lista[0]!.state}`,
        clientes: quantos('CUSTOMER'),
        lojas: quantos('STORE'),
        entregadores: quantos('COURIER'),
        // Loja e entregador primeiro: são eles que tornam a abertura possível.
        contatos: [
          ...lista.filter((linha) => linha.profile !== 'CUSTOMER'),
          ...lista.filter((linha) => linha.profile === 'CUSTOMER'),
        ].slice(0, 30),
      };
    })
    .sort(
      (a, b) => b.lojas + b.entregadores - (a.lojas + a.entregadores) || b.clientes - a.clientes,
    )
    .slice(0, 20);
}

async function cidades() {
  const [lista, demanda] = await Promise.all([
    prisma.city.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: {
        _count: { select: { stores: { where: { deletedAt: null } }, neighborhoods: true } },
      },
    }),
    demandaPorCidade(),
  ]);
  return { cidades: lista, demanda };
}

async function planos() {
  return {
    recursos: RECURSOS_DO_PLANO,
    planos: await prisma.plan.findMany({
      orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }, { monthlyPriceCents: 'asc' }],
      include: { _count: { select: { subscriptions: true } } },
    }),
  };
}

async function financeiro() {
  const desde = inicioDoMes();
  const entregueNoMes = { status: 'DELIVERED' as const, deliveredAt: { gte: desde } };

  const [mes, porLoja, faturas, repasses, boost] = await Promise.all([
    prisma.order.aggregate({
      where: entregueNoMes,
      _sum: { totalCents: true, commissionCents: true, deliveryFeeCents: true },
      _count: true,
    }),
    prisma.order.groupBy({
      by: ['storeId'],
      where: entregueNoMes,
      _sum: { totalCents: true, commissionCents: true },
      _count: true,
      orderBy: { _sum: { commissionCents: 'desc' } },
      take: 20,
    }),
    prisma.planInvoice.findMany({
      where: { status: { in: ['OPEN', 'OVERDUE'] } },
      select: {
        id: true,
        dueDate: true,
        amountCents: true,
        commissionCents: true,
        store: { select: { id: true, name: true } },
      },
      orderBy: { dueDate: 'asc' },
      take: 50,
    }),
    prisma.payout.aggregate({
      where: { status: { in: ['PENDING', 'PROCESSING'] } },
      _sum: { amountCents: true },
      _count: true,
    }),
    prisma.storeBoost.aggregate({
      where: { createdAt: { gte: desde } },
      _sum: { paidCents: true },
    }),
  ]);

  const nomes = new Map(
    (
      await prisma.store.findMany({
        where: { id: { in: porLoja.map((linha) => linha.storeId) } },
        select: { id: true, name: true },
      })
    ).map((linha) => [linha.id, linha.name]),
  );
  const agora = new Date();

  return {
    comissaoHabilitada: COMISSAO_HABILITADA,
    gmvCents: mes._sum.totalCents ?? 0,
    comissaoCents: mes._sum.commissionCents ?? 0,
    entregaCents: mes._sum.deliveryFeeCents ?? 0,
    pedidos: mes._count,
    boostCents: boost._sum.paidCents ?? 0,
    repassesCents: repasses._sum.amountCents ?? 0,
    repasses: repasses._count,
    porLoja: porLoja.map((linha) => ({
      storeId: linha.storeId,
      nome: nomes.get(linha.storeId) ?? 'Loja removida',
      pedidos: linha._count,
      gmvCents: linha._sum.totalCents ?? 0,
      comissaoCents: linha._sum.commissionCents ?? 0,
    })),
    faturas: faturas.map((fatura) => ({ ...fatura, vencida: fatura.dueDate < agora })),
  };
}

async function cupons() {
  const [lista, ativas] = await Promise.all([
    prisma.coupon.findMany({
      where: { scope: 'PLATFORM' },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      include: {
        city: { select: { name: true, state: true } },
        _count: { select: { redemptions: true } },
      },
    }),
    cidadesAtivas(),
  ]);
  return { cupons: lista, cidades: ativas };
}

async function banners() {
  const [lista, ativas, lojasAtivas, categorias] = await Promise.all([
    prisma.banner.findMany({
      orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        image: { select: { mediumKey: true } },
        city: { select: { name: true, state: true } },
        store: { select: { name: true } },
        category: { select: { name: true } },
      },
    }),
    cidadesAtivas(),
    prisma.store.findMany({
      where: { status: 'ACTIVE', deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 200,
    }),
    prisma.storeCategory.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { sortOrder: 'asc' },
    }),
  ]);
  const storage = getStorage();
  return {
    banners: lista.map(({ image, ...banner }) => ({
      ...banner,
      imagemUrl: image.mediumKey ? storage.getPublicUrl(image.mediumKey) : null,
    })),
    cidades: ativas,
    lojas: lojasAtivas,
    categorias,
  };
}

async function impulsionamento() {
  const [pacotes, ativos, receita] = await Promise.all([
    prisma.boostPackage.findMany({
      orderBy: [{ isActive: 'desc' }, { priority: 'desc' }],
      include: { _count: { select: { boosts: true } } },
    }),
    prisma.storeBoost.findMany({
      where: { status: 'ACTIVE', endsAt: { gt: new Date() } },
      orderBy: { endsAt: 'asc' },
      select: {
        id: true,
        endsAt: true,
        impressions: true,
        clicks: true,
        conversions: true,
        store: { select: { id: true, name: true } },
        package: { select: { name: true } },
      },
    }),
    prisma.storeBoost.aggregate({ _sum: { paidCents: true } }),
  ]);
  return { pacotes, ativos, receitaCents: receita._sum.paidCents ?? 0 };
}

async function notificacoes() {
  const [ativas, campanhas, alcancaveis] = await Promise.all([
    cidadesAtivas(),
    prisma.notificationCampaign.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.user.count({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        marketingOptIn: true,
        pushSubscriptions: { some: {} },
      },
    }),
  ]);
  const nomes = new Map(ativas.map((cidade) => [cidade.id, `${cidade.name} — ${cidade.state}`]));
  return {
    cidades: ativas,
    alcancaveis,
    campanhas: campanhas.map((campanha) => {
      const segmento = campanha.segment as unknown as NotificationSegment;
      return {
        id: campanha.id,
        title: campanha.title,
        body: campanha.body,
        linkUrl: campanha.linkUrl,
        sentAt: campanha.sentAt,
        createdAt: campanha.createdAt,
        recipientCount: campanha.recipientCount,
        publico: descreverSegmento(
          segmento,
          (segmento.cityIds ?? []).flatMap((id) => nomes.get(id) ?? []),
        ),
      };
    }),
  };
}

async function mapas() {
  const chave = await lerChaveDoGoogleMaps();
  return { ligado: Boolean(chave), final: chave ? chave.slice(-4) : null };
}

async function sms() {
  const env = parseServerEnv();
  return {
    provedor: env.OTP_PROVIDER,
    ativo: env.OTP_PROVIDER === 'sms-reverso',
    numero: env.SMS_GATEWAY_NUMBER ?? null,
    temToken: Boolean(env.SMS_GATEWAY_TOKEN),
    sinal: await lerSinalDoGateway(),
  };
}

async function auditoria(_: Params, query: Query) {
  const pagina = numeroDaPagina(query);
  const [registros, total, acessos] = await Promise.all([
    prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        actor: { select: { name: true, phone: true } },
      },
    }),
    prisma.auditLog.count(),
    prisma.impersonationLog.findMany({
      orderBy: { startedAt: 'desc' },
      take: 10,
      select: {
        id: true,
        reason: true,
        startedAt: true,
        endedAt: true,
        impersonator: { select: { name: true } },
        impersonated: { select: { name: true } },
      },
    }),
  ]);
  return {
    registros,
    acessos,
    total,
    pagina,
    paginas: Math.max(1, Math.ceil(total / POR_PAGINA)),
  };
}

const LEITURAS: Record<string, Leitura> = {
  '/visao': visao,
  '/pedidos': pedidos,
  '/pedidos/:id': pedido,
  '/lojas': lojas,
  '/lojas/:id': loja,
  '/entregadores': entregadores,
  '/usuarios': usuarios,
  '/cidades': cidades,
  '/planos': planos,
  '/financeiro': financeiro,
  '/cupons': cupons,
  '/banners': banners,
  '/impulsionamento': impulsionamento,
  '/notificacoes': notificacoes,
  '/mapas': mapas,
  '/sms': sms,
  '/auditoria': auditoria,
};

// ---------- Mudanças: as mesmas ações das telas ----------

type Mudanca = (dados: FormData, params: Params) => Promise<ActionResult>;
type AcaoDeFormulario = (estado: ActionResult, dados: FormData) => Promise<ActionResult>;

const comEstado =
  (acao: AcaoDeFormulario): Mudanca =>
  (dados) =>
    acao(ACTION_IDLE, dados);

/** O banner chega com a imagem dentro (data:image/...); a tela sobe em duas etapas. */
async function criarBannerComImagem(dados: FormData): Promise<ActionResult> {
  const [, base64] =
    /^data:image\/[\w.+-]+;base64,([\w+/=]+)$/.exec(String(dados.get('imagem') ?? '')) ?? [];
  if (!base64) throw new ErroConector(400, 'Envie a imagem do banner');
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length > MAX_UPLOAD_BYTES) throw new ErroConector(413, 'Imagem maior que 8 MB');

  try {
    const imagem = await guardarImagem(buffer, 'PROMO_BANNER', atorDoPainel()!.usuario.id);
    dados.set('imageId', imagem.id);
  } catch (erro) {
    if (erro instanceof InvalidImageError) throw new ErroConector(422, erro.message);
    throw erro;
  }
  dados.delete('imagem');
  return criarBanner(ACTION_IDLE, dados);
}

/**
 * Quem tem este token confirma o login de qualquer número: por isso é uma ação
 * registrada, e não um campo da leitura.
 */
async function mostrarTokenDoGateway(): Promise<ActionResult> {
  const token = parseServerEnv().SMS_GATEWAY_TOKEN;
  if (!token) return { ok: false, message: 'Token ainda não gerado: sai no próximo deploy.' };
  const { usuario, quem } = atorDoPainel()!;
  await recordAudit({
    actorId: usuario.id,
    action: 'sms_gateway.token_viewed',
    entityType: 'PlatformSetting',
    entityId: 'sms_gateway_token',
    userAgent: `Fuse Control (${quem})`,
  });
  const servidor = process.env.NEXT_PUBLIC_WEB_URL ?? '';
  return { ok: true, message: `Servidor: ${servidor} · Token: ${token}` };
}

const MUDANCAS: Record<string, Mudanca> = {
  '/pedidos/:orderId/cancelar': comEstado(cancelarPedidoPelaPlataforma),
  '/avaliacoes/:reviewId/ocultar': (_, { reviewId }) =>
    moderarAvaliacao({ reviewId, ocultar: true }),
  '/avaliacoes/:reviewId/mostrar': (_, { reviewId }) =>
    moderarAvaliacao({ reviewId, ocultar: false }),
  '/lojas/:storeId/decidir': comEstado(decidirCadastro),
  '/lojas/:storeId/suspensao': comEstado(alternarSuspensao),
  '/entregadores/:courierId/decidir': comEstado(decidirEntregador),
  '/entregadores/:courierId/suspensao': comEstado(alternarSuspensaoEntregador),
  '/usuarios/:userId/bloqueio': comEstado(alternarBloqueio),
  '/usuarios/:userId/papel': comEstado(alterarPapel),
  '/usuarios/:userId/senha': comEstado(gerarSenhaProvisoria),
  '/cidades': comEstado(criarCidade),
  '/cidades/:id': comEstado(atualizarCidade),
  '/cidades/:id/alternar': comEstado(alternarCidade),
  '/planos': comEstado(criarPlano),
  '/planos/:id': comEstado(atualizarPlano),
  '/planos/:id/alternar': comEstado(desativarPlano),
  '/faturas/:id/paga': (_, { id }) => marcarFaturaComoPaga(id),
  '/cupons': comEstado(criarCupom),
  '/cupons/:id/alternar': comEstado(alternarCupom),
  '/banners': criarBannerComImagem,
  '/banners/:id/alternar': comEstado(alternarBanner),
  '/banners/:id/excluir': comEstado(excluirBanner),
  '/pacotes': comEstado(salvarPacote),
  '/pacotes/:id': comEstado(salvarPacote),
  '/pacotes/:id/alternar': comEstado(alternarPacote),
  '/notificacoes': comEstado(enviarCampanha),
  '/notificacoes/alcance': comEstado(contarAlcance),
  '/mapas': comEstado(salvarChaveDoGoogleMaps),
  '/sms/token': mostrarTokenDoGateway,
};

/** O corpo JSON como o formulário da tela mandaria. O endereço vale mais que o corpo. */
function formulario(corpo: string, params: Params): FormData {
  let dados: unknown;
  try {
    dados = JSON.parse(corpo || '{}');
  } catch {
    throw new ErroConector(400, 'Corpo não é JSON válido');
  }

  const form = new FormData();
  for (const [chave, valor] of Object.entries(Object(dados) as Record<string, unknown>)) {
    for (const item of Array.isArray(valor) ? valor : [valor]) {
      // Caixa desmarcada não vai no formulário.
      if (item === null || item === undefined || item === false) continue;
      if (typeof item === 'object') throw new ErroConector(400, `Campo inválido: ${chave}`);
      form.append(chave, item === true ? 'on' : String(item));
    }
  }
  // Sem isto, um "id" no corpo de "criar" viraria edição de outro registro.
  form.delete('id');
  for (const [chave, valor] of Object.entries(params)) form.set(chave, valor);
  return form;
}

function achar<T>(mapa: Record<string, T>, rota: string): { valor: T; params: Params } {
  for (const [modelo, valor] of Object.entries(mapa)) {
    const nomes = [...modelo.matchAll(/:(\w+)/g)].map((m) => m[1]!);
    const m = new RegExp(`^${modelo.replace(/:\w+/g, '([\\w-]+)')}$`).exec(rota);
    if (m) return { valor, params: Object.fromEntries(nomes.map((n, i) => [n, m[i + 1]!])) };
  }
  throw new ErroConector(404, 'Rota não encontrada');
}

export async function rotearInterno(
  metodo: string,
  rota: string,
  query: Query,
  corpo: string,
): Promise<unknown> {
  if (metodo === 'GET') {
    const { valor, params } = achar(LEITURAS, rota);
    return valor(params, query);
  }

  const { valor, params } = achar(MUDANCAS, rota);
  const resultado = await valor(formulario(corpo, params), params);
  if (!resultado.ok) {
    const campos = Object.values(resultado.fieldErrors ?? {}).join('. ');
    throw new ErroConector(400, [resultado.message, campos].filter(Boolean).join(' '));
  }
  return resultado;
}
