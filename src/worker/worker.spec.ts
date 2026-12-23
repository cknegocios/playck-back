import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { fabricaDaRequisicao } from '../prisma/adaptador/conector-pg';
import { registrarConector } from '../prisma/adaptador/conector-registrado';
import { AgendadorDaFila } from '../fila-de-espera/agendador-da-fila.service';
import { AgendadorDaPreReserva } from '../pre-reserva/agendador-da-pre-reserva.service';
import { AgendadorDeFechamento } from '../presenca-automatica/agendador-de-fechamento.service';
import { AgendadorDeEnvio } from '../push/agendador-de-envio.service';
import { AgendadorDePurga } from '../push/agendador-de-purga.service';
import { AgendadorDeExclusao } from '../storage/agendador-de-exclusao.service';
import {
  CABECALHO_DO_SEGREDO,
  CAMINHO_DAS_TAREFAS,
  COM_CODIGO_NO_CAMINHO,
  comIpDoVisitante,
  pedidoOculto,
  pedidoRevelado,
  tarefaPedida,
} from './porta-de-entrada';
import { executarTarefa, TAREFAS, tarefasDoMinuto } from './tarefas';

const HORA = Date.UTC(2026, 11, 23, 15, 0);
const MINUTO = 60_000;
const nomes = (instante: number, env = {}) =>
  tarefasDoMinuto(instante, env).map((t) => t.nome);

describe('SPEC-091/D9 — as tarefas do minuto', () => {
  it('na hora cheia, as seis; no minuto comum, as três de cada minuto', () => {
    expect(nomes(HORA).sort()).toEqual(Object.keys(TAREFAS).sort());
    expect(nomes(HORA + MINUTO)).toEqual([
      'envio-de-push',
      'fila-de-espera',
      'pre-reserva',
    ]);
    expect(nomes(HORA + 5 * MINUTO)).toContain('exclusao-de-arquivos');
    expect(nomes(HORA + 5 * MINUTO)).not.toContain('purga-de-avisos');
  });

  it('o cron atrasado alguns segundos não pula a hora', () => {
    expect(nomes(HORA + 40_000)).toHaveLength(6);
  });

  it('o push passa quatro vezes por minuto', () => {
    expect(tarefasDoMinuto(HORA, {})[0]).toEqual({
      nome: 'envio-de-push',
      passadas: 4,
    });
  });

  it('a variável em 0 desliga só a dela', () => {
    expect(nomes(HORA, { PUSH_INTERVALO_MS: '0' })).toHaveLength(5);
    expect(nomes(HORA, { PUSH_INTERVALO_MS: '15000' })).toHaveLength(6);
  });

  it.each(['', '-1', '00', 'off'])(
    'valor não positivo (%j) desliga, como nos agendadores',
    (valor) => {
      expect(nomes(HORA, { PUSH_INTERVALO_MS: valor })).toHaveLength(5);
    },
  );

  it('falha não lança: devolve false', async () => {
    const app = {
      get: () => ({ executarTick: () => Promise.reject(new Error('x')) }),
    } as unknown as INestApplication;
    expect(await executarTarefa(app, 'envio-de-push')).toBe(false);
  });
});

describe('SPEC-091/D9 — quem pode pedir uma tarefa', () => {
  const SEGREDO = 's'.repeat(32);
  const com = (valor?: string) =>
    new Headers(valor === undefined ? {} : { [CABECALHO_DO_SEGREDO]: valor });
  const caminho = `${CAMINHO_DAS_TAREFAS}envio-de-push`;

  it('com o segredo, abre', () => {
    expect(tarefaPedida(caminho, com(SEGREDO), SEGREDO)).toBe('envio-de-push');
  });

  it.each([
    ['sem cabeçalho', caminho, com(), SEGREDO],
    ['segredo errado', caminho, com('x'.repeat(32)), SEGREDO],
    ['segredo não configurado', caminho, com(''), undefined],
    ['segredo curto', caminho, com('curto'), 'curto'],
    ['tarefa que não existe', `${CAMINHO_DAS_TAREFAS}x`, com(SEGREDO), SEGREDO],
    [
      'nome herdado do Object',
      `${CAMINHO_DAS_TAREFAS}constructor`,
      com(SEGREDO),
      SEGREDO,
    ],
    ['outro caminho', '/api/v1', com(SEGREDO), SEGREDO],
  ])('%s: não abre', (_, rota, cabecalhos, segredo) => {
    expect(tarefaPedida(rota, cabecalhos, segredo)).toBeNull();
  });
});

