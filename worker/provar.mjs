// SPEC-091 — o que só o Worker inteiro prova. Roda no CI, contra dois `workerd`
// (duas máquinas) e um Postgres descartável.
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { createRequire } from 'node:module';
const { PrismaClient } = createRequire(import.meta.url)(
  '../node_modules/@prisma/client',
);

const [A, B] = ['http://127.0.0.1:8787', 'http://127.0.0.1:8788'];
const SEGREDO = process.env.SEGREDO_DAS_TAREFAS;
const db = new PrismaClient();
let falhas = 0;
const conferir = (nome, ok, detalhe = '') => {
  if (!ok) falhas++;
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${nome} ${detalhe}`);
};
const status = async (url, opcoes) => {
  const r = await fetch(url, opcoes);
  return { status: r.status, corpo: await r.text() };
};
const postar = (base, rota, corpo, headers = {}) =>
  status(`${base}/api/v1${rota}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(corpo),
  });

const vivo = await status(`${A}/api/v1`);
conferir('a API responde', vivo.status === 200, `status=${vivo.status}`);
const docs = await status(`${A}/api/docs`);
conferir('a documentação não é servida', docs.status === 404);

// --- Tarefas ---------------------------------------------------------------
const inexistente = await status(`${A}/__interno/tarefas/nada`, {
  method: 'POST',
});
const semSegredo = await status(`${A}/__interno/tarefas/envio-de-push`, {
  method: 'POST',
  headers: { 'x-tarefas-secret': 'x'.repeat(64) },
});
conferir(
  'tarefa com segredo errado é igual a endereço que não existe',
  semSegredo.status === 404 &&
    semSegredo.corpo.replace('envio-de-push', 'nada') === inexistente.corpo,
  `${semSegredo.status} ${semSegredo.corpo.slice(0, 90)}`,
);
// O 204 da presença prova só a rota, o segredo e a conferência da credencial: o
// banco do CI usa superusuário, e com ele a tarefa se recusa a fechar chamadas.
// O fechamento em si é provado pela suíte de banco com o mesmo conector.
await Promise.all(
  [
    'envio-de-push',
    'fila-de-espera',
    'pre-reserva',
    'exclusao-de-arquivos',
    'presenca-automatica',
    'purga-de-avisos',
  ].map(async (nome) => {
    const r = await status(`${A}/__interno/tarefas/${nome}`, {
      method: 'POST',
      headers: { 'x-tarefas-secret': SEGREDO },
    });
    conferir(`tarefa ${nome}`, r.status === 204, `status=${r.status}`);
  }),
);

// --- Limite de login ---------------------------------------------------------
const tentar = (i, ip) =>
  postar(
    i % 2 ? A : B,
    '/auth/login',
    { email: 'ninguem@teste.local', senha: 'senha-ficticia' },
    // O cliente inventa um IP por tentativa no cabeçalho da DigitalOcean.
    {
      'cf-connecting-ip': ip,
      'do-connecting-ip': `9.9.9.${i}`,
      'x-forwarded-for': `8.8.8.${i}`,
    },
  );
const estados = (
  await Promise.all(
    Array.from({ length: 16 }, (_, i) => tentar(i, '203.0.113.7')),
  )
).map((r) => r.status);
const quantos = (s) => estados.filter((e) => e === s).length;
conferir(
  '16 logins de um IP em 2 máquinas, com IP forjado: 10 passam e 6 são barrados',
  quantos(401) === 10 && quantos(429) === 6,
  JSON.stringify(estados),
);
const outro = await tentar(1, '203.0.113.8');
conferir(
  'outro visitante não é afetado',
  outro.status === 401,
  `status=${outro.status}`,
);

// --- Código no caminho ---------------------------------------------------------
// Passa pelo endereço neutro, e o limite continua sendo de quem pediu.
const convite = (ip) =>
  status(`${A}/api/v1/public/invites/codigo-que-nao-existe`, {
    headers: { 'cf-connecting-ip': ip },
  });
const convites = [];
for (let i = 0; i < 11; i++) convites.push(await convite('203.0.113.20'));
const vizinho = await convite('203.0.113.21');
conferir(
  'convite inexistente responde 404, o 11º do mesmo IP é barrado e o vizinho não',
  convites.slice(0, 10).every((r) => r.status === 404) &&
    convites[10].status === 429 &&
    vizinho.status === 404,
  JSON.stringify([...convites, vizinho].map((r) => r.status)),
);
conferir(
  'a resposta do convite não mostra o endereço neutro',
  !convites[0].corpo.includes('interno'),
  convites[0].corpo.slice(0, 120),
);
// Fora do padrão, mas existe: o `fetch` do Node não deixa, o `http` deixa.
const comCorpo = await new Promise((ok, erro) => {
  const p = request(
    `${A}/api/v1/public/invites/codigo-que-nao-existe`,
    { headers: { 'cf-connecting-ip': '203.0.113.22', 'content-length': 1 } },
    (r) => ok(r.resume().statusCode),
  );
  p.on('error', erro).end('x');
});
conferir(
  'convite pedido com corpo responde igual',
  comCorpo === 404,
  `status=${comCorpo}`,
);
const intruso = await status(`${A}/__interno/oculto`, {
  headers: {
    'x-tarefas-secret': 'x'.repeat(64),
    'x-endereco-token': `${A}/api/v1`,
  },
});
conferir(
  'o endereço neutro não abre sem o segredo',
  intruso.status === 404,
  `status=${intruso.status}`,
);

