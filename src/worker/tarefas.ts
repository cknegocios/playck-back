import type { INestApplication, Type } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { INTERVALO_DA_FILA_MS } from '../fila-de-espera/agendador-da-fila.service';
import { VarredorDaFilaService } from '../fila-de-espera/varredor-da-fila.service';
import { INTERVALO_DA_PRE_RESERVA_MS } from '../pre-reserva/agendador-da-pre-reserva.service';
import { VarredorDaPreReservaService } from '../pre-reserva/varredor-da-pre-reserva.service';
import { INTERVALO_DO_FECHAMENTO_MS } from '../presenca-automatica/agendador-de-fechamento.service';
import { FechamentoAutomaticoService } from '../presenca-automatica/fechamento-automatico.service';
import { INTERVALO_DA_PURGA_MS } from '../push/agendador-de-purga.service';
import { PurgaDeAvisosService } from '../push/purga-de-avisos.service';
import { TickDeEnvioService } from '../push/tick-de-envio.service';
import { INTERVALO_PADRAO_MS as INTERVALO_DA_EXCLUSAO_MS } from '../storage/agendador-de-exclusao.service';
import { WorkerDeExclusao } from '../storage/worker-de-exclusao.service';

const MINUTO_MS = 60_000;

export interface Tarefa {
  /** O `evento` no log, o mesmo do agendador em Node. */
  evento: string;
  intervaloMs: number;
  /** Passadas por minuto: o cron da Cloudflare não desce de 1 minuto. */
  passadas: number;
  /** A variável que, em `0`, desliga a tarefa — a mesma chave de emergência. */
  interruptor: string;
  executar: (app: INestApplication) => Promise<object>;
}

function de<T>(
  servico: Type<T>,
  rodar: (s: T) => Promise<object>,
): Tarefa['executar'] {
  return (app) => rodar(app.get(servico, { strict: false }));
}

/**
 * SPEC-091/D9 — as seis tarefas automáticas em Workers, onde não há processo
 * vivo para segurar um `setInterval`. O cron da entrada chama cada uma como uma
 * requisição própria. Todas já toleram rodar em duas máquinas ao mesmo tempo.
 */
export const TAREFAS: Readonly<Record<string, Tarefa>> = {
  'envio-de-push': {
    evento: 'push_tick',
    intervaloMs: MINUTO_MS,
    passadas: 4,
    interruptor: 'PUSH_INTERVALO_MS',
    executar: de(TickDeEnvioService, (s) => s.executarTick()),
  },
  'fila-de-espera': {
    evento: 'fila_de_espera',
    intervaloMs: INTERVALO_DA_FILA_MS,
    passadas: 1,
    interruptor: 'FILA_DE_ESPERA_INTERVALO_MS',
    executar: de(VarredorDaFilaService, (s) => s.executarCiclo()),
  },
  'pre-reserva': {
    evento: 'pre_reserva',
    intervaloMs: INTERVALO_DA_PRE_RESERVA_MS,
    passadas: 1,
    interruptor: 'PRE_RESERVA_INTERVALO_MS',
    executar: de(VarredorDaPreReservaService, (s) => s.executarCiclo()),
  },
  'exclusao-de-arquivos': {
    evento: 'ciclo_de_exclusao',
    intervaloMs: INTERVALO_DA_EXCLUSAO_MS,
    passadas: 1,
    interruptor: 'STORAGE_WORKER_INTERVALO_MS',
    executar: de(WorkerDeExclusao, (s) => s.executarCiclo()),
  },
  'presenca-automatica': {
    evento: 'presenca_automatica_tick',
    intervaloMs: INTERVALO_DO_FECHAMENTO_MS,
    passadas: 1,
    interruptor: 'PRESENCA_AUTO_INTERVALO_MS',
    executar: de(FechamentoAutomaticoService, (s) => s.executarTick()),
  },
  'purga-de-avisos': {
    evento: 'purga_de_avisos',
    intervaloMs: INTERVALO_DA_PURGA_MS,
    passadas: 1,
    interruptor: 'AVISOS_PURGA_INTERVALO_MS',
    executar: de(PurgaDeAvisosService, (s) => s.executarCiclo()),
  },
};

/** As tarefas que cabem neste minuto, sem as desligadas. */
export function tarefasDoMinuto(
  instanteMs: number,
  env: Record<string, unknown>,
): { nome: string; passadas: number }[] {
  const minuto = Math.floor(instanteMs / MINUTO_MS);
  return Object.entries(TAREFAS)
    .filter(([, t]) => minuto % (t.intervaloMs / MINUTO_MS) === 0)
    .filter(([, t]) => {
      // A mesma regra dos agendadores: só número positivo mantém ligada.
      const valor = Number(env[t.interruptor] ?? t.intervaloMs);
      return Number.isFinite(valor) && valor > 0;
    })
    .map(([nome, { passadas }]) => ({ nome, passadas }));
}

const logger = new Logger('TarefasDoWorker');

/** Roda uma e registra só números, como os agendadores. `false` se falhou. */
export async function executarTarefa(
  app: INestApplication,
  nome: string,
): Promise<boolean> {
  const { evento, executar } = TAREFAS[nome];
  try {
    logger.log({ evento, ...(await executar(app)) });
    return true;
  } catch (causa) {
    // Só a classe: a mensagem de um erro do banco pode trazer valor de coluna.
    logger.error({
      evento: `${evento}_falhou`,
      detalhe: causa instanceof Error ? causa.name : 'desconhecido',
    });
    return false;
  }
}