describe('SPEC-091/D10 — o IP do visitante', () => {
  it('o cabeçalho da DigitalOcean vindo do cliente é descartado', () => {
    const forjado = new Headers({
      'do-connecting-ip': '1.1.1.1',
      'cf-connecting-ip': '2.2.2.2',
    });
    expect(comIpDoVisitante(forjado).get('do-connecting-ip')).toBe('2.2.2.2');
    const semBorda = new Headers({ 'do-connecting-ip': '1.1.1.1' });
    expect(comIpDoVisitante(semBorda).has('do-connecting-ip')).toBe(false);
  });
});

describe('SPEC-091/D9 — em Workers, nenhum agendador arma temporizador', () => {
  const classes = [
    AgendadorDaFila,
    AgendadorDaPreReserva,
    AgendadorDeFechamento,
    AgendadorDeEnvio,
    AgendadorDePurga,
    AgendadorDeExclusao,
  ];
  afterEach(() => {
    registrarConector(undefined);
    jest.restoreAllMocks();
  });

  it.each(classes.map((c) => [c.name, c] as const))('%s', (_, Classe) => {
    const armar = jest
      .spyOn(global, 'setInterval')
      .mockReturnValue({ unref: () => undefined } as never);
    jest.spyOn(global, 'setImmediate').mockReturnValue(undefined as never);
    const criar = () =>
      new (Classe as new (...a: unknown[]) => { onModuleInit(): void })(
        {},
        { get: () => undefined },
      );

    registrarConector(fabricaDaRequisicao());
    criar().onModuleInit();
    expect(armar).not.toHaveBeenCalled();

    // O controle: em Node, arma.
    registrarConector(undefined);
    criar().onModuleInit();
    expect(armar).toHaveBeenCalledTimes(1);
  });
});

describe('SPEC-091 — o código do convite não fica nos registros', () => {
  const SEGREDO = 's'.repeat(32);
  const ENDERECO = 'https://api.exemplo/api/v1/public/invites/abc?x=1';
  const pedido = new Request(ENDERECO, {
    headers: {
      'cf-connecting-ip': '203.0.113.7',
      'do-connecting-ip': '9.9.9.9',
      origin: 'https://app.exemplo',
      'content-length': '1',
    },
  });

  it('o endereço que a Cloudflare vê não tem o código', () => {
    expect(pedidoOculto(pedido, SEGREDO).url).not.toContain('abc');
  });

  it('o pedido volta inteiro, com o IP de quem pediu e sem o segredo', () => {
    const volta = pedidoRevelado(pedidoOculto(pedido, SEGREDO), SEGREDO);
    expect(volta?.url).toBe(ENDERECO);
    expect(volta?.method).toBe('GET');
    expect(volta?.headers.get('do-connecting-ip')).toBe('203.0.113.7');
    expect(volta?.headers.get('origin')).toBe('https://app.exemplo');
    expect(volta?.headers.has(CABECALHO_DO_SEGREDO)).toBe(false);
    // Vai sem corpo, e o tamanho declarado deixaria o Back esperando.
    expect(volta?.headers.has('content-length')).toBe(false);
  });

  it.each([undefined, '', 'curto', 'x'.repeat(32)])(
    'com o segredo %j ninguém escolhe endereço nem IP',
    (segredo) => {
      const forjado = pedidoOculto(pedido, segredo ?? '');
      expect(pedidoRevelado(forjado, SEGREDO)).toBeNull();
      expect(pedidoRevelado(pedidoOculto(pedido, SEGREDO), segredo)).toBeNull();
    },
  );

  it('toda rota com `:token` no caminho está na lista', () => {
    const raiz = join(__dirname, '..');
    const rotas = globSync('**/*.controller.ts', { cwd: raiz }).flatMap(
      (arquivo) => {
        // Cada pedaço começa no `@Controller` dele.
        const [, ...classes] = readFileSync(join(raiz, arquivo), 'utf8').split(
          /@Controller\(/,
        );
        return classes
          .filter((c) => /@(Get|Post|Put|Patch|Delete)\([^)]*:token/.test(c))
          .map((c) => `/api/v1/${/^'([^']*)'/.exec(c)?.[1]}/codigo`);
      },
    );
    expect(rotas.length).toBeGreaterThanOrEqual(3);
    expect(rotas.filter((r) => !COM_CODIGO_NO_CAMINHO.test(r))).toEqual([]);
  });
});
