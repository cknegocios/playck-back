import {
  comTraducaoDaTravaDeEmail,
  conflitoDeContasDaEmpresa,
  contaEmConflitoNaEmpresa,
  PRAZO_DA_TRAVA_DE_EMAIL_MS,
  travarEmailsParaCriarConta,
} from '../../acesso/trava-de-email';
import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  AcessoService,
  hashDeSegredoDescartado,
  type ConvitePreparado,
} from '../../acesso/acesso.service';
import {
  ALUNO_NOVO,
  carregarAulasFuturas,
  diaEMes,
  montarConjuntos,
  primeirasAulasQueLotariam,
  sqlDasAulasFuturas,
  type AulasFuturas,
} from '../../classes/ocupacao-da-ocorrencia';
import {
  ehEsperaEstourada,
  ehServidorOcupado,
  MENSAGEM_ALTERACAO_EM_ANDAMENTO,
  MENSAGEM_OUTRA_PESSOA_NA_TURMA,
  MENSAGEM_SERVIDOR_OCUPADO,
} from '../../common/erros/erro-transitorio';
import {
  CTE_DO_PRAZO,
  DEPOIS_DO_PRAZO,
  RESTO_DO_PRAZO,
} from '../../common/lock/prazo-de-espera';
import {
  BCRYPT_COST,
  gerarSenhaTemporaria,
  senhaTemporariaExpiraEm,
} from '../../common/utils/senha-temporaria';
import { sqlstateDoErro } from '../../courts/recusas-de-estoque';
import {
  CONFIGURACAO_DOS_MODELOS,
  type ConfiguracaoDosModelos,
} from '../../email/email.config';
import { renderizarConviteDeAcesso } from '../../email/modelos/convite-de-acesso';
import {
  PROVEDOR_DE_EMAIL,
  type ProvedorDeEmail,
  type ResultadoDoEnvio,
} from '../../email/provedor-de-email';
import { PrismaService } from '../../prisma/prisma.service';
import {
  mensagemDeNivelIncompativel,
  regraDeNivel,
  regraDeNivelDoLote,
  primeiroNivel,
  travarNivelDaEmpresa,
  type LoteNovo,
  type NivelEfetivo,
} from '../nivel-efetivo';
import { linhasComNumero } from './csv';
import { semProtecaoDeFormula } from './planilha-de-alunos';
import type {
  AlunoImportadoDto,
  ErroDeImportacaoDto,
  ImportacaoConcluidaDto,
  LinhaValidaDto,
  RelatorioDeImportacaoDto,
  TurmaDaLinhaDto,
} from './dto/importacao-response.dto';
import {
  COLUNAS_DE_TURMA,
  MAXIMO_DE_COLUNAS_DE_TURMA,
  type ColunaDeTurma,
} from './dto/importacao-response.dto';

/**
 * As colunas do modelo — **sete, em qualquer ordem, e todas presentes no
 * cabeçalho** (SPEC-091/D1). **`nome`, `email` e `nivel` são os obrigatórios
 * na linha** (D2); telefone e as turmas podem ficar vazios.
 *
 * *Por que todas no cabeçalho:* o modelo de sete colunas é o único aceito
 * (o Israel, em 2026-10-28). A planilha da SPEC-083, com a coluna `turma`,
 * cai em `COLUNA_DESCONHECIDA` — aceitá-la como "Turma 1" manteria viva uma
 * planilha que ninguém mais distribui.
 *
 * SPEC-092/D8 — além das sete, o cabeçalho pode trazer `turma 4` até
 * `turma 10`, **em sequência** (`COLUNAS_DE_TURMA`). Elas não entram aqui
 * porque não são obrigatórias.
 */
const COLUNAS = [
  'nome',
  'email',
  'telefone',
  'nivel',
  'turma 1',
  'turma 2',
  'turma 3',
] as const;

/** SPEC-092/D8 — as que vão além do modelo: `turma 4` … `turma 10`. */
const COLUNAS_EXTRAS_DE_TURMA = COLUNAS_DE_TURMA.slice(3);

type Coluna = (typeof COLUNAS)[number] | ColunaDeTurma;

/**
 * Aceita o cabeçalho como o gestor o escreveria: `E-mail`, `Celular` e `Nível`
 * são o que sai de uma planilha feita à mão (o normalizador tira caixa e
 * acento, então `nível` já chega como `nivel`).
 *
 * *Não é gentileza:* recusá-los transformaria o primeiro uso numa caça ao nome
 * exato da coluna. As colunas de turma extras (SPEC-092/D8) seguem a mesma
 * regra das três do modelo: `Turma 4` e `turma4`.
 */
const APELIDOS: Record<string, Coluna> = {
  nome: 'nome',
  email: 'email',
  'e-mail': 'email',
  telefone: 'telefone',
  celular: 'telefone',
  nivel: 'nivel',
  ...Object.fromEntries(
    COLUNAS_DE_TURMA.flatMap((c) => [
      [c, c],
      [c.replace(' ', ''), c],
    ]),
  ),
};

/**
 * SPEC-092/D8 — **`Turma 11` ou acima** (como o normalizador a deixa: `turma
 * 11` ou `turma11`). Continua sendo coluna desconhecida, mas a mensagem diz
 * que o máximo é 10: "não reconhecida" sozinho faria o gestor procurar um
 * erro de digitação que não existe.
 */
function eTurmaAlemDoMaximo(chave: string): boolean {
  const m = /^turma ?(\d+)$/.exec(chave);
  return m !== null && Number(m[1]) > MAXIMO_DE_COLUNAS_DE_TURMA;
}

/** As colunas aceitas, do jeito que as mensagens de cabeçalho as dizem. */
const AS_ACEITAS = `${COLUNAS.join(', ')} e, para mais turmas, turma 4 até turma ${MAXIMO_DE_COLUNAS_DE_TURMA}, em sequência`;

