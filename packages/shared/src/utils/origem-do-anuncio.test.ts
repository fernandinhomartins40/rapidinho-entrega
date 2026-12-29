import { describe, expect, it } from 'vitest';
import { guardarOrigemDoAnuncio, lerOrigemDoAnuncio } from './origem-do-anuncio';

const DIA = 24 * 3600 * 1000;

function memoria() {
  const dados = new Map<string, string>();
  const armazenamento = {
    getItem: (chave: string) => dados.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void dados.set(chave, valor),
  };
  return () => armazenamento;
}

describe('origem do anúncio', () => {
  it('guarda por 28 dias e ignora link sem anúncio', () => {
    const m = memoria();
    guardarOrigemDoAnuncio('?fbclid=abc&utm_campaign=123', 1000, m);
    guardarOrigemDoAnuncio('?x=1', 2000, m);

    expect(lerOrigemDoAnuncio(3000, m)).toEqual({ fbc: 'fb.1.1000.abc', campanha: '123' });
    expect(lerOrigemDoAnuncio(1000 + 29 * DIA, m)).toEqual({});
  });

  it('não quebra com o armazenamento bloqueado', () => {
    const bloqueado = () => {
      throw new Error('bloqueado');
    };
    expect(() => guardarOrigemDoAnuncio('?fbclid=abc', 1, bloqueado)).not.toThrow();
    expect(lerOrigemDoAnuncio(1, bloqueado)).toEqual({});
  });
});
