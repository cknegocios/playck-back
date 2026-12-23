// Só para o runner: o mesmo conector e tradutor do Worker, na suíte de banco.
const real = require('../node_modules/@prisma/client/default.js');
const criarCliente = require('./cliente-com-adaptador.cjs');
class PrismaClient {
  constructor(opcoes = {}) {
    const url = opcoes.datasources?.db?.url ?? opcoes.datasourceUrl ?? process.env.DATABASE_URL;
    const cliente = criarCliente(real, url, 10, opcoes);
    return new Proxy(this, {
      get: (alvo, nome, r) => (nome in alvo ? Reflect.get(alvo, nome, r) : cliente[nome]),
    });
  }
}
module.exports = { ...real, PrismaClient };
