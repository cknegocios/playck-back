import { Prisma } from '@prisma/client';

/**
 * SPEC-091/D3 — **o conector `pg` descreve o erro do Postgres em outro
 * formato; aqui ele volta ao do motor nativo.**
 *
 * As regras leem formatos exatos: `sqlstateDoErro` (`recusas-de-estoque.ts`),
 * `traduzirViolacaoDeUnicidade` e `CODIGOS_DE_INFRA` (`erro-transitorio.ts`).
 * Traduzir num ponto só evita ensinar o segundo formato a cada uma: sem isto,
 * quem perde a disputa por um horário recebia `500` em vez de `409`.
 */
interface Causa {
  kind?: string;
  code?: string;
  originalCode?: string;
  message?: string;
  originalMessage?: string;
  severity?: string;
  detail?: string;
  column?: string;
  hint?: string;
  constraint?: { fields?: string[]; index?: string };
}

/** O que `devolverSeRecusar` lança: o `P2028` do motor nativo. */
export const TRANSACAO_ENCERRADA = 'Transação já encerrada (SPEC-091/D2).';

/** Falhas do `pg` e do seu pool que não trazem código nenhum. */
const POR_TEXTO: [RegExp, string][] = [
  [
    /timeout exceeded when trying to connect|due to connection timeout|Failed to acquire a connection from the pool/,
    'P2024',
  ],
  [/Connection terminated|Client has encountered a connection error/, 'P1017'],
];

/**
 * Infraestrutura, e nunca regra: sem código de `CODIGOS_DE_INFRA`, a borda
 * leria a queda do banco como conflito de horário (DEF-013). `53300` é o banco
 * sem conexão livre; `58000`, o Hyperdrive sem conseguir uma.
 */
const DE_INFRA: Record<string, string> = {
  DatabaseNotReachable: 'P1001',
  SocketTimeout: 'P1008',
  ConnectionClosed: 'P1017',
  '53300': 'P2024',
  '58000': 'P2024',
  // O próprio Postgres avisando que caiu ou está subindo, e a classe 08 (falha
  // de conexão). Não a classe 57 inteira: `57014` é prazo, e é regra.
  '57P01': 'P1017',
  '57P02': 'P1017',
  '08000': 'P1017',
  '08003': 'P1017',
  '08006': 'P1017',
  '57P03': 'P1001',
  '08001': 'P1001',
  '08004': 'P1001',
};

function causaDe(erro: unknown): Causa | undefined {
  const e = erro as {
    name?: string;
    cause?: Causa;
    meta?: { driverAdapterError?: { cause?: Causa } };
  } | null;
  if (e?.name === 'DriverAdapterError') return e.cause;
  return e?.meta?.driverAdapterError?.cause;
}

function codigoPeloTexto(erro: unknown): string | undefined {
  // Só erro cru do `pg`: o que já tem código tem dono.
  if (!(erro instanceof Error) || 'code' in erro) return undefined;
  if (erro.message.includes(TRANSACAO_ENCERRADA)) return 'P2028';
  return POR_TEXTO.find(([texto]) => texto.test(erro.message))?.[1];
}

const opcional = (valor: string | undefined): string =>
  valor == null ? 'None' : `Some(${JSON.stringify(valor)})`;

export function traduzirErroDoConector(
  erro: unknown,
  sqlCru: boolean,
): unknown {
  const clientVersion = Prisma.prismaVersion.client;
  const causa = causaDe(erro);
  const sqlstate = causa?.originalCode ?? causa?.code;
  const deInfra = causa
    ? (DE_INFRA[sqlstate ?? ''] ?? DE_INFRA[causa.kind ?? ''])
    : codigoPeloTexto(erro);
  if (deInfra) {
    return new Prisma.PrismaClientKnownRequestError(
      `Falha na conexão com o banco (${deInfra}): ${(erro as Error).message}`,
      { code: deInfra, clientVersion },
    );
  }
  if (!causa) return erro;

  const mensagem = causa.originalMessage ?? causa.message ?? '';
  const alvo = causa.constraint?.fields ?? causa.constraint?.index;

  if (sqlCru && sqlstate) {
    // O motor nativo põe o DETAIL no lugar da mensagem na unicidade; o valor
    // fica de fora, porque costuma ser e-mail.
    const texto =
      sqlstate === '23505' && causa.constraint?.fields
        ? `Key (${causa.constraint.fields.join(', ')})=(valor omitido) already exists.`
        : mensagem;
    return new Prisma.PrismaClientKnownRequestError(
      `Raw query failed. Code: \`${sqlstate}\`. Message: \`${texto}\``,
      {
        code: 'P2010',
        clientVersion,
        meta: { code: sqlstate, message: `ERROR: ${texto}` },
      },
    );
  }
  if (erro instanceof Prisma.PrismaClientKnownRequestError) {
    // Fora do `meta`: o erro cru do conector leva o DETAIL, com dado de gente.
    const meta = { ...erro.meta };
    delete meta.driverAdapterError;
    if (erro.code === 'P2002') meta.target = alvo;
    if (erro.code === 'P2003') {
      meta.constraint = causa.constraint?.index ?? causa.constraint?.fields;
    }
    erro.meta = meta;
    return erro;
  }
  if (!sqlstate) return erro;
  return new Prisma.PrismaClientUnknownRequestError(
    'Error occurred during query execution:\nConnectorError(ConnectorError { user_facing_error: None, kind: QueryError(PostgresError { ' +
      `code: ${JSON.stringify(sqlstate)}, message: ${JSON.stringify(mensagem)}, severity: ${JSON.stringify(causa.severity ?? 'ERROR')}, ` +
      `detail: ${opcional(causa.detail)}, column: ${opcional(causa.column)}, hint: ${opcional(causa.hint)} }), transient: false })`,
    { clientVersion },
  );
}
