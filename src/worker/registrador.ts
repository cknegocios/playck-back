import { ConsoleLogger } from '@nestjs/common';

/** O que o Nest conta enquanto monta o app: centenas de linhas por máquina. */
const MONTAGEM = new Set([
  'NestFactory',
  'InstanceLoader',
  'RoutesResolver',
  'RouterExplorer',
  'NestApplication',
]);

/**
 * SPEC-091 — em Workers, cada linha escrita vira um registro separado: o
 * formato de sempre partia um objeto em cinco, com códigos de cor no meio. Aqui
 * cada registro é um JSON numa linha só, que o painel da Cloudflare indexa. Da
 * montagem só saem avisos e erros.
 */
export class RegistradorDoWorker extends ConsoleLogger {
  constructor() {
    super({ json: true, colors: false, forceConsole: true });
  }

  protected printMessages(
    ...args: Parameters<ConsoleLogger['printMessages']>
  ): void {
    const [, contexto = '', nivel = 'log'] = args;
    if (nivel === 'log' && MONTAGEM.has(contexto)) return;
    super.printMessages(...args);
  }
}
