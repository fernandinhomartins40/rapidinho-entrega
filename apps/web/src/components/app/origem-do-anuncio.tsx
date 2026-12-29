'use client';

import { useEffect } from 'react';
import { guardarOrigemDoAnuncio } from '@rapidinho/shared';

/** Lembra de qual anúncio nosso a pessoa veio, em qualquer página de chegada. */
export function OrigemDoAnuncio() {
  useEffect(() => guardarOrigemDoAnuncio(window.location.search), []);
  return null;
}
