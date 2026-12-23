const { PrismaPg } = require('@prisma/adapter-pg');
const criarTradutor = require('./traduzir-erro.cjs');

module.exports = function criarCliente(real, url, max, opcoes = {}) {
  const traduzir = criarTradutor(real.Prisma);
  const u = new URL(url);
  const schema = u.searchParams.get('schema') ?? 'public';
  const limite = Number(u.searchParams.get('connection_limit')) || max;
  for (const p of ['schema', 'connection_limit', 'pool_timeout']) u.searchParams.delete(p);
  const { datasources, datasourceUrl, ...resto } = opcoes;
  const base = new real.PrismaClient({
    ...resto,
    adapter: new PrismaPg({ connectionString: u.toString(), max: limite }, { schema }),
  });
  const estendido = base.$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        try { return await query(args); } catch (e) { throw traduzir(e, !model && /Raw/.test(operation)); }
      },
    },
  });
  return new Proxy(estendido, {
    get(alvo, nome) {
      const v = Reflect.get(alvo, nome);
      if (nome === '$transaction') {
        return async (...a) => { try { return await v.apply(alvo, a); } catch (e) { throw traduzir(e, false); } };
      }
      return typeof v === 'function' ? v.bind(alvo) : v;
    },
  });
};
