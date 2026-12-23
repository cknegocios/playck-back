// SPEC-091 — a entrada do Back em Cloudflare Workers. A lógica testável mora em
// `src/worker/`; aqui fica só o que depende do ambiente da Cloudflare.
import { handleAsNodeRequest } from 'cloudflare:node';
import {
  fabricaDaRequisicao,
  fabricaPg,
} from '../dist/prisma/adaptador/conector-pg.js';
import { registrarConector } from '../dist/prisma/adaptador/conector-registrado.js';
import { executarNaRequisicao } from '../dist/prisma/adaptador/contexto-da-requisicao.js';
import { criarAppDeProducao } from '../dist/common/validation/configurar-app.js';
import { TAMANHO_MAXIMO_BYTES } from '../dist/storage/upload-de-midia.js';
import {
  CABECALHO_DO_SEGREDO,
  CAMINHO_DAS_TAREFAS,
  COM_CODIGO_NO_CAMINHO,
  comIpDoVisitante,
  pedidoOculto,
  pedidoRevelado,
  tarefaPedida,
} from '../dist/worker/porta-de-entrada.js';
import { RegistradorDoWorker } from '../dist/worker/registrador.js';
import { executarTarefa, tarefasDoMinuto } from '../dist/worker/tarefas.js';

const PORTA = 8080;
const CONEXOES_POR_REQUISICAO = 5;
const SEM_CORPO = [101, 204, 205, 304];

// Antes de o Nest subir: é o que liga o conector, o limite de login no banco e
// desliga os temporizadores.
registrarConector(fabricaDaRequisicao());

let subindo;
function subir(ctx) {
  if (!subindo) {
    subindo = (async () => {
      const app = await criarAppDeProducao({
        abortOnError: false,
        logger: new RegistradorDoWorker(),
      });
      await app.listen(PORTA);
      return app;
    })();
    subindo.catch(() => (subindo = undefined));
    // Quem chegou primeiro pode desistir no meio; os outros esperam por isto.
    ctx.waitUntil(subindo);
  }
  return subindo;
}

/** Uma conexão para este pedido, que só fecha quando tudo dele acabar. */
function comBanco(env, ctx, trabalho) {
  const { resposta, fim } = executarNaRequisicao(
    fabricaPg(env.HYPERDRIVE.connectionString, {
      maximo: CONEXOES_POR_REQUISICAO,
    }),
    async () => trabalho(await subir(ctx)),
  );
  ctx.waitUntil(fim);
  return resposta;
}

const falhaInterna = () =>
  Response.json(
    { statusCode: 500, message: 'Internal server error' },
    { status: 500 },
  );

export default {
  async fetch(recebido, env, ctx) {
    const { pathname } = new URL(recebido.url);
    if (COM_CODIGO_NO_CAMINHO.test(pathname)) {
      // Nada pode ser registrado aqui, nem erro solto: a linha levaria o
      // endereço junto.
      try {
        await recebido.body?.pipeTo(new WritableStream());
        return await env.EU_MESMO.fetch(
          pedidoOculto(recebido, env.SEGREDO_DAS_TAREFAS),
        );
      } catch {
        return falhaInterna();
      }
    }
    try {
      const tarefa = tarefaPedida(
        pathname,
        recebido.headers,
        env.SEGREDO_DAS_TAREFAS,
      );
      if (tarefa) {
        const deuCerto = await comBanco(env, ctx, (app) =>
          executarTarefa(app, tarefa),
        );
        return new Response(null, { status: deuCerto ? 204 : 500 });
      }
      const revelado = pedidoRevelado(recebido, env.SEGREDO_DAS_TAREFAS);
      const request = revelado ?? recebido;
      const headers = revelado
        ? revelado.headers
        : comIpDoVisitante(recebido.headers);
      let pedido;
      if (Number(headers.get('content-length')) > TAMANHO_MAXIMO_BYTES) {
        // Nenhuma rota aceita isto, e o Back recusa pelo tamanho declarado, sem
        // ler. Responder com o envio no meio derruba a conexão, e a pessoa vê
        // erro de rede em vez do 413: lê e joga fora antes.
        await request.body?.pipeTo(new WritableStream());
        pedido = new Request(request.url, { method: request.method, headers });
      } else {
        pedido = new Request(request, { headers });
      }
      return await comBanco(env, ctx, async () => {
        const r = await handleAsNodeRequest(PORTA, pedido);
        // Inteiro aqui dentro: depois da resposta a conexão fecha.
        const corpo = SEM_CORPO.includes(r.status)
          ? null
          : await r.arrayBuffer();
        return new Response(corpo, r);
      });
    } catch (erro) {
      // Sem a mensagem nem o endereço: os dois podem levar dado de gente.
      console.error(
        JSON.stringify({ evento: 'entrada_falhou', detalhe: erro?.name }),
      );
      return falhaInterna();
    }
  },

  /**
   * Cada tarefa vira uma requisição ao próprio Worker: assim roda ao lado do
   * banco (o cron não respeita `placement`) e com orçamento próprio.
   */
  async scheduled(evento, env) {
    const chamar = async (nome) => {
      const r = await env.EU_MESMO.fetch(
        `https://interno.invalid${CAMINHO_DAS_TAREFAS}${nome}`,
        {
          method: 'POST',
          headers: { [CABECALHO_DO_SEGREDO]: env.SEGREDO_DAS_TAREFAS },
        },
      );
      await r.body?.cancel();
      if (r.status !== 204) throw new Error(`${nome}: ${r.status}`);
    };
    const tarefas = tarefasDoMinuto(evento.scheduledTime, env).map(
      async ({ nome, passadas }) => {
        const erros = [];
        const inicio = Date.now();
        for (let i = 0; i < passadas; i++) {
          const falta = inicio + (i * 60_000) / passadas - Date.now();
          if (falta > 0) await new Promise((r) => setTimeout(r, falta));
          await chamar(nome).catch((e) => erros.push(e));
        }
        if (erros.length > 0) throw erros[0];
      },
    );
    const falhas = (await Promise.allSettled(tarefas)).filter(
      (t) => t.status === 'rejected',
    );
    // Lançar é o que faz o cron aparecer como falho no painel.
    if (falhas.length > 0) {
      throw new Error(falhas.map((f) => f.reason?.message).join('; '));
    }
  },
};
