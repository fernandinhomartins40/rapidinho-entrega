import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { prisma, recordAudit } = vi.hoisted(() => ({
  recordAudit: vi.fn(),
  prisma: {
    $queryRaw: vi.fn(async () => [1]),
    $transaction: vi.fn(async (passos: Promise<unknown>[]) => Promise.all(passos)),
    store: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() },
    session: { deleteMany: vi.fn() },
  },
}));

vi.mock('@rapidinho/database', () => ({
  prisma,
  recordAudit,
  AUDIT_ACTIONS: { storeSuspended: 'store.suspended' },
}));

import { assinarFuse, atenderFuseAdmin } from './fuse-admin';

const CHAVE = 'k'.repeat(64);

function chamar(
  metodo: 'GET' | 'POST',
  caminho: string,
  { corpo, chave = CHAVE, ts = Date.now() }: { corpo?: object; chave?: string; ts?: number } = {},
) {
  const texto = corpo ? JSON.stringify(corpo) : '';
  return atenderFuseAdmin(
    new Request(`https://painel.teste/api${caminho}`, {
      method: metodo,
      headers: {
        'x-fuse-timestamp': String(ts),
        'x-fuse-signature': assinarFuse(chave, String(ts), metodo, caminho, texto),
      },
      ...(corpo ? { body: texto } : {}),
    }),
  );
}

const loja = {
  id: 'loja1',
  name: 'Mercado',
  email: null,
  phone: '+5511999990000',
  segment: 'MARKET',
  status: 'ACTIVE',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  orderCount: 3,
  city: { name: 'Cidade' },
  subscription: null,
  // Campos que existem no banco e não podem sair:
  document: '52998224725',
  pixKey: 'segredo',
};

beforeEach(() => {
  vi.stubEnv('FUSE_ADMIN_KEY', CHAVE);
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllEnvs());

describe('conector Fuse Admin', () => {
  it('responde 404 sem chave de 32 caracteres', async () => {
    vi.stubEnv('FUSE_ADMIN_KEY', 'curta');
    expect((await chamar('GET', '/fuse-admin/v1/health')).status).toBe(404);
  });

  it('aceita só assinatura válida e recente', async () => {
    const rota = '/fuse-admin/v1/health';
    const sem = await atenderFuseAdmin(new Request(`https://painel.teste/api${rota}`));
    expect(sem.status).toBe(401);
    expect((await chamar('GET', rota, { chave: 'x'.repeat(64) })).status).toBe(401);
    expect((await chamar('GET', rota, { ts: Date.now() - 301_000 })).status).toBe(401);
    const ok = await chamar('GET', rota);
    expect(await ok.json()).toMatchObject({ ok: true, checks: { db: 'ok' } });
  });

  it('lista lojas sem documento nem chave Pix, com no máximo 200 por página', async () => {
    prisma.store.count.mockResolvedValue(1);
    prisma.store.findMany.mockResolvedValue([loja]);
    const r = await chamar('GET', '/fuse-admin/v1/users?q=mer&per_page=999');
    expect(await r.json()).toEqual({
      total: 1,
      page: 1,
      users: [
        {
          id: 'loja1',
          name: 'Mercado',
          email: '',
          phone: '+5511999990000',
          plan: null,
          status: 'active',
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    expect(prisma.store.findMany.mock.calls[0]![0]).toMatchObject({ take: 200 });
  });

  it('bloqueia a loja, poupa a equipe da plataforma e registra na auditoria', async () => {
    prisma.store.findFirst
      .mockResolvedValueOnce(loja)
      .mockResolvedValueOnce({ ...loja, status: 'SUSPENDED' });
    const rota = '/fuse-admin/v1/users/loja1/actions';
    const r = await chamar('POST', rota, {
      corpo: { action: 'block', reason: 'fraude', actor: 'fuse' },
    });
    expect(await r.json()).toMatchObject({ ok: true, user: { status: 'blocked' } });
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: {
        user: {
          storeStaff: { some: { storeId: 'loja1' } },
          role: { notIn: ['ADMIN', 'SUPER_ADMIN'] },
        },
      },
    });
    expect(recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'store.suspended', entityId: 'loja1' }),
    );
  });

  it('recusa ação sem motivo ou desconhecida', async () => {
    prisma.store.findFirst.mockResolvedValue(loja);
    const rota = '/fuse-admin/v1/users/loja1/actions';
    const semMotivo = await chamar('POST', rota, { corpo: { action: 'block', actor: 'fuse' } });
    expect(semMotivo.status).toBe(400);
    const outra = await chamar('POST', rota, {
      corpo: { action: 'apagar', reason: 'x', actor: 'fuse' },
    });
    expect(outra.status).toBe(400);
    expect(prisma.store.update).not.toHaveBeenCalled();
  });
});
