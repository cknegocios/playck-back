// Duas CHECKs violadas na mesma linha: qual delas cada conector relata?
const real = require('../node_modules/@prisma/client/default.js');
const { randomUUID } = require('node:crypto');
(async () => {
  let db;
  if (process.argv[2] === 'nativo') db = new real.PrismaClient();
  else { const { criarCliente, fabricaPg } = require('./cliente-com-adaptador.cjs'); db = criarCliente(real, fabricaPg(process.env.DATABASE_URL, 3)); }
  const nome = (e) => /constraint \\*"([a-z0-9_]+)/.exec(e?.message ?? '')?.[1] ?? e?.message;
  const tentar = (email) => db.usuario.create({ data: { id: randomUUID(), email, senhaHash: 'h', nome: 'Sem empresa', role: 'aluno', companyId: null } }).then(() => 'GRAVOU', nome);
  console.log('APURO so a real:', await tentar('comum@teste.local'));
  await db.$executeRawUnsafe(`ALTER TABLE usuarios ADD CONSTRAINT apuro_chk CHECK (email NOT LIKE 'apuro-%') NOT VALID`);
  for (let i = 0; i < 3; i++) console.log('APURO as duas:', await tentar('apuro-x@teste.local'));
  await db.$executeRawUnsafe('ALTER TABLE usuarios DROP CONSTRAINT apuro_chk');
  await db.$disconnect();
})();
