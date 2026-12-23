import type { PrismaClient } from '@prisma/client';
import { idDaRequisicao } from './contexto-da-requisicao';
import { traduzirErroDoConector } from './traduzir-erro-do-conector';

interface AgrupadorDoPrisma {
  _requestHandler?: {
    dataloader?: {
      options?: { batchBy?: (pedido: unknown) => string | undefined };
    };
  };
}

/**
 * SPEC-091/D1 — **o Prisma junta `findUnique` iguais do mesmo instante numa
 * consulta só, por cliente.** Com um cliente para todas as requisições, a de
 * uma pessoa sairia pela conexão de outra. O número da requisição na chave do
 * lote impede a mistura, e o agrupamento dentro da mesma requisição continua.
 *
 * É peça interna do Prisma, com a versão travada no lockfile: se sumir, isto
 * falha ao subir, e não em silêncio.
 */
function separarLotesPorRequisicao(cliente: PrismaClient): void {
  const opcoes = (cliente as unknown as AgrupadorDoPrisma)._requestHandler
    ?.dataloader?.options;
  const original = opcoes?.batchBy;
  if (!opcoes || !original) {
    throw new Error('O agrupador do Prisma mudou de lugar (SPEC-091/D1).');
  }
  opcoes.batchBy = (pedido) => {
    const lote = original(pedido);
    const requisicao = idDaRequisicao();
    return lote && requisicao ? `${requisicao}:${lote}` : lote;
  };
}

/**
 * SPEC-091/D3 — o mesmo cliente, com todo erro traduzido: o de cada operação e
 * o do `$transaction`, porque as constraints diferidas falham no `COMMIT`,
 * fora de qualquer operação.
 *
 * O Proxy guarda o que não é do Prisma (`onModuleInit` do `PrismaService`) e
 * aceita que um teste troque um método.
 */
export function clienteTraduzido<T extends PrismaClient>(cliente: T): T {
  separarLotesPorRequisicao(cliente);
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
