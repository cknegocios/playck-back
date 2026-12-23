// O tempo-limite da transação interativa vale com o conector novo?
const real = require('../node_modules/@prisma/client/default.js');
const { criarCliente, fabricaPg } = require('./cliente-com-adaptador.cjs');
(async () => {
  const db = criarCliente(real, fabricaPg(process.env.DATABASE_URL, 3));
  await db.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS spike_prazo (n int)');
  const t = Date.now();
  const erro = await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('INSERT INTO spike_prazo VALUES (1)');
    for (let i = 0; i < 8; i++) await tx.$queryRawUnsafe('SELECT 1 AS um FROM pg_sleep(0.3)');
  }, { timeout: 1000 }).then(() => null, (e) => e);
  const [{ n }] = await db.$queryRawUnsafe('SELECT count(*)::int AS n FROM spike_prazo');
  await db.$executeRawUnsafe('DROP TABLE spike_prazo');
  const ok = erro?.code === 'P2028' && n === 0;
  console.log(`${ok ? 'OK    ' : 'FALHOU'} prazo da transacao: codigo=${erro?.code} linhas=${n} em ${Date.now() - t}ms`);
  process.exit(ok ? 0 : 1);
})();
