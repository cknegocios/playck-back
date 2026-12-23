// O pacote do Worker direto no workerd, com teto de memória do V8 de verdade:
// com quanto ele sobrevive a 30 gestores usando as telas?
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as dormir } from 'node:timers/promises';
const cfg = JSON.parse(readFileSync('wrangler.run.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const wasm = readdirSync('out').filter((f) => f.endsWith('.wasm'));
const base = 'http://127.0.0.1:8790';
const hoje = new Date().toISOString().slice(0, 10);
const telas = ['agenda', `agenda/semana?inicio=${hoje}`, `agenda/${hoje}`, 'students', 'students/exportar', 'classes', 'courts', 'teachers', 'bookings', 'levels'];
const mb = (n) => ((n ?? 0) / 1048576).toFixed(1);
let chaves;

function escrever(teto) {
  const q = JSON.stringify;
  const flags = ['--expose-gc', ...(teto ? [`--max-old-space-size=${teto}`] : [])];
  writeFileSync('memoria.capnp', `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  v8Flags = [${flags.map(q)}],
  services = [
    (name = "main", worker = .w),
    (name = "internet", network = (allow = ["public", "private"], tlsOptions = (trustBrowserCas = true))),
  ],
  sockets = [(name = "http", address = "127.0.0.1:8790", http = (), service = "main")],
);
const w :Workerd.Worker = (
  modules = [
    (name = "entrada.js", esModule = embed "out/entrada.js"),
    ${wasm.map((f) => `(name = ${q(f)}, wasm = embed ${q('out/' + f)}),`).join('\n    ')}
  ],
  compatibilityDate = ${q(cfg.compatibility_date)},
  compatibilityFlags = ${q(cfg.compatibility_flags)},
  bindings = [${Object.entries(cfg.vars).map(([n, v]) => `(name = ${q(n)}, text = ${q(v)})`).join(', ')}],
);
`);
}
async function v8() {
  const [alvo] = await (await fetch('http://127.0.0.1:9240/json')).json();
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const r = await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('inspector mudo')), 8000);
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 2) { clearTimeout(t); ok(d.result); } };
    ws.send('{"id":1,"method":"Runtime.enable"}'); ws.send('{"id":2,"method":"Runtime.getHeapUsage"}');
  });
  ws.close(); return r;
}
async function vivo() {
  const g = await (await fetch(base + '/__spike/gc')).json();
  if (!g.ok) throw new Error('gc indisponivel');
  return v8();
}
const linha = (u) => `js=${mb(u.usedSize)} reservado=${mb(u.totalSize)} embutido=${mb(u.embedderHeapUsedSize)} buffers=${mb(u.backingStorageSize)} MB`;

async function rodar(teto, ajudar) {
  escrever(teto);
  const p = spawn('node_modules/.bin/workerd', ['serve', 'memoria.capnp', '--inspector-addr=127.0.0.1:9240'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let saida = ''; let morto = null;
  p.stdout.on('data', (d) => (saida += d)); p.stderr.on('data', (d) => (saida += d));
  const fim = new Promise((ok) => p.on('exit', (c, s) => { morto = s ?? c; ok(); }));
  const nome = `${teto ? `teto ${teto}MB` : 'sem teto'}${ajudar ? '' : ', sem limpeza forcada'}`;
  const vistos = {}; const vivos = []; let erros = 0; let ms = 0;
  try {
    let subiu = false;
    for (let i = 0; i < 40 && !subiu && morto === null; i++) { subiu = await fetch(base + '/api/v1').then((r) => r.status < 500, () => false); if (!subiu) await dormir(500); }
    if (!subiu) throw new Error('nao subiu');
    console.log(`MEM ${nome}: parado, depois da limpeza: ${linha(await vivo())}`);
    const entrar = (g) => fetch(base + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `gestor${g}@teste.local`, senha: process.env.SEED_ADMIN_SENHA }) });
    if (!chaves) { chaves = []; for (let g = 0; g < 30; g++) chaves.push((await (await entrar(g)).json()).accessToken); }
    for (const simultaneos of [10, 30]) {
      const t = performance.now(); let n = 0; let correndo = true;
      const olheiro = (async () => { while (ajudar && correndo && morto === null) { try { vivos.push([simultaneos, (await vivo()).usedSize]); } catch { /* medida perdida */ } await dormir(300); } })();
      await Promise.all(Array.from({ length: simultaneos }, async () => {
        while (n < 1200 && morto === null) {
          const i = n++; const login = i % 60 === 0; const tela = login ? 'login' : telas[i % telas.length];
          try {
            const r = login ? await entrar(i % 30) : await fetch(`${base}/api/v1/${tela}`, { headers: { authorization: `Bearer ${chaves[i % 30]}` } });
            await r.arrayBuffer(); vistos[r.status] = (vistos[r.status] ?? 0) + 1;
          } catch { erros++; }
        }
      }));
      ms += Math.round(performance.now() - t); correndo = false; await olheiro;
      if (!ajudar) { const u = morto === null ? await v8() : {}; console.log(`MEM ${nome}: ${simultaneos} ao mesmo tempo, sem limpar: ${linha(u)}`); continue; }
      const pico = vivos.filter(([s]) => s === simultaneos).map(([, v]) => v);
      console.log(`MEM ${nome}: ${simultaneos} pessoas ao mesmo tempo, vivo no pico=${mb(Math.max(0, ...pico))}MB em ${pico.length} amostras`);
    }
    if (morto === null) console.log(`MEM ${nome}: no fim, depois da limpeza: ${linha(await vivo())} rss=${(+/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${p.pid}/status`, 'utf8'))[1] / 1024).toFixed(0)}MB`);
  } catch (e) { console.log(`MEM ${nome}: erro ${e.message}`); }
  console.log(`MEM ${nome}: ${morto === null ? 'SOBREVIVEU' : `MORREU (${morto})`} respostas=${JSON.stringify(vistos)} erros=${erros} em ${ms}ms`);
  if (morto !== null || !Object.keys(vistos).length) console.log(saida.slice(-1500));
  if (morto === null) p.kill('SIGKILL');
  await fim;
}
// 8 e 16 são o controle: têm de morrer, senão o teto não está valendo.
for (const [teto, ajudar] of [[0, true], [0, false], [64, false], [48, false], [32, false], [16, false], [8, false]]) { await rodar(teto, ajudar); await dormir(500); }
