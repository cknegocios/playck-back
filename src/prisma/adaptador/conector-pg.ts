import { PrismaPg } from '@prisma/adapter-pg';
import type {
  SqlDriverAdapter,
  SqlDriverAdapterFactory,
  Transaction,
} from '@prisma/driver-adapter-utils';
import { bancoDaRequisicao } from './contexto-da-requisicao';
import { TRANSACAO_ENCERRADA } from './traduzir-erro-do-conector';

/**
 * SPEC-091/D2 — **`COMMIT` recusado tem de devolver a conexão.**
 *
 * As constraints diferidas (INV-064, INV-096 e outras) julgam no `COMMIT`. No
 * Prisma 6.19.3, quando ele falha, o motor não chama `commit()` nem
 * `rollback()` do conector, e são eles que devolvem a conexão ao pool: ela
 * ficava presa, e fechar o pool nunca terminava. Medido no spike da ADR-034.
 *
 * E **depois do `COMMIT` ou do `ROLLBACK`, nada mais roda por ela.** Uma escrita
 * aninhada tem vários passos, e o Prisma não confere o prazo entre eles: se ele
 * vence no primeiro, os seguintes sairiam depois do `ROLLBACK`, cada um gravando
 * sozinho, numa conexão que já pode ser de outro.
 */
export function devolverSeRecusar(transacao: Transaction): Transaction {
  let devolvida = false;
  const umaVez = (devolver: () => Promise<void>) => async () => {
    if (devolvida) return;
    devolvida = true;
    await devolver();
  };
  // Sem `strictBindCallApply`, o `bind` devolve `any`: daí os tipos à mão.
  const consultar = transacao.queryRaw.bind(
    transacao,
  ) as Transaction['queryRaw'];
  const executar = transacao.executeRaw.bind(
    transacao,
  ) as Transaction['executeRaw'];
  transacao.commit = umaVez(
    transacao.commit.bind(transacao) as Transaction['commit'],
  );
  transacao.rollback = umaVez(
    transacao.rollback.bind(transacao) as Transaction['rollback'],
  );

  let encerrada = false;
  transacao.queryRaw = async (consulta) => {
    if (encerrada) throw new Error(TRANSACAO_ENCERRADA);
    return consultar(consulta);
  };
  transacao.executeRaw = async (instrucao) => {
    if (!/^(COMMIT|ROLLBACK)$/.test(instrucao.sql)) {
      if (encerrada) throw new Error(TRANSACAO_ENCERRADA);
      return executar(instrucao);
    }
    // Antes de enviar: o que chegar daqui em diante já está fora.
    encerrada = true;
    try {
      return await executar(instrucao);
    } catch (erro) {
      await transacao.rollback();
      throw erro;
    }
  };
  return transacao;
}

/** O conector `pg` do Prisma, com pool próprio e a correção acima. */
export function fabricaPg(
  databaseUrl: string,
  opcoes: { maximo: number; esperaMs?: number },
): SqlDriverAdapterFactory {
  const url = new URL(databaseUrl);
  const schema = url.searchParams.get('schema') ?? 'public';
  const limite = Number(url.searchParams.get('connection_limit'));
  // São parâmetros do Prisma nativo; o `pg` não os conhece.
  for (const nome of ['schema', 'connection_limit', 'pool_timeout']) {
    url.searchParams.delete(nome);
  }
  const conector = new PrismaPg(
    {
      connectionString: url.toString(),
      max: limite > 0 ? limite : opcoes.maximo,
      // O `pg` espera para sempre por padrão; o Prisma nativo, 10 s.
      connectionTimeoutMillis: opcoes.esperaMs ?? 10_000,
    },
    { schema },
  );
  return {
    provider: conector.provider,
    adapterName: conector.adapterName,
    connect: async () => {
      const banco = await conector.connect();
      const iniciar = banco.startTransaction.bind(
        banco,
      ) as SqlDriverAdapter['startTransaction'];
      banco.startTransaction = async (nivel) =>
        devolverSeRecusar(await iniciar(nivel));
      return banco;
    },
  };
}

/**
 * O que o `PrismaClient` único recebe em Workers: não tem conexão nenhuma, só
 * encaminha para a da requisição corrente (D1).
 */
export function fabricaDaRequisicao(): SqlDriverAdapterFactory {
  const identidade = {
    provider: 'postgres',
    adapterName: '@prisma/adapter-pg',
  } as const;
  const encaminhador: SqlDriverAdapter = {
    ...identidade,
    queryRaw: async (q) => (await bancoDaRequisicao()).queryRaw(q),
    executeRaw: async (q) => (await bancoDaRequisicao()).executeRaw(q),
    executeScript: async (s) => (await bancoDaRequisicao()).executeScript(s),
    startTransaction: async (nivel) =>
      (await bancoDaRequisicao()).startTransaction(nivel),
    getConnectionInfo: () => ({
      schemaName: 'public',
      supportsRelationJoins: true,
    }),
    // Quem fecha é o fim da requisição, e não o cliente.
    dispose: () => Promise.resolve(),
  };
  return { ...identidade, connect: () => Promise.resolve(encaminhador) };
}
