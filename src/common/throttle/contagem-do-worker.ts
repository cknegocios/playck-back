import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ThrottlerStorage } from '@nestjs/throttler';
import {
  CODIGOS_DE_INFRA,
  MENSAGEM_SERVIDOR_OCUPADO,
} from '../erros/erro-transitorio';
import { emSegundoPlano } from '../../prisma/adaptador/contexto-da-requisicao';
import type { PrismaService } from '../../prisma/prisma.service';

type Contagem = Awaited<ReturnType<ThrottlerStorage['increment']>>;

const logger = new Logger('ContagemDoWorker');

/** Até esta janela, a contagem fica na memória da máquina. */
export const JANELA_EM_MEMORIA_MS = 60_000;
/** Chaves guardadas em memória; passou disto, as mais antigas saem. */
export const MAXIMO_DE_CHAVES = 5_000;

interface Registro {
  tentativas: number[];
  bloqueadoAte: number;
  venceEm: number;
}

/**
 * SPEC-091/D8 — a contagem dos limites em Workers, onde cada máquina tem a
 * própria memória e não há como saber quantas existem.
 *
 * - **Janela acima de 1 minuto** (login, páginas públicas, upload): no Postgres,
 *   e exata. É ela que segura a força bruta.
 * - **O limite geral de 100 por minuto**: em memória, aproximado. No banco, cada
 *   clique custaria uma ida a mais.
 *
 * As duas imitam o `ThrottlerStorageService`: janela deslizante, a tentativa que
 * passa do limite bloqueia por `blockDuration`, e enquanto bloqueado nada conta.
 * Ele próprio não serve aqui: apaga por `setTimeout`, que o Worker cancela no
 * fim da requisição, e a contagem nunca desceria.
 */
export class ContagemDoWorker implements ThrottlerStorage {
  private readonly memoria = new Map<string, Registro>();
  /** Até quando cada chave está bloqueada, já dito pelo banco. */
  private readonly bloqueios = new Map<string, number>();

  constructor(private readonly prisma: PrismaService) {}

  increment(
    chave: string,
    ttl: number,
    limite: number,
    bloqueio: number,
    nome: string,
  ): Promise<Contagem> {
    const completa = `${nome}:${chave}`;
    return ttl > JANELA_EM_MEMORIA_MS
      ? this.noBanco(completa, ttl, limite, bloqueio)
      : Promise.resolve(this.emMemoria(completa, ttl, limite, bloqueio));
  }

  private emMemoria(
    chave: string,
    ttl: number,
    limite: number,
    bloqueio: number,
  ): Contagem {
    const agora = Date.now();
    const anterior = this.memoria.get(chave);
    const bloqueado = (anterior?.bloqueadoAte ?? 0) > agora;
    let registro = anterior;
    if (!registro || !bloqueado) {
      // Bloqueio vencido recomeça do zero, como no original.
      const base = registro?.bloqueadoAte ? [] : (registro?.tentativas ?? []);
      const tentativas = [...base.filter((t) => t > agora - ttl), agora];
      const passou = tentativas.length > limite;
      registro = {
        tentativas,
        bloqueadoAte: passou ? agora + bloqueio : 0,
        venceEm: agora + Math.max(ttl, passou ? bloqueio : 0),
      };
    }
    // Reinserir põe no fim: a ordem do Map é a de uso.
    this.memoria.delete(chave);
    this.memoria.set(chave, registro);
    for (const [antiga, r] of this.memoria) {
      if (this.memoria.size <= MAXIMO_DE_CHAVES && r.venceEm > agora) break;
      this.memoria.delete(antiga);
    }
    return contagem(
      registro.tentativas.length,
      registro.tentativas[0] + ttl - agora,
      registro.bloqueadoAte - agora,
    );
  }

  /**
   * Uma instrução só: o `ON CONFLICT` trava a linha, e tentativas simultâneas
   * de máquinas diferentes entram em fila. O relógio é o do banco.
   */
  private async noBanco(
    chave: string,
    ttl: number,
    limite: number,
    bloqueio: number,
  ): Promise<Contagem> {
    // Quem já está bloqueado não volta ao banco: senão, o limite que contém o
    // abuso faria cada tentativa recusada esperar a trava e gravar.
    const falta = (this.bloqueios.get(chave) ?? 0) - Date.now();
    if (falta > 0) return contagem(limite + 1, falta, falta);
    this.bloqueios.delete(chave);

    const linha = await this.contarNoBanco(chave, ttl, limite, bloqueio);
    if (linha.bloqueio > 0) {
      this.bloqueios.set(chave, Date.now() + linha.bloqueio);
      if (this.bloqueios.size > MAXIMO_DE_CHAVES) {
        const [maisAntiga] = this.bloqueios.keys();
        this.bloqueios.delete(maisAntiga);
      }
    }
    emSegundoPlano(this.apagarVencidas());
    return contagem(linha.total, linha.expira, linha.bloqueio);
  }

