import { AsyncLocalStorage } from 'node:async_hooks';
import type {
  SqlDriverAdapter,
  SqlDriverAdapterFactory,
} from '@prisma/driver-adapter-utils';

/**
 * SPEC-091/D1 — **em Workers, a conexão é da requisição, e não do processo.**
 *
 * A Cloudflare proíbe usar, numa requisição, um socket aberto por outra. O
 * `PrismaClient` é um só (é ele que pesa na memória); o que troca é a conexão,
 * lida daqui a cada consulta.
 *
 * Em Node (DigitalOcean, testes, CLIs) ninguém abre este contexto: tudo o que
 * mora aqui vira passagem direta.
 */
interface Requisicao {
  id: number;
  fabrica: SqlDriverAdapterFactory;
  banco?: Promise<SqlDriverAdapter>;
  pendentes: Set<Promise<unknown>>;
}

/** Fechar o pool nunca pode segurar a máquina: depois disto, desiste. */
export const TETO_PARA_FECHAR_MS = 5_000;

const contexto = new AsyncLocalStorage<Requisicao>();
let ultima = 0;

/** A conexão desta requisição, aberta no primeiro uso. */
export function bancoDaRequisicao(): Promise<SqlDriverAdapter> {
  const requisicao = contexto.getStore();
  if (!requisicao) {
    throw new Error('Banco usado fora de uma requisição (SPEC-091/D1).');
  }
  return (requisicao.banco ??= requisicao.fabrica.connect());
}

/** O número desta requisição no processo; fora de uma, `undefined`. */
export function idDaRequisicao(): number | undefined {
  return contexto.getStore()?.id;
}

/**
 * Trabalho que continua **depois** da resposta. A promessa já tem de tratar o
 * próprio erro. Em Node ela só corre, como antes; em Workers, a conexão espera
 * por ela, senão o banco fecharia no meio.
 */
export function emSegundoPlano(trabalho: Promise<unknown>): void {
  contexto.getStore()?.pendentes.add(trabalho);
}

/**
 * Roda `atender` com uma conexão própria. `fim` termina quando a resposta e
 * todo trabalho em segundo plano acabaram **e** a conexão fechou: é ele que
 * vai para `ctx.waitUntil`, para que fechar o app no meio não cancele o que já
 * começou.
 */
export function executarNaRequisicao<T>(
  fabrica: SqlDriverAdapterFactory,
  atender: () => Promise<T>,
): { resposta: Promise<T>; fim: Promise<void> } {
  const requisicao: Requisicao = {
    id: ++ultima,
    fabrica,
    pendentes: new Set(),
  };
  // O `await` é aqui dentro: a consulta do Prisma só começa quando alguém a
  // espera, e do lado de fora ela não teria requisição.
  const resposta = contexto.run(requisicao, async () => await atender());
  return { resposta, fim: encerrar(requisicao, resposta) };
}

async function encerrar(
  requisicao: Requisicao,
  resposta: Promise<unknown>,
): Promise<void> {
  await Promise.allSettled([resposta]);
  // Um trabalho pode registrar outro: repete até não sobrar nenhum.
  while (requisicao.pendentes.size > 0) {
    const lote = [...requisicao.pendentes];
    await Promise.allSettled(lote);
    lote.forEach((p) => requisicao.pendentes.delete(p));
  }
  if (!requisicao.banco) return;
  let relogio: NodeJS.Timeout | undefined;
  await Promise.race([
    requisicao.banco.then((banco) => banco.dispose()).catch(() => undefined),
    new Promise<void>((pronto) => {
      relogio = setTimeout(pronto, TETO_PARA_FECHAR_MS);
    }),
  ]);
  clearTimeout(relogio);
}
