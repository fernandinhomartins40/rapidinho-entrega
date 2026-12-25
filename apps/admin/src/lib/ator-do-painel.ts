import { AsyncLocalStorage } from 'node:async_hooks';
import type { CurrentUser } from '@rapidinho/auth';
import { prisma } from '@rapidinho/database';

/**
 * Chamada assinada do Fuse Control: roda como o super admin ativo mais antigo,
 * sem sessão de navegador. Só `fuse-admin.ts` abre este contexto, depois de
 * conferir a assinatura, e ele vale apenas para aquela chamada.
 */
interface AtorDoPainel {
  usuario: CurrentUser;
  /** Quem clicou no Fuse Control. Vai para a auditoria. */
  quem: string;
}

const contexto = new AsyncLocalStorage<AtorDoPainel>();

export const atorDoPainel = () => contexto.getStore();

/** Nulo quando não há super admin ativo. */
export async function comoPainel<T>(
  quem: string,
  fazer: () => Promise<T>,
): Promise<{ valor: T } | null> {
  const usuario = await prisma.user.findFirst({
    where: { role: 'SUPER_ADMIN', status: 'ACTIVE', deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, role: true, name: true, phone: true, email: true },
  });
  if (!usuario) return null;
  return { valor: await contexto.run({ usuario, quem }, fazer) };
}
