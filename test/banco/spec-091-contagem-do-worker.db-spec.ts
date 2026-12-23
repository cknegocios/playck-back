import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  ContagemDoWorker,
  MAXIMO_DE_CHAVES,
} from '../../src/common/throttle/contagem-do-worker';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { exigirBancoLocal } from './exigir-banco-local';

exigirBancoLocal();
jest.setTimeout(30_000);

/** SPEC-091/D8 — as mesmas regras no banco e na memória. */
describe('SPEC-091 — a contagem dos limites no Worker', () => {
  const prisma = new PrismaClient();
  // Cada instância é uma máquina: memórias separadas, banco em comum.
  const maquina = () =>
    new ContagemDoWorker(prisma as unknown as PrismaService);
  const chaves: string[] = [];
  const nova = () => {
    const chave = randomUUID();
    chaves.push(`t:${chave}`);
    return chave;
  };
  const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const envelhecer = (chave: string, segundos: number) =>
    prisma.$executeRaw`
      UPDATE limites_de_tentativa SET
        tentativas = array(SELECT t - ${segundos}::int * interval '1 second' FROM unnest(tentativas) t ORDER BY t),
        bloqueado_ate = bloqueado_ate - ${segundos}::int * interval '1 second',
        expira_em = expira_em - ${segundos}::int * interval '1 second'
      WHERE chave = ${`t:${chave}`}`;

  afterAll(async () => {
    await dormir(300);
    await prisma.limiteDeTentativa.deleteMany({
      where: { chave: { in: chaves } },
    });
    await prisma.$disconnect();
  });

  it('30 tentativas ao mesmo tempo, em 3 máquinas: exatamente 10 passam', async () => {
    const chave = nova();
    const maquinas = [maquina(), maquina(), maquina()];
    const respostas = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        maquinas[i % 3].increment(chave, 900_000, 10, 900_000, 't'),
      ),
    );
    expect(respostas.filter((r) => !r.isBlocked)).toHaveLength(10);
    const recusa = respostas.find((r) => r.isBlocked);
    expect(recusa?.timeToBlockExpire).toBeGreaterThan(890);
    expect(recusa?.timeToBlockExpire).toBeLessThanOrEqual(900);
  });

  it('bloqueado não renova o bloqueio; vencido, recomeça do zero', async () => {
    const chave = nova();
    // Máquina nova a cada vez: a que bloqueou lembra, e não olha o banco.
    const tentar = () => maquina().increment(chave, 900_000, 2, 900_000, 't');
    await tentar();
    await tentar();
    expect((await tentar()).isBlocked).toBe(true);
    await envelhecer(chave, 600);
    const depois = await tentar();
    expect(depois.isBlocked).toBe(true);
    expect(depois.timeToBlockExpire).toBeLessThanOrEqual(300);
    await envelhecer(chave, 301);
    expect(await tentar()).toMatchObject({ isBlocked: false, totalHits: 1 });
  });

  it('a janela desliza: só as tentativas vencidas deixam de contar', async () => {
    const chave = nova();
    const tentar = () => maquina().increment(chave, 900_000, 3, 900_000, 't');
    await tentar();
    await envelhecer(chave, 600);
    await tentar();
    expect((await tentar()).totalHits).toBe(3);
    await envelhecer(chave, 301);
    // Saiu a primeira; ficaram duas, e esta é a terceira.
    expect(await tentar()).toMatchObject({ isBlocked: false, totalHits: 3 });
    expect((await tentar()).isBlocked).toBe(true);
  });

  it('depois de bloqueada, a máquina recusa sem voltar ao banco', async () => {
    const chave = nova();
    const consultar = jest.spyOn(prisma, '$queryRaw');
    const m = maquina();
    const tentar = () => m.increment(chave, 900_000, 1, 900_000, 't');
    await tentar();
    await tentar();
    const antes = consultar.mock.calls.length;
    for (let i = 0; i < 20; i++) {
      expect((await tentar()).isBlocked).toBe(true);
    }
    expect(antes).toBe(2);
    expect(consultar.mock.calls.length).toBe(antes);
    consultar.mockRestore();
  });

  it('banco fora: recusa com 503, e nunca libera', async () => {
    const semBanco = {
      $queryRaw: () =>
        Promise.reject(
          new Prisma.PrismaClientKnownRequestError('x', {
            code: 'P2024',
            clientVersion: 'teste',
          }),
        ),
    } as unknown as PrismaService;
    await expect(
      new ContagemDoWorker(semBanco).increment('c', 900_000, 10, 900_000, 't'),
    ).rejects.toMatchObject({
      status: 503,
      response: { code: 'SERVIDOR_OCUPADO' },
    });
  });

  it('chave vencida de outra pessoa é apagada por quem conta', async () => {
    const velha = nova();
    const m = maquina();
    await m.increment(velha, 900_000, 10, 900_000, 't');
    await envelhecer(velha, 10_000);
    for (let i = 0; i < 5; i++) {
      await m.increment(nova(), 900_000, 10, 900_000, 't');
    }
    // A limpeza corre depois da resposta.
    await dormir(500);
    expect(
      await prisma.limiteDeTentativa.count({ where: { chave: `t:${velha}` } }),
    ).toBe(0);
  });

  it('janela de até 1 minuto fica na memória, com as mesmas regras e sem banco', async () => {
    const chave = nova();
    const m = maquina();
    const tentar = () => m.increment(chave, 300, 2, 300, 't');
    const uma = await Promise.all([tentar(), tentar(), tentar()]);
    expect(uma.map((r) => r.isBlocked)).toEqual([false, false, true]);
    await dormir(350);
    expect(await tentar()).toMatchObject({ isBlocked: false, totalHits: 1 });
    expect(
      await prisma.limiteDeTentativa.count({ where: { chave: `t:${chave}` } }),
    ).toBe(0);
  });

  it('a memória tem teto, e quem sai é a chave mais antiga', async () => {
    const m = maquina();
    const tentar = (n: number) =>
      m.increment(`c${n}`, 60_000, 100, 60_000, 't');
    for (let n = 0; n <= MAXIMO_DE_CHAVES; n++) await tentar(n);
    expect((await tentar(MAXIMO_DE_CHAVES)).totalHits).toBe(2);
    expect((await tentar(0)).totalHits).toBe(1);
  });
});
