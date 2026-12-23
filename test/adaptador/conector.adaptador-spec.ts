/**
 * SPEC-091/D2 — o conector do Worker contra um Postgres de verdade. Roda só com
 * o cliente gerado sem motor nativo (`PRISMA_CLIENT_ENGINE_TYPE=client`), que é
 * onde o defeito do `COMMIT` existe.
 */
import { PrismaClient } from '@prisma/client';
import { clienteTraduzido } from '../../src/prisma/adaptador/cliente-traduzido';
import {
  fabricaDaRequisicao,
  fabricaPg,
} from '../../src/prisma/adaptador/conector-pg';
import { executarNaRequisicao } from '../../src/prisma/adaptador/contexto-da-requisicao';
import { exigirBancoLocal } from '../banco/exigir-banco-local';

exigirBancoLocal();
jest.setTimeout(30_000);

const url = process.env.DATABASE_URL as string;
const novo = (maximo: number, esperaMs?: number) =>
  clienteTraduzido(
    new PrismaClient({ adapter: fabricaPg(url, { maximo, esperaMs }) }),
  );

describe('SPEC-091 — o conector do Worker', () => {
  const db = novo(3);
  beforeAll(async () => {
    await db.$executeRawUnsafe('DROP TABLE IF EXISTS spec091');
    await db.$executeRawUnsafe(
      'CREATE TABLE spec091 (n int, CONSTRAINT spec091_u UNIQUE (n) DEFERRABLE INITIALLY DEFERRED)',
    );
  });
  afterAll(async () => {
    await db.$executeRawUnsafe('DROP TABLE spec091');
    await db.$disconnect();
  });
  const linhas = async () => {
    const [{ n }] = await db.$queryRawUnsafe<{ n: number }[]>(
      'SELECT count(*)::int AS n FROM spec091',
    );
    return n;
  };

  it('COMMIT recusado devolve a conexão: mais recusas que o tamanho do pool, e o pool ainda serve', async () => {
    for (let i = 0; i < 5; i++) {
      await expect(
        db.$transaction(async (tx) => {
          await tx.$executeRawUnsafe('INSERT INTO spec091 VALUES (1), (1)');
        }),
      ).rejects.toThrow('23505');
    }
    expect(await linhas()).toBe(0);
  });

  it('transação além do prazo é cancelada e não grava', async () => {
    await expect(
      db.$transaction(
        async (tx) => {
          await tx.$executeRawUnsafe('INSERT INTO spec091 VALUES (2)');
          for (let i = 0; i < 6; i++) {
            await tx.$queryRawUnsafe('SELECT 1 AS um FROM pg_sleep(0.2)');
          }
        },
        { timeout: 600 },
      ),
    ).rejects.toMatchObject({ code: 'P2028' });
    expect(await linhas()).toBe(0);
  });

  it('pool ocupado vira P2024', async () => {
    const curto = novo(1, 300);
    const segura = curto
      .$queryRawUnsafe('SELECT 1 AS um FROM pg_sleep(1.5)')
      .then((r) => r);
    await new Promise((r) => setTimeout(r, 200));
    await expect(curto.$queryRawUnsafe('SELECT 1 AS um')).rejects.toMatchObject(
      { code: 'P2024' },
    );
    await segura;
    await curto.$disconnect();
  });

  it('um cliente só, 20 requisições ao mesmo tempo: cada transação na sua conexão, e nenhuma sobra aberta', async () => {
    const unico = clienteTraduzido(
      new PrismaClient({ adapter: fabricaDaRequisicao() }),
    );
    await expect(unico.$queryRawUnsafe('SELECT 1 AS um')).rejects.toThrow(
      'fora de uma requisição',
    );
    const marca = `${url}${url.includes('?') ? '&' : '?'}application_name=spec091_unico`;
    const execucoes = Array.from({ length: 20 }, () =>
      executarNaRequisicao(fabricaPg(marca, { maximo: 2 }), () =>
        unico.$transaction(async (tx) => {
          const pid = () =>
            tx.$queryRawUnsafe<{ pid: number }[]>(
              'SELECT pg_backend_pid() AS pid FROM pg_sleep(0.05)',
            );
          const [[a], [b]] = [await pid(), await pid()];
          expect(b.pid).toBe(a.pid);
          return a.pid;
        }),
      ),
    );
    const pids = await Promise.all(execucoes.map((e) => e.resposta));
    expect(new Set(pids).size).toBe(20);
    await Promise.all(execucoes.map((e) => e.fim));
    await new Promise((r) => setTimeout(r, 200));
    const [{ n }] = await db.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM pg_stat_activity WHERE application_name = 'spec091_unico'`,
    );
    expect(n).toBe(0);
  });
});
