// Sondas e memória do isolate (V8, pelo inspector). Não reproduz o limite de
// 128 MB da Cloudflare: só dá a ordem de grandeza.
import http from 'node:http';
const base = 'http://127.0.0.1:8787';
http.createServer((q, r) => { q.resume(); q.on('end', () => { r.setHeader('ETag', '"x"'); r.end(); }); }).listen(9100).unref();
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
    const ws = new WebSocket(alvos[0].webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    const pedir = (id, method) => new Promise((ok) => {
      const f = (m) => { const d = JSON.parse(m.data); if (d.id === id) { ws.removeEventListener('message', f); ok(d.result); } };
      ws.addEventListener('message', f); ws.send(JSON.stringify({ id, method }));
    });
    const prazo = new Promise((_, no) => setTimeout(() => no(new Error('prazo do inspector')), 10000).unref());
    await Promise.race([prazo, (async () => {
      const a = await pedir(1, 'Runtime.getHeapUsage');
      await pedir(2, 'HeapProfiler.collectGarbage');
      const b = await pedir(3, 'Runtime.getHeapUsage');
      const mb = (n) => (n / 1048576).toFixed(1);
      console.log(`HEAP ${rotulo}: usado=${mb(a.usedSize)}MB apos_gc=${mb(b.usedSize)}MB reservado=${mb(b.totalSize)}MB`);
    })()]);
    ws.close();
  } catch (e) { console.log(`HEAP ${rotulo}: nao medido (${e.message ?? e})`); }
}
if (process.argv[2] === 'heap') { await heap(process.argv[3]); process.exit(0); }
await medir('primeira requisicao (sobe o Nest)', '/api/v1', (r) => r.status < 500);
await medir('segunda requisicao', '/api/v1', (r) => r.status < 500);
await medir('rota protegida sem token', '/api/v1/courts', (r) => r.status === 401);
await medir('bcrypt custo 12 (hash + compare)', '/__spike/bcrypt', (r, c) => c.includes('"ok":true'));
await medir('web-push cifra e VAPID', '/__spike/push', (r, c) => c.includes('"ok":true'));
await medir('S3 gravar e assinar', '/__spike/s3', (r, c) => c.includes('"ok":true'));
await heap('depois das sondas');
process.exit(falhas ? 1 : 0);
