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

/** Pool cheio no `pg`, e a versão do Hyperdrive para a mesma situação. */
const FILA_ESTOURADA =
  /timeout exceeded when trying to connect|Failed to acquire a connection from the pool/;

function causaDe(erro: unknown): Causa | undefined {
  const e = erro as {
    name?: string;
    cause?: Causa;
    meta?: { driverAdapterError?: { cause?: Causa } };
  } | null;
  if (e?.name === 'DriverAdapterError') return e.cause;
  return e?.meta?.driverAdapterError?.cause;
}

const opcional = (valor: string | undefined): string =>
  valor == null ? 'None' : `Some(${JSON.stringify(valor)})`;

export function traduzirErroDoConector(
  erro: unknown,
  sqlCru: boolean,
): unknown {
  const clientVersion = Prisma.prismaVersion.client;
  if (erro instanceof Error && FILA_ESTOURADA.test(erro.message)) {
    return new Prisma.PrismaClientKnownRequestError(
      'Timed out fetching a new connection from the connection pool.',
      { code: 'P2024', clientVersion },
    );
  }
  const causa = causaDe(erro);
  if (!causa) return erro;

  const sqlstate = causa.originalCode ?? causa.code;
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