  private async contarNoBanco(
    chave: string,
    ttl: number,
    limite: number,
    bloqueio: number,
  ): Promise<{ total: number; expira: number; bloqueio: number }> {
    const ms = (valor: number) =>
      Prisma.sql`${valor}::float8 * interval '1 millisecond'`;
    const instrucao = Prisma.sql`
      WITH relogio AS MATERIALIZED (SELECT clock_timestamp() AS agora),
      gravada AS (
        INSERT INTO limites_de_tentativa AS l (chave, tentativas, bloqueado_ate, expira_em)
        SELECT ${chave}, ARRAY[agora], NULL, agora + ${ms(ttl)} FROM relogio
        ON CONFLICT (chave) DO UPDATE SET (tentativas, bloqueado_ate, expira_em) = (
          SELECT
            CASE WHEN b.bloqueada THEN l.tentativas ELSE n.novas END,
            CASE WHEN b.bloqueada THEN l.bloqueado_ate
                 WHEN cardinality(n.novas) > ${limite}::int THEN b.agora + ${ms(bloqueio)} END,
            CASE WHEN b.bloqueada THEN l.expira_em
                 WHEN cardinality(n.novas) > ${limite}::int
                 THEN b.agora + greatest(${ms(ttl)}, ${ms(bloqueio)})
                 ELSE b.agora + ${ms(ttl)} END
          FROM (
            SELECT EXCLUDED.tentativas[1] AS agora,
                   coalesce(l.bloqueado_ate > EXCLUDED.tentativas[1], false) AS bloqueada
          ) b,
          LATERAL (
            SELECT array(
              SELECT t FROM unnest(l.tentativas) t
              WHERE l.bloqueado_ate IS NULL AND t > b.agora - ${ms(ttl)}
              ORDER BY t
            ) || b.agora AS novas
          ) n
        )
        RETURNING tentativas, bloqueado_ate
      )
      -- A hora de novo: a da entrada é de antes de esperar a trava, e daria
      -- uma espera maior que o bloqueio.
      SELECT cardinality(g.tentativas) AS total,
        (extract(epoch FROM g.tentativas[1] + ${ms(ttl)} - clock_timestamp()) * 1000)::float8 AS expira,
        coalesce(extract(epoch FROM g.bloqueado_ate - clock_timestamp()) * 1000, 0)::float8 AS bloqueio
      FROM gravada g
    `;
    try {
      const [linha] =
        await this.prisma.$queryRaw<
          { total: number; expira: number; bloqueio: number }[]
        >(instrucao);
      return linha;
    } catch (erro) {
      // Sem contar, recusa: liberar aqui daria tentativas de graça.
      if (
        erro instanceof Prisma.PrismaClientKnownRequestError &&
        CODIGOS_DE_INFRA.has(erro.code)
      ) {
        throw new ServiceUnavailableException(
          {
            statusCode: 503,
            code: 'SERVIDOR_OCUPADO',
            message: MENSAGEM_SERVIDOR_OCUPADO,
          },
          { cause: erro },
        );
      }
      throw erro;
    }
  }

  /**
   * Fora da instrução que conta: juntas, duas tentativas em chaves vencidas uma
   * da outra poderiam se travar.
   */
  private async apagarVencidas(): Promise<void> {
    try {
      await this.prisma.$executeRaw`
        DELETE FROM limites_de_tentativa WHERE chave IN (
          SELECT chave FROM limites_de_tentativa
          WHERE expira_em < clock_timestamp()
          LIMIT 5 FOR UPDATE SKIP LOCKED
        )`;
    } catch {
      logger.warn({ evento: 'limites_vencidos_nao_apagados' });
    }
  }
}

function contagem(total: number, expira: number, bloqueio: number): Contagem {
  const segundos = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
  return {
    totalHits: total,
    timeToExpire: segundos(expira),
    isBlocked: bloqueio > 0,
    timeToBlockExpire: segundos(bloqueio),
  };
}
