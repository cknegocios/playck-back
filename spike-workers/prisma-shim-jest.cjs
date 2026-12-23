// Só para o runner: o mesmo conector e tradutor do Worker, na suíte de banco.
const real = require('../node_modules/@prisma/client/default.js');
const { criarCliente, classeSobre, fabricaPg } = require('./cliente-com-adaptador.cjs');
module.exports = {
  ...real,
  PrismaClient: classeSobre((o = {}) =>
    criarCliente(real, fabricaPg(o.datasources?.db?.url ?? o.datasourceUrl ?? process.env.DATABASE_URL, 10), o)),
};