// --- Trabalho depois da resposta --------------------------------------------
const email = process.env.EMAIL_DA_PROVA;
const antes = await db.pedidoDeRedefinicao.count({ where: { email } });
const pedido = await postar(
  A,
  '/auth/esqueci-senha',
  { email },
  { 'cf-connecting-ip': '203.0.113.9' },
);
let depois = antes;
for (let i = 0; i < 20 && depois === antes; i++) {
  await new Promise((r) => setTimeout(r, 250));
  depois = await db.pedidoDeRedefinicao.count({ where: { email } });
}
conferir(
  '"esqueci minha senha" termina depois de responder',
  pedido.status === 202 && depois === antes + 1,
  `status=${pedido.status} pedidos=${antes}->${depois}`,
);

// --- Cron, de ponta a ponta ----------------------------------------------------
const cron = await status(`${A}/cdn-cgi/handler/scheduled?cron=*+*+*+*+*`);
conferir(
  'o cron chama as tarefas pelo próprio Worker',
  cron.status === 200 && !/exception/i.test(cron.corpo),
  `${cron.status} ${cron.corpo.slice(0, 120)}`,
);

// --- Arquivos ------------------------------------------------------------------
const entrou = JSON.parse(
  (
    await postar(
      A,
      '/auth/login',
      {
        email: 'admin@playck-qa.demo',
        senha: process.env.SEED_ADMIN_SENHA,
      },
      { 'cf-connecting-ip': '203.0.113.10' },
    )
  ).corpo,
);
const autorizacao = { authorization: `Bearer ${entrou.accessToken}` };
const eu = JSON.parse(
  (await status(`${A}/api/v1/me/company`, { headers: autorizacao })).corpo,
);
const imagem = readFileSync('../test/fixtures/webp/valido-vp8-lossy.webp');
const comArquivo = (bytes) => {
  const corpo = new FormData();
  corpo.append('arquivo', new Blob([bytes], { type: 'image/webp' }), 'a.webp');
  return corpo;
};
const enviar = (rota, bytes) =>
  status(`${A}/api/v1${rota}`, {
    method: 'PUT',
    headers: autorizacao,
    body: comArquivo(bytes),
  });
const logo = await enviar(`/companies/${eu.id}/logo`, imagem);
const urlDaLogo = logo.status === 200 ? JSON.parse(logo.corpo).logoUrl : '';
const aberta = urlDaLogo ? await fetch(urlDaLogo) : undefined;
conferir(
  'a logo enviada pelo Worker abre sem credencial, igual ao que subiu',
  aberta?.status === 200 &&
    Buffer.from(await aberta.arrayBuffer()).equals(imagem),
  `envio=${logo.status} leitura=${aberta?.status}`,
);
const foto = await enviar('/me/foto', imagem);
const urlDaFoto = foto.status === 200 ? JSON.parse(foto.corpo).url : '';
const semAssinatura = urlDaFoto && urlDaFoto.split('?')[0];
const [comAss, semAss] = urlDaFoto
  ? await Promise.all([fetch(urlDaFoto), fetch(semAssinatura)])
  : [];
conferir(
  'a foto de pessoa só abre com a assinatura',
  comAss?.status === 200 && semAss.status >= 400,
  `envio=${foto.status} com=${comAss?.status} sem=${semAss?.status}`,
);
const grande = await enviar('/me/foto', Buffer.alloc(3 * 1024 * 1024)).catch(
  (e) => ({ status: e.cause?.code ?? e.name, corpo: '' }),
);
conferir(
  'arquivo acima de 2 MB é recusado com o motivo, sem derrubar a conexão',
  grande.status === 413 && grande.corpo.includes('CORPO_GRANDE_DEMAIS'),
  `status=${grande.status}`,
);

// --- Configuração de produção incompleta --------------------------------------
const recusas = [];
for (let i = 0; i < 2; i++) {
  const r = await status('http://127.0.0.1:8789/api/v1', {
    signal: AbortSignal.timeout(30_000),
  }).catch((e) => ({ status: e.name }));
  recusas.push(r.status);
}
conferir(
  'produção sem e-mail configurado recusa subir, e responde em vez de travar',
  recusas.every((s) => s === 500),
  JSON.stringify(recusas),
);

await db.$disconnect();
process.exit(falhas ? 1 : 0);
