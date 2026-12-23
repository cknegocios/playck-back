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
import { registrarConector } from '../../src/prisma/adaptador/conector-registrado';
import { PrismaService } from '../../src/prisma/prisma.service';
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

  /**
   * O prazo vence com a primeira escrita presa numa trava. A segunda, da mesma
   * operação, sairia depois do `ROLLBACK` e gravaria sozinha.
   */
  it('escrita aninhada além do prazo não grava os passos seguintes', async () => {
    const marca = `spec091-${Date.now()}`;
    const { id } = await db.empresa.create({
      data: { nome: marca, slug: marca },
    });
    try {
      let travou = () => {};
      const travada = new Promise<void>((pronto) => (travou = pronto));
      const segura = db.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE empresas SET nome = nome WHERE id = ${id}::uuid`;
        travou();
        await new Promise((r) => setTimeout(r, 1_500));
      });
      await travada;
      await expect(
        db.$transaction(
          (tx) =>
            tx.empresa.update({
              where: { id },
              data: {
                nome: `${marca}-novo`,
                niveis: { create: { nome: 'fora da transação', ordem: 1 } },
              },
            }),
          { timeout: 500 },
        ),
      ).rejects.toMatchObject({ code: 'P2028' });
      await segura;
      await new Promise((r) => setTimeout(r, 500));
      expect(await db.nivel.count({ where: { companyId: id } })).toBe(0);
      const { nome } = await db.empresa.findUniqueOrThrow({ where: { id } });
      expect(nome).toBe(marca);
    } finally {
      await db.nivel.deleteMany({ where: { companyId: id } });
      await db.empresa.delete({ where: { id } });
    }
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

  /** Quantas requisições abriram conexão, de 20 com o mesmo `findUnique`. */
  const conexoesDe20 = async (cliente: PrismaClient) => {
    let abertas = 0;
    const execucoes = Array.from({ length: 20 }, () => {
      const real = fabricaPg(url, { maximo: 1 });
      const contada = {
        ...real,
        connect: () => {
          abertas++;
          return real.connect();
        },
      };
      return executarNaRequisicao(contada, () =>
        cliente.empresa.findUnique({
          where: { id: '00000000-0000-4000-8000-000000000091' },
        }),
      );
    });
    await Promise.all(execucoes.map((e) => e.resposta));
    await Promise.all(execucoes.map((e) => e.fim));
    return abertas;
  };

  it('`findUnique` iguais de requisições diferentes não se juntam na conexão de uma', async () => {
    // O controle: sem a correção, o Prisma junta.
    const semCorrecao = new PrismaClient({ adapter: fabricaDaRequisicao() });
    expect(await conexoesDe20(semCorrecao)).toBeLessThan(20);

    const corrigido = clienteTraduzido(
      new PrismaClient({ adapter: fabricaDaRequisicao() }),
    );
    expect(await conexoesDe20(corrigido)).toBe(20);
  });

  it('o `PrismaService` com o conector registrado: subida, modelo, transação e erro traduzido', async () => {
    registrarConector(fabricaDaRequisicao());
    try {
      const servico = new PrismaService();
      expect(servico).toBeInstanceOf(PrismaService);
      servico.onModuleInit();
      const marca = `spec091-servico-${Date.now()}`;
      const { resposta, fim } = executarNaRequisicao(
        fabricaPg(url, { maximo: 2 }),
        async () => {
          const dados = { nome: marca, slug: marca };
          const { id } = await servico.$transaction((tx) =>
            tx.empresa.create({ data: dados }),
          );
          const repetida = await servico.empresa
            .create({ data: dados })
            .catch((erro: unknown) => erro);
          await servico.empresa.delete({ where: { id } });
          return repetida;
        },
      );
      expect(await resposta).toMatchObject({
        code: 'P2002',
        meta: { target: ['nome'] },
      });
      await fim;
      await servico.onModuleDestroy();
    } finally {
      registrarConector(undefined);
    }
  });
});
