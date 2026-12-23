// Sondas e memória do isolate (V8, pelo inspector). Não reproduz o limite de
// 128 MB da Cloudflare: só dá a ordem de grandeza.
import http from 'node:http';
const base = 'http://127.0.0.1:8787';
http.createServer((q, r) => { q.resume(); q.on('end', () => { 
  if (q.method === 'HEAD') r.statusCode = 404;
  r.setHeader('ETag', '"x"'); r.setHeader('Content-Type', 'application/xml');
  r.end(q.method === 'GET' ? '<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>k</Key><Size>3</Size></Contents></ListBucketResult>' : undefined); }); }).listen(9100).unref();
let falhas = 0;
async function medir(nome, caminho, vale = (r) => r.ok) {
  const t = performance.now();
  const r = await fetch(base + caminho); const corpo = await r.text();
  const ok = vale(r, corpo); if (!ok) falhas++;
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${nome} status=${r.status} ${Math.round(performance.now() - t)}ms ${corpo.slice(0, ok ? 120 : 1500)}`);
}
async function heap(rotulo) {
  try {
    const alvos = await (await fetch('http://127.0.0.1:9229/json')).json();
    const ws = new WebSocket(alvos[0].webSocketDebuggerUrl, { headers: { Origin: 'http://localhost' } });
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    let id = 0;
    const pedir = (method) => new Promise((ok, no) => {
      const meu = ++id; const t = setTimeout(() => no(new Error(`sem resposta a ${method}`)), 8000);
      ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id === meu) { clearTimeout(t); ok(d.result); } });
      ws.send(JSON.stringify({ id: meu, method }));
    });
    await pedir('Runtime.enable');
    const a = await pedir('Runtime.getHeapUsage');
    const mb = (n) => (n / 1048576).toFixed(1);
    console.log(`HEAP ${rotulo}: usado=${mb(a.usedSize)}MB reservado=${mb(a.totalSize)}MB`);
    ws.close();
  } catch (e) { console.log(`HEAP ${rotulo}: nao medido (${e.message ?? e})`); }
}
if (process.argv[2] === 'carga') {
  await heap('depois dos FITs');
  const estados = {};
  for (const rodada of [1, 2, 3]) {
    const t = performance.now(); let falta = 700;
    await Promise.all(Array.from({ length: 10 }, async () => {
      while (falta-- > 0) {
        const r = await fetch(base + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"email":"ninguem@teste.local","senha":"senha-ficticia"}' });
        await r.arrayBuffer(); estados[r.status] = (estados[r.status] ?? 0) + 1;
      }
    }));
    await heap(`carga ${rodada} (700 pedidos com banco, ${Math.round(performance.now() - t)}ms)`);
  }
  console.log('HEAP estados', JSON.stringify(estados));
  const entrar = () => fetch(base + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@playck-qa.demo', senha: process.env.SEED_ADMIN_SENHA }) });
  const { accessToken } = await (await entrar()).json();
  const hoje = new Date().toISOString().slice(0, 10);
  const telas = ['agenda', `agenda/semana?inicio=${hoje}`, `agenda/${hoje}`, 'students', 'students/exportar', 'classes', 'courts', 'teachers', 'bookings', 'levels'];
  const vistos = {};
  for (const rodada of [1, 2, 3]) {
    const t = performance.now(); let n = 0;
    await Promise.all(Array.from({ length: 10 }, async () => {
      while (n < 600) {
        const i = n++; const tela = i % 60 === 0 ? 'login certo' : telas[i % telas.length];
        const r = i % 60 === 0 ? await entrar() : await fetch(`${base}/api/v1/${tela}`, { headers: { authorization: `Bearer ${accessToken}` } });
        const b = (await r.arrayBuffer()).byteLength; const c = `${tela} ${r.status}`;
        vistos[c] = Math.max(vistos[c] ?? 0, b);
      }
    }));
    await heap(`logado ${rodada} (600 telas de gestor, ${Math.round(performance.now() - t)}ms)`);
  }
  console.log('HEAP telas (maior resposta em bytes)', JSON.stringify(vistos));
  process.exit(0);
}
await medir('primeira requisicao (sobe o Nest)', '/api/v1', (r) => r.status < 500);
await medir('segunda requisicao', '/api/v1', (r) => r.status < 500);
await medir('rota protegida sem token', '/api/v1/courts', (r) => r.status === 401);
await medir('bcrypt custo 12 (hash + compare)', '/__spike/bcrypt', (r, c) => c.includes('"ok":true'));
await medir('web-push cifra e VAPID', '/__spike/push', (r, c) => c.includes('"ok":true'));
await medir('S3 gravar e assinar', '/__spike/s3', (r, c) => c.includes('"ok":true'));
{
  const r = await Promise.all(Array.from({ length: 8 }, () => fetch('http://127.0.0.1:8788/api/v1').then((x) => x.status, String)));
  const ok = r.every((s) => s < 500); if (!ok) falhas++;
  console.log(`${ok ? 'OK    ' : 'FALHOU'} 8 acessos juntos com o back ainda desligado: ${r.join(',')}`);
}
await heap('depois das sondas');
process.exit(falhas ? 1 : 0);
