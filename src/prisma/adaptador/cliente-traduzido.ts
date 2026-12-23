import type { PrismaClient } from '@prisma/client';
import { traduzirErroDoConector } from './traduzir-erro-do-conector';

/**
 * SPEC-091/D3 — o mesmo cliente, com todo erro traduzido: o de cada operação e
 * o do `$transaction`, porque as constraints diferidas falham no `COMMIT`,
 * fora de qualquer operação.
 *
 * O Proxy guarda o que não é do Prisma (`onModuleInit` do `PrismaService`) e
 * aceita que um teste troque um método.
 */
export function clienteTraduzido<T extends PrismaClient>(cliente: T): T {
  const estendido = cliente.$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        try {
          return (await query(args)) as unknown;
        } catch (erro) {
          throw traduzirErroDoConector(erro, !model && /Raw/.test(operation));
        }
      },
    },
  }) as unknown as Record<PropertyKey, unknown>;
  const original = cliente as unknown as Record<PropertyKey, unknown>;

  const transacao = async (...argumentos: unknown[]): Promise<unknown> => {
    try {
      return await (
        estendido.$transaction as (...a: unknown[]) => Promise<unknown>
      ).apply(estendido, argumentos);
    } catch (erro) {
      throw traduzirErroDoConector(erro, false);
    }
  };

  const proprios: Record<PropertyKey, unknown> = { $transaction: transacao };
  return new Proxy(proprios, {
    has: (alvo, nome) => nome in alvo || nome in estendido || nome in original,
    get: (alvo, nome) => {
      if (Object.hasOwn(alvo, nome)) return alvo[nome];
      // `$on` não existe no cliente estendido.
      const dono = nome !== '$on' && nome in estendido ? estendido : original;
      const valor = dono[nome];
      return typeof valor === 'function'
        ? (valor.bind(dono) as unknown)
        : valor;
    },
    getPrototypeOf: () => Object.getPrototypeOf(cliente) as object,
  }) as unknown as T;
}
