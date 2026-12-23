import { Prisma } from '@prisma/client';
import {
  CODIGOS_DE_INFRA,
  ehServidorOcupado,
} from '../../common/erros/erro-transitorio';
import { sqlstateDoErro } from '../../courts/recusas-de-estoque';
import { traduzirErroDoConector } from './traduzir-erro-do-conector';

const doConector = (cause: object) =>
  Object.assign(new Error('x'), { name: 'DriverAdapterError', cause });
const conhecido = (code: string, cause: object) =>
  new Prisma.PrismaClientKnownRequestError('x', {
    code,
    clientVersion: 'teste',
    meta: { modelName: 'Usuario', driverAdapterError: doConector(cause) },
  });

describe('SPEC-091/D3 — o erro do conector volta ao formato do motor nativo', () => {
  it('erro que não é do conector passa intacto', () => {
    const erro = new Error('regra de negócio');
    expect(traduzirErroDoConector(erro, false)).toBe(erro);
    expect(traduzirErroDoConector(undefined, true)).toBeUndefined();
  });

  it('SQL cru vira P2010 com o SQLSTATE em meta.code', () => {
    const erro = traduzirErroDoConector(
      conhecido('P2010', { originalCode: 'P3303', originalMessage: 'acabou' }),
      true,
    );
    expect(erro).toMatchObject({ code: 'P2010', meta: { code: 'P3303' } });
    expect(sqlstateDoErro(erro)).toBe('P3303');
  });

  it('API de modelo sem código do Prisma leva o SQLSTATE na mensagem', () => {
    const erro = traduzirErroDoConector(
      doConector({ code: '55P03', message: 'lock timeout' }),
      false,
    );
    expect(erro).toBeInstanceOf(Prisma.PrismaClientUnknownRequestError);
    expect(sqlstateDoErro(erro)).toBe('55P03');
  });

  it('P2002 devolve as colunas em target, e nada do erro cru sobra no meta', () => {
    const erro = traduzirErroDoConector(
      conhecido('P2002', {
        originalCode: '23505',
        detail: 'Key (email)=(pessoa@teste.local) already exists.',
        constraint: { fields: ['company_id', 'email'] },
      }),
      false,
    ) as Prisma.PrismaClientKnownRequestError;
    expect(erro.meta).toEqual({
      modelName: 'Usuario',
      target: ['company_id', 'email'],
    });
    expect(JSON.stringify(erro)).not.toContain('pessoa@teste.local');
  });

  it('unicidade em SQL cru não põe o valor na mensagem', () => {
    const erro = traduzirErroDoConector(
      conhecido('P2010', {
        originalCode: '23505',
        originalMessage: 'duplicate key',
        detail: 'Key (email)=(pessoa@teste.local) already exists.',
        constraint: { fields: ['email'] },
      }),
      true,
    ) as Error;
    expect(erro.message).toContain('Key (email)=(valor omitido)');
    expect(JSON.stringify(erro)).not.toContain('pessoa@teste.local');
  });

  it.each([
    'timeout exceeded when trying to connect',
    'Failed to acquire a connection from the pool',
  ])('fila do pool estourada (%s) é servidor ocupado', (mensagem) => {
    const erro = traduzirErroDoConector(new Error(mensagem), false);
    expect(erro).toMatchObject({ code: 'P2024' });
    expect(ehServidorOcupado(erro)).toBe(true);
  });

  /** DEF-013 — sem isto, a queda do banco vira "conflito de horário". */
  it.each([
    [doConector({ kind: 'DatabaseNotReachable' }), 'P1001'],
    [doConector({ kind: 'SocketTimeout' }), 'P1008'],
    [doConector({ kind: 'ConnectionClosed' }), 'P1017'],
    [doConector({ kind: 'postgres', originalCode: '58000' }), 'P2024'],
    [doConector({ kind: 'postgres', originalCode: '57P01' }), 'P1017'],
    [doConector({ kind: 'postgres', originalCode: '57P03' }), 'P1001'],
    [
      doConector({ kind: 'TooManyConnections', originalCode: '53300' }),
      'P2024',
    ],
    [new Error('Connection terminated due to connection timeout'), 'P2024'],
    [new Error('Connection terminated unexpectedly'), 'P1017'],
  ])('queda de conexão é infraestrutura: %s → %s', (cru, codigo) => {
    for (const sqlCru of [false, true]) {
      expect(traduzirErroDoConector(cru, sqlCru)).toMatchObject({
        code: codigo,
      });
    }
    expect(CODIGOS_DE_INFRA.has(codigo)).toBe(true);
  });

  it('57014 (prazo da instrução) continua sendo regra', () => {
    const erro = traduzirErroDoConector(
      doConector({ kind: 'postgres', originalCode: '57014', message: 'x' }),
      false,
    );
    expect(sqlstateDoErro(erro)).toBe('57014');
  });

  it('erro com código próprio não é julgado pelo texto', () => {
    const erro = conhecido('P2025', {});
    erro.message = 'Connection terminated';
    delete erro.meta;
    expect(traduzirErroDoConector(erro, false)).toBe(erro);
  });
});
