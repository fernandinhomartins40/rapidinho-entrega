import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { prisma, recordAudit, requireAdmin, revokeAllSessions, processAndStoreImage } = vi.hoisted(
  () => ({
    recordAudit: vi.fn(),
    requireAdmin: vi.fn(),
    revokeAllSessions: vi.fn(),
    processAndStoreImage: vi.fn(),
    prisma: {
      user: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
      store: { findUnique: vi.fn(), update: vi.fn() },
      order: { aggregate: vi.fn(), findMany: vi.fn() },
      boostPackage: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
      plan: { findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
      banner: { create: vi.fn() },
      mediaAsset: { create: vi.fn() },
    },
  }),
);

vi.mock('@rapidinho/database', () => ({
  prisma,
  recordAudit,
  desfazerReservasDoPedido: vi.fn(),
  AUDIT_ACTIONS: new Proxy({}, { get: (_, nome) => String(nome) }),
}));
vi.mock('@rapidinho/auth', () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  IMPERSONATION_COOKIE: 'x',
  PAPEIS_COM_SENHA: new Set(['STORE_OWNER', 'STORE_STAFF', 'ADMIN', 'SUPER_ADMIN']),
  requireAdmin,
  requireSuperAdmin: vi.fn(),
  revokeAllSessions,
}));
vi.mock('@rapidinho/services', () => ({
  capturarErro: vi.fn(),
  clientIpFromHeaders: () => '10.0.0.1',
  contarDestinatarios: vi.fn(),
  enfileirarCampanha: vi.fn(),
  getStorage: () => ({ getPublicUrl: (chave: string) => chave }),
  gravarChaveDoGoogleMaps: vi.fn(),
  lerChaveDoGoogleMaps: vi.fn(),
  lerSinalDoGateway: vi.fn(),
  notificarUsuario: vi.fn(),
  publishRealtimeMany: vi.fn(),
}));
vi.mock('@rapidinho/services/images', () => ({
  InvalidImageError: class InvalidImageError extends Error {},
  processAndStoreImage,
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({ headers: async () => new Headers(), cookies: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

import { runAdminAction } from './admin-action';
import { assinarFuse, atenderFuseAdmin } from './fuse-admin';

const CHAVE = 'k'.repeat(64);
const ID = 'cjld2cjxh0000qzrmn831i7rn';
const DONO = { id: 'super1', role: 'SUPER_ADMIN', name: 'Dono', phone: null, email: 'd@x.com' };

async function chamar(metodo: 'GET' | 'POST', rota: string, corpo?: object, chave = CHAVE) {
  const caminho = `/fuse-admin/v1/internal${rota}`;
  const texto = metodo === 'POST' ? JSON.stringify(corpo ?? {}) : '';
  const ts = String(Date.now());
  const r = await atenderFuseAdmin(
    new Request(`https://painel.teste/api${caminho}`, {
      method: metodo,
      headers: {
        'x-fuse-timestamp': ts,
        'x-fuse-signature': assinarFuse(chave, ts, metodo, caminho, texto),
        'x-fuse-actor': 'equipe',
      },
      ...(texto ? { body: texto } : {}),
    }),
  );
  return { status: r.status, corpo: await r.json() };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('FUSE_ADMIN_KEY', CHAVE);
  prisma.user.findFirst.mockResolvedValue(DONO);
  requireAdmin.mockRejectedValue(new Error('sem sessão'));
});
afterEach(() => vi.unstubAllEnvs());

describe('painel da plataforma pelo Fuse Control', () => {
  it('exige assinatura válida e um super admin ativo', async () => {
    expect((await chamar('GET', '/lojas/x', undefined, 'z'.repeat(64))).status).toBe(401);
    expect(prisma.user.findFirst).not.toHaveBeenCalled();

    prisma.user.findFirst.mockResolvedValue(null);
    expect((await chamar('POST', `/lojas/${ID}/suspensao`, { reason: 'x' })).status).toBe(503);
    expect(prisma.store.update).not.toHaveBeenCalled();
  });

  it('não deixa o contexto vazar para fora da chamada', async () => {
    await chamar('GET', '/nada');
    await expect(runAdminAction(async () => ({ result: { ok: true } }))).rejects.toThrow(
      'sem sessão',
    );
  });

  it('responde 404 em rota desconhecida', async () => {
    expect((await chamar('GET', '/nada')).status).toBe(404);
    expect((await chamar('POST', '/lojas')).status).toBe(404);
  });

  it('suspende a loja com a mesma regra da tela e registra quem pediu', async () => {
    prisma.store.findUnique.mockResolvedValue({
      id: ID,
      name: 'Mercado',
      status: 'ACTIVE',
      staff: [{ userId: 'u1' }],
    });
    prisma.store.update.mockResolvedValue({ id: ID, name: 'Mercado', status: 'SUSPENDED' });

    const semMotivo = await chamar('POST', `/lojas/${ID}/suspensao`);
    expect(semMotivo.status).toBe(400);
    expect(semMotivo.corpo.error).toContain('motivo');
    expect(prisma.store.update).not.toHaveBeenCalled();

    const ok = await chamar('POST', `/lojas/${ID}/suspensao`, { reason: 'fraude', storeId: 'z' });
    expect(ok.corpo).toMatchObject({ ok: true, message: 'Mercado suspensa.' });
    expect(prisma.store.update.mock.calls[0]![0].where).toEqual({ id: ID });
    expect(revokeAllSessions).toHaveBeenCalledWith('u1');
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: 'super1', userAgent: 'Fuse Control (equipe)' }),
    );
  });

  it('nunca manda o hash da senha da equipe da loja', async () => {
    prisma.store.findUnique.mockResolvedValue({
      id: ID,
      staff: [
        { id: 's1', role: 'OWNER', user: { id: 'u1', name: 'A', phone: null, passwordHash: null } },
        { id: 's2', role: 'MANAGER', user: { id: 'u2', name: 'B', passwordHash: 'SEGREDO' } },
      ],
    });
    prisma.order.aggregate.mockResolvedValue({ _sum: {} });
    prisma.order.findMany.mockResolvedValue([]);
    const r = await chamar('GET', `/lojas/${ID}`);
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.corpo)).not.toMatch(/SEGREDO|passwordHash/);
    expect(r.corpo.donoSemSenha).toBe('u1');
  });

  it('"id" no corpo de criar não vira edição', async () => {
    prisma.boostPackage.create.mockResolvedValue({ id: 'novo', name: 'Destaque' });
    const r = await chamar('POST', '/pacotes', {
      id: ID,
      name: 'Destaque',
      placement: 'HOME_HIGHLIGHT',
      price: 39.9,
      durationDays: 7,
      priority: 0,
      isActive: true,
    });
    expect(r.status).toBe(200);
    expect(prisma.boostPackage.update).not.toHaveBeenCalled();
    expect(prisma.boostPackage.create.mock.calls[0]![0].data).toMatchObject({
      priceCents: 3990,
      isActive: true,
    });
  });

  it('lista vira vários campos e caixa desmarcada não vai', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    prisma.plan.create.mockResolvedValue({ id: 'p1', name: 'Pro', isDefault: false });
    const r = await chamar('POST', '/planos', {
      name: 'Pro',
      monthlyPrice: 49.9,
      commissionRate: 2.5,
      segments: ['MARKET', 'PHARMACY'],
      feature_reports: true,
      feature_boost: false,
      isActive: true,
      isDefault: false,
    });
    expect(r.status).toBe(200);
    expect(prisma.plan.create.mock.calls[0]![0].data).toMatchObject({
      monthlyPriceCents: 4990,
      commissionRate: 2.5,
      segments: ['MARKET', 'PHARMACY'],
      isDefault: false,
      features: { reports: true, boost: false },
    });
  });

  it('banner guarda a imagem que veio no corpo', async () => {
    expect((await chamar('POST', '/banners', { title: 'Oi' })).status).toBe(400);
    expect(processAndStoreImage).not.toHaveBeenCalled();

    processAndStoreImage.mockResolvedValue({ mediumKey: 'm.webp' });
    prisma.mediaAsset.create.mockResolvedValue({ id: ID });
    prisma.banner.create.mockResolvedValue({ id: 'b1' });
    const r = await chamar('POST', '/banners', {
      title: 'Frete grátis',
      imagem: 'data:image/png;base64,aGVsbG8=',
      placement: 'TOP',
      isActive: true,
    });
    expect(r.status).toBe(200);
    expect(processAndStoreImage.mock.calls[0]![0].toString()).toBe('hello');
    expect(prisma.banner.create.mock.calls[0]![0].data).toMatchObject({ imageId: ID });
  });
});
