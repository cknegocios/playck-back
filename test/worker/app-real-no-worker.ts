import { createServer, request as pedir, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

/**
 * SPEC-091 — toma o lugar de `test/fit/app-real.ts` no job `worker`: os FITs
 * falam com dois `workerd` já no ar, como se fossem duas máquinas.
 *
 * No meio há um repasse que dá um IP novo a cada pedido, no papel da borda da
 * Cloudflare: os FITs fazem dezenas de logins, e o limite é de 10 por IP. O
 * limite em si é provado em `worker/provar.mjs`.
 */
const MAQUINAS = [8787, 8788];
let proxima = 0;
let visitante = 0;

export function garantirAmbienteDeFit(): void {}

export async function subirAppReal(): Promise<INestApplication<App>> {
  const porta = MAQUINAS[proxima++ % MAQUINAS.length];
  const repasse: Server = createServer((entrada, saida) => {
    const n = ++visitante;
    const ip = `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
    const ida = pedir(
      {
        host: '127.0.0.1',
        port: porta,
        method: entrada.method,
        path: entrada.url,
        headers: { ...entrada.headers, 'cf-connecting-ip': ip },
      },
      (volta) => {
        saida.writeHead(volta.statusCode ?? 502, volta.headers);
        volta.pipe(saida);
      },
    );
    ida.on('error', () => saida.destroy());
    entrada.pipe(ida);
  });
  await new Promise<void>((pronto) =>
    repasse.listen(0, '127.0.0.1', () => pronto()),
  );
  const url = `http://127.0.0.1:${(repasse.address() as AddressInfo).port}`;
  return {
    getHttpServer: () => url,
    close: () =>
      new Promise<void>((pronto) => {
        repasse.close(() => pronto());
        repasse.closeAllConnections();
      }),
  } as unknown as INestApplication<App>;
}
