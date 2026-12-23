// Par descartável, gerado a cada run e só no runner: nada fica no repositório.
const fs = require('node:fs');
const path = require('node:path');
const webpush = require('../node_modules/web-push');
const guardado = path.join(__dirname, '.vapid.json');
if (process.argv[2] === 'teste') {
  const par = JSON.parse(fs.readFileSync(guardado, 'utf8'));
  const alvo = path.join(__dirname, '../test/fit/fit-047-posse-do-aparelho.fit-spec.ts');
  const antes = fs.readFileSync(alvo, 'utf8');
  const depois = antes.replace(/const PAR = [^;]+;/, `const PAR = ${JSON.stringify(par)};`);
  if (antes === depois) throw new Error('PAR nao encontrado no fit-047');
  fs.writeFileSync(alvo, depois);
} else {
  const par = webpush.generateVAPIDKeys();
  fs.writeFileSync(guardado, JSON.stringify(par));
  fs.writeFileSync(
    path.join(__dirname, '.dev.vars'),
    `PUSH_VAPID_PUBLIC_KEY=${par.publicKey}\nPUSH_VAPID_PRIVATE_KEY=${par.privateKey}\nPUSH_VAPID_SUBJECT=mailto:a@example.com\n`,
  );
}
