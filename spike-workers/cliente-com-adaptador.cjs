const { PrismaPg } = require('@prisma/adapter-pg');
const criarTradutor = require('./traduzir-erro.cjs');

function fabricaPg(url, max) {
  const u = new URL(url);
  const schema = u.searchParams.get('schema') ?? 'public';
  const limite = Number(u.searchParams.get('connection_limit')) || max;
  for (const p of ['schema', 'connection_limit', 'pool_timeout']) u.searchParams.delete(p);
  return new PrismaPg({ connectionString: u.toString(), max: limite }, { schema });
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
  return new Proxy({}, {
    has: (_, nome) => nome in alvo,
    get(_, nome) {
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
