import type { PrismaClient } from '@prisma/client';
import { requisicaoAtual } from './contexto-da-requisicao';
import { traduzirErroDoConector } from './traduzir-erro-do-conector';

interface Agrupador {
  options?: unknown;
  request?: (pedido: unknown) => Promise<unknown>;
}

/**
 * SPEC-091/D1 — **o Prisma junta `findUnique` iguais do mesmo instante numa
 * consulta só, com um agrupador por cliente.** Com um cliente para todas as
 * requisições, a de uma pessoa sairia pela conexão de outra. Separar só a chave
 * do lote não basta: quem dispara todos os lotes é a requisição que chegou
 * primeiro. Por isso cada requisição tem o próprio agrupador, e o agrupamento
 * dentro dela continua.
 *
 * É peça interna do Prisma, com a versão travada no lockfile: se sumir, isto
 * falha ao subir, e não em silêncio.
 */
function umAgrupadorPorRequisicao(cliente: PrismaClient): void {
  const agrupador = (
    cliente as unknown as { _requestHandler?: { dataloader?: Agrupador } }
  )._requestHandler?.dataloader;
  if (!agrupador?.options || !agrupador.request) {
    throw new Error('O agrupador do Prisma mudou de lugar (SPEC-091/D1).');
  }
  const { options } = agrupador;
  const Classe = agrupador.constructor as new (
    opcoes: unknown,
  ) => Required<Agrupador>;
  const deFora = new Classe(options);
  const porRequisicao = new WeakMap<object, Required<Agrupador>>();

  agrupador.request = (pedido) => {
    const requisicao = requisicaoAtual();
    if (!requisicao) return deFora.request(pedido);
    let proprio = porRequisicao.get(requisicao);
    if (!proprio) {
      proprio = new Classe(options);
      porRequisicao.set(requisicao, proprio);
    }
    return proprio.request(pedido);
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
  umAgrupadorPorRequisicao(cliente);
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
