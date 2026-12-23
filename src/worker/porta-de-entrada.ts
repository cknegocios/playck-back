import { createHash, timingSafeEqual } from 'node:crypto';
import { CABECALHO_DO_IP_DO_VISITANTE } from '../common/throttle/ip-do-visitante';
import { TAREFAS } from './tarefas';

export const CAMINHO_DAS_TAREFAS = '/__interno/tarefas/';
export const CABECALHO_DO_SEGREDO = 'x-segredo-das-tarefas';
export const TAMANHO_MINIMO_DO_SEGREDO = 32;

/**
 * SPEC-091/D10 — o IP que os limites usam. Na Cloudflare quem diz é o
 * `cf-connecting-ip`, que ela sobrescreve; o `do-connecting-ip`, que o resto do
 * código lê até a DigitalOcean sair, aqui seria texto do cliente.
 */
export function comIpDoVisitante(recebidos: Headers): Headers {
  const cabecalhos = new Headers(recebidos);
  cabecalhos.delete(CABECALHO_DO_IP_DO_VISITANTE);
  const ip = recebidos.get('cf-connecting-ip');
  if (ip) cabecalhos.set(CABECALHO_DO_IP_DO_VISITANTE, ip);
  return cabecalhos;
}

/**
 * SPEC-091/D9 — a tarefa pedida, ou `null` para tudo o que não for o próprio
 * cron: aí o pedido segue para a aplicação e recebe o 404 de qualquer endereço
 * que não existe. Segredo ausente ou curto não abre nada.
 */
export function tarefaPedida(
  caminho: string,
  recebidos: Headers,
  segredo: string | undefined,
): string | null {
  if (!caminho.startsWith(CAMINHO_DAS_TAREFAS)) return null;
  const nome = caminho.slice(CAMINHO_DAS_TAREFAS.length);
  if (!Object.hasOwn(TAREFAS, nome)) return null;
  if (!segredo || segredo.length < TAMANHO_MINIMO_DO_SEGREDO) return null;
  const resumo = (texto: string) => createHash('sha256').update(texto).digest();
  const confere = timingSafeEqual(
    resumo(recebidos.get(CABECALHO_DO_SEGREDO) ?? ''),
    resumo(segredo),
  );
  return confere ? nome : null;
}