/** Sem acento, sem caixa, sem espaço nas pontas — para casar apelido. */
function normalizarCabecalho(bruto: string): string {
  return bruto.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * SPEC-083/D3 — **o nome de nível e o de turma, normalizados do mesmo jeito**
 * (a D3 manda a turma ser normalizada "como o do nível"): o do cabeçalho, e os
 * espaços de dentro colapsados num só. *"Terça  19h"*, digitado com dois
 * espaços, é a turma *"Terça 19h"* — o gestor não enxerga a diferença na
 * célula, e recusar por ela seria pedir que ele adivinhe (AC-007).
 */
function normalizarNome(bruto: string): string {
  return normalizarCabecalho(bruto).replace(/\s+/g, ' ');
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * O erro de e-mail que a corrida produz. **A D3 decide o `23505` da etapa de
 * `usuarios` por ele, e só por ele**: a conferência refeita que o acha prova
 * que outra transação criou a conta no meio, e o `422` diz ao gestor qual
 * linha corrigir. Uma constante, porque a mensagem e a decisão não podem
 * divergir.
 */
export const MENSAGEM_EMAIL_JA_EXISTE = 'Já existe uma conta com este e-mail.';

/** Até quantas turmas ativas a recusa de turma inexistente lista (D3). */
const TETO_DE_TURMAS_NA_MENSAGEM = 10;

/**
 * D4 — o `timeout` da transação da importação. Ver a D3, passo 6.
 *
 * SPEC-086: os 15 s de antes **mais** o orçamento da trava de e-mail, que
 * agora vem antes de tudo e pode consumir até 5 s esperando outro cadastro —
 * **20 s**.
 *
 * DEF-040: com o prazo da importação em 6,69 s (`PRAZO_DA_IMPORTACAO_MS`), o
 * pior caso da transação é o `BEGIN` e a trava de e-mail (duas instruções
 * frias), os 5 s dela, e da trava do clube ao `COMMIT` a posse máxima dela
 * (`POSSE_MAXIMA_DA_TRAVA_DO_CLUBE_PELA_IMPORTACAO_MS`, 11,38 s: o prazo e a
 * rede das instruções depois de uma espera que o comeu, que o
 * `statement_timeout` não mede), com 1 s de folga: 18,05 s. Os 20 s continuam
 * acima disso, e por isso não mudaram; `prazo-da-importacao.spec.ts` amarra a
 * desigualdade.
 */
export const TIMEOUT_DA_IMPORTACAO_MS = 15_000 + PRAZO_DA_TRAVA_DE_EMAIL_MS;

/**
 * O nome da variável de transação onde a primeira instrução de ajuste guarda o
 * `statement_timeout` que a sessão tinha **antes** de a importação mexer nele.
 * É dela que a reposição antes do `COMMIT` lê o padrão da sessão (D3, passo
 * 4): `SET LOCAL … TO DEFAULT` devolveria o valor de configuração, e não o que
 * a sessão tinha.
 */
const TIMEOUT_DA_SESSAO = 'playck.statement_timeout_da_sessao';

/**
 * SPEC-083/D3, passo 4 — **a instrução que fixa o prazo de cada escrita.**
 *
 * O Postgres aplica o `lock_timeout` a cada espera **separadamente**: um
 * `INSERT` de usuários pode esperar por dois e-mails que outras transações
 * estão inserindo, e as duas esperas somariam quase 4 s (DOR-083-R2-01). O
 * `statement_timeout` limita a instrução **inteira**, com todas as esperas, ao
 * que sobra de `playck.prazo` — o mesmo `RESTO_DO_PRAZO` da SPEC-082, com piso
 * de 1 ms. Recalculado antes de cada escrita, a soma das escritas também não
 * passa do prazo.
 *
 * O `FROM` guarda, na primeira vez, o `statement_timeout` da sessão (o
 * `coalesce` mantém o que já foi guardado nas seguintes). Uma subconsulta no
 * `FROM` com função volátil não é achatada pelo planejador: roda antes da
 * lista do `SELECT`, que é o que põe a captura antes da troca.
 */
export const AJUSTE_DO_PRAZO = Prisma.sql`
  SELECT set_config('statement_timeout', ${RESTO_DO_PRAZO}, true) AS st,
         set_config('lock_timeout', ${RESTO_DO_PRAZO}, true) AS lt
    FROM (SELECT set_config('${Prisma.raw(TIMEOUT_DA_SESSAO)}',
                   coalesce(nullif(current_setting('${Prisma.raw(TIMEOUT_DA_SESSAO)}', true), ''),
                            current_setting('statement_timeout')),
                   true) AS guardado) g
   WHERE g.guardado IS NOT NULL`;

/**
 * SPEC-083/D3, passo 4 — **antes do `COMMIT`, o `statement_timeout` volta ao
 * da sessão.** Sem isto, o próprio `COMMIT` rodaria com o prazo curto que
 * sobrou da última escrita, e poderia ser cancelado — a importação inteira
 * desfeita por um relógio, depois de tudo ter dado certo (AC-051).
 */
export const REPOSICAO_DO_TIMEOUT = Prisma.sql`
  SELECT set_config('statement_timeout',
           coalesce(nullif(current_setting('${Prisma.raw(TIMEOUT_DA_SESSAO)}', true), ''),
                    current_setting('statement_timeout')),
           true) AS st`;

// ==========================================================================
// As etapas — a causa do erro vem da etapa, nunca do texto (D3, passo 5)
// ==========================================================================

/** As quatro tabelas que a importação escreve, na ordem em que escreve. */
export type EtapaDeEscrita =
  | 'usuarios'
  | 'alunos'
  | 'turma_alunos'
  | 'convites_de_acesso';

/**
 * Onde o erro nasceu. O serviço marca a etapa antes de cada instrução, como a
 * D4 da SPEC-082 — mas com etapas próprias: as da 082 são as da matrícula de
 * um aluno, e a importação tem as das quatro escritas, o ajuste do prazo e a
 * reposição, que a tradução e o 23505 precisam distinguir.
 */
export type EtapaDaImportacao =
  | 'travas'
  | 'referenciadas'
  | 'turmas'
  | 'ajuste'
  | EtapaDeEscrita
  | 'reposicao';

const ETAPA_DA_IMPORTACAO = Symbol.for('playck.spec083.etapaDaImportacao');

async function naEtapa<T>(
  etapa: EtapaDaImportacao,
  instrucao: Promise<T>,
): Promise<T> {
  try {
    return await instrucao;
  } catch (erro) {
    if (
      erro !== null &&
      typeof erro === 'object' &&
      !(ETAPA_DA_IMPORTACAO in erro)
    ) {
      Object.defineProperty(erro, ETAPA_DA_IMPORTACAO, {
        value: etapa,
        enumerable: false,
      });
    }
    throw erro;
  }
}

/** A etapa marcada no erro, ou `null` (erro de fora das instruções). */
export function etapaDaImportacao(erro: unknown): EtapaDaImportacao | null {
  if (
    erro !== null &&
    typeof erro === 'object' &&
    ETAPA_DA_IMPORTACAO in erro
  ) {
    return (erro as Record<symbol, EtapaDaImportacao>)[ETAPA_DA_IMPORTACAO];
  }
  return null;
}

const ETAPAS_COM_PRAZO_DE_INSTRUCAO: ReadonlySet<EtapaDaImportacao> = new Set([
  'ajuste',
  'usuarios',
  'alunos',
  'turma_alunos',
  'convites_de_acesso',
  'reposicao',
]);

/**
 * SPEC-083/D3, passo 5 — **a tradução da importação, na borda HTTP**, pela
 * etapa que o serviço marcou:
 *
 * - `55P03` na etapa das turmas ⇒ 409 `MATRICULA_EM_ANDAMENTO` + I4: alguém
 *   está matriculando numa turma do arquivo;
 * - `55P03` em outra etapa, ou `57014` (o `statement_timeout` da D3) no
 *   ajuste, numa escrita ou na reposição ⇒ 409 + I6. Escrita que não coube no
 *   que sobrou do prazo é tratada como disputa, mesmo sem disputa (LIM-083m);
 * - `P2028`/`P2024` ⇒ 503 `SERVIDOR_OCUPADO` + I5;
 * - qualquer outro erro sobe como veio.
 *
 * O `23505` não passa por aqui: quem o decide é o serviço, depois do rollback
 * (`importar`), porque a decisão precisa refazer a conferência.
 */
export function traduzirErroDaImportacao(erro: unknown): never {
  const etapa = etapaDaImportacao(erro);
  const sqlstate = sqlstateDoErro(erro);
  const esperaEstourada = ehEsperaEstourada(erro);
  const prazoDaInstrucao =
    sqlstate === '57014' &&
    etapa !== null &&
    ETAPAS_COM_PRAZO_DE_INSTRUCAO.has(etapa);
  if (esperaEstourada || prazoDaInstrucao) {
    throw new ConflictException(
      {
        statusCode: 409,
        code: 'MATRICULA_EM_ANDAMENTO',
        message:
          esperaEstourada && etapa === 'turmas'
            ? MENSAGEM_OUTRA_PESSOA_NA_TURMA
            : MENSAGEM_ALTERACAO_EM_ANDAMENTO,
      },
      { cause: erro },
    );
  }
  if (ehServidorOcupado(erro)) {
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

// ==========================================================================
// Ganchos — de teste; em produção não há nenhum
// ==========================================================================

export const GANCHOS_DA_IMPORTACAO = Symbol('GANCHOS_DA_IMPORTACAO');

/**
 * **Os pontos por onde as provas observam a importação**, e nenhum deles faz
 * nada em produção (nenhum módulo fornece o token; o padrão é `{}`).
 *
 * - `gerarId` — o gerador dos ids das linhas novas (AC-053 injeta um id de
 *   usuário que já existe, para a colisão de chave primária);
 * - `aoTravar` — chamado depois da trava do clube e da instrução das
 *   referenciadas (que traz a conferência de e-mail; DEF-040), e antes do
 *   `FOR UPDATE` das turmas, na sessão da importação, com o `playck.prazo`
 *   que a trava fixou e o `pg_backend_pid()` (AC-045 e AC-050 medem pelo
 *   prazo da sessão: noutra conexão, `current_setting` devolve nulo). Só
 *   quando existe a consulta é feita;
 * - `aoMedirEscrita` — a duração de cada escrita, medida no Back, para o
 *   registro do LIM-083m (AC-014);
 * - `depoisDoRollback` — chamado depois do rollback e antes de decidir a
 *   resposta (AC-052: a conta concorrente nasce exatamente ali).
 */
export interface GanchosDaImportacao {
  gerarId?: (
    tabela: 'usuarios' | 'alunos' | 'convites_de_acesso',
    indice: number,
  ) => string;
  aoTravar?: (sessao: {
    prazo: string;
    pid: number;
    tx: Prisma.TransactionClient;
  }) => Promise<void> | void;
  aoMedirEscrita?: (etapa: EtapaDeEscrita, ms: number) => void;
  depoisDoRollback?: (erro: unknown) => Promise<void> | void;
}

// ==========================================================================
// A turma: as conferências da D3, itens 4 a 6 — as mesmas fora e sob a trava
// ==========================================================================

/** O que as conferências de turma leem, pelo cliente de quem chama. */
type LeitorDaTurma = Pick<
  Prisma.TransactionClient,
  | 'nivel'
  | 'empresa'
  | 'turmaAluno'
  | 'faltaAvisada'
  | 'reposicaoDeAula'
  | 'ocupacaoQuadra'
>;

interface TurmaConferida {
  id: string;
  nome: string;
  capacidade: number;
  nivelId: string;
  alocados: number;
}

interface LinhaNaTurma {
  linha: number;
  /** De qual coluna de turma veio (até dez, SPEC-092/D8): o erro aponta para ela. */
  coluna: string;
  turmaId: string;
  turmaNome: string;
  nivelId: string | null;
}

async function contarAlocados(
  db: Pick<Prisma.TransactionClient, 'turmaAluno'>,
  turmaIds: readonly string[],
): Promise<Map<string, number>> {
  if (turmaIds.length === 0) return new Map();
  const grupos = await db.turmaAluno.groupBy({
    by: ['turmaId'],
    where: { turmaId: { in: [...turmaIds] } },
    _count: { _all: true },
  });
  return new Map(grupos.map((g) => [g.turmaId, g._count._all]));
}

/**
 * **O que as conferências de turma precisam do banco**, já lido: o primeiro
 * nível (para a linha sem nível), a regra de nível do clube e as aulas
 * futuras das turmas, com os conjuntos de cada uma.
 *
 * Duas fontes, a mesma forma: a conferência de fora lê pelo Prisma
 * (`carregarDadosDeTurma`), e a transação lê numa instrução só, sob as travas
 * (`lerDadosSobATrava`, DEF-040). **A regra que usa os dados é uma só** — a
 * `errosDeTurma`, que não vai ao banco.
 */
interface DadosDaTurma {
  primeiro: { id: string; nome: string } | null;
  podeEntrar: ReturnType<typeof regraDeNivel>;
  aulas: AulasFuturas;
}

/** A conferência de fora: pelo Prisma, na ordem de antes do DEF-040. */
async function carregarDadosDeTurma(
  db: LeitorDaTurma,
  companyId: string,
  turmaIds: readonly string[],
  precisaDoPrimeiro: boolean,
  agora: Date,
): Promise<DadosDaTurma> {
  const primeiro = precisaDoPrimeiro
    ? await primeiroNivel(db, companyId)
    : null;
  // SPEC-089 (P8) — a regra do lote vem pronta de `nivel-efetivo.ts` (D1):
  // clube que não restringe recebe um predicado que deixa entrar em tudo.
  // Lida uma vez: a importação toda vê o mesmo interruptor.
  const podeEntrar = await regraDeNivelDoLote(db, companyId);
  const aulas = await carregarAulasFuturas(db, companyId, turmaIds, agora);
  return { primeiro, podeEntrar, aulas };
}

/**
 * D3, item 6 — **a primeira linha que lotaria uma aula futura**, por turma.
 *
 * É a conta da `aulaQueAMatriculaLotaria`, **a mesma função**
 * (`primeirasAulasQueLotariam`), generalizada para k alunos novos sem uma
 * segunda cópia da regra: um aluno novo não é matriculado, não tem falta nem
 * reposição, então cada um soma exatamente 1 a `ocupados` em toda aula. "k
 * novos passam da capacidade C" é o mesmo que "um novo passa de C − (k − 1)"
 * — e a função já sabe responder isso, para várias turmas de uma vez.
 *
 * Lotar é monótono em k, então a primeira linha que lota sai de uma busca
 * binária. **Nenhum passo vai ao banco** (DEF-040): as aulas e os conjuntos já
 * vieram lidos, e a mesma pergunta com outra capacidade é conta em memória.
 * Antes, cada passo eram quatro idas — e sob a trava do clube elas comiam o
 * prazo das escritas (então de 2 s).
 */
function primeiraLinhaQueLotaAula(
  aulas: AulasFuturas,
  turmas: readonly { id: string; capacidade: number; k: number }[],
): Map<string, { posicao: number; data: Date }> {
  const comCapacidade = (id: string, capacidade: number, k: number) => ({
    id,
    capacidade: capacidade - (k - 1),
  });
  const comTodos = primeirasAulasQueLotariam(
    aulas,
    turmas.map((t) => comCapacidade(t.id, t.capacidade, t.k)),
    ALUNO_NOVO,
  );
  const busca = new Map<
    string,
    { lo: number; hi: number; data: Date; capacidade: number }
  >();
  for (const t of turmas) {
    const aula = comTodos.get(t.id);
    if (aula) {
      busca.set(t.id, {
        lo: 1,
        hi: t.k,
        data: aula.data,
        capacidade: t.capacidade,
      });
    }
  }
  for (;;) {
    const abertas = [...busca].filter(([, b]) => b.lo < b.hi);
    if (abertas.length === 0) break;
    const meios = abertas.map(([id, b]) => ({
      id,
      b,
      meio: Math.floor((b.lo + b.hi) / 2),
    }));
    const lotadas = primeirasAulasQueLotariam(
      aulas,
      meios.map((m) => comCapacidade(m.id, m.b.capacidade, m.meio)),
      ALUNO_NOVO,
    );
    for (const m of meios) {
      const aula = lotadas.get(m.id);
      if (aula) {
        m.b.hi = m.meio;
        m.b.data = aula.data;
      } else {
        m.b.lo = m.meio + 1;
      }
    }
  }
  return new Map(
    [...busca].map(([id, b]) => [id, { posicao: b.hi, data: b.data }]),
  );
}

/**
 * SPEC-083/D3, itens 4 a 6 — **nível, capacidade e aula lotada**, pela ordem
 * do arquivo. Uma função só para as duas passadas: a conferência (sem trava,
 * com os dados lidos pelo cliente de fora) e a importação (com os dados lidos
 * pelo `tx`, sob a trava do clube e o `FOR UPDATE` das turmas). **A
 * conferência é aviso; a garantia é esta mesma conta refeita sob as travas.**
 * Ela não vai ao banco: recebe tudo em `DadosDaTurma` (DEF-040).
 *
 * - **nível**: o predicado de `regraDeNivel` (SPEC-089), com o efetivo da linha
 *   ou, vazio, o primeiro nível da empresa — o que inclui a linha sem nível
 *   numa turma que não é do primeiro (I4). A recusa é o texto do gestor da
 *   SPEC-075;
 * - **capacidade**: os alocados mais as linhas que vão para a turma; o erro
 *   cai na primeira linha que passa;
 * - **aula lotada**: a primeira linha que deixaria uma aula futura acima da
 *   capacidade, contando as reposições.
 *
 * Turma ausente do mapa é turma que deixou de ser ativa (ou de existir) entre
 * a conferência e a trava.
 *
 * ## Um erro por turma, e a linha recusada não toma vaga (SPEC-091, A2)
 *
 * Decisão do Israel (2026-10-28): na ordem do arquivo, **a linha recusada em
 * qualquer coluna não ocupa vaga em turma nenhuma**. A recusa por nível ou por
 * turma inativa tira a linha de todas as turmas antes da conta de vagas. Na
 * conta de vagas, quando uma turma estoura, só a primeira linha que não cabe
 * recebe erro, e **ela e as seguintes daquela turma** saem da disputa nas
 * outras turmas.
 *
 * *Como, sem rodar a regra linha a linha contra o banco:* a primeira posição
 * que não cabe numa turma depende **só de quantas linhas** vão para ela, e não
 * de quais. Pela capacidade, é a posição `livres + 1`. Pela aula, é o que a
 * `primeiraLinhaQueLotaAula` responde, porque cada aluno novo soma exatamente
 * 1 em toda aula. Daí o **limiar** de cada turma sai de uma busca só (a
 * busca binária, ~log k passos, em memória desde o DEF-040, e não uma por
 * rodada), e o resto é conta em memória, por rodadas: em cada
 * uma, entre as turmas ainda não estouradas, acha-se a MENOR linha `L*` que
 * ocupa a posição do limiar; ela recebe erro em toda turma onde é a primeira
 * que não cabe; essas turmas estouram, e as linhas delas a partir de `L*` saem
 * das outras.
 *
 * *Por que a rodada não erra:* tirar linhas `>= L*` de uma turma só mexe nas
 * posições dela depois de `L*`, e o limiar é uma posição fixa. Nenhuma turma
 * passa a estourar antes de `L*` — então o erro de `L*` é definitivo, e as
 * rodadas seguintes só acham linhas maiores. São no máximo tantas rodadas
 * quantas turmas, e nenhuma delas vai ao banco.
 */
function errosDeTurma(
  dados: DadosDaTurma,
  turmas: ReadonlyMap<string, TurmaConferida>,
  linhas: readonly LinhaNaTurma[],
  nomesDosNiveis: ReadonlyMap<string, string>,
): ErroDeImportacaoDto[] {
  const erros: ErroDeImportacaoDto[] = [];
  const erro = (l: Pick<LinhaNaTurma, 'linha' | 'coluna'>, mensagem: string) =>
    erros.push({ linha: l.linha, coluna: l.coluna, mensagem });

  const { primeiro, podeEntrar } = dados;

  /** As linhas recusadas por nível ou por turma inativa: saem de TODAS. */
  const recusadas = new Set<number>();
  /** Por turma, as linhas que passaram no nível, na ordem do arquivo. */
  const porTurma = new Map<string, LinhaNaTurma[]>();
  for (const l of linhas) {
    const turma = turmas.get(l.turmaId);
    if (!turma) {
      erro(
        l,
        `A turma "${l.turmaNome}" deixou de estar ativa depois da conferência. Confira as turmas no Admin e envie de novo.`,
      );
      recusadas.add(l.linha);
      continue;
    }
    const efetivo: NivelEfetivo | null = l.nivelId
      ? {
          id: l.nivelId,
          nome: nomesDosNiveis.get(l.nivelId) ?? 'outro nível',
          doPrimeiro: false,
        }
      : primeiro
        ? { ...primeiro, doPrimeiro: true }
        : null;
    if (!podeEntrar(turma.nivelId, efetivo)) {
      erro(
        l,
        mensagemDeNivelIncompativel(
          'gestor',
          nomesDosNiveis.get(turma.nivelId) ?? 'outro nível',
          efetivo,
        ),
      );
      recusadas.add(l.linha);
      continue;
    }
    const daTurma = porTurma.get(turma.id) ?? [];
    daTurma.push(l);
    porTurma.set(turma.id, daTurma);
  }
  // A coluna recusada pode vir DEPOIS de outra que já tinha entrado na lista
  // da sua turma: o filtro vem depois do laço, e não dentro dele.
  const candidatas = new Map<string, LinhaNaTurma[]>();
  for (const [turmaId, daTurma] of porTurma) {
    const ficam = daTurma.filter((l) => !recusadas.has(l.linha));
    if (ficam.length > 0) candidatas.set(turmaId, ficam);
  }

  /** Por turma, a posição (de 1) da primeira linha que não cabe, e por quê. */
  const limiares = new Map<
    string,
    { posicao: number; data: Date | null; livres: number }
  >();
  const paraAula: { id: string; capacidade: number; k: number }[] = [];
  for (const [turmaId, daTurma] of candidatas) {
    const turma = turmas.get(turmaId) as TurmaConferida;
    const livres = turma.capacidade - turma.alocados;
    if (daTurma.length > livres) {
      limiares.set(turmaId, {
        posicao: Math.max(livres, 0) + 1,
        data: null,
        livres,
      });
    }
    // A aula só se pergunta para as posições que a capacidade aceita: a que
    // a capacidade já recusa tem o erro dela, e mais cedo nenhuma lota.
    const k = Math.min(daTurma.length, Math.max(livres, 0));
    if (k > 0) {
      paraAula.push({ id: turmaId, capacidade: turma.capacidade, k });
    }
  }
  if (paraAula.length > 0) {
    const lotadas = primeiraLinhaQueLotaAula(dados.aulas, paraAula);
    for (const [turmaId, { posicao, data }] of lotadas) {
      const turma = turmas.get(turmaId) as TurmaConferida;
      // `posicao <= k <= livres`: antes do limiar da capacidade, se houver.
      limiares.set(turmaId, {
        posicao,
        data,
        livres: turma.capacidade - turma.alocados,
      });
    }
  }

  /** Linhas que deixaram de disputar vaga: a que estourou e as de depois. */
  const fora = new Set<number>();
  const estouradas = new Set<string>();
  for (;;) {
    const ofensores: {
      turmaId: string;
      linha: LinhaNaTurma;
      daTurma: LinhaNaTurma[];
    }[] = [];
    for (const [turmaId, todas] of candidatas) {
      const limiar = limiares.get(turmaId);
      if (!limiar || estouradas.has(turmaId)) continue;
      const daTurma = todas.filter((l) => !fora.has(l.linha));
      if (daTurma.length < limiar.posicao) continue;
      ofensores.push({
        turmaId,
        linha: daTurma[limiar.posicao - 1],
        daTurma,
      });
    }
    if (ofensores.length === 0) break;
    const menor = Math.min(...ofensores.map((o) => o.linha.linha));
    for (const o of ofensores) {
      if (o.linha.linha !== menor) continue;
      const turma = turmas.get(o.turmaId) as TurmaConferida;
      const { data, livres } = limiares.get(o.turmaId) as {
        data: Date | null;
        livres: number;
      };
      erro(
        o.linha,
        data
          ? `A aula de ${diaEMes(data)} da turma "${turma.nome}" ficaria acima da capacidade, contando as reposições marcadas. Esta é a primeira linha da planilha que não cabe nesse dia.`
          : livres <= 0
            ? `A turma "${turma.nome}" já está cheia (capacidade ${turma.capacidade}).`
            : `A turma "${turma.nome}" tem ${livres} vaga(s) livre(s), e a planilha põe ${o.daTurma.length} aluno(s) nela. Esta é a primeira linha que não cabe.`,
      );
      estouradas.add(o.turmaId);
      for (const l of o.daTurma) {
        if (l.linha >= menor) fora.add(l.linha);
      }
    }
  }
  return erros;
}

/** Uma turma como o `FOR UPDATE` da transação a devolve. */
interface TurmaTravada {
  id: string;
  nome: string;
  capacidade: number;
  nivel_id: string;
  status: string;
}

/** Uma conta com um e-mail do arquivo, lida sob a trava (SPEC-086). */
interface ContaDoEmail {
  email: string;
  companyId: string | null;
  role: string;
}

/**
 * O marcador da instrução dos dados sob a trava. Os dublês dos testes
 * unitários reconhecem a instrução por ele.
 */
export const MARCADOR_DOS_DADOS_SOB_A_TRAVA =
  'importacao: dados da conferencia sob a trava';

/**
 * DEF-040 — **tudo o que a conferência de turma lê sob as travas, numa
 * instrução só**, depois do `FOR UPDATE` das turmas: os matriculados de cada
 * turma (e daí os alocados), a chave de nível do clube, as aulas futuras e
 * as faltas e reposições delas.
 *
 * **O banco só devolve dados** (JSON), e nenhuma regra: a ocupação é a
 * `calcularOcupacao` de sempre, montada pelos mesmos `montarConjuntos` e
 * `primeirasAulasQueLotariam`; a regra de nível é a `regraDeNivel`. As formas
 * SQL do que é "aula futura" mora ao lado da forma do Prisma
 * (`sqlDasAulasFuturas`), e o teste de banco confere que concordam.
 *
 * **O primeiro nível não é lido aqui** (R4 da validação do DEF-040): ele só
 * serve à linha SEM nível, e essa linha não chega à transação desde a
 * SPEC-091/D2 — o nível vazio é recusado na conferência ("O nível é
 * obrigatório."). Lê-lo sob a trava era código morto, que nenhum teste
 * conseguia exercitar. `escreverNaTransacao` afirma a premissa antes de
 * abrir a transação.
 *
 * Eram seis a nove idas (contagem, chave, primeiro nível, aulas e três
 * conjuntos, mais quatro por passo da busca binária), todas descontadas do
 * prazo das escritas (então de 2 s).
 */
async function lerDadosSobATrava(
  tx: Prisma.TransactionClient,
  companyId: string,
  turmaIds: readonly string[],
  agora: Date,
): Promise<{ alocados: Map<string, number>; dados: DadosDaTurma }> {
  const [linha] = await tx.$queryRaw<
    {
      restringe: boolean | null;
      matriculas: { turmaId: string; alunoId: string }[];
      aulas: { id: string; data: string; turmaId: string }[];
      faltas: { ocupacaoId: string; alunoId: string }[];
      reposicoes: { ocupacaoId: string; alunoId: string }[];
    }[]
  >`
    /* ${Prisma.raw(MARCADOR_DOS_DADOS_SOB_A_TRAVA)} */
    WITH aulas AS MATERIALIZED (
      SELECT o.id, o.data, o.hora_inicio, o.origem_turma_id
        FROM ocupacoes_quadra o
       WHERE ${sqlDasAulasFuturas(companyId, turmaIds, agora)}
    )
    SELECT
      (SELECT e.nivel_restringe_acesso FROM empresas e
        WHERE e.id = ${companyId}::uuid) AS restringe,
      (SELECT coalesce(json_agg(json_build_object(
                'turmaId', ta.turma_id, 'alunoId', ta.aluno_id)), '[]'::json)
         FROM turma_alunos ta
        WHERE ta.turma_id = ANY(${[...turmaIds]}::uuid[])) AS matriculas,
      (SELECT coalesce(json_agg(json_build_object(
                'id', a.id, 'data', a.data, 'turmaId', a.origem_turma_id)
                ORDER BY a.data, a.hora_inicio, a.id), '[]'::json)
         FROM aulas a) AS aulas,
      (SELECT coalesce(json_agg(json_build_object(
                'ocupacaoId', f.ocupacao_id, 'alunoId', f.aluno_id)), '[]'::json)
         FROM faltas_avisadas f
        WHERE f.company_id = ${companyId}::uuid
          AND f.ocupacao_id IN (SELECT a.id FROM aulas a)) AS faltas,
      (SELECT coalesce(json_agg(json_build_object(
                'ocupacaoId', r.ocupacao_id, 'alunoId', r.aluno_id)), '[]'::json)
         FROM reposicoes_de_aula r
        WHERE r.company_id = ${companyId}::uuid
          AND r.ocupacao_id IN (SELECT a.id FROM aulas a)) AS reposicoes`;
  if (
    !linha ||
    !Array.isArray(linha.matriculas) ||
    !Array.isArray(linha.aulas) ||
    !Array.isArray(linha.faltas) ||
    !Array.isArray(linha.reposicoes)
  ) {
    // Uma linha sem as quatro listas é defeito desta instrução, e não "turma
    // sem aula": seguir com listas vazias conferiria menos do que se lê.
    throw new Error('importação: a leitura sob a trava não trouxe os dados');
  }

  const alocados = new Map<string, number>();
  for (const m of linha.matriculas) {
    alocados.set(m.turmaId, (alocados.get(m.turmaId) ?? 0) + 1);
  }
  // A `data` é `date` no banco e chega em JSON como `AAAA-MM-DD`: o `Date` à
  // meia-noite UTC é o que o Prisma devolve para `@db.Date`.
  const futuras = linha.aulas.map((a) => ({
    id: a.id,
    data: new Date(`${a.data}T00:00:00.000Z`),
    turmaId: a.turmaId,
  }));
  return {
    alocados,
    dados: {
      // Empresa inexistente responde "restringe", como `nivelRestringe`.
      podeEntrar: regraDeNivel(linha.restringe ?? true),
      // Nenhuma linha sem nível chega aqui (SPEC-091/D2; a premissa é
      // afirmada em `escreverNaTransacao`).
      primeiro: null,
      aulas: {
        futuras,
        conjuntos: montarConjuntos(
          futuras,
          linha.matriculas,
          linha.faltas,
          linha.reposicoes,
        ),
      },
    },
  };
}

/** Erros pela ordem do arquivo; na mesma linha, a ordem em que nasceram. */
function emOrdemDeLinha(erros: ErroDeImportacaoDto[]): ErroDeImportacaoDto[] {
  return erros
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.linha - b.e.linha || a.i - b.i)
    .map(({ e }) => e);
}

// ==========================================================================
// O que atravessa da conferência para a escrita
// ==========================================================================

interface Conferencia {
  relatorio: RelatorioDeImportacaoDto;
  nomesDosNiveis: Map<string, string>;
}

/** Uma conferência refeita sob a trava falhou: vira `422` depois do rollback. */
class RecusaSobATrava extends Error {
  constructor(readonly erros: ErroDeImportacaoDto[]) {
    super('a conferência refeita sob as travas achou erro');
  }
}

/** Uma linha pronta para escrever, com os ids gerados antes da transação. */
interface LinhaParaEscrever {
  linha: LinhaValidaDto;
  usuarioId: string;
  alunoId: string;
  senhaHash: string;
  /** A senha `pck-` da linha não convidada; nula na convidada (D5). */
  senha: string | null;
  convite: (ConvitePreparado & { id: string }) | null;
}

/** Uma linha convidada, do commit até o envio. O token cru vive só aqui. */
interface ConviteDaLinha {
  linha: number;
  conviteId: string;
  token: string;
  para: string;
  nomeDaPessoa: string;
}

function planilhaComErros(relatorio: RelatorioDeImportacaoDto) {
  return new UnprocessableEntityException({
    statusCode: 422,
    code: 'PLANILHA_COM_ERROS',
    message: `A planilha tem ${relatorio.erros.length} problema(s). Nada foi importado — corrija e envie de novo.`,
    ...relatorio,
  });
}

/**
 * D5 — o campo `convidar`: números de linha da planilha separados por
 * vírgula. Ausente ou vazio é "ninguém". Qualquer coisa que não seja número
 * de linha é `CONVIDAR_LINHA_INVALIDA`, como o número que não é linha válida:
 * adivinhar o que o Admin quis mandaria convite a quem o gestor não marcou.
 */
function lerConvidar(bruto: unknown): number[] {
  // O multipart entrega um arranjo quando o campo vem repetido: o tipo do
  // parâmetro diz `string`, e quem decide é o que chegou.
  if (bruto !== undefined && typeof bruto !== 'string') {
    throw convidarLinhaInvalida([JSON.stringify(bruto)]);
  }
  const texto = (bruto ?? '').trim();
  if (texto === '') return [];
  const partes = texto.split(',').map((p) => p.trim());
  const invalidas = partes.filter((p) => !/^\d+$/.test(p));
  if (invalidas.length > 0) {
    throw convidarLinhaInvalida(invalidas);
  }
  return [...new Set(partes.map(Number))];
}

function convidarLinhaInvalida(linhas: readonly (string | number)[]) {
  return new BadRequestException({
    statusCode: 400,
    code: 'CONVIDAR_LINHA_INVALIDA',
    message: `O campo "convidar" cita o que não é linha de aluno válida desta planilha: ${linhas.slice(0, 10).join(', ')}. Nada foi importado.`,
    linhas: linhas.map(String),
  });
}

/**
 * SPEC-091/I2 — quantos alunos **sem convite** um arquivo cria. Cada um custa um
 * bcrypt, e em Workers o processador de uma requisição tem limite. Os
 * convidados dividem um hash só (SPEC-083/D4), e por isso não contam.
 */
export const MAXIMO_SEM_CONVITE = 30;

function alunosSemConviteDemais(quantos: number) {
  return new BadRequestException({
    statusCode: 400,
    code: 'ALUNOS_SEM_CONVITE_DEMAIS',
    message: `Este arquivo tem ${quantos} alunos sem convite por e-mail, e o limite é ${MAXIMO_SEM_CONVITE} por arquivo. Marque o convite para mais alunos ou divida a planilha. Nada foi importado.`,
  });
}

/**
 * SPEC-038 — **importar alunos por planilha.**
 *
 * ## Dois passos, e a razão é o custo do engano (D2/D3)
 *
 * `conferir=true` valida e **não escreve**; sem ele, valida e escreve — e
 * qualquer erro recusa o arquivo **inteiro**.
 *
 * *Importar as boas e listar as ruins foi considerado e recusado:* deixaria o
 * gestor sem saber quais das 300 entraram, e a segunda tentativa duplicaria o
 * que já passou. Com o passo de conferência, o custo do "tudo ou nada" é zero:
 * ele confere, corrige o arquivo, importa.
 *
 * ## O relatório é por LINHA, com o número da PLANILHA (D4)
 *
 * *"O e-mail da linha 47 já existe"* é acionável; *"há e-mails repetidos"* não
 * é. E o número conta o cabeçalho, porque é o que aparece no Excel.
 *
 * ## SPEC-083 — turma, convite por e-mail, e o tempo
 *
 * A importação passou a pôr o aluno na turma da planilha (D3), pelo protocolo
 * de travas e prazo da SPEC-082 (modo `lote-novo`); a escolher, linha por
 * linha, quem recebe convite por e-mail em vez de senha (D5); e a escrever em
 * lote, por SQL cru, com o bcrypt todo **antes** da transação (D4).
 */
/**
 * **Os `code` sao LITERAIS, e nao constantes exportadas.**
 *
 * Parece pior e nao e: o gate `Docs/contrato-spec-x-codigo.py` casa o campo
 * `code` seguido de uma string literal, e confronta com o que a spec PROMETE.
 * Atras de uma constante, o codigo existe e o gate nao o ve -- e ele reprova a
 * spec dizendo "ramo morto no frontend" sobre algo que funciona.
 *
 * Foi assim que esta spec reprovou na primeira execucao do gate. E a SEGUNDA
 * reprovacao foi do comentario que explicava a primeira: ele trazia o padrao
 * escrito por extenso, e o gate o leu como um codigo chamado `X`. Escrever a
 * regra sem escrever a forma dela e o conserto.
 */
@Injectable()
export class ImportacaoDeAlunosService {
  private readonly logger = new Logger('Importacao');

  constructor(
    private readonly prisma: PrismaService,
    // SPEC-083/D3 — as linhas de convite (token, hash, impressão, validade)
    // são PREPARADAS pela regra do `AcessoService` e gravadas aqui, no SQL
    // cru da importação. Uma regra de token só para a ficha e para o lote.
    private readonly acesso: AcessoService,
    @Inject(PROVEDOR_DE_EMAIL) private readonly provedor: ProvedorDeEmail,
    @Inject(CONFIGURACAO_DOS_MODELOS)
    private readonly modelos: ConfiguracaoDosModelos,
    @Optional()
    @Inject(GANCHOS_DA_IMPORTACAO)
    private readonly ganchos: GanchosDaImportacao = {},
  ) {}

  /**
   * Lê o cabeçalho e devolve o mapa `coluna -> índice`.
   *
   * **Coluna desconhecida é ERRO, não silêncio** (D8). Ignorá-la é como uma
   * planilha com `e-mail` mal escrito é importada com todos os e-mails
   * vazios — e o gestor só descobre quando ninguém consegue entrar.
   */
  private lerCabecalho(campos: string[]): Record<Coluna, number> {
    const mapa = {} as Record<Coluna, number>;
    const desconhecidas: string[] = [];
    const repetidas: string[] = [];
    /** As posições (contando de 1, como o Excel) das colunas sem nome. */
    const semNome: number[] = [];

    campos.forEach((bruto, indice) => {
      const chave = normalizarCabecalho(bruto);
      // SPEC-091/D1 (A1 da validação de 2026-10-28) — a coluna sem nome é
      // RECUSADA, e não pulada: pulada, o que o gestor escreveu embaixo dela
      // sumia em silêncio. Vale também para o separador sobrando no fim.
      if (chave === '') {
        semNome.push(indice + 1);
        return;
      }
      const coluna = APELIDOS[chave];
      if (!coluna) {
        desconhecidas.push(bruto.trim());
        return;
      }
      // SPEC-091 — `Turma 1` e `turma1` são a mesma coluna. Ficar com a última
      // descartaria a outra em silêncio, e as turmas dela sumiriam do aluno.
      if (mapa[coluna] !== undefined) {
        repetidas.push(bruto.trim());
        return;
      }
      mapa[coluna] = indice;
    });

    if (desconhecidas.length > 0) {
      // SPEC-092/D8 — `Turma 11` em diante é desconhecida, mas o gestor
      // precisa saber que o problema é o número, e não a grafia.
      const alemDoMaximo = desconhecidas.some((d) =>
        eTurmaAlemDoMaximo(normalizarCabecalho(d)),
      )
        ? ` O máximo é turma ${MAXIMO_DE_COLUNAS_DE_TURMA}: um aluno entra em até ${MAXIMO_DE_COLUNAS_DE_TURMA} turmas pela planilha.`
        : '';
      throw new UnprocessableEntityException({
        statusCode: 422,
        code: 'COLUNA_DESCONHECIDA',
        message: `Coluna não reconhecida: ${desconhecidas.join(', ')}. As aceitas são: ${AS_ACEITAS}.${alemDoMaximo}`,
        colunas: desconhecidas,
      });
    }
    if (repetidas.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        code: 'COLUNA_REPETIDA',
        message: `Coluna repetida no cabeçalho: ${repetidas.join(', ')}. Cada coluna do modelo aparece uma vez só.`,
        colunas: repetidas,
      });
    }
    // SPEC-091/D1 — o modelo é o único aceito: as sete no cabeçalho, mesmo
    // as que a linha pode deixar vazias.
    const obrigatoriasAusentes = COLUNAS.filter((c) => mapa[c] === undefined);
    // SPEC-092/D8 — as extras vão em sequência: com `turma 6`, a `turma 4` e
    // a `turma 5` também têm de estar lá. A que falta conta como ausente, e
    // segue a mesma precedência (a coluna sem nome antes).
    const maiorExtra = COLUNAS_EXTRAS_DE_TURMA.reduce(
      (maior, c, i) => (mapa[c] !== undefined ? i : maior),
      -1,
    );
    const lacunas = COLUNAS_EXTRAS_DE_TURMA.slice(
      0,
      Math.max(maiorExtra, 0),
    ).filter((c) => mapa[c] === undefined);
    const ausentes: Coluna[] = [...obrigatoriasAusentes, ...lacunas];
    // D5 antes da ausente (R2 da validação): apagar o nome de uma das sete
    // também deixa uma ausente, e o gestor precisa saber QUAL célula é.
    if (semNome.length > 0) {
      const quais =
        semNome.length === 1
          ? `A coluna ${semNome[0]} do cabeçalho está sem nome.`
          : `As colunas ${semNome.slice(0, -1).join(', ')} e ${semNome[semNome.length - 1]} do cabeçalho estão sem nome.`;
      const oQueFazer =
        ausentes.length > 0
          ? `${ausentes.length === 1 ? 'Falta' : 'Faltam'}: ${ausentes.join(', ')}. Escreva na coluna sem nome o nome que falta (ou apague a que sobrar) e envie de novo.`
          : `Apague ${semNome.length === 1 ? 'a coluna vazia' : 'as colunas vazias'} (ou o separador sobrando no fim do cabeçalho) e envie de novo.`;
      throw new UnprocessableEntityException({
        statusCode: 422,
        code: 'COLUNA_SEM_NOME',
        message: `${quais} O modelo tem as sete colunas: ${COLUNAS.join(', ')} (e, para mais turmas, turma 4 até turma ${MAXIMO_DE_COLUNAS_DE_TURMA}, em sequência). ${oQueFazer}`,
        posicoes: semNome,
      });
    }
    const ultima = COLUNAS_EXTRAS_DE_TURMA[maiorExtra];
    const faltaNaSequencia = `o cabeçalho tem ${ultima}, e ${lacunas.length === 1 ? 'falta' : 'faltam'} ${lacunas.join(', ')}`;
    if (obrigatoriasAusentes.length > 0) {
      // Revisão de 2026-10-29: a extra que falta na sequência vai numa frase
      // própria. Na lista das do modelo, que a frase cita até a turma 3, o
      // gestor procuraria nele uma turma 4 que o modelo não tem.
      const eASequencia =
        lacunas.length > 0
          ? ` E as colunas de turma vão em sequência, sem pular número: ${faltaNaSequencia}.`
          : '';
      throw new UnprocessableEntityException({
        statusCode: 422,
        code: 'PLANILHA_SEM_CABECALHO',
        message: `A primeira linha precisa ser o cabeçalho do modelo: ${COLUNAS.join(', ')}. Faltam: ${obrigatoriasAusentes.join(', ')}.${eASequencia}`,
      });
    }
    if (lacunas.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        code: 'PLANILHA_SEM_CABECALHO',
        message: `As colunas de turma vão em sequência, sem pular número: ${faltaNaSequencia}. Acrescente ${lacunas.length === 1 ? 'a que falta' : 'as que faltam'} (pode ficar vazia) ou renumere as de depois, e envie de novo.`,
      });
    }
    return mapa;
  }

  /**
   * Valida tudo e devolve o relatório. **Não escreve nunca** — quem escreve é
   * o `importar`, e só depois de chamar isto e receber zero erros.
   */
  async conferir(
    companyId: string,
    conteudo: string,
  ): Promise<RelatorioDeImportacaoDto> {
    return (await this.conferirComContexto(companyId, conteudo)).relatorio;
  }

  private async conferirComContexto(
    companyId: string,
    conteudo: string,
  ): Promise<Conferencia> {
    const linhas = linhasComNumero(conteudo);
    if (linhas.length === 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        code: 'PLANILHA_SEM_CABECALHO',
        message: 'O arquivo está vazio.',
      });
    }

    const mapa = this.lerCabecalho(linhas[0].campos);
    /** Depois do `lerCabecalho`, são as sete e as extras em sequência — nenhuma sem nome. */
    const largura = linhas[0].campos.length;
    const dados = linhas.slice(1);
    if (dados.length === 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        code: 'PLANILHA_VAZIA',
        message:
          'A planilha tem cabeçalho e nenhuma linha de aluno. Importar zero alunos com sucesso seria uma resposta verdadeira e inútil.',
      });
    }

    /**
     * **O ponto único de leitura de célula.** Toda coluna que a importação usa
     * (nome, e-mail, telefone, nível, turma 1 a 10) passa por aqui, e é aqui
     * que sai o `'` que a exportação pôs antes de um começo de fórmula
     * (SPEC-092/D5) — antes do `trim`, porque o `'` é o primeiro caractere da
     * célula como a exportação a escreveu.
     */
    const valorDe = (campos: string[], c: Coluna): string =>
      mapa[c] === undefined
        ? ''
        : semProtecaoDeFormula(campos[mapa[c]] ?? '').trim();

    const niveis = await this.prisma.nivel.findMany({
      where: { companyId },
      select: { id: true, nome: true },
    });
    const porNome = new Map(niveis.map((n) => [normalizarNome(n.nome), n]));
    const nomesDosNiveis = new Map(niveis.map((n) => [n.id, n.nome]));

    // SPEC-083/D3, item 1 — a turma é buscada pelo nome entre as ATIVAS da
    // empresa. Só se o arquivo citar alguma: planilha sem turma não paga a
    // consulta.
    const citaTurma = dados.some(({ campos }) =>
      COLUNAS_DE_TURMA.some((c) => valorDe(campos, c) !== ''),
    );
    const ativas = citaTurma
      ? await this.prisma.turma.findMany({
          where: { companyId, status: 'ativa' },
          select: { id: true, nome: true, capacidade: true, nivelId: true },
          orderBy: [{ nome: 'asc' }, { id: 'asc' }],
        })
      : [];
    const turmasPorNome = new Map<string, typeof ativas>();
    for (const t of ativas) {
      const chave = normalizarNome(t.nome);
      turmasPorNome.set(chave, [...(turmasPorNome.get(chave) ?? []), t]);
    }

    const erros: ErroDeImportacaoDto[] = [];
    /** e-mail -> a PRIMEIRA linha em que ele apareceu (AC-008). */
    const vistos = new Map<string, number>();
    const lidas: LinhaValidaDto[] = [];
    const naTurma: LinhaNaTurma[] = [];

    const emailsDoArquivo: string[] = [];
    for (const { campos } of dados) {
      const e = valorDe(campos, 'email').toLowerCase();
      if (e !== '') emailsDoArquivo.push(e);
    }
    /**
     * **Uma consulta para todos os e-mails, e não uma por linha.**
     *
     * Uma planilha de 300 alunos viraria 300 idas ao banco — o mesmo N+1 que
     * o DEF-013 baniu três vezes neste projeto, e que voltou pelo caminho de
     * escrita na terceira.
     */
    const jaExistem = new Set(
      (
        await this.prisma.usuario.findMany({
          // SPEC-086 — conflito é conta NESTA empresa ou de gestão (com a
          // chave desligada, qualquer conta). Em lote, como antes.
          where: conflitoDeContasDaEmpresa(emailsDoArquivo, companyId),
          select: { email: true },
        })
      ).map((u) => u.email.toLowerCase()),
    );

    for (const { numero, campos } of dados) {
      const valor = (c: Coluna): string => valorDe(campos, c);
      const erro = (coluna: string, mensagem: string) =>
        erros.push({ linha: numero, coluna, mensagem });

      // SPEC-091/D1 (complemento do A1) — conteúdo depois da última coluna
      // do cabeçalho não pertence a coluna nenhuma: ignorá-lo seria perdê-lo
      // em silêncio. Um erro na linha, na primeira célula que sobrou, citando
      // todas. A célula vazia sobrando continua aceita.
      const alem = campos
        .map((c, i) => ({ posicao: i + 1, texto: c.trim() }))
        .slice(largura)
        .filter((c) => c.texto !== '');
      if (alem.length > 0) {
        erro(
          `coluna ${alem[0].posicao}`,
          `Esta linha tem conteúdo depois da última coluna do cabeçalho (${alem
            .map((c) => `coluna ${c.posicao}: "${c.texto}"`)
            .join(
              '; ',
            )}). Apague o que sobrou, mova para a coluna certa ou, se for mais uma turma, dê nome à coluna no cabeçalho (turma 4 até turma ${MAXIMO_DE_COLUNAS_DE_TURMA}, em sequência).`,
        );
      }

      const nome = valor('nome');
      const email = valor('email').toLowerCase();

      if (nome === '') erro('nome', 'O nome é obrigatório.');
      if (email === '') {
        erro('email', 'O e-mail é obrigatório.');
      } else if (!EMAIL.test(email)) {
        erro('email', `"${email}" não parece um e-mail.`);
      } else if (vistos.has(email)) {
        // AC-008: o erro vai na SEGUNDA ocorrência e cita a primeira — sem a
        // linha de origem, o gestor procura a duplicata no arquivo inteiro.
        erro(
          'email',
          `Este e-mail já aparece na linha ${vistos.get(email) as number}.`,
        );
      } else if (jaExistem.has(email)) {
        erro('email', MENSAGEM_EMAIL_JA_EXISTE);
      } else {
        vistos.set(email, numero);
      }

      // SPEC-083/I4 e ADR-026 — **nível vazio fica NULO, e nunca o id do
      // primeiro nível.** O aluno sem nível já conta como o primeiro, pela
      // regra resolvida na leitura (`nivelEfetivoDoAluno`). Gravar o id aqui
      // congelaria a ordem de hoje: o gestor reordena os níveis, e este aluno
      // continuaria no antigo primeiro (S8).
      let nivelId: string | null = null;
      let nivelValido = true;
      const nivelBruto = valor('nivel');
      // SPEC-091/D2 — o nível passou a ser obrigatório na planilha. A ADR-026
      // continua valendo para o aluno criado por outro caminho.
      if (nivelBruto === '') {
        nivelValido = false;
        erro('nivel', 'O nível é obrigatório.');
      } else {
        const achado = porNome.get(normalizarNome(nivelBruto));
        if (!achado) {
          nivelValido = false;
          erro(
            'nivel',
            niveis.length === 0
              ? `O nível "${nivelBruto}" não existe — este clube ainda não tem níveis cadastrados.`
              : `O nível "${nivelBruto}" não existe. Os cadastrados são: ${niveis.map((n) => n.nome).join(', ')}.`,
          );
        } else {
          nivelId = achado.id;
        }
      }

      // SPEC-083/D3, itens 1 a 3 — a turma pelo nome, entre as ativas. Até
      // dez por linha (SPEC-091/D3, SPEC-092/D8), cada uma conferida pela sua coluna.
      const turmasDaLinha: TurmaDaLinhaDto[] = [];
      for (const coluna of COLUNAS_DE_TURMA) {
        const turmaBruta = valor(coluna);
        if (turmaBruta === '') continue;
        const achadas = turmasPorNome.get(normalizarNome(turmaBruta)) ?? [];
        if (achadas.length === 0) {
          erro(coluna, mensagemDeTurmaInexistente(turmaBruta, ativas));
        } else if (achadas.length > 1) {
          // Escolher uma das duas seria pôr o aluno numa turma que o gestor
          // talvez não quisesse. O conserto é dele, e é de um gesto só.
          erro(
            coluna,
            `Há ${achadas.length} turmas ativas chamadas "${turmaBruta}". Renomeie uma delas no Admin para a planilha dizer qual é.`,
          );
        } else if (turmasDaLinha.some((t) => t.id === achadas[0].id)) {
          // A mesma turma duas vezes seria duas matrículas do mesmo aluno — o
          // banco recusaria a segunda, e o gestor veria um 500.
          erro(
            coluna,
            `A turma "${achadas[0].nome}" já aparece em outra coluna desta linha.`,
          );
        } else {
          const turma = { id: achadas[0].id, nome: achadas[0].nome, coluna };
          turmasDaLinha.push(turma);
          // A linha com nível inexistente já tem o erro dela, e o nível da
          // turma não tem contra o que ser conferido.
          if (nivelValido) {
            naTurma.push({
              linha: numero,
              coluna,
              turmaId: turma.id,
              turmaNome: turma.nome,
              nivelId,
            });
          }
        }
      }

      lidas.push({
        linha: numero,
        nome,
        email,
        telefone: valor('telefone') || null,
        nivelId,
        turmas: turmasDaLinha,
      });
    }

    // D3, itens 4 a 6 — nível, capacidade e aula lotada, sem trava. A linha
    // já recusada (e-mail, nome, célula além do cabeçalho, outra coluna de
    // turma) não disputa vaga: a vaga que ela tomasse daria "não cabe" a uma
    // linha correta (SPEC-091). A recusa achada DENTRO da `errosDeTurma`
    // (nível, lotação) segue a mesma regra lá dentro.
    const jaRecusadas = new Set(erros.map((e) => e.linha));
    const disputam = naTurma.filter((l) => !jaRecusadas.has(l.linha));
    if (disputam.length > 0) {
      const ids = [...new Set(disputam.map((l) => l.turmaId))];
      const alocados = await contarAlocados(this.prisma, ids);
      const turmas = new Map(
        ativas
          .filter((t) => ids.includes(t.id))
          .map((t) => [t.id, { ...t, alocados: alocados.get(t.id) ?? 0 }]),
      );
      const dados = await carregarDadosDeTurma(
        this.prisma,
        companyId,
        ids,
        disputam.some((l) => l.nivelId === null),
        new Date(),
      );
      erros.push(...errosDeTurma(dados, turmas, disputam, nomesDosNiveis));
    }

    const comErro = new Set(erros.map((e) => e.linha));
    const validas = lidas.filter((l) => !comErro.has(l.linha));
    return {
      relatorio: {
        total: dados.length,
        validas: validas.length,
        erros: emOrdemDeLinha(erros),
        linhas: validas,
      },
      nomesDosNiveis,
    };
  }

  /**
   * SPEC-038/REQ-003 e SPEC-083 — a escrita, **tudo ou nada** (INV-117,
   * INV-083g).
   *
   * 1. a conferência, sem trava; qualquer erro é `422` e nada é escrito;
   * 2. o `convidar` (D5), conferido contra as linhas válidas;
   * 3. **todo bcrypt, antes da transação** (D4): as senhas `pck-` das linhas
   *    não convidadas, em paralelo, e um hash só de segredo descartado para
   *    todas as convidadas;
   * 4. a transação: travas, conferência de turma refeita sob elas, e as
   *    quatro escritas em lote, cada uma com o prazo fixado antes (D3);
   * 5. depois do `COMMIT`, o e-mail, e o resultado gravado (D8).
   *
   * **Depois do `COMMIT` nada lança.** A senha das linhas não convidadas só
   * existe nesta resposta: um `500` aqui deixaria contas criadas com senhas
   * que ninguém viu, e a segunda tentativa recusaria todos os e-mails.
   */
  async importar(
    companyId: string,
    conteudo: string,
    opcoes: { gestorId: string; convidar?: string },
  ): Promise<ImportacaoConcluidaDto> {
    const pedidas = lerConvidar(opcoes.convidar);

    const { relatorio, nomesDosNiveis } = await this.conferirComContexto(
      companyId,
      conteudo,
    );
    if (relatorio.erros.length > 0) {
      throw planilhaComErros(relatorio);
    }

    const validas = new Set(relatorio.linhas.map((l) => l.linha));
    const fora = pedidas.filter((n) => !validas.has(n));
    if (fora.length > 0) {
      throw convidarLinhaInvalida(fora);
    }
    const convidadas = new Set(pedidas);
    const semConvite = relatorio.linhas.length - convidadas.size;
    if (semConvite > MAXIMO_SEM_CONVITE) {
      throw alunosSemConviteDemais(semConvite);
    }

    const linhas = await this.prepararLinhas(relatorio.linhas, convidadas);

    let nomeDoClube: string;
    try {
      nomeDoClube = await this.escreverNaTransacao(
        companyId,
        opcoes.gestorId,
        linhas,
        nomesDosNiveis,
      );
    } catch (erro) {
      await this.ganchos.depoisDoRollback?.(erro);
      // SPEC-086 — a espera pela trava dos e-mails vira `503`; o `55P03` das
      // travas de clube e turma continua no tradutor da borda (`409`).
      return comTraducaoDaTravaDeEmail(() =>
        this.decidirFalha(companyId, conteudo, erro),
      );
    }

    const resultados = await this.enviarConvites(
      linhas.flatMap((l) =>
        l.convite
          ? [
              {
                linha: l.linha.linha,
                conviteId: l.convite.id,
                token: l.convite.token,
                para: l.linha.email,
                nomeDaPessoa: l.linha.nome,
              },
            ]
          : [],
      ),
      nomeDoClube,
    );

    return {
      criados: linhas.map((l): AlunoImportadoDto => {
        const base = {
          linha: l.linha.linha,
          alunoId: l.alunoId,
          email: l.linha.email,
        };
        if (l.senha !== null) {
          return { ...base, senhaTemporaria: l.senha };
        }
        const r = resultados.get(l.linha.linha);
        return {
          ...base,
          convite:
            r && r.ok
              ? { email: 'enviado' }
              : {
                  email: 'falhou',
                  motivo: r && !r.ok ? r.motivo : 'indisponivel',
                },
        };
      }),
    };
  }

  /**
   * D4 — **o bcrypt todo, fora da transação.** As senhas `pck-` das linhas
   * não convidadas são calculadas em paralelo (o libuv tem 4 threads); as
   * convidadas recebem, todas, o hash de **um** segredo de 32 bytes que
   * ninguém conhece (`hashDeSegredoDescartado`) — um hash por arquivo, e não
   * por linha.
   *
   * Os ids das três tabelas também nascem aqui (`randomUUID`), e são eles que
   * encadeiam as escritas sem depender de `RETURNING` (D3, passo 4).
   */
  private async prepararLinhas(
    validas: readonly LinhaValidaDto[],
    convidadas: ReadonlySet<number>,
  ): Promise<LinhaParaEscrever[]> {
    const gerarId = (
      tabela: 'usuarios' | 'alunos' | 'convites_de_acesso',
      indice: number,
    ) => this.ganchos.gerarId?.(tabela, indice) ?? randomUUID();

    const [hashDoConvidado, senhas] = await Promise.all([
      convidadas.size > 0 ? hashDeSegredoDescartado() : Promise.resolve(null),
      Promise.all(
        validas.map(async (l) => {
          if (convidadas.has(l.linha)) return null;
          // **As MESMAS funções do cadastro individual**, e não uma cópia: a
          // validade e o custo do bcrypt são regra de segurança, e duas
          // implementações divergem no primeiro ajuste.
          const senha = gerarSenhaTemporaria();
          return { senha, hash: await bcrypt.hash(senha, BCRYPT_COST) };
        }),
      ),
    ]);

    return validas.map((linha, i) => {
      const daSenha = senhas[i];
      if (daSenha) {
        return {
          linha,
          usuarioId: gerarId('usuarios', i),
          alunoId: gerarId('alunos', i),
          senhaHash: daSenha.hash,
          senha: daSenha.senha,
          convite: null,
        };
      }
      const senhaHash = hashDoConvidado as string;
      return {
        linha,
        usuarioId: gerarId('usuarios', i),
        alunoId: gerarId('alunos', i),
        senhaHash,
        senha: null,
        // A impressão sai do hash que a linha vai gravar: é o `senha_hash`
        // desta conta no instante da emissão (INV-083c), e ninguém mais o
        // conhece até o `COMMIT`.
        convite: {
          ...this.acesso.prepararConvite({ senhaHash }),
          id: gerarId('convites_de_acesso', i),
        },
      };
    });
  }

  /**
   * SPEC-083/D3 — **a transação da importação**, pelo protocolo da SPEC-082.
   * Devolve o nome do clube, lido sob a trava, para o e-mail.
   *
   * A ordem das travas é a da spec, e é ela que evita ciclo com as matrículas:
   * 1. a trava do clube, **compartilhada**, com o prazo absoluto da
   *    importação, 6,69 s (`PRAZO_DA_IMPORTACAO_MS`, DEF-040; modo
   *    `lote-novo`, sem trava de aluno);
   * 2. as linhas referenciadas — a empresa, os níveis citados e o gestor —
   *    em `FOR KEY SHARE`, numa instrução, com o `lock_timeout` recalculado
   *    por linha;
   * 3. as turmas do arquivo, `FOR UPDATE` em ordem de `id`, também com o
   *    recálculo por linha;
   * 4. a conferência de turma refeita sob elas;
   * 5. as quatro escritas, cada uma depois do ajuste do prazo; e a reposição
   *    do `statement_timeout` antes do `COMMIT`.
   *
   * **O `timeout` é de 20 s** (D4 e SPEC-086): a espera por travas e as
   * escritas ficam presas ao prazo da importação; o resto cobre a trava de
   * e-mail e a folga (ver `TIMEOUT_DA_IMPORTACAO_MS`).
   */
  private async escreverNaTransacao(
    companyId: string,
    gestorId: string,
    linhas: readonly LinhaParaEscrever[],
    nomesDosNiveis: ReadonlyMap<string, string>,
  ): Promise<string> {
    // SPEC-091/D2 — o nível é obrigatório, e a conferência recusa o vazio. A
    // conferência sob a trava parte disso (não lê o primeiro nível): uma
    // linha sem nível aqui é defeito de programação, e não recusa ao gestor.
    if (linhas.some((l) => !l.linha.nivelId)) {
      throw new Error(
        'importação: uma linha sem nível chegou à transação (a conferência a recusa, SPEC-091/D2)',
      );
    }
    const nivelIds = [
      ...new Set(
        linhas.flatMap((l) => (l.linha.nivelId ? [l.linha.nivelId] : [])),
      ),
    ];
    const naTurma = linhas.flatMap((l) =>
      l.linha.turmas.map((t) => ({
        linha: l.linha.linha,
        coluna: t.coluna,
        turmaId: t.id,
        turmaNome: t.nome,
        nivelId: l.linha.nivelId,
      })),
    );
    // D3, passo 3 — em ordem de `id`. O texto do UUID em minúsculas ordena
    // como o `uuid` do Postgres (byte a byte), e é essa a ordem que duas
    // importações (e uma matrícula) precisam compartilhar para não fecharem
    // ciclo entre si.
    const turmaIds = [...new Set(naTurma.map((l) => l.turmaId))].sort();

    const emails = linhas.map((l) => l.linha.email);

    return this.prisma.$transaction(
      async (tx) => {
        // SPEC-086 — **os e-mails primeiro, antes de qualquer outra trava**:
        // nenhum caminho toma trava de e-mail depois de clube ou turma, e por
        // isso não há ciclo (spec, "Ordem das travas"). São dois orçamentos
        // sucessivos, declarados: até 5 s para os e-mails (o da função,
        // `PRAZO_DA_TRAVA_DE_EMAIL_MS`), e o da importação
        // (`PRAZO_DA_IMPORTACAO_MS`), que `travarNivelDaEmpresa` grava em
        // seguida, para o resto.
        await travarEmailsParaCriarConta(tx, emails);
        const lote: LoteNovo = await naEtapa(
          'travas',
          travarNivelDaEmpresa(tx, companyId, 'lote-novo'),
        );

        // DEF-040 — **do prazo que a trava do clube acabou de fixar, as
        // leituras levam três instruções** (e o ajuste, a quarta) antes da
        // primeira escrita: as referenciadas com as contas dos e-mails, as
        // turmas, e os dados da conferência de turma. Eram dez; a 167 ms por
        // ida, a escrita chegava com 1 ms de prazo e o arquivo com turma
        // levava 409 sem disputa nenhuma. O prazo é o da importação
        // (`PRAZO_DA_IMPORTACAO_MS`), contado sobre um teto de instruções da
        // trava ao `COMMIT`; o `spec-083-importacao.db-spec.ts` conta as
        // instruções e trava os dois tetos.
        //
        // A conferência de conflito vem DEPOIS da trava do clube, não antes:
        // ainda sob a trava dos e-mails (que é o que a torna correta), e sem
        // tocar `usuarios` antes do clube (FIT-057, AC-047). Ela vai na
        // instrução das referenciadas.
        const nomeDoClube = await this.travarReferenciadas(
          tx,
          companyId,
          gestorId,
          nivelIds,
          linhas,
        );

        if (this.ganchos.aoTravar) {
          const [sessao] = await tx.$queryRaw<
            { prazo: string; pid: number }[]
          >`SELECT current_setting('playck.prazo') AS prazo, pg_backend_pid() AS pid`;
          await this.ganchos.aoTravar({ ...sessao, tx });
        }

        if (turmaIds.length > 0) {
          const travadas = await this.travarTurmas(tx, companyId, turmaIds);
          const erros = await this.conferirTurmasSobATrava(
            tx,
            companyId,
            travadas,
            naTurma,
            nomesDosNiveis,
          );
          if (erros.length > 0) {
            throw new RecusaSobATrava(emOrdemDeLinha(erros));
          }
        }

        await this.escreverComPrazo(tx, 'usuarios', () =>
          this.inserirUsuarios(tx, companyId, linhas),
        );
        const criados = await this.escreverComPrazo(tx, 'alunos', () =>
          this.inserirAlunos(tx, companyId, linhas),
        );
        lote.registrarCriados(criados);

        const matriculas = linhas.flatMap((l) =>
          l.linha.turmas.map((t) => ({ turmaId: t.id, alunoId: l.alunoId })),
        );
        if (matriculas.length > 0) {
          // AC-049 — sem a trava por aluno, só se matricula quem nasceu aqui.
          lote.exigirCriados([...new Set(matriculas.map((m) => m.alunoId))]);
          await this.escreverComPrazo(tx, 'turma_alunos', () =>
            this.inserirMatriculas(tx, matriculas),
          );
        }

        const convidadas = linhas.filter((l) => l.convite);
        if (convidadas.length > 0) {
          await this.escreverComPrazo(tx, 'convites_de_acesso', () =>
            this.inserirConvites(tx, companyId, gestorId, convidadas),
          );
        }

        await naEtapa('reposicao', tx.$queryRaw(REPOSICAO_DO_TIMEOUT));
        return nomeDoClube;
      },
      { timeout: TIMEOUT_DA_IMPORTACAO_MS },
    );
  }

  /**
   * D3, passo 2 (D2b da SPEC-082) — **as linhas que as escritas vão
   * referenciar, travadas antes**: a empresa, os níveis citados e o gestor
   * (`criado_por_id` dos convites), em `FOR KEY SHARE`. Uma instrução, com o
   * `lock_timeout` recalculado num `LATERAL` que depende de cada linha — a
   * checagem de FK das escritas acha a linha já travada pela própria
   * transação, e não espera com um valor antigo.
   *
   * **Na mesma instrução, as contas dos e-mails do arquivo** (SPEC-086, a
   * conferência sob a trava; DEF-040 a trouxe para cá, para não pagar uma ida
   * só por ela). O banco devolve toda conta com um e-mail do arquivo — o que é
   * comum aos dois ramos da chave `EMAIL_EM_VARIAS_EMPRESAS` — e
   * `contaEmConflitoNaEmpresa` decide qual é conflito, a mesma regra do
   * filtro da conferência de fora. O conflito recusa antes de tudo, como
   * quando era uma instrução própria e vinha primeiro.
   *
   * Um nível que sumiu entre a conferência e a trava (o catálogo de níveis
   * trava exclusiva, e espera esta; mas pode ter apagado antes dela) vira erro
   * nas linhas que o citam, e não um `23503` no meio do lote.
   */
  private async travarReferenciadas(
    tx: Prisma.TransactionClient,
    companyId: string,
    gestorId: string,
    nivelIds: readonly string[],
    linhas: readonly LinhaParaEscrever[],
  ): Promise<string> {
    const tabelas = ['empresa', ...nivelIds.map(() => 'nivel'), 'usuario'];
    const ids = [companyId, ...nivelIds, gestorId];
    const emails = linhas.map((l) => l.linha.email);
    const achadas = await naEtapa(
      'referenciadas',
      tx.$queryRaw<
        {
          tabela: string;
          achado: string | null;
          empresa_nome: string | null;
          contas: ContaDoEmail[] | null;
        }[]
      >`
      SELECT ref.tabela, coalesce(e.id, n.id, u.id)::text AS achado,
             e.nome AS empresa_nome, c.contas
        FROM unnest(${tabelas}::text[], ${ids}::uuid[])
               WITH ORDINALITY AS ref(tabela, id, ord)
        CROSS JOIN LATERAL (SELECT set_config('lock_timeout', ${RESTO_DO_PRAZO}, true) AS cfg
                             WHERE ref.id IS NOT NULL) r
        LEFT JOIN LATERAL (SELECT e2.id, e2.nome FROM empresas e2
                            WHERE ref.tabela = 'empresa' AND e2.id = ref.id
                              AND r.cfg IS NOT NULL
                            FOR KEY SHARE) e ON true
        LEFT JOIN LATERAL (SELECT n2.id FROM niveis n2
                            WHERE ref.tabela = 'nivel' AND n2.id = ref.id
                              AND n2.company_id = ${companyId}::uuid
                              AND r.cfg IS NOT NULL
                            FOR KEY SHARE) n ON true
        LEFT JOIN LATERAL (SELECT u2.id FROM usuarios u2
                            WHERE ref.tabela = 'usuario' AND u2.id = ref.id
                              AND u2.company_id = ${companyId}::uuid
                              AND r.cfg IS NOT NULL
                            FOR KEY SHARE) u ON true
        LEFT JOIN LATERAL (SELECT json_agg(json_build_object(
                                    'email', u3.email,
                                    'companyId', u3.company_id,
                                    'role', u3.role)) AS contas
                             FROM usuarios u3
                            WHERE ref.ord = 1
                              AND u3.email = ANY(${emails}::text[])) c ON true
       ORDER BY ref.ord`,
    );

    const contas = achadas.find((a) => a.tabela === 'empresa')?.contas ?? [];
    const emConflito = new Set(
      contas
        .filter((c) => contaEmConflitoNaEmpresa(c, companyId))
        .map((c) => c.email.toLowerCase()),
    );
    if (emConflito.size > 0) {
      throw new RecusaSobATrava(
        linhas
          .filter((l) => emConflito.has(l.linha.email.toLowerCase()))
          .map((l) => ({
            linha: l.linha.linha,
            coluna: 'email',
            mensagem: MENSAGEM_EMAIL_JA_EXISTE,
          })),
      );
    }

    const empresa = achadas.find((a) => a.tabela === 'empresa');
    const gestor = achadas.find((a) => a.tabela === 'usuario');
    if (!empresa?.achado || !gestor?.achado) {
      // O token traz a empresa e o gestor; sumir um dos dois aqui é estado
      // impossível, e não uma recusa ao gestor.
      throw new Error(
        'importação: a empresa ou o gestor do token não existe mais',
      );
    }
    const presentes = new Set(
      achadas
        .filter((a) => a.tabela === 'nivel' && a.achado)
        .map((a) => a.achado),
    );
    const sumidos = nivelIds.filter((id) => !presentes.has(id));
    if (sumidos.length > 0) {
      throw new RecusaSobATrava(
        linhas
          .filter((l) => l.linha.nivelId && sumidos.includes(l.linha.nivelId))
          .map((l) => ({
            linha: l.linha.linha,
            coluna: 'nivel',
            mensagem:
              'O nível desta linha foi apagado depois da conferência. Confira os níveis no Admin e envie de novo.',
          })),
      );
    }
    return empresa.empresa_nome ?? '';
  }

  /**
   * D3, passo 3 — **as turmas do arquivo, `FOR UPDATE` em ordem de `id`**,
   * numa instrução, com o `lock_timeout` recalculado por linha (a forma "duas
   * linhas numa instrução" das pré-provas da SPEC-082): esperar a primeira
   * turma não dá à segunda o prazo inteiro de novo.
   *
   * Devolve as turmas como a trava as viu, com o status. O que se conta nelas
   * é lido depois, numa instrução própria (`lerDadosSobATrava`): uma leitura
   * na mesma instrução do `FOR UPDATE` usaria a fotografia de antes da
   * espera, e não veria a matrícula que a turma esperou terminar.
   */
  private async travarTurmas(
    tx: Prisma.TransactionClient,
    companyId: string,
    turmaIds: readonly string[],
  ): Promise<TurmaTravada[]> {
    return naEtapa(
      'turmas',
      tx.$queryRaw<TurmaTravada[]>`
      SELECT t.id::text AS id, t.nome, t.capacidade, t.nivel_id::text AS nivel_id,
             t.status::text AS status
        FROM unnest(${[...turmaIds]}::uuid[]) WITH ORDINALITY AS d(id, ord)
        CROSS JOIN LATERAL (SELECT set_config('lock_timeout', ${RESTO_DO_PRAZO}, true) AS cfg
                             WHERE d.id IS NOT NULL) r
        CROSS JOIN LATERAL (SELECT t2.id, t2.nome, t2.capacidade, t2.nivel_id, t2.status
                              FROM turmas t2
                             WHERE t2.id = d.id AND t2.company_id = ${companyId}::uuid
                               AND r.cfg IS NOT NULL
                             FOR UPDATE) t
       ORDER BY d.ord`,
    );
  }

  /**
   * D3, passo 4 — **a conferência de turma refeita sob as travas**: a mesma
   * `errosDeTurma` da conferência de fora, com os dados lidos agora, numa
   * instrução (`lerDadosSobATrava`). Só as turmas ainda ativas entram; a que
   * deixou de ser ativa fica fora do mapa, e a `errosDeTurma` a recusa.
   */
  private async conferirTurmasSobATrava(
    tx: Prisma.TransactionClient,
    companyId: string,
    travadas: readonly TurmaTravada[],
    naTurma: readonly LinhaNaTurma[],
    nomesDosNiveis: ReadonlyMap<string, string>,
  ): Promise<ErroDeImportacaoDto[]> {
    const ativas = travadas.filter((t) => t.status === 'ativa');
    const { alocados, dados } = await lerDadosSobATrava(
      tx,
      companyId,
      ativas.map((t) => t.id),
      new Date(),
    );
    const turmas = new Map(
      ativas.map((t) => [
        t.id,
        {
          id: t.id,
          nome: t.nome,
          capacidade: t.capacidade,
          nivelId: t.nivel_id,
          alocados: alocados.get(t.id) ?? 0,
        },
      ]),
    );
    return errosDeTurma(dados, turmas, naTurma, nomesDosNiveis);
  }

  /**
   * D3, passo 4 — **uma escrita, com o prazo fixado imediatamente antes.** O
   * ajuste e a escrita são duas instruções, e cada uma é marcada com a sua
   * etapa: o `57014` do ajuste, o da escrita e o da reposição são todos 409
   * com o texto I6, mas a prova (AC-051) registra qual foi.
   *
   * A escrita é um `thunk`, e não uma promessa: o Prisma só manda a instrução
   * quando a promessa é criada, e ela tem de sair depois do ajuste.
   */
  private async escreverComPrazo<T>(
    tx: Prisma.TransactionClient,
    etapa: EtapaDeEscrita,
    escrita: () => Promise<T>,
  ): Promise<T> {
    await naEtapa('ajuste', tx.$queryRaw(AJUSTE_DO_PRAZO));
    const inicio = performance.now();
    const resultado = await naEtapa(etapa, escrita());
    this.ganchos.aoMedirEscrita?.(etapa, performance.now() - inicio);
    return resultado;
  }

  /**
   * As escritas são SQL cru em lote — `INSERT … SELECT … FROM unnest(…)`, uma
   * instrução por tabela — e **não** a API de modelo: ela não carrega o `WITH`
   * que recalcula o `lock_timeout` com o marcador `playck.prazo`, que o gate da
   * SPEC-082 procura em toda escrita (DOR-083-R2-03).
   */
  private async inserirUsuarios(
    tx: Prisma.TransactionClient,
    companyId: string,
    linhas: readonly LinhaParaEscrever[],
  ): Promise<void> {
    // INV-008 força a troca no primeiro acesso — a mesma regra do cadastro
    // individual, e a razão de a senha poder sair na resposta uma única vez.
    // A conta convidada também nasce com `senha_temporaria`: o link exige
    // isso (D7), e a senha dela ninguém conhece (D4).
    //
    // As três datas de `usuarios` são TIMESTAMP(3) SEM fuso, e a API de modelo
    // — o cadastro individual, e esta importação antes da SPEC-083 — grava
    // nelas o instante em UTC (o `created_at` e o `@updatedAt` ela mesma
    // preenche). Um `timestamptz` atribuído à coluna seria convertido pelo
    // `TimeZone` da SESSÃO: em `America/Sao_Paulo` a senha temporária
    // valeria 3 h a menos que a do cadastro individual (AC-018 — "idêntica à
    // de hoje"). Daí o `AT TIME ZONE 'UTC'` explícito nas três, e o
    // `created_at` escrito aqui em vez de deixado ao `DEFAULT` do banco, que
    // tem o mesmo deslocamento.
    //
    // **As linhas entram em ordem de e-mail, e não na do arquivo** (TASK-005c).
    // O `INSERT` em lote toma as entradas de `usuarios_email_key` uma a uma, e
    // cada e-mail que outra transação acabou de inserir (sem `COMMIT`) faz
    // esta esperar por ela. Duas importações com os mesmos e-mails em ordens
    // opostas — de clubes diferentes, ou do mesmo clube sem turma em comum,
    // que nenhuma trava serializa — fechavam um ciclo: a primeira segurava
    // `a` e esperava `b`, a segunda segurava `b` e esperava `a`, e o Postgres
    // derrubava uma com `40P01`, que não tem tradução e subia `500`. Com as
    // duas na mesma ordem total, quem espera nunca segura um e-mail maior que
    // aquele por que espera: uma só espera a outra, e a perdedora recebe o
    // `23505` da etapa de `usuarios`, que a D3 já decide (o `422` refeito).
    //
    // A ordem sai daqui, comparando o e-mail já normalizado (minúsculas, sem
    // espaço) por unidade de código — e não de um `ORDER BY` do banco, que
    // dependeria da collation; as duas importações rodam o mesmo código, e é
    // isso que basta. O `WITH ORDINALITY … ORDER BY` só deixa explícito, no
    // SQL, que a ordem do arranjo é a de inserção.
    //
    // As outras três escritas não precisam disto: as chaves delas são ids
    // novos desta transação (aluno, matrícula do aluno novo, token novo), e
    // nenhuma outra transação insere a mesma entrada de índice.
    const emOrdem = [...linhas].sort((a, b) =>
      a.linha.email < b.linha.email
        ? -1
        : a.linha.email > b.linha.email
          ? 1
          : 0,
    );
    const expiraEm = senhaTemporariaExpiraEm();
    const gravados = await tx.$executeRaw`
      WITH ${CTE_DO_PRAZO}
      INSERT INTO usuarios (id, email, senha_hash, nome, telefone, role, company_id,
                            senha_temporaria, senha_temporaria_expira_em,
                            created_at, updated_at)
      SELECT d.id, d.email, d.senha_hash, d.nome, nullif(d.telefone, ''),
             'aluno'::usuario_role, ${companyId}::uuid, true,
             (${expiraEm}::timestamptz AT TIME ZONE 'UTC'),
             (now() AT TIME ZONE 'UTC'), (now() AT TIME ZONE 'UTC')
        FROM unnest(${emOrdem.map((l) => l.usuarioId)}::uuid[],
                    ${emOrdem.map((l) => l.linha.email)}::text[],
                    ${emOrdem.map((l) => l.senhaHash)}::text[],
                    ${emOrdem.map((l) => l.linha.nome)}::text[],
                    ${emOrdem.map((l) => l.linha.telefone ?? '')}::text[])
               WITH ORDINALITY AS d(id, email, senha_hash, nome, telefone, ord)
       WHERE ${DEPOIS_DO_PRAZO}
       ORDER BY d.ord`;
    exigirGravadas('usuarios', gravados, linhas.length);
  }

  /** Devolve os ids que o `INSERT` gravou — o que o `LoteNovo` cobra. */
  private async inserirAlunos(
    tx: Prisma.TransactionClient,
    companyId: string,
    linhas: readonly LinhaParaEscrever[],
  ): Promise<string[]> {
    // Foi o CLUBE que trouxe estas pessoas: elas não pedem para entrar, já
    // entraram. Mesmo raciocínio do convite (AC-014 da SPEC-009). E o nível
    // vazio vai NULO (S8, ver a conferência).
    //
    // `alunos.created_at` é TIMESTAMP(3) sem fuso, como as de `usuarios`, e é
    // a ordem da lista de alunos (`StudentsService`): deixado ao `DEFAULT`, o
    // importado nasceria, numa sessão fora de UTC, horas "mais velho" que o
    // cadastrado à mão no mesmo minuto. Daí o UTC explícito (ver
    // `inserirUsuarios`).
    const gravados = await tx.$queryRaw<{ id: string }[]>`
      WITH ${CTE_DO_PRAZO}
      INSERT INTO alunos (id, usuario_id, company_id, nivel_id, vinculo,
                          created_at)
      SELECT d.id, d.usuario_id, ${companyId}::uuid,
             nullif(d.nivel_id, '')::uuid, 'aprovado'::vinculo_aluno,
             (now() AT TIME ZONE 'UTC')
        FROM unnest(${linhas.map((l) => l.alunoId)}::uuid[],
                    ${linhas.map((l) => l.usuarioId)}::uuid[],
                    ${linhas.map((l) => l.linha.nivelId ?? '')}::text[])
               AS d(id, usuario_id, nivel_id)
       WHERE ${DEPOIS_DO_PRAZO}
      RETURNING id::text AS id`;
    exigirGravadas('alunos', gravados.length, linhas.length);
    return gravados.map((g) => g.id);
  }

  private async inserirMatriculas(
    tx: Prisma.TransactionClient,
    matriculas: readonly { turmaId: string; alunoId: string }[],
  ): Promise<void> {
    // A turma já é desta transação, pelo `FOR UPDATE`; o aluno nasceu nela.
    // Nenhuma das duas FKs espera. `turma_alunos.created_at` também é
    // TIMESTAMP sem fuso: o instante vai em UTC, como a API de modelo grava.
    const gravados = await tx.$executeRaw`
      WITH ${CTE_DO_PRAZO}
      INSERT INTO turma_alunos (id, turma_id, aluno_id, created_at)
      SELECT gen_random_uuid(), d.turma_id, d.aluno_id,
             (now() AT TIME ZONE 'UTC')
        FROM unnest(${matriculas.map((m) => m.turmaId)}::uuid[],
                    ${matriculas.map((m) => m.alunoId)}::uuid[])
               AS d(turma_id, aluno_id)
       WHERE ${DEPOIS_DO_PRAZO}`;
    exigirGravadas('turma_alunos', gravados, matriculas.length);
  }

  private async inserirConvites(
    tx: Prisma.TransactionClient,
    companyId: string,
    gestorId: string,
    linhas: readonly LinhaParaEscrever[],
  ): Promise<void> {
    const convites = linhas.map(
      (l) => l.convite as ConvitePreparado & { id: string },
    );
    // Só o sha256 do token vai ao banco (D6); o token cru fica na memória até
    // o envio, depois do `COMMIT` (INV-083f).
    const gravados = await tx.$executeRaw`
      WITH ${CTE_DO_PRAZO}
      INSERT INTO convites_de_acesso (id, company_id, usuario_id, criado_por_id,
                                      token_hash, impressao_credencial, expira_em)
      SELECT d.id, ${companyId}::uuid, d.usuario_id, ${gestorId}::uuid,
             d.token_hash, d.impressao, d.expira_em::timestamptz
        FROM unnest(${convites.map((c) => c.id)}::uuid[],
                    ${linhas.map((l) => l.usuarioId)}::uuid[],
                    ${convites.map((c) => c.tokenHash)}::text[],
                    ${convites.map((c) => c.impressaoCredencial)}::text[],
                    ${convites.map((c) => c.expiraEm.toISOString())}::text[])
               AS d(id, usuario_id, token_hash, impressao, expira_em)
       WHERE ${DEPOIS_DO_PRAZO}`;
    exigirGravadas('convites_de_acesso', gravados, linhas.length);
  }

  /**
   * SPEC-083/D3, passo 5 — **o que responder depois do rollback.**
   *
   * - conferência refeita sob a trava que achou erro ⇒ `422` com o relatório
   *   refeito agora (o estado que a trava viu já está confirmado); se ele
   *   voltar limpo, o que a trava viu;
   * - **`23505` na etapa de `usuarios`** ⇒ a conferência é refeita fora da
   *   transação, e só um **erro de e-mail** nela vira `422`: a corrida em que
   *   outra transação criou a conta. Sem ele (uma colisão de `id`, por
   *   exemplo), o erro original sobe como `500`, mesmo com erro de turma no
   *   relatório (AC-053);
   * - **`23505` em qualquer outra etapa** ⇒ `500`, sem refazer a conferência.
   *   Nessas tabelas nenhuma unicidade colide numa importação correta (ids
   *   novos, token aleatório): uma colisão ali é defeito, e não se mascara
   *   (AC-052);
   * - o resto sobe como veio, para a tradução da borda.
   *
   * **A causa é a etapa marcada, e nunca o texto do erro** — e a importação
   * não usa o tradutor da ficha (D9).
   */
  private async decidirFalha(
    companyId: string,
    conteudo: string,
    erro: unknown,
  ): Promise<never> {
    if (erro instanceof RecusaSobATrava) {
      const refeita = await this.conferir(companyId, conteudo);
      if (refeita.erros.length > 0) throw planilhaComErros(refeita);
      const linhas = refeita.linhas.filter(
        (l) => !erro.erros.some((e) => e.linha === l.linha),
      );
      throw planilhaComErros({
        ...refeita,
        erros: erro.erros,
        linhas,
        validas: linhas.length,
      });
    }
    // SPEC-086 — o `EXCLUDE` de gestão × aluno chega pelo SQL cru como
    // `23P01`, na mesma etapa: a mesma decisão do `23505`.
    const sqlstate = sqlstateDoErro(erro);
    if (
      (sqlstate === '23505' || sqlstate === '23P01') &&
      etapaDaImportacao(erro) === 'usuarios'
    ) {
      const refeita = await this.conferir(companyId, conteudo);
      const deEmail = refeita.erros.some(
        (e) => e.coluna === 'email' && e.mensagem === MENSAGEM_EMAIL_JA_EXISTE,
      );
      if (deEmail) throw planilhaComErros(refeita);
    }
    throw erro;
  }

  /**
   * D8 — **o e-mail, depois do `COMMIT`, e o resultado gravado.** Um envio de
   * dentro da transação, que depois desfizesse, levaria um link para um
   * convite que não existe.
   *
   * Em lote: a porta parte em blocos de 100, com uma chave de idempotência por
   * bloco (AC-032). O modelo e o link são os da ficha
   * (`renderizarConviteDeAcesso`, `URL_CLIENTE` da configuração — nada daqui
   * recebe a requisição, INV-083e).
   *
   * **Nada aqui lança:** a porta não lança por contrato, e a gravação do
   * resultado que falhar deixa o convite sem resultado — a ficha mostra
   * `falhou` com `sem_confirmacao` (D9), e a resposta segue com as senhas.
   */
  private async enviarConvites(
    convites: readonly ConviteDaLinha[],
    nomeDoClube: string,
  ): Promise<Map<number, ResultadoDoEnvio>> {
    const porLinha = new Map<number, ResultadoDoEnvio>();
    if (convites.length === 0) return porLinha;

    let resultados: ResultadoDoEnvio[];
    try {
      resultados = await this.provedor.enviarLote(
        convites.map((c) =>
          renderizarConviteDeAcesso(this.modelos, {
            conviteId: c.conviteId,
            token: c.token,
            para: c.para,
            nomeDoClube,
            nomeDaPessoa: c.nomeDaPessoa,
          }),
        ),
      );
    } catch {
      // A porta não lança (D8); se lançar, é defeito do adaptador, e as
      // contas já existem. Vale como provedor fora do ar.
      resultados = convites.map(() => ({
        ok: false,
        motivo: 'indisponivel',
      }));
    }

    const agora = new Date();
    const grupos = new Map<string, string[]>();
    convites.forEach((c, i) => {
      const r = resultados[i] ?? { ok: false, motivo: 'indisponivel' };
      porLinha.set(c.linha, r);
      const chave = r.ok ? 'enviado' : r.motivo;
      grupos.set(chave, [...(grupos.get(chave) ?? []), c.conviteId]);
    });

    for (const [chave, ids] of grupos) {
      try {
        await this.prisma.conviteDeAcesso.updateMany({
          where: { id: { in: ids } },
          data:
            chave === 'enviado'
              ? { emailResultado: 'enviado', emailMotivo: null, emailEm: agora }
              : {
                  emailResultado: 'falhou',
                  emailMotivo: chave,
                  emailEm: agora,
                },
        });
      } catch {
        // Sem o resultado gravado, a ficha diz `sem_confirmacao` — que é a
        // verdade sobre o que o banco sabe.
        this.logger.warn({
          evento: 'resultado_do_convite_nao_gravado',
          quantidade: ids.length,
        });
      }
      if (chave !== 'enviado') {
        // Só ids e o motivo. Nunca destinatário, link ou token (INV-083f).
        this.logger.warn({
          evento: 'convite_de_acesso_nao_enviado',
          motivo: chave,
          conviteIds: ids,
        });
      }
    }
    return porLinha;
  }
}

/** A mensagem de turma não achada, com até 10 ativas (D3, item 2). */
function mensagemDeTurmaInexistente(
  bruta: string,
  ativas: readonly { nome: string }[],
): string {
  if (ativas.length === 0) {
    return `A turma "${bruta}" não existe — este clube não tem turma ativa.`;
  }
  const nomes = ativas.slice(0, TETO_DE_TURMAS_NA_MENSAGEM).map((t) => t.nome);
  const resto = ativas.length - nomes.length;
  return (
    `A turma "${bruta}" não existe entre as turmas ativas. As ativas são: ${nomes.join(', ')}` +
    (resto > 0 ? ` e mais ${resto}.` : '.')
  );
}

/**
 * Toda escrita grava exatamente as linhas que mandou. O `WHERE` do prazo é
 * sempre verdadeiro; uma contagem diferente é defeito, e desfaz tudo.
 */
function exigirGravadas(
  tabela: EtapaDeEscrita,
  gravadas: number,
  esperadas: number,
): void {
  if (gravadas !== esperadas) {
    throw new Error(
      `importação: ${tabela} gravou ${gravadas} de ${esperadas} linha(s)`,
    );
  }
}

export type TransacaoDeImportacao = Prisma.TransactionClient;
