// Só para o CI: configuração do pacote já pronto, com valores fictícios.
import { randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { generateVAPIDKeys } = createRequire(import.meta.url)(
  '../node_modules/web-push',
);
const base = JSON.parse(
  readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''),
);
delete base.alias;
const pronta = {
  ...base,
  main: 'out/entrada.js',
  no_bundle: true,
  find_additional_modules: true,
};
// Como vai ao ar, mas sem as variáveis de e-mail: a subida tem de ser recusada.
writeFileSync('wrangler.producao.json', JSON.stringify(pronta));
writeFileSync(
  'wrangler.teste.json',
  JSON.stringify({ ...pronta, vars: { ...base.vars, NODE_ENV: 'test' } }),
);
const vapid = generateVAPIDKeys();
const valores = {
  PUSH_VAPID_PUBLIC_KEY: vapid.publicKey,
  PUSH_VAPID_PRIVATE_KEY: vapid.privateKey,
  PUSH_VAPID_SUBJECT: 'mailto:fit@playck.test',
  SEGREDO_DAS_TAREFAS: randomBytes(32).toString('hex'),
  JWT_ACCESS_SECRET: 'fit-access-secret',
  JWT_REFRESH_SECRET: 'fit-refresh-secret',
  SPACES_REGION: 'nyc3',
  SPACES_ENDPOINT: 'https://nyc3.digitaloceanspaces.com',
  SPACES_BUCKET: 'playck-ci',
  SPACES_CDN_URL: 'https://playck-ci.nyc3.cdn.digitaloceanspaces.com',
  SPACES_KEY: 'ci-spaces-key',
  SPACES_SECRET: 'ci-spaces-secret',
};
const linhas = Object.entries(valores).map(([n, v]) => `${n}=${v}\n`);
writeFileSync('.dev.vars', linhas.join(''));
// Os passos seguintes usam os mesmos valores.
appendFileSync(process.env.GITHUB_ENV, linhas.join(''));
