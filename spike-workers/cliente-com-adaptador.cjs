const { PrismaPg } = require('@prisma/adapter-pg');
const criarTradutor = require('./traduzir-erro.cjs');

/**
 * COMMIT recusado (constraint DEFERRED) não chega ao commit() do conector, e é
 * ele quem devolve a conexão ao pool. Sem isto ela fica presa para sempre.
 */
function devolverSeRecusar(tx) {
  let devolvida = false;
  const umaVez = (f) => async () => { if (!devolvida) { devolvida = true; await f(); } };
  tx.commit = umaVez(tx.commit.bind(tx));
  tx.rollback = umaVez(tx.rollback.bind(tx));
  const executar = tx.executeRaw.bind(tx);
  tx.executeRaw = async (q) => {
    try { return await executar(q); } catch (e) {
      if (/^(COMMIT|ROLLBACK)$/.test(q.sql)) await tx.rollback();
      throw e;
    }
  };
  return tx;
}

function fabricaPg(url, max, espera = 10_000) {
  const u = new URL(url);
  const schema = u.searchParams.get('schema') ?? 'public';
  const limite = Number(u.searchParams.get('connection_limit')) || max;
  for (const p of ['schema', 'connection_limit', 'pool_timeout']) u.searchParams.delete(p);
  const pg = new PrismaPg({ connectionString: u.toString(), max: limite, connectionTimeoutMillis: espera }, { schema });
  const conectar = pg.connect.bind(pg);
  pg.connect = async () => {
    const a = await conectar();
    const iniciar = a.startTransaction.bind(a);
    a.startTransaction = async (n) => devolverSeRecusar(await iniciar(n));
    return a;
  };
  return pg;
}

/** Um PrismaClient só; a conexão é a da requisição corrente, aberta no 1º uso. */
function fabricaDaRequisicao(contexto) {
  const daVez = () => {
    const r = contexto.getStore();
    if (!r) throw new Error('banco usado fora de uma requisicao');
    return (r.adaptador ??= r.fabrica.connect());
  };
  const adaptador = {
    provider: 'postgres',
    adapterName: '@prisma/adapter-pg',
    queryRaw: async (q) => (await daVez()).queryRaw(q),
    executeRaw: async (q) => (await daVez()).executeRaw(q),
    executeScript: async (s) => (await daVez()).executeScript(s),
    startTransaction: async (n) => (await daVez()).startTransaction(n),
    getConnectionInfo: () => ({ schemaName: 'public', supportsRelationJoins: true }),
    dispose: async () => {},
  };
  return { provider: 'postgres', adapterName: adaptador.adapterName, connect: async () => adaptador };
}

function criarCliente(real, fabrica, opcoes = {}) {
  const traduzir = criarTradutor(real.Prisma);
  const { datasources, datasourceUrl, ...resto } = opcoes;
  const base = new real.PrismaClient({ ...resto, adapter: fabrica });
  const estendido = base.$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        try { return await query(args); } catch (e) { throw traduzir(e, !model && /Raw/.test(operation)); }
      },
    },
  });
  // Alvo vazio: o cliente estendido congela `$on`, e Proxy sobre ele não pode trocá-lo.
  const alvo = estendido;
  return new Proxy(Object.create(null), {
    has: (_, nome) => nome in alvo,
    get(proprio, nome) {
      if (nome in proprio) return proprio[nome]; // o que um teste trocou
      if (nome === '$on') return base.$on.bind(base);
      const v = Reflect.get(alvo, nome);
      if (nome === '$transaction') {
        return async (...a) => { try { return await v.apply(alvo, a); } catch (e) { throw traduzir(e, false); } };
      }
      return typeof v === 'function' ? v.bind(alvo) : v;
    },
  });
}

/** Classe que o PrismaService pode estender: o que não é dele vai ao cliente. */
function classeSobre(criar) {
  return class PrismaClient {
    constructor(opcoes) {
      const cliente = criar(opcoes);
      return new Proxy(this, {
        get: (alvo, nome, r) => (nome in alvo ? Reflect.get(alvo, nome, r) : cliente[nome]),
        has: (alvo, nome) => nome in alvo || nome in cliente,
      });
    }
  };
}

module.exports = { fabricaPg, fabricaDaRequisicao, criarCliente, classeSobre };
