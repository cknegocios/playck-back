import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { generateVAPIDKeys } from 'web-push';
import {
  AdaptadorWebPush,
  DURACAO_MAXIMA_DO_ENVIO_MS,
} from './adaptador-web-push';

/**
 * SPEC-091 — o envio por `fetch`, contra um servidor HTTP de verdade. A tabela
 * de respostas tem spec própria; aqui se julga o transporte.
 */
describe('AdaptadorWebPush — o transporte', () => {
  let servidor: Server;
  let base: string;
  let recebidos: { req: IncomingMessage; corpo: Buffer }[] = [];
  const vapid = generateVAPIDKeys();
  const aparelho = generateVAPIDKeys();
  const adaptador = new AdaptadorWebPush({
    publicKey: vapid.publicKey,
    privateKey: vapid.privateKey,
    subject: 'mailto:teste@exemplo.com',
    impressaoDaPrivada: 'x'.repeat(64),
  });

  beforeAll(async () => {
    servidor = createServer((req, res) => {
      const partes: Buffer[] = [];
      req.on('data', (p: Buffer) => partes.push(p));
      req.on('end', () => {
        recebidos.push({ req, corpo: Buffer.concat(partes) });
        if (req.url === '/mudo') return;
        if (req.url === '/goteja') {
          // Nunca fica parado: um limite de inatividade não o pegaria.
          res.writeHead(500);
          const gota = setInterval(() => res.write('x'), 200);
          res.on('close', () => clearInterval(gota));
          return;
        }
        if (req.url === '/desvio') {
          res.writeHead(307, { location: '/ok' }).end();
          return;
        }
        if (req.url === '/cheio') {
          res.writeHead(429, { 'retry-after': '90' }).end('devagar');
          return;
        }
        if (req.url === '/morto') {
          res.writeHead(404).end('push subscription has unsubscribed');
          return;
        }
        res.writeHead(201).end();
      });
    });
    await new Promise<void>((pronto) =>
      servidor.listen(0, '127.0.0.1', () => pronto()),
    );
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });
  beforeEach(() => {
    recebidos = [];
  });
  afterAll(async () => {
    servidor.closeAllConnections();
    await new Promise((pronto) => servidor.close(pronto));
  });

  const enviar = (caminho: string) =>
    adaptador.enviar(
      {
        endpoint: `${base}${caminho}`,
        p256dh: aparelho.publicKey,
        auth: Buffer.alloc(16, 7).toString('base64url'),
      },
      { titulo: 't', corpo: 'segredo', destinoUrl: null, ttl: 60 },
    );

  it('manda o corpo cifrado, com TTL e assinatura VAPID', async () => {
    expect(await enviar('/ok')).toEqual({ tipo: 'aceito' });
    const [{ req, corpo }] = recebidos;
    expect(req.method).toBe('POST');
    expect(req.headers).toMatchObject({
      ttl: '60',
      'content-encoding': 'aes128gcm',
      'content-length': String(corpo.length),
    });
    expect(req.headers.authorization).toMatch(/^vapid t=.+, k=.+/);
    expect(corpo.length).toBeGreaterThan(0);
    expect(corpo.includes('segredo')).toBe(false);
  });

  it('status, corpo e Retry-After chegam à tabela de respostas', async () => {
    expect(await enviar('/cheio')).toMatchObject({
      tipo: 'temporario',
      status: 429,
      esperaSugeridaSegundos: 90,
    });
    expect(await enviar('/morto')).toEqual({
      tipo: 'assinatura_morta',
      status: 404,
    });
  });

  it('não segue redirecionamento', async () => {
    expect(await enviar('/desvio')).toMatchObject({
      tipo: 'temporario',
      status: 307,
    });
    expect(recebidos.map((r) => r.req.url)).toEqual(['/desvio']);
  });

  it.each(['/mudo', '/goteja'])(
    '%s: a duração total é limitada',
    async (caminho) => {
      const inicio = Date.now();
      expect(await enviar(caminho)).toMatchObject({ tipo: 'temporario' });
      expect(Date.now() - inicio).toBeLessThan(
        DURACAO_MAXIMA_DO_ENVIO_MS + 2_000,
      );
    },
    15_000,
  );
});
