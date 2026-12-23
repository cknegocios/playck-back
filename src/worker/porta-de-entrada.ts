import { createHash, timingSafeEqual } from 'node:crypto';
import { CABECALHO_DO_IP_DO_VISITANTE } from '../common/throttle/ip-do-visitante';
import { TAREFAS } from './tarefas';

export const CAMINHO_DAS_TAREFAS = '/__interno/tarefas/';
// `secret` e `token` no nome: é o que faz a Cloudflare ocultar o valor quando
// alguém acompanha os pedidos ao vivo.
export const CABECALHO_DO_SEGREDO = 'x-tarefas-secret';
export const TAMANHO_MINIMO_DO_SEGREDO = 32;
export const CAMINHO_OCULTO = '/__interno/oculto';
export const CABECALHO_DO_ENDERECO = 'x-endereco-token';

/** As rotas com o código do convite ou da senha no caminho. */
export const COM_CODIGO_NO_CAMINHO =
  /^\/api\/v1\/public\/(ativacao|redefinicao|invites)\/./i;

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
  return segredoConfere(recebidos, segredo) ? nome : null;
}

function segredoConfere(
  recebidos: Headers,
  segredo: string | undefined,
): boolean {
  if (!segredo || segredo.length < TAMANHO_MINIMO_DO_SEGREDO) return false;
  const resumo = (texto: string) => createHash('sha256').update(texto).digest();
  return timingSafeEqual(
    resumo(recebidos.get(CABECALHO_DO_SEGREDO) ?? ''),
    resumo(segredo),
  );
}

/**
 * A Cloudflare guarda o endereço do pedido junto de cada linha de registro, e
 * nestas rotas ele leva um código que abre a conta de alguém. O Worker repassa o
 * pedido a si mesmo por um endereço neutro; o de verdade vai num cabeçalho, que
 * não é guardado. Quem recebeu primeiro não registra nada.
 *
 * Vai sem corpo: são rotas de leitura, e um GET com corpo aqui lançaria erro.
 */
export function pedidoOculto(pedido: Request, segredo: string): Request {
  const headers = comIpDoVisitante(pedido.headers);
  headers.set(CABECALHO_DO_SEGREDO, segredo);
  headers.set(CABECALHO_DO_ENDERECO, pedido.url);
  headers.delete('content-length');
  headers.delete('transfer-encoding');
  return new Request(`https://interno.invalid${CAMINHO_OCULTO}`, {
    method: pedido.method,
    headers,
    redirect: 'manual',
  });
}

/**
 * O pedido de verdade por trás do endereço neutro, ou `null` se não veio do
 * próprio Worker. O IP já foi resolvido na entrada, e o segredo é a garantia.
 */
export function pedidoRevelado(
  pedido: Request,
  segredo: string | undefined,
): Request | null {
  if (new URL(pedido.url).pathname !== CAMINHO_OCULTO) return null;
  if (!segredoConfere(pedido.headers, segredo)) return null;
  const endereco = pedido.headers.get(CABECALHO_DO_ENDERECO);
  if (!endereco) return null;
  const headers = new Headers(pedido.headers);
  headers.delete(CABECALHO_DO_SEGREDO);
  headers.delete(CABECALHO_DO_ENDERECO);
  return new Request(endereco, {
    method: pedido.method,
    headers,
  });
}
