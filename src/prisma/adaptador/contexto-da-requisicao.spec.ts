import type {
  SqlDriverAdapter,
  SqlDriverAdapterFactory,
} from '@prisma/driver-adapter-utils';
import {
  bancoDaRequisicao,
  emSegundoPlano,
  executarNaRequisicao,
  TETO_PARA_FECHAR_MS,
} from './contexto-da-requisicao';

function fabricaFalsa(dispose: () => Promise<void> = () => Promise.resolve()) {
  const banco = { dispose: jest.fn(dispose) };
  const connect = jest.fn(() =>
    Promise.resolve(banco as unknown as SqlDriverAdapter),
  );
  return {
    banco,
    connect,
    fabrica: { connect } as unknown as SqlDriverAdapterFactory,
  };
}

describe('SPEC-091/D1 — a conexão é da requisição', () => {
  it('fora de uma requisição, usar o banco é erro claro', () => {
    expect(() => bancoDaRequisicao()).toThrow('fora de uma requisição');
  });

  it('a mesma requisição reusa a conexão; duas ao mesmo tempo não a dividem', async () => {
    const a = fabricaFalsa();
    const b = fabricaFalsa();
    const usar = async () => {
      const primeira = await bancoDaRequisicao();
      await new Promise((r) => setTimeout(r, 5));
      expect(await bancoDaRequisicao()).toBe(primeira);
      return primeira;
    };
    const ra = executarNaRequisicao(a.fabrica, usar);
    const rb = executarNaRequisicao(b.fabrica, usar);
    expect(await ra.resposta).toBe(a.banco);
    expect(await rb.resposta).toBe(b.banco);
    await Promise.all([ra.fim, rb.fim]);
    expect(a.connect).toHaveBeenCalledTimes(1);
    expect(a.banco.dispose).toHaveBeenCalledTimes(1);
  });

  it('requisição que não usa o banco não abre conexão', async () => {
    const f = fabricaFalsa();
    const r = executarNaRequisicao(f.fabrica, () => Promise.resolve(1));
    await r.fim;
    expect(f.connect).not.toHaveBeenCalled();
  });

  it('a resposta sai antes do trabalho em segundo plano, e a conexão só fecha depois dele', async () => {
    const f = fabricaFalsa();
    let terminar: () => void = () => undefined;
    const r = executarNaRequisicao(f.fabrica, async () => {
      await bancoDaRequisicao();
      emSegundoPlano(new Promise<void>((ok) => (terminar = ok)));
      return 202;
    });
    expect(await r.resposta).toBe(202);
    await new Promise((ok) => setTimeout(ok, 10));
    expect(f.banco.dispose).not.toHaveBeenCalled();
    terminar();
    await r.fim;
    expect(f.banco.dispose).toHaveBeenCalledTimes(1);
  });

  it('resposta com erro também fecha a conexão, e o fim não rejeita', async () => {
    const f = fabricaFalsa();
    const r = executarNaRequisicao(f.fabrica, async () => {
      await bancoDaRequisicao();
      throw new Error('quebrou');
    });
    await expect(r.resposta).rejects.toThrow('quebrou');
    await expect(r.fim).resolves.toBeUndefined();
    expect(f.banco.dispose).toHaveBeenCalledTimes(1);
  });

  it('conexão que não fecha não segura o fim além do teto', async () => {
    jest.useFakeTimers();
    try {
      const f = fabricaFalsa(() => new Promise<void>(() => undefined));
      const r = executarNaRequisicao(f.fabrica, () => bancoDaRequisicao());
      await jest.advanceTimersByTimeAsync(TETO_PARA_FECHAR_MS);
      await expect(r.fim).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it('em Node, sem requisição, o segundo plano é passagem direta', () => {
    expect(() => emSegundoPlano(Promise.resolve())).not.toThrow();
  });
});
