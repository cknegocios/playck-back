// Só para o runner: 600 alunos fictícios na empresa do seed, para a carga logada.
const { PrismaClient } = require('../node_modules/@prisma/client/default.js');
const { randomUUID } = require('node:crypto');
(async () => {
  const db = new PrismaClient();
  const { companyId, senhaHash } = await db.usuario.findFirstOrThrow({ where: { email: 'admin@playck-qa.demo' } });
  const ids = Array.from({ length: 600 }, () => randomUUID());
  await db.usuario.createMany({ data: ids.map((id, i) => ({ id, companyId, senhaHash, email: `carga${i}@teste.local`, nome: `Aluno Carga ${i}`, role: 'aluno', status: 'ativo' })) });
  await db.aluno.createMany({ data: ids.map((usuarioId) => ({ usuarioId, companyId, vinculo: 'aprovado' })) });
  console.log('alunos', await db.aluno.count({ where: { companyId } }));
  await db.$disconnect();
})();
