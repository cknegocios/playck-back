// SPIKE (ADR-034): o Back real, compilado por `nest build`, dentro do workerd.
import { handleAsNodeRequest } from 'cloudflare:node';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import webpush from 'web-push';
import { S3Client, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import shim from './prisma-shim.cjs';
import { criarAppDeProducao } from '../dist/common/validation/configurar-app.js';

const PORTA = 8080;
const contexto = globalThis.__spikeContexto;
let pronto;

async function iniciar() {
  const app = await criarAppDeProducao();
  await app.listen(PORTA);
}

async function sondas(caminho, env) {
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
    const s3 = new S3Client({
      region: 'sa-east-1', endpoint: env.S3_FALSO, forcePathStyle: true,
      credentials: { accessKeyId: 'ficticio', secretAccessKey: 'ficticio' },
      requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
    });
    const alvo = { Bucket: 'privado', Key: 'empresas/x/foto.webp' };
    const put = await s3.send(new PutObjectCommand({ ...alvo, Body: Buffer.from('abc'), ContentLength: 3 }));
    const url = await getSignedUrl(s3, new GetObjectCommand(alvo), { expiresIn: 60 });
    const lista = await s3.send(new ListObjectsV2Command({ Bucket: 'privado' }));
    const ausente = await s3.send(new HeadObjectCommand({ Bucket: 'privado', Key: 'nao-existe' })).then(() => 200, (e) => e.$metadata?.httpStatusCode ?? String(e));
    if (lista.Contents?.[0]?.Size !== 3 || ausente !== 404) return { ok: false, lista: lista.Contents, ausente };
    return { ok: put.$metadata.httpStatusCode === 200 && url.includes('X-Amz-Signature='), put: put.$metadata.httpStatusCode };
  }
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname.startsWith('/__spike/')) return Response.json(await sondas(pathname, env));
    } catch (e) {
      return Response.json({ ok: false, erro: String(e?.stack ?? e) }, { status: 500 });
    }
    const prisma = new shim.__PrismaReal({
      adapter: new PrismaPg({ connectionString: env.DATABASE_URL, max: 5 }, { schema: 'public' }),
    });
    return contexto.run({ prisma }, async () => {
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
        ctx.waitUntil(prisma.$disconnect());
      }
    });
  },
};
