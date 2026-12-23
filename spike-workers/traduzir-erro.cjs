// O driver adapter descreve erro do Postgres em outro formato. Aqui ele volta ao
// formato da engine nativa, que é o que as regras do Back já reconhecem.
module.exports = function criarTradutor(Prisma) {
  const versao = Prisma.prismaVersion?.client ?? 'spike';
  const texto = (v) => (v == null ? 'None' : `Some(${JSON.stringify(v)})`);

  function causaDe(erro) {
    if (erro?.name === 'DriverAdapterError') return erro.cause;
    return erro?.meta?.driverAdapterError?.cause;
  }

  return function traduzir(erro, cru) {
    // Fila do pool estourada: na engine nativa é P2024, e vira 503.
    if (/timeout exceeded when trying to connect|Failed to acquire a connection from the pool/.test(erro?.message ?? '')) {
      return new Prisma.PrismaClientKnownRequestError('Timed out fetching a new connection from the connection pool.', { code: 'P2024', clientVersion: versao });
    }
    const causa = causaDe(erro);
    if (!causa) return erro;
    if (erro.meta?.driverAdapterError) {
      const { driverAdapterError, ...meta } = erro.meta;
      erro.meta = meta;
    }
    const sqlstate = causa.originalCode ?? causa.code;
    let mensagem = causa.originalMessage ?? causa.message;
    if (cru && sqlstate) {
      // A engine nativa põe o DETAIL no lugar da mensagem em violação de unicidade.
      const campos = causa.constraint?.fields;
      if (sqlstate === '23505' && campos) mensagem = `Key (${campos.join(', ')})=(valor omitido) already exists.`;
      return new Prisma.PrismaClientKnownRequestError(
        `Raw query failed. Code: \`${sqlstate}\`. Message: \`${mensagem}\``,
        { code: 'P2010', clientVersion: versao, meta: { code: sqlstate, message: `ERROR: ${mensagem}` } },
      );
    }
    if (erro.code === 'P2002') {
      erro.meta = { ...erro.meta, target: causa.constraint?.fields ?? causa.constraint?.index };
      return erro;
    }
    if (erro.code === 'P2003') {
      erro.meta = { ...erro.meta, constraint: causa.constraint?.index ?? causa.constraint?.fields };
      return erro;
    }
    if (erro.name === 'DriverAdapterError' && sqlstate) {
      return new Prisma.PrismaClientUnknownRequestError(
        'Error occurred during query execution:\nConnectorError(ConnectorError { user_facing_error: None, kind: QueryError(PostgresError { ' +
          `code: ${JSON.stringify(sqlstate)}, message: ${JSON.stringify(mensagem)}, severity: ${JSON.stringify(causa.severity ?? 'ERROR')}, ` +
          `detail: ${texto(causa.detail)}, column: ${texto(causa.column)}, hint: ${texto(causa.hint)} }), transient: false })`,
        { clientVersion: versao },
      );
    }
    return erro;
  };
};
