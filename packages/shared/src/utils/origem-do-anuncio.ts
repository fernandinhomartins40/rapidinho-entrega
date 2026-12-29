/**
 * De qual anúncio nosso a pessoa veio.
 *
 * O link do anúncio traz `fbclid` (Meta) e `utm_campaign`. Ficam só neste
 * navegador, por 28 dias, e só saem junto com o cadastro de loja: o site não
 * tem cookie de anúncio nem código da Meta.
 */
const CHAVE = 'rapidinho-origem';
const VALIDADE_MS = 28 * 24 * 3600 * 1000;

export interface OrigemDoAnuncio {
  fbc?: string;
  campanha?: string;
}

/** Função, e não o objeto: com armazenamento bloqueado, só acessá-lo já lança. */
type Armazenamento = () => Pick<Storage, 'getItem' | 'setItem'>;
const doNavegador: Armazenamento = () => localStorage;

export function lerOrigemDoAnuncio(
  agora = Date.now(),
  armazenamento = doNavegador,
): OrigemDoAnuncio {
  try {
    const guardada = JSON.parse(armazenamento().getItem(CHAVE) ?? 'null') as
      (OrigemDoAnuncio & { em?: number }) | null;
    if (!guardada?.em || agora - guardada.em > VALIDADE_MS) return {};
    return {
      ...(guardada.fbc ? { fbc: guardada.fbc } : {}),
      ...(guardada.campanha ? { campanha: guardada.campanha } : {}),
    };
  } catch {
    return {};
  }
}

export function guardarOrigemDoAnuncio(
  busca: string,
  agora = Date.now(),
  armazenamento = doNavegador,
): void {
  const parametros = new URLSearchParams(busca);
  const fbclid = parametros.get('fbclid');
  const campanha = parametros.get('utm_campaign');
  if (!fbclid && !campanha) return;

  const anterior = lerOrigemDoAnuncio(agora, armazenamento);
  try {
    armazenamento().setItem(
      CHAVE,
      JSON.stringify({
        fbc: fbclid ? `fb.1.${agora}.${fbclid}`.slice(0, 300) : anterior.fbc,
        campanha: campanha ? campanha.slice(0, 60) : anterior.campanha,
        em: agora,
      }),
    );
  } catch {
    // Armazenamento bloqueado: o cadastro funciona igual, sem a origem.
  }
}
