import { Logger } from '@nestjs/common';
import { RegistradorDoWorker } from './registrador';

describe('RegistradorDoWorker', () => {
  let linhas: string[];

  beforeEach(() => {
    linhas = [];
    const guardar = (linha: string) => void linhas.push(linha);
    jest.spyOn(console, 'log').mockImplementation(guardar);
    jest.spyOn(console, 'error').mockImplementation(guardar);
    Logger.overrideLogger(new RegistradorDoWorker());
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Logger.overrideLogger(['log', 'error', 'warn']);
  });

  it('um registro com objeto sai num JSON de uma linha', () => {
    new Logger('TarefasDoWorker').log({ evento: 'push_tick', enviados: 2 });
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).not.toContain('\n');
    expect(JSON.parse(linhas[0])).toMatchObject({
      level: 'log',
      context: 'TarefasDoWorker',
      message: { evento: 'push_tick', enviados: 2 },
    });
  });

  it('um erro leva o rastro no mesmo registro', () => {
    new Logger('Email').error('falhou', new Error('x').stack);
    expect(linhas).toHaveLength(1);
    expect(JSON.parse(linhas[0])).toMatchObject({
      level: 'error',
      message: 'falhou',
      stack: expect.stringContaining('Error: x') as string,
    });
  });

  it('a montagem do Nest cala, mas o aviso e o erro dela saem', () => {
    const montagem = new Logger('RouterExplorer');
    montagem.log('Mapped {/api/v1, GET} route');
    expect(linhas).toHaveLength(0);
    montagem.warn('rota repetida');
    montagem.error('quebrou');
    expect(linhas).toHaveLength(2);
  });
});
