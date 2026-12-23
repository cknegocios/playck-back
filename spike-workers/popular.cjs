// Só para o runner: 600 alunos fictícios na empresa do seed, para a carga logada.
const { PrismaClient } = require('../node_modules/@prisma/client/default.js');
const { randomUUID } = require('node:crypto');
(async () => {
  const db = new PrismaClient();
  const { companyId, senhaHash } = await db.usuario.findFirstOrThrow({ where: { email: 'admin@playck-qa.demo' } });
  const ids = Array.from({ length: 600 }, () => randomUUID());
  await db.usuario.createMany({ data: ids.map((id, i) => ({ id, companyId, senhaHash, email: `carga${i}@teste.local`, nome: `Aluno Carga ${i}`, role: 'aluno', status: 'ativo' })) });
  await db.aluno.createMany({ data: ids.map((usuarioId) => ({ usuarioId, companyId, vinculo: 'aprovado' })) });
  // O limite geral é 100/min por pessoa: 30 gestores para a carga não virar 429.
  await db.usuario.createMany({ data: Array.from({ length: 30 }, (_, i) => ({ companyId, senhaHash, email: `gestor${i}@teste.local`, nome: `Gestor ${i}`, role: 'company_admin', status: 'ativo' })) });
  console.log('alunos', await db.aluno.count({ where: { companyId } }));
  await db.$disconnect();
})();
