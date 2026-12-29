import { prisma } from '@rapidinho/database';
import { parseServerEnv } from '@rapidinho/shared';
import { logger } from './logger';

/**
 * Avisa o painel de campanhas da Fuse Agência, que repassa à Meta (API de
 * Conversões, dados cifrados) os cadastros de loja e a primeira mensalidade.
 *
 * Só sai loja com `adFbc` ou `adCampaign`: lojista que chegou por um anúncio
 * nosso e se cadastrou pelo site. Cliente, pedido, receita e entregador nunca
 * passam por aqui. Falhar não atrapalha cadastro nem baixa de fatura.
 */
export async function avisarPainelDeVendas(
  evento: 'cadastro' | 'compra',
  storeId: string,
  valorCents?: number,
  pausaMs = 5000,
): Promise<boolean> {
  let erro = '';
  try {
    const env = parseServerEnv();
    if (!env.SALES_PANEL_KEY) return false;

    const loja = await prisma.store.findUnique({
      where: { id: storeId },
      select: { email: true, phone: true, adFbc: true, adCampaign: true, deletedAt: true },
    });
    if (!loja || loja.deletedAt || (!loja.adFbc && !loja.adCampaign)) return false;

    const corpo = JSON.stringify({
      origem: 'rapidinhoentrega',
      evento,
      // Um de cada por loja: o painel descarta repetição.
      event_id: `rapidinhoentrega-${evento}-${storeId}`,
      cliente_id: storeId,
      email: loja.email ?? undefined,
      telefone: loja.phone,
      valor: valorCents === undefined ? undefined : valorCents / 100,
      moeda: 'BRL',
      url: `${process.env.NEXT_PUBLIC_WEB_URL ?? 'https://rapidinhoentrega.com.br'}/cadastro-loja`,
      fbc: loja.adFbc ?? undefined,
      campanha: loja.adCampaign ?? undefined,
    });

    for (let tentativa = 0; tentativa < 3; tentativa += 1) {
      if (tentativa > 0) await new Promise((pronto) => setTimeout(pronto, pausaMs * tentativa));
      try {
        const resposta = await fetch(env.SALES_PANEL_URL, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${env.SALES_PANEL_KEY}`,
          },
          body: corpo,
          signal: AbortSignal.timeout(15_000),
        });
        if (resposta.ok) return true;
        erro = `HTTP ${resposta.status}`;
        // Dado ou chave errada: insistir não resolve.
        if (resposta.status < 500) break;
      } catch (falha) {
        erro = falha instanceof Error ? falha.message : String(falha);
      }
    }
  } catch (falha) {
    erro = falha instanceof Error ? falha.message : String(falha);
  }

  logger.warn({ evento, storeId, erro }, '[painel-de-vendas] evento não entregue');
  return false;
}
