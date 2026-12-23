// SPIKE (ADR-034): o Back real, compilado por `nest build`, dentro do workerd.
import { handleAsNodeRequest } from 'cloudflare:node';
import { fabricaPg } from './cliente-com-adaptador.cjs';
import bcrypt from 'bcryptjs';
import webpush from 'web-push';
import { AwsClient } from 'aws4fetch';
import './prisma-shim.cjs';
import { criarAppDeProducao } from '../dist/common/validation/configurar-app.js';

const PORTA = 8080;
const contexto = globalThis.__spikeContexto;
let pronto;

async function iniciar() {
  const app = await criarAppDeProducao();
  await app.listen(PORTA);
}

// CAMINHOS (JSON em segredo) liga o Worker ao banco sem o Hyperdrive.
function urlDoBanco(env, via = env.VIA) {
  if (via && env[via]?.connectionString) return env[via].connectionString; // outro Hyperdrive
  if (via && via !== 'hyperdrive') return JSON.parse(env.CAMINHOS)[via];
  return env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;
}

async function sondas(caminho, env, via) {
  if (caminho === '/__spike/onde') {
    const rastro = await (await fetch('https://www.cloudflare.com/cdn-cgi/trace')).text();
    const t0 = Date.now();
    const banco = await fabricaPg(urlDoBanco(env, via), 1).connect();
    const idas = [];
    try {
      for (let i = 0; i < 12; i++) {
        const t = Date.now();
        await banco.queryRaw({ sql: 'SELECT 1 AS um', args: [], argTypes: [] });
        idas.push(Date.now() - t);
      }
    } finally { await banco.dispose(); }
    return { ok: true, via, cidade: /colo=(\w+)/.exec(rastro)?.[1], pais: /loc=(\w+)/.exec(rastro)?.[1], conectar: idas[0], idas: idas.slice(1), total: Date.now() - t0 };
  }
  if (caminho === '/__spike/gc') {
    if (typeof globalThis.gc !== 'function') return { ok: false };
    for (let i = 0; i < 3; i++) globalThis.gc();
    return { ok: true };
  }
  if (caminho === '/__spike/bcrypt') {
    const hash = await bcrypt.hash('senha-ficticia', 12);
    return { ok: await bcrypt.compare('senha-ficticia', hash), prefixo: hash.slice(0, 7) };
  }
  if (caminho === '/__spike/push') {
    const vapid = webpush.generateVAPIDKeys();
    const aparelho = webpush.generateVAPIDKeys();
    const d = webpush.generateRequestDetails(
      { endpoint: 'https://push.example/abc', keys: { p256dh: aparelho.publicKey, auth: 'AAAAAAAAAAAAAAAAAAAAAA' } },
      'aviso ficticio',
      { vapidDetails: { subject: 'mailto:a@example.com', ...vapid } },
    );
    return { ok: d.body.length > 0 && !!d.headers.Authorization, bytes: d.body.length };
  }
  if (caminho === '/__spike/s3') {
    const s3 = new AwsClient({ accessKeyId: 'ficticio', secretAccessKey: 'ficticio', service: 's3', region: 'sa-east-1' });
    const alvo = `${env.S3_FALSO}/privado/empresas/x/foto.webp`;
    const put = await s3.fetch(alvo, { method: 'PUT', body: Buffer.from('abc') });
    const head = await s3.fetch(alvo, { method: 'HEAD' });
    const url = await s3.sign(`${alvo}?X-Amz-Expires=60`, { method: 'GET', aws: { signQuery: true } });
    return { ok: put.status === 200 && head.status === 404 && url.url.includes('X-Amz-Signature='), put: put.status, head: head.status };
  }
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const { pathname, searchParams } = new URL(request.url);
    // Publicado, o teste só atende quem tem a chave desta rodada.
    if (env.CHAVE_DO_TESTE && request.headers.get('x-chave-do-teste') !== env.CHAVE_DO_TESTE) return new Response(null, { status: 404 });
    try {
      if (pathname.startsWith('/__spike/')) return Response.json(await sondas(pathname, env, searchParams.get('via') ?? undefined));
    } catch (e) {
      return Response.json({ ok: false, erro: String(e?.stack ?? e) }, { status: 500 });
    }
    const pedido = { fabrica: fabricaPg(urlDoBanco(env), 5) };
    // O limite por IP fica para o desenho final; aqui cada pedido é um visitante.
    const cabecalhos = new Headers(request.headers);
    cabecalhos.set('do-connecting-ip', Array.from(crypto.getRandomValues(new Uint8Array(3))).reduce((a, n) => `${a}.${n}`, '10'));
    request = new Request(request, { headers: cabecalhos });
    const resposta = contexto.run(pedido, async () => {
      try {
        if (!pronto) {
          pronto = iniciar();
          pronto.catch(() => (pronto = undefined));
          ctx.waitUntil(pronto); // quem chegou primeiro pode desistir no meio
        }
        await pronto;
        const r = await handleAsNodeRequest(PORTA, request);
        const corpo = [101, 204, 304].includes(r.status) ? null : await r.arrayBuffer();
        return new Response(corpo, r);
      } catch (e) {
        console.error('SPIKE_ERRO', e?.stack ?? e);
        return Response.json({ spikeErro: String(e?.stack ?? e) }, { status: 599 });
      } finally {
        if (pedido.adaptador) ctx.waitUntil(pedido.adaptador.then((a) => a.dispose()));
      }
    });
    ctx.waitUntil(resposta); // quem fecha o app no meio não cancela o que já começou
    return resposta;
  },
};
