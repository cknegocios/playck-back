// SPEC-091 — só para os testes: `@prisma/client` com o conector do Worker.
// O cliente real entra em `exports` ANTES de carregar `src/`, que importa
// `@prisma/client` e cai aqui de novo.
const real = require('../../node_modules/@prisma/client/default.js');
Object.assign(module.exports, real);
const {
  clienteTraduzido,
} = require('../../src/prisma/adaptador/cliente-traduzido');
const { fabricaPg } = require('../../src/prisma/adaptador/conector-pg');

module.exports.PrismaClient = class PrismaClient {
  constructor(opcoes = {}) {
    const { datasources, datasourceUrl, ...resto } = opcoes;
    const url =
      datasources?.db?.url ?? datasourceUrl ?? process.env.DATABASE_URL;
    const cliente = clienteTraduzido(
      new real.PrismaClient({
        ...resto,
        adapter: fabricaPg(url, { maximo: 10 }),
      }),
    );
    // Quem estende (o `PrismaService`) mantém os próprios métodos.
    return new Proxy(this, {
      get: (alvo, nome, r) =>
        nome in alvo ? Reflect.get(alvo, nome, r) : cliente[nome],
      has: (alvo, nome) => nome in alvo || nome in cliente,
    });
  }
};
