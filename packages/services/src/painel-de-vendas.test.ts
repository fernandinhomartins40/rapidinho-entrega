import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fora = vi.hoisted(() => ({
  buscar: vi.fn(),
  avisar: vi.fn(),
  env: { SALES_PANEL_KEY: 'chave' as string | undefined, SALES_PANEL_URL: 'https://painel.test/e' },
}));

vi.mock('@rapidinho/database', () => ({ prisma: { store: { findUnique: fora.buscar } } }));
vi.mock('@rapidinho/shared', () => ({ parseServerEnv: () => fora.env }));
vi.mock('./logger', () => ({ logger: { warn: fora.avisar } }));

import { avisarPainelDeVendas } from './painel-de-vendas';

const loja = {
  email: 'dono@loja.test',
  phone: '+5544999998888',
  adFbc: 'fb.1.1.abc',
  adCampaign: null as string | null,
  deletedAt: null as Date | null,
};

function responder(...status: number[]) {
  const falso = vi.fn();
  for (const s of status) falso.mockResolvedValueOnce(new Response('{}', { status: s }));
  vi.stubGlobal('fetch', falso);
  return falso;
}

beforeEach(() => {
  vi.clearAllMocks();
  fora.env.SALES_PANEL_KEY = 'chave';
  fora.buscar.mockResolvedValue(loja);
});
afterEach(() => vi.unstubAllGlobals());

describe('avisarPainelDeVendas', () => {
  it('manda a primeira mensalidade com valor em reais e id fixo por loja', async () => {
    const rede = responder(200);

    expect(await avisarPainelDeVendas('compra', 'l1', 4990)).toBe(true);

    const [url, init] = rede.mock.calls[0]!;
    expect(url).toBe('https://painel.test/e');
    expect(init.headers.authorization).toBe('Bearer chave');
    expect(JSON.parse(init.body)).toMatchObject({
      origem: 'rapidinhoentrega',
      evento: 'compra',
      event_id: 'rapidinhoentrega-compra-l1',
      email: loja.email,
      telefone: loja.phone,
      valor: 49.9,
      fbc: 'fb.1.1.abc',
    });
  });

  it.each([
    ['sem anúncio', { ...loja, adFbc: null }],
    ['apagada', { ...loja, deletedAt: new Date() }],
    ['inexistente', null],
  ])('loja %s nunca sai', async (_caso, achada) => {
    const rede = responder(200);
    fora.buscar.mockResolvedValue(achada);
    expect(await avisarPainelDeVendas('cadastro', 'l1')).toBe(false);
    expect(rede).not.toHaveBeenCalled();
  });

  it('sem chave fica desligado e nem consulta o banco', async () => {
    fora.env.SALES_PANEL_KEY = undefined;
    expect(await avisarPainelDeVendas('cadastro', 'l1')).toBe(false);
    expect(fora.buscar).not.toHaveBeenCalled();
  });

  it('insiste quando o painel cai e para quando ele recusa', async () => {
    const caiu = responder(502, 200);
    expect(await avisarPainelDeVendas('cadastro', 'l1', undefined, 0)).toBe(true);
    expect(caiu).toHaveBeenCalledTimes(2);

    const recusou = responder(401, 200);
    expect(await avisarPainelDeVendas('cadastro', 'l1', undefined, 0)).toBe(false);
    expect(recusou).toHaveBeenCalledTimes(1);
  });

  it('erro no banco não sobe para quem chamou', async () => {
    fora.buscar.mockRejectedValue(new Error('banco fora'));
    expect(await avisarPainelDeVendas('cadastro', 'l1')).toBe(false);
    expect(fora.avisar).toHaveBeenCalled();
  });
});
