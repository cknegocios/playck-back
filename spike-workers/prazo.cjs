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

  // COMMIT recusado mais vezes que o tamanho do pool, e o pool ainda serve.
  await db.$executeRawUnsafe('CREATE TABLE spike_commit (n int, CONSTRAINT spike_u UNIQUE (n) DEFERRABLE INITIALLY DEFERRED)');
  const com = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r('PRESO'), ms).unref())]);
  let recusas = 0;
  for (let i = 0; i < 5; i++) {
    const r = await com(db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('INSERT INTO spike_commit VALUES (1), (1)');
    }).then(() => 'GRAVOU', (e) => e), 5000);
    if (r instanceof Error) recusas++; else console.log(`       tentativa ${i + 1}: ${r}`);
  }
  const depois = await com(db.$queryRawUnsafe('SELECT count(*)::int AS n FROM spike_commit'), 5000);
  const okCommit = recusas === 5 && depois?.[0]?.n === 0;
  console.log(`${okCommit ? 'OK    ' : 'FALHOU'} commit recusado devolve a conexao: recusas=${recusas}/5 depois=${JSON.stringify(depois)}`);
  if (okCommit) await db.$executeRawUnsafe('DROP TABLE spike_commit');
  const fim = await com(db.$disconnect().then(() => 'fechou'), 5000);
  console.log(`${fim === 'fechou' ? 'OK    ' : 'FALHOU'} pool fecha: ${fim}`);

  // Pool ocupado vira P2024, que o Back responde como 503.
  const curto = criarCliente(real, fabricaPg(process.env.DATABASE_URL, 1, 500));
  const segura = curto.$queryRawUnsafe('SELECT 1 AS um FROM pg_sleep(2)').then((r) => r); // sem o then, a consulta não começa
  await new Promise((r) => setTimeout(r, 200));
  const cheio = await curto.$queryRawUnsafe('SELECT 1 AS um').then(() => null, (e) => e);
  await segura;
  const okPool = cheio?.code === 'P2024';
  console.log(`${okPool ? 'OK    ' : 'FALHOU'} pool ocupado: codigo=${cheio?.code} ${okPool ? '' : cheio?.message}`);
  process.exit(ok && okCommit && fim === 'fechou' && okPool ? 0 : 1);
})();
