# ARCHITECTURE — `back` (PlayCK)

**Fonte: análise direta do código.** Data: **2026-10-30** (era 2026-10-29).

**SPEC-093, na branch `spec-093-restricao-de-nivel-no-admin` (sobre o `main` em
`16f9950`), 2026-10-30.** Conferidos por comando: **63 migrations** (`ls -d
prisma/migrations/*/`; +1, `20261030120000_spec093_clube_novo_liberado`), **45
modelos e 19 enums** (sem mudança), **129 caminhos / 178 operações** no
`openapi.json` (sem mudança: só o campo `nivelRestringeAcesso` em
`UpdateMinhaEmpresaDto`). A migration só troca o `DEFAULT` de
`empresas.nivel_restringe_acesso` para `false`; nenhuma linha muda. Ver "O
clube escolhe (SPEC-089)".

**SPEC-092, na branch `spec-092-exportar-alunos` (sobre o `main` em `0ed8861`),
2026-10-29.** Conferidos por comando: **129 caminhos / 178 operações** no
`openapi.json` (lido por `node`; o do `main`, 128 / 177): `GET
/api/v1/students/exportar`, que devolve `text/csv`. **Nenhuma migration,
nenhum modelo, nenhum enum.** Ver "A exportação de alunos (SPEC-092)", na
seção 5.

**SPEC-090, na branch `spec090/esqueci-senha` (sobre o `main` em `f13013e`),
2026-10-26.** Conferidos por comando: **62 migrations** (`ls -d
prisma/migrations/*/`; +1, `20261026120000_spec090_redefinicao_de_senha`; o
`main` tem 61), **45 modelos e 19 enums** (`^model`/`^enum` no `schema.prisma`;
+2 modelos, `PedidoDeRedefinicao` e `ContaDaRedefinicao`, nenhum enum — o
`resultado_do_email` da SPEC-083 é reusado), **128 caminhos / 177 operações** no
`openapi.json` (lido por `node`; o do `main`, 125 / 174): `POST
/api/v1/auth/esqueci-senha`, `GET /api/v1/public/redefinicao/{token}` e `POST
/api/v1/public/redefinicao`. A migration tem **2 `CREATE TABLE` e nenhum
`CREATE TRIGGER`** (`grep -ci`). Ver "O esqueci minha senha (SPEC-090)", no fim
da seção 10.

**SPEC-089, na branch `spec089/nivel-opcional` (sobre o `main` em `7074aea`),
2026-10-25.** Conferidos por comando: **61 migrations** (`ls -d
prisma/migrations/*/`; +1, `20261025120000_spec089_nivel_restringe_acesso`),
**43 modelos e 19 enums** (sem mudança), **125 caminhos / 174 operações** no
`openapi.json` (sem mudança: só um campo novo em `MinhaEmpresaResponseDto`). A
migration cria **uma coluna** (`empresas.nivel_restringe_acesso`, `boolean NOT
NULL DEFAULT true`). Ver "O clube escolhe (SPEC-089)" dentro da seção "O nível
decide o acesso".

**SPEC-086, na branch `spec-086/mesmo-email` (sobre o `main` em `b748fa8`, com a
SPEC-085), 2026-10-08.** Conferidos por comando: **60 migrations**
(`ls -d prisma/migrations/*/`; +1, `20261008120000_spec086_email_por_empresa`),
**43 modelos e 19 enums** (sem mudança), **125 caminhos / 174 operações** no
`openapi.json` (+1 caminho, `POST /api/v1/auth/login/escolher`; o `main` tinha
124 / 173). A migration troca `usuarios_email_key` por três regras —
`usuarios_company_id_email_key`, o índice parcial `usuarios_email_gestao_key` e o
`EXCLUDE` `usuarios_email_gestao_excl` — e cria a **função**
`travar_emails_para_criar_conta(bigint[], integer)`. **O Prisma não expressa o
índice parcial nem o `EXCLUDE`**: a migration é a fonte de verdade deles (como os
índices parciais da 074 e da 083). Ver a seção "O mesmo e-mail em mais de uma
empresa (SPEC-086)", no fim da seção 10.

**SPEC-081, na branch `spec081/o-custo-de-cada-requisicao` (sobre o `main` em
`994a091`, que já tem a 082 e a 083), 2026-10-04 — nenhum número estrutural
mudou.** Conferidos por comando no worktree da branch: **59 migrations**
(`ls -d prisma/migrations/*/`), **43 modelos e 19 enums** (`^model`/`^enum` no
`schema.prisma`), **124 caminhos / 172 operações** (`openapi.json`, lido por
`node`) — os mesmos do bloco abaixo; `git diff --stat 994a091..HEAD -- prisma
openapi.json` sai vazio. O que mudou é de **forma do custo**, e está na seção
"O custo de cada requisição (SPEC-081)", no fim da seção 10: o refresh token
em SHA-256 (com o bcrypt aceito só para linha legada, por 7 dias), o portão do
`JwtAuthGuard` em uma ida ao banco, o pool registrado na subida e as presenças
contadas por ocorrência.

**Números de 2026-10-04, no `main` com a SPEC-083 mergeada (back#164 →
`994a091`, no ar). Conferidos por comando:**
**59 migrations**, **124 caminhos / 172 operações** no `openapi.json`, **43
modelos e 19 enums** no `schema.prisma`. **Derivados da migration, e não lidos
de um banco: 44 tabelas e 25 triggers** não-internas (os 43 e 25 do bloco de
2026-09-28 desta planta, mais o que a migration nova cria) —
**a conferir em banco** (`pg_tables`, `pg_trigger`) quando o Postgres local
estiver livre.

*Mudou: **+1 migration** (`20261003120000_spec083_convites_de_acesso`), **+1
tabela** (`convites_de_acesso`), **+1 enum** (`resultado_do_email`), **nenhum
trigger**, **+4 caminhos / +6 operações** (`/public/ativacao/{token}` `GET`,
`/public/ativacao` `POST`, e `GET`/`POST` de `/students/{id}/convite-de-acesso`
e `/teachers/{id}/convite-de-acesso`). Como: `ls -d prisma/migrations/*/`
(59; o `main` tem 58); `^model`/`^enum` no `schema.prisma` (43/19; o `main`,
42/18); caminhos e operações lidos do `openapi.json` por `node` (124/172; o do
`main`, 120/166). **Tabelas e triggers foram somados pela migration, e não
lidos de um banco** — ela tem um `CREATE TABLE` e nenhum `CREATE TRIGGER`
(`grep -ci` na migration: 1 e 0) —,
porque outra leva roda suítes contra o Postgres local nesta máquina. A seção
"O convite de acesso por e-mail", na seção 10, diz o que mudou.*

*A SPEC-082 (no ar em `ff0c9f5`) não somou nada nesta conta: nenhuma migration,
nenhum caminho; o `openapi.json` dela muda respostas e enums de rotas que já
existiam.*

**Números conferidos por comando em 2026-09-28, na branch do Back B da SPEC-079
(`spec079/back-b`):** **58 migrations, 43 tabelas, 25 triggers** não-internas,
**120 caminhos / 166 operações** no `openapi.json`.

*Mudou: **+1 migration** (`20260929120000_spec079_turma_nivel_not_null`: repete
a atribuição do primeiro nível, sob a trava, e faz o `SET NOT NULL`), e o
`openapi.json` sem caminho novo — oito schemas de turma deixam de dizer que o
nível pode ser nulo, e `CreateClassDto.nivelId` vira obrigatório (AC-013).*

**Números conferidos por comando em 2026-09-28, na branch do Back A da SPEC-079
(`spec079/back-a`, empilhada sobre a `spec078/avisos`):** **57 migrations, 43
tabelas, 25 triggers** não-internas, **120 caminhos / 166 operações** no
`openapi.json` — os mesmos comandos, num banco com as 57 aplicadas.

*Mudou: **+2 migrations**, e nada mais na contagem. A da SPEC-078
(`20260928120000_spec078_gesto_do_aluno`) é um índice parcial e um CHECK em
`notificacoes`; a migração A da SPEC-079
(`20260928180000_spec079_niveis_e_primeiro_nivel`) é só **dados**, sob a trava
de nível da empresa. Nenhuma rota nova: a SPEC-079 muda o que `POST`/`PATCH
/classes` **aceitam** e o que `DELETE /levels/{id}` **recusa**, e o contrato
OpenAPI só muda no M3, junto com o `NOT NULL`. A seção "O nível decide o acesso"
diz o que mudou.*

**Números conferidos por comando em 2026-09-26, na branch da SPEC-076
(`spec076/chamada`):** **55 migrations, 43 tabelas, 25 triggers** não-internas,
**120 caminhos / 166 operações** no `openapi.json` (`ls -d prisma/migrations/*/`;
`pg_tables` sem `_prisma_migrations` e `pg_trigger` sem as internas, num banco
com as 55 aplicadas).

*Mudou: **+1 migration** (`20260926120000_spec076_presenca_sem_autor_humano`),
**+2 triggers** (`presencas_sem_autor_humano`, `chamadas_completa_so_automatica`)
e **+1 operação**: saiu o `PUT /me/teacher/attendance/{id}` e entraram os dois
`DELETE …/nao-houve` (professor e gestor). Os caminhos já existiam — pelo `GET`
e pelo `PUT …/nao-houve` —, então a contagem de caminhos fica. A seção "A chamada
que ninguém marca" abaixo diz o que mudou.*

**Números conferidos por comando em 2026-09-25, na branch da SPEC-075
(`spec075/nivel`):** **54 migrations, 43 tabelas, 23 triggers** não-internas,
**120 caminhos / 165 operações** no `openapi.json`.

*Mudou: **+1 migration** (`20260925200000_spec075_nivel_por_empresa`, que troca
três FKs), e **nada mais na contagem**: a SPEC-075 não cria tabela, trigger nem
rota — muda o que as rotas que existem **recusam**, e o `openapi.json` só ganha
descrições e duas respostas `422` documentadas. A seção "O nível decide o
acesso" abaixo diz o que mudou.*

**Números conferidos por comando em 2026-09-25, na branch da SPEC-074
(`spec074/pre-reserva`):** **53 migrations, 43 tabelas, 23 triggers**
não-internas, **120 caminhos / 165 operações** no `openapi.json` — os mesmos
comandos de antes, num banco com as 53 aplicadas.

*Mudou: **+1 migration, +1 tabela, +1 trigger, +2 caminhos, +3 operações**, e
são todos da pré-reserva — `pre_reservas`, o trigger `pre_reserva_slot_imutavel`
e `/me/pre-reservas` (`GET`, `POST`) + `/me/pre-reservas/{id}` (`DELETE`). A
`main` estava em **52** migrations, e não 51 como dizia o topo: a TASK-008 da
SPEC-064 (a antecedência configurável) entrou **sem atualizar esta contagem** —
uma coluna nova, sem tabela, sem trigger e sem rota, mas uma migration.*

**Números conferidos por comando em 2026-09-24, com a SPEC-072/TASK-001 em
`main`:** **51 migrations, 42 tabelas, 22 triggers** não-internas, **118
caminhos / 162 operações** no `openapi.json` (`ls -d prisma/migrations/*/`;
`pg_tables` sem `_prisma_migrations` e `pg_trigger` sem as internas, num banco
novo com as 51 aplicadas).

*Mudou desde a leitura anterior: **+1 migration e +1 trigger**, e são o
`acao_exige_alvo` — o **Deploy 2 da SPEC-069**, que a versão anterior desta
planta declarava **ausente** de propósito. Ele chegou.*

*A SPEC-072/TASK-001 **não somou nada nesta conta**: ela acrescentou um campo a
um DTO existente (`FaltaParaReporResponseDto.ocupacaoId`), sem migration, sem
tabela e sem rota nova — o contrato **cresce** sem mexer no banco, que é a
razão de o `back` subir primeiro no rollout (`D4`/`INV-072d`).*

**Números conferidos por comando em 2026-09-22, com a SPEC-068 pronta:**
**49 migrations, 41 tabelas, 20 triggers** não-internas (`ls -d
prisma/migrations/*/`; `pg_tables` sem `_prisma_migrations` e `pg_trigger` sem
as internas, num banco novo com as 49 aplicadas). *A SPEC-068 somou **2
migrations** e **nenhuma tabela** — um valor no enum `tipo_de_acao`, um índice
único parcial e um `CHECK` sobre `notificacoes`, exatamente a forma da
SPEC-063. Ver a seção "O QUARTO valor de `tipo`".*

**Números conferidos por comando em 2026-09-20, com a SPEC-062 no ar e a
SPEC-063 pronta:** **44 migrations, 40 tabelas, 20 triggers** não-internas
(`ls -d prisma/migrations/*/`; `pg_tables` sem `_prisma_migrations` e
`pg_trigger` sem as internas, num banco novo com as 44 aplicadas). *As três
tabelas e as três triggers novas desde 2026-09-17 vieram da SPEC-062
(`assinaturas_push`, `notificacoes`) e da SPEC-057; a SPEC-063 somou 1
migration e **nenhuma tabela** — só um índice único parcial e um `CHECK` sobre
`notificacoes`.*

**A seção 10 ganhou o MOD-012 (Avisos) em 2026-09-20, e com atraso de uma
spec:** a SPEC-062 subiu o módulo `src/push/` inteiro sem tocar nesta planta.
Ver a seção *"Os avisos do clube"* — e, logo abaixo dela, *"O terceiro lado da
`notificacoes`"*, que a SPEC-065 acrescentou **no mesmo ciclo em que subiu**,
como a regra manda.

*Registro anterior, de 2026-09-17:*
**Commit de referência:** a **SPEC-035 completa** (cancelar e reativar) mais os
defeitos que testar localmente revelou — **DEF-025**, **DEF-026** e
**DEF-027**.
Por nome e não por hash porque este arquivo faz parte do próprio commit — um
documento não consegue citar o hash que ele ajuda a formar.

**Números conferidos por comando em 2026-09-17, com a SPEC-057/TASK-005 sobre
a base integrada 004+002:** **41 migrations, 37 tabelas, 106 caminhos / 149
operações** no `openapi.json`, **17 triggers** não-internas (`ls -d
prisma/migrations/*/`; `pg_tables` sem `_prisma_migrations` e `pg_trigger` sem
as internas, num banco novo com as 41 aplicadas). *A TASK-005 somou 1 migration
e nenhuma tabela nem trigger: `quadras.cor` e `quadras.codigo_agenda` com
`NOT NULL`, `UNIQUE` e dois `CHECK`. As TASK-004/002 e a 005 somaram juntas 1
caminho / 2 operações sobre os 105/147 da SPEC-054.*

*Registro de 2026-09-15, com a SPEC-054 (Entrega B):* 40 migrations, 37
tabelas, 105 caminhos / 147 operações, 17 triggers. *A SPEC-054 somou 1
migration, 3 tabelas (`tipos_de_adicional`, `adicionais`,
`adicionais_da_ocupacao`), 6 caminhos / 9 operações e 7 triggers.*

*Registro de 2026-09-10:* **38
migrations, 34 tabelas, 97 caminhos / 136 operações** no `openapi.json`, 10
triggers não-internas. *A tabela nova é `reposicoes_de_aula` (SPEC-046); as
rotas novas são `/matriculas/vencimentos` (SPEC-045) e as três de
`/me/reposicoes`. Nenhuma trigger nova: as invariantes da SPEC-046 são `UNIQUE`
e `CHECK`, que o Postgres impõe sem função.*

> **Eram "34 tabelas" aqui, e eram 33.** A contagem anterior incluía
> `_prisma_migrations`, que é tabela de controle do Prisma e não faz parte do
> modelo — os 33 `model` do `schema.prisma` batem exatamente com os 33
> `BASE TABLE` do banco. Nenhuma migration mudou nisto; mudou a contagem. *É a
> razão de a regra deste projeto pedir número conferido por comando: o errado
> sobreviveu a três ciclos porque ninguém rodou o `count`.*

Esta é a planta **AS-IS**: descreve o que existe. Intenção arquitetural vive
em `TARGET_ARCHITECTURE.md` (raiz do workspace) + ADRs em `DECISIONS.md`.
Divergência entre este documento e o código é defeito **deste documento**.

---

## 1. Stack real

Do `package.json` (produção):

| Lib | Versão | Papel |
|---|---|---|
| `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | ^3.1116 | storage de objeto (Spaces, ADR-015) — **só o adaptador importa** |
| `@nestjs/core`, `common`, `platform-express` | ^11.0.1 | framework HTTP |
| `@nestjs/config` | ^4.0.4 | env |
| `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt` | ^11 / ^0.7 / ^4 | autenticação |
| `@nestjs/swagger` | ^11.4.6 | gera `openapi.json` |
| `@nestjs/throttler` | ^6.5.0 | rate limit |
| `@prisma/client` | ^6.19.3 | acesso a dados |
| `bcrypt` | ^6.0.0 | hash de senha |
| `class-validator`, `class-transformer` | ^0.15 / ^0.5 | validação de DTO |
| `cookie-parser` | ^1.4.7 | cookie de refresh |
| `helmet` | ^8.3.0 | cabeçalhos de segurança |
| `resend` | ^6.32.0 | e-mail (SPEC-083, MOD-015) — **só o adaptador importa** (`src/email/resend-provedor-de-email.ts`, gate `so-o-adaptador-importa-resend.spec.ts`) |

**Banco:** PostgreSQL **18.6** (Neon, `aws-sa-east-1`), verificado em
2026-08-22.

**NÃO existem no projeto** (docs antigos ou suposições comuns podem citar):
Turborepo ou qualquer monorepo (ADR-001 é poly-repo), Redis, GraphQL, ORM
além do Prisma, gateway de pagamento, WebSocket. **Aviso de "sua senha foi
alterada", normalização de caixa do e-mail e outbox de e-mail também não
existem** (os dois primeiros continuam na SPEC-051, rascunho).

**Provedor de e-mail passou a existir com a SPEC-083 (2026-10-04)** e saiu da
lista acima, para um e-mail só, o convite de acesso (ADR-030). **Desde a
SPEC-090 (2026-10-26, branch `spec090/esqueci-senha`) são dois modelos**: o
convite e a **redefinição de senha** ("esqueci minha senha", que saiu da lista
acima). Da SPEC-051, a 090 entrega **só** o REQ-002 de lá; o resto segue
rascunho.

**Storage de arquivo passou a existir em 2026-08-24** (SPEC-017) e é o único
item que saiu desta lista. Existem, das TASK-001/002/002b/003/004: a porta `StorageProvider`, o
adaptador S3, a config das seis variáveis `SPACES_*`, o **validador de
WebP**, a **gramática da chave**, o **`StorageService`** (que impõe a
INV-037: nunca assina chave crua), a **fonte única da configuração de
upload** (`@UploadDeMidia()`, INV-048) e a **tabela** da fila de exclusão.

Existem também: a **fila**, o **worker**, o advisory lock por chave, a porta
`KeyReferenceChecker` (TASK-005), o **limite por usuário** e o **medidor de
bucket** (TASK-006), e o **FIT-006** contra o bucket real (TASK-007).

**O limite conta por usuário porque o guard confere o Bearer token ele
mesmo** — não porque lê `request.user`. Ler `request.user` foi a primeira
versão e **não funcionava**: `APP_GUARD` roda antes do `JwtAuthGuard` de
rota, e naquele instante não há usuário. Quem mexer aqui precisa saber
disso, porque a versão errada compila, passa no unitário e cai no IP em
silêncio.

**A primeira mídia do produto entrou em 2026-08-25** (SPEC-018/TASK-003):
`PUT`/`GET`/`DELETE /api/v1/me/foto`, em `auth/me-foto.controller.ts` +
`auth/foto-de-perfil.service.ts`. **MOD-001 é o dono**, porque
`usuarios.foto_key` é tabela dele — e por isso `AuthModule` passou a
importar `StorageModule`.

**Não há id na URL, e é essa a implementação da AC-004.** "Um usuário só
sobe a própria foto" não é conferido por comparação: não existe caminho pelo
qual outro id chegue. Guarda que compara `params.id` com `token.sub` é
guarda que alguém pode esquecer de escrever na rota seguinte.

**A ordem das escritas é a parte frágil, e está coberta por teste:** storage
**antes** do banco (na ordem inversa, uma falha deixaria a coluna apontando
para objeto inexistente — imagem quebrada na tela de quem acabou de subir);
enfileiramento **dentro** da mesma transação do `UPDATE` (fora dela, existe
a janela em que a chave antiga fica órfã para sempre); e o 403 da AC-022
**antes** de validar, hashear ou gravar (depois, viraria 500 vindo de
constraint).

**O `GET /me/foto` não estava na tabela de contrato da spec**, e a adição é
deliberada: sem ele a AC-003 não teria por onde acontecer. É endpoint
próprio, e não um campo em `/auth/me`, **porque a URL expira** — embutida no
login, ficaria velha numa sessão longa.

**A logo da empresa entrou logo depois** (SPEC-018/TASK-006, feita antes da
004 e da 005 por decisão do Israel): `PUT`/`DELETE /api/v1/companies/:id/logo`
em `companies/company-logo.controller.ts` + `logo-da-empresa.service.ts`.

**Gestor adicional (SPEC-085, 2026-10-06):** `POST /api/v1/companies/:id/admins`,
só `super_admin`, em `CompaniesService.criarAdmin`. Repete o `adminInicial` do
`create` fora de transação (é um `INSERT` só): papel literal, empresa da URL,
bcrypt depois da pré-conferência do e-mail, e a violação de e-mail traduzida
para `409 EMAIL_EM_USO` pelo mesmo `traduzirViolacaoDeUnicidade` do
`AcessoModule`. *Desde a SPEC-086, o `INSERT` roda numa transação curta, depois
da trava por e-mail.* **Nada no banco limita
gestores por empresa**, e nada no código supõe um só: os avisos ao gestor já
iam para todo gestor ativo.

**Aqui o escopo NÃO é estrutural, e é a diferença que importa.** Em
`/me/foto` não havia id na URL; aqui há, porque o `super_admin` também
alcança qualquer empresa. O `RolesGuard` decide *quem entra na rota*, o
serviço decide *qual empresa cada um alcança*, e a recusa é **404, nunca
403** (AC-014).

**`LogoDaEmpresaService.resolver()` é o único lugar que traduz `logo_key` em
URL**, com o fallback para a `logo_url` antiga (AC-013). Ele é chamado por
quatro rotas — `/me/company`, `/public/companies/:slug`, `/companies` e
`/companies/:id` — e existe justamente para não haver quatro cópias do mesmo
`??`, que seriam quatro chances de alguém apagar da tela a logo de quem ainda
usa URL externa. É **fail-soft**: chave corrompida cai para a antiga e vai
para o log, em vez de derrubar uma listagem inteira.

**A chave crua nunca sai na resposta.** `logo_key` é removida antes de
serializar: montar URL a partir dela contornaria a conferência do
`StorageService` (INV-037).

**A imagem de quadra veio em seguida** (SPEC-018/TASK-005):
`PUT`/`DELETE /api/v1/courts/:id/imagem` em
`courts/court-image.controller.ts` + `imagem-da-quadra.service.ts`.

**O que a separa da logo é a confirmação, e ela tem três camadas.** A logo é
material corporativo e sobe sem pergunta; a imagem de quadra é pública,
permanente e pode mostrar aluno — que pode ser menor de idade. A decisão 1 da
spec (opção B, Israel, 2026-08-23) manteve a imagem pública e exigiu
afirmação explícita:

1. **o servidor exige o campo `semPessoasIdentificaveis`** (AC-007). É
   conferido **antes de tudo** — antes de validar o WebP, antes do sha256,
   antes do bucket — porque a AC-007 diz "nada gravado", e nada gravado
   inclui objeto órfão;
2. **o autor e a data são gravados** (AC-008), e vêm do **token**, nunca do
   formulário. Trocar a imagem **regrava** os dois: a confirmação vale para
   aquela imagem, não é licença permanente para a quadra;
3. **o banco não confia em nenhuma das duas.** A constraint
   `quadras_imagem_confirmada_check` exige as três colunas juntas ou
   nenhuma. Código que esquecesse o autor não escreveria linha torta — não
   escreveria. Provado por violação: imagem sem confirmação e confirmação sem
   imagem são recusadas pelo Postgres.

**A armadilha desta rota é o multipart, e ela é de tipo, não de regra.** O
campo chega junto do arquivo, e **multipart não transporta boolean** — `true`
vira a string `"true"`. O jeito ingênuo (`Boolean(valor)`) aceitaria
`"false"`, porque toda string não vazia é verdadeira em JavaScript: uma tela
com a caixa **desmarcada** passaria pelo gate que existe para barrá-la, e a
linha gravada diria que alguém confirmou. Por isso `confirmouSemPessoas()`
tem lista fechada — `true` e `"true"`, mais nada.

**`super_admin` não alcança esta rota**, ao contrário da logo, e é
estrutural: ele não tem empresa, a chave começa por
`empresas/<company_id>/` (LIM-005), e quem confirma responde por um clube.

**`ImagemDaQuadraService.resolver()` é o único lugar que traduz
`imagem_key` em URL**, pela mesma razão do `resolver()` da logo, e é
chamado de dentro de `CourtsService.toQuadraResponse()` — ou seja, **toda**
leitura de quadra passa por ele. Fail-soft: chave corrompida vira `null` na
tela e erro no log.

**A foto de professor fechou a SPEC-018** (TASK-004):
`PUT`/`DELETE /api/v1/teachers/:id/foto` em
`people/teacher-photo.controller.ts` + `foto-de-professor.service.ts`.
`company_admin` só.

**O que ela tem de próprio é a INV-034, e ela é de LEITURA.** A foto exibida
de um professor é `coalesce(usuarios.foto_key, professores.foto_key)` — duas
colunas, dois donos:

| Coluna | De quem | Quem sobe | Tipo de mídia |
|---|---|---|---|
| `usuarios.foto_key` | a pessoa | ela mesma, em `/me/foto` | `perfil` |
| `professores.foto_key` | a ficha | o gestor, aqui | `professor` |

**As duas ficam preenchidas ao mesmo tempo no fluxo normal**, e isso não é
anomalia: o professor entra sem conta (`professores.usuario_id` é nulável),
o gestor põe a foto, e `POST /teachers/:id/acesso` cria o login depois.

**A rota ACEITA professor que já tem conta**, e era decisão em aberto. O
`STATUS.md` a formulava dizendo que aceitar "grava um objeto que ninguém
nunca vai ver" — **falso no caso comum**: só é invisível se a pessoa já tiver
subido a própria foto, e a maioria não subiu. Recusar criaria a assimetria de
o mesmo professor aceitar a foto cinco minutos antes de ganhar o acesso e
recusá-la cinco minutos depois. O que se grava continua sendo a ficha:
`usuarios.foto_key` é da pessoa, e escrever lá seria o gestor trocando a
imagem de alguém.

**`FotoDeProfessorService.resolver()` é o único lugar com a precedência**, e
é chamado de `TeachersService` — toda leitura de professor passa por ele.
Diferente dos outros dois `resolver()`, este **assina** (a foto de professor
é privada) e por isso é `async`; a listagem resolve com `Promise.all`.

**Os catálogos de quadra entraram em 2026-08-26** (SPEC-020/TASK-001):
`esportes_de_quadra` e `categorias_de_quadra`, no molde de `niveis`.
**Só a migration** — nenhuma rota ainda.

**O achado que mudou a task:** já existiam **duas** listas de esporte em
texto livre que nunca se falavam — `empresas.esportes` (`text[]`, escrita
pelo `super_admin`, lida pela lista do SAdmin) e `quadras.esporte` (`text`,
escrita pelo gestor, e é ela que alimenta o filtro do app do aluno). O
catálogo seria a terceira. O backfill semeou a **união** das duas, por
empresa, deduplicando por `lower(nome)` e preferindo a grafia declarada.

**As rotas dos catálogos entraram na TASK-002:** `/court-sports` e
`/court-categories`, com `CatalogoDeQuadraService` como base abstrata e dois
concretos que só dizem três coisas — qual tabela, como se chamam, e o que
conta como "em uso".

**Base compartilhada, e não dois serviços iguais.** A duplicação do
`comprimir-imagem.ts` tem a desculpa do poly-repo (ADR-001, sem pacote
compartilhado, custo declarado); esta seria dentro do mesmo módulo. Se um
terceiro eixo aparecer, são três linhas e nenhuma regra nova.

**A comparação de nome é case-INSENSITIVE aqui, e o banco não é.** O
`UNIQUE(company_id, nome)` distingue "Tênis" de "tênis" — e o defeito que a
SPEC-020 existe para resolver é exatamente esse. Quem impede a segunda grafia
é o serviço; o banco fica como a rede que pega o caminho que não passar por
ele. E há `trim` antes de julgar: `" Tênis"` e `"Tênis"` passariam pela
checagem como nomes diferentes.

**Os controllers herdam os decorators de rota de uma classe base abstrata**, e
isso é aposta no comportamento do Nest — teste de serviço passaria intacto com
as rotas não registradas, e o defeito só apareceria como 404 em produção. Por
isso o primeiro teste de `court-catalogs.e2e-spec.ts` chama-se *"A ROTA
EXISTE"*.

**E "a rota existe" não basta: ela precisa aceitar a query que o app manda
(DEF-034, 2026-09-16).** `GET /me/teacher/classes/:id/ocorrencias` declarava
`dias` por `@Query('dias', …)` **ao lado** de um `@Query()` de objeto. A
validação global roda com `forbidNonWhitelisted: true`, que confere o DTO
contra a query **inteira** — então a rota respondia `400 property dias should
not exist` para a única query que o app monta, e **a lista de aulas do
professor nunca funcionou em produção**. O db-spec exercitava o serviço; os
unitários montavam o controller **sem pipe**; os dois passavam. **Parâmetro de
query mora no DTO** — varredura feita, era a única rota do projeto com a
mistura, e o teste de HTTP dela é `test/me-teacher-ocorrencias.e2e-spec.ts`.

**Uma sabotagem que passou mudou o teste, não o código.** Trocar o `mode:
'insensitive'` do serviço não derrubava nada: o dublê do e2e comparava com
`toLowerCase()` **sempre**, então o comportamento central da task não era
provado por ninguém. O dublê passou a honrar o `mode`.

**A INV-054 é FK composta**, e é o que impede a quadra do clube A apontar
para o esporte do clube B — FK simples não sabe de `company_id`. Provada por
violação em `test/banco/catalogos-de-quadra.db-spec.ts`, junto com a
unicidade por empresa e a recusa de apagar opção em uso.

**A própria migration carrega a prova da AC-010:** um bloco `DO` que
**aborta** se alguma quadra com esporte preenchido ficar sem `esporte_id`.

**A contract (TASK-004) fechou em 2026-08-26**, e a assertiva dela é mais
dura: aborta se **qualquer** quadra ficar sem `esporte_id`, incluindo as de
texto em branco que a expand tolerava. **Ela abortou de verdade** ao rodar
contra o harness, nomeando a quadra — que é a diferença entre "3 quadras sem
esporte" (manda procurar) e o nome (manda consertar).

As duas colunas de texto saíram: `quadras.esporte` e `empresas.esportes`.
E **o `openapi.json` não mudou nem um byte** — a TASK-008 já tinha trocado a
fonte de `esportes` na resposta de empresa mantendo a forma `string[]`, o
que é exatamente o que permitiu derrubar a coluna sem tocar no SAdmin.
Migration que deixa a afirmação para um teste rodar depois já aplicou o dano
quando alguém descobre.

**FIT-007 prova os portões nas ROTAS REAIS** (`test/fit-007.e2e-spec.ts`,
AC-018). O FIT-006 exercita um **controller de fixture** da SPEC-017: prova
que a configuração de upload funciona, **não** que as rotas do produto a
usam.

A INV-048 fez da configuração um decorator — `@UploadDeMidia()` — porque
*"limite que a rota pode esquecer de pedir é limite que uma rota nova não vai
ter"*. O FIT-007 é essa frase virada em teste: monta os **quatro** controllers
de upload no mesmo módulo e roda a **mesma tabela de portões** contra os
quatro — 413, campo `arquivo`, WebP-only, chunk de metadado, e "nada gravado
em recusa".

**Cada rota tem um controle positivo** (um WebP válido que passa) antes dos
quatro portões. Sem ele, um 500 em qualquer caso daria "não é 200" e os
portões pareceriam funcionar.

**Conferido por sabotagem:** remover `@UploadDeMidia()` da rota de quadra
derruba 4 dos 5 testes **daquela rota**, e só dela — as outras três seguem
verdes. É exatamente o cenário "rota nova esqueceu o decorator".

E há um teste da própria tabela: ele lê o `openapi.json` — que é **gerado do
código**, não uma segunda lista à mão — e exige que toda rota `PUT` com
`multipart/form-data` esteja declarada em `ROTAS`.

**E ele é fail-soft por cima de um `urlDeLeitura` que não é.**
`StorageService.urlDeLeitura` lança 404 em chave inválida — certo numa rota
de um objeto só, errado numa listagem, onde uma linha ruim derrubaria a
página inteira. O `try/catch` de `assinarOuNulo` existe por isso, e o log
registra **qual dos dois lados** falhou.

**E há uma exclusão que este projeto NÃO faz** (achado da TASK-008,
2026-08-26): o produto **não apaga recurso nenhum**. Não existe `@Delete`
nem `.delete()` de Prisma para aluno, professor, quadra ou empresa — as
únicas exclusões do sistema são `turma_aluno`, `horario_funcionamento` e
`nivel`, nenhuma com coluna de mídia. Empresa se **inativa**.

Por isso a cascata (AC-011) e o lote (AC-019..021) da SPEC-018 **não têm o
que disparar**, e não foram implementados. Quando a exclusão entrar, a lista
para coletar as chaves já existe: `storage/colunas-de-midia.ts`, a mesma do
checker.

**`INV-041` — inativar preserva a mídia** — tem prova própria e transversal
em `storage/inv-041-inativar-nao-apaga.spec.ts`. Ela estava sendo cumprida
**por ausência** (nenhum serviço de status conhece a fila), que é a forma
mais frágil de cumprir: um teste de "a fila não foi chamada" passaria mesmo
com o código todo apagado. O que o teste afirma é o que um violador teria de
escrever — a coluna de mídia no `data` do `update`.

**O worker deixou de ser fail-closed em 2026-08-26** (TASK-007):
`checker-de-referencia.service.ts` implementa o `KeyReferenceChecker` que a
SPEC-017 declarou como porta, e se registra sozinho no `onModuleInit`.

**Até esse dia o worker não apagava nada.** O `KeyReferenceRegistry`
respondia `true` a qualquer pergunta (INV-044) — "sem checker, tudo é
referenciada" — porque uma fundação no ar antes do consumidor não pode
apagar por não saber quem aponta. Com o registro, ele passa a apagar de fato
(AC-016). **É a mudança mais perigosa da spec inteira:** antes, um bug aqui
deixava lixo; agora, apaga arquivo em uso.

Duas defesas contra isso:

1. **Fail-closed também no erro.** Consulta que estoura responde
   `true` — banco indisponível significa "não sei", nunca "pode apagar". O
   objeto fica um ciclo a mais no bucket, o que custa centavos.
2. **A lista de colunas é uma só** (INV-045), em `colunas-de-midia.ts`, e
   **um teste a confere contra o schema**, não contra outra lista.

**A segunda é o que faz a INV-045 sobreviver.** Invariante de cobertura morre
em silêncio: alguém acrescenta `quadras.imagem_capa_key` daqui a seis meses,
esquece do checker, e o worker apaga arquivo em uso — sem erro, sem alerta,
só a imagem sumindo. `colunas-de-midia.spec.ts` lê o **DMMF do Prisma**
(gerado de `schema.prisma`) e falha no dia em que aparecer coluna de chave
que ninguém ensinou ao checker. Exceção é possível, mas exige **motivo
escrito** no próprio arquivo — hoje há uma:
`arquivos_pendentes_exclusao.key`, que é a chave **na fila para ser
apagada**, não uma referência a ela.

**E há prova contra Postgres real** (`test/banco/checker-de-referencia.db-spec.ts`).
Os testes de banco do worker que já existiam usam checker **falso**
(`() => Promise.resolve(false)`): provam o worker dada uma resposta, nunca o
checker de verdade lendo as colunas de verdade. Entre os dois havia um vão, e
era o vão do erro caro — delegate trocado, coluna esquecida na lista. Tirar
`quadras.imagem_key` da lista central faz o worker **apagar a imagem de uma
quadra em uso**, e três testes caem, dois deles de integração.

**O teste tem controle positivo**, e ele já pegou algo: a primeira versão do
regex de descoberta exigia `Key` maiúsculo e não encontrava o campo `key`
da fila. Sem a asserção "o schema de fato tem colunas de chave", um regex
quebrado faria todas as outras passarem por não encontrarem nada — e o teste
que existe para avisar viraria o que garante silêncio.

**`TeachersService` parou de devolver a linha crua do Prisma.** Enquanto
`professores.foto_key` era sempre nula isso não custava nada; com a TASK-004
escrevendo nela, a **chave crua sairia na resposta** (INV-037). Entrou
`comFoto()`, e um `carregarCru()` separado para `update`/`gerarAcesso`,
que precisam de campos que a resposta não leva.

**`/me/company` passou a aceitar `aluno` e `professor`** — o app precisa ler
a marca do clube. O que a rota devolve já era alcançável por eles: `slug` é o
link público de cadastro, `nome` e `logoUrl` aparecem na vitrine pública.

**As seis colunas de mídia existem desde 2026-08-25** (SPEC-018/TASK-001),
migration expand pura, sem backfill. **Quatro já têm escritor**, e o que falta
é uma só:

| Coluna | Escritor | Task |
|---|---|---|
| `usuarios.foto_key` | `PUT /me/foto` | 003, no ar |
| `empresas.logo_key` | `PUT /companies/:id/logo` | 006, no ar |
| `quadras.imagem_key` + `imagem_confirmada_por`/`_em` | `PUT /courts/:id/imagem` | 005 |
| `professores.foto_key` | `PUT /teachers/:id/foto` | 004 |

**As seis têm escritor desde 2026-08-26.** A tabela fica porque é o lugar
onde a planta mais envelhece, e porque diz **qual rota** escreve em cada
coluna — que é a pergunta real de quem chega. Ao ler, confira contra o
`openapi.json`.

**O que NÃO existe, e a lista importa mais que o que existe:** upload de
**professor e quadra** (TASK-004 e 005) e **nenhum `KeyReferenceChecker`
registrado** — sem ele o worker é fail-closed e
não apaga nada. A tabela da fila está criada e **vazia**, porque quem
enfileira é quem apaga referência, e isso é da SPEC-018:TASK-008. **A
SPEC-017 está completa**; da SPEC-018 saíram as TASK-001, 002, 003 e 006.

**Ler `storage/` esperando upload funcionando é ler errado**, e ler o worker
esperando que ele apague alguma coisa hoje também.

**O contrato de upload é exercitado por um controller que mora em `test/`**
(`test/storage/fixture-upload.controller.ts`), e é decisão da spec: rota
temporária em produção nunca é temporária, e uma que aceita upload sem dono é
superfície de ataque esperando uso. O que é real ali é o interceptor, o
validador e o `StorageService` — a configuração vem da **mesma** fonte que as
rotas da SPEC-018 vão usar.

**`fila/worker` saiu da lista em 2026-08-24** (TASK-005). Existe uma fila
(`arquivos_pendentes_exclusao`) e um worker que roda por `setInterval` — **não
há Redis, não há broker, não há job queue de biblioteca**. A serialização é
`pg_try_advisory_xact_lock`, e o agendamento é um temporizador. Quem procurar
BullMQ ou Redis aqui não vai achar, e é decisão: o projeto não tem nenhum
outro job agendado.

**E o worker está fail-closed:** sem `KeyReferenceChecker` registrado — que é
da SPEC-018 — ele **não apaga nada**. Rodando hoje, ele não faz nada visível,
e isso é o estado esperado.

## 2. Visão geral e fluxo de referência

```
HTTP → Controller (guards + DTO)
         → Service do módulo dono
             → PrismaService
                 → PostgreSQL (constraints são a garantia final)
```

**Fluxo de referência — criar reserva** (`POST /api/v1/bookings`), o molde
a replicar:

1. `courts/bookings.controller.ts` — `@UseGuards(JwtAuthGuard, RolesGuard)`,
   resolve `alunoId` a partir do token quando quem chama é `aluno`
   (**nunca** do corpo);
2. `dto/create-booking.dto.ts` — `class-validator` valida formato; aceita o
   formato novo (`slots[]`) e o de transição (`horaInicio`/`horaFim`);
3. `courts/courts.service.ts::createBooking` — ordem fixa: normalizar →
   recusar duplicado/sobreposto → agrupar contíguos (`slots.util.ts`) →
   limite de 6h → INV-011 (expediente, via `HorarioFuncionamentoService`) →
   pré-checar INV-001 → inserir em `$transaction`;
4. o banco decide: constraint `EXCLUDE` (INV-001) é a **garantia final**; a
   pré-checagem existe só para a resposta dizer **qual bloco** falhou.

## 3. Modelo de domínio

**45 modelos e 19 enums** no `schema.prisma`, **62 migrations** (conferido em
**2026-10-26**, na branch da SPEC-090: `^model`/`^enum` no `schema.prisma` e
`ls -d prisma/migrations/*/`). *A SPEC-090 somou dois modelos
(`PedidoDeRedefinicao`, `ContaDaRedefinicao`), nenhum enum e uma migration; a
SPEC-086 e a SPEC-089 somaram uma migration cada, sem modelo nem enum (o
`main` em `f13013e`: 43/19 e 61).*

*Registro de 2026-10-04:* **43 modelos e 19 enums**, **59 migrations** (na
branch da SPEC-083). *A SPEC-083 somou um modelo
(`ConviteDeAcesso`), um enum (`ResultadoDoEmail`) e uma migration; as quatro
migrations entre a SPEC-075 e a SPEC-079 não mudaram a contagem de modelos e
enums (42/18 no `main` em `ff0c9f5`, conferido).*

*Registro anterior:* **42 modelos e 18 enums** no `schema.prisma` (conferido por
`grep -c '^model'` / `'^enum'` em **2026-09-25**, com a SPEC-075 — os mesmos da
SPEC-074), **54 migrations** (`ls -d prisma/migrations/*/ | wc -l`). *Eram "40 tabelas e 16
enums / 47 migrations", conferidos em 2026-09-20 e não atualizados por quatro
specs; modelo do Prisma e tabela do Postgres não são a mesma conta — o topo
conta `pg_tables` (43).*

> **Estes numeros estavam errados em 2026-09-20, e a defasagem nao era de uma
> spec.** A planta declarava `31 tabelas e 14 enums / 34 migrations`, conferidos
> em 2026-09-09; nesses onze dias entraram as SPEC-047, 054, 057, 062, 063, 064
> e 065, e **nenhuma atualizou a contagem**. Nove tabelas, dois enums e treze
> migrations de diferenca.
>
> A regra que o `CLAUDE.md` escreve — *"mudanca estrutural atualiza a planta do
> repositorio afetado no mesmo ciclo"* — nao foi cumprida seis vezes seguidas, e
> o motivo e sempre o mesmo: a contagem fica numa linha longe do que se esta
> mexendo. **Planta desatualizada e pior que planta ausente, porque quem le
> confia nela** — e um numero conferido em 2026-09-09 tem a mesma cara de um
> conferido hoje.

> **A 34ª é a `20260909180000_spec039_aula_avulsa`, e ela NÃO cria tabela.**
> A aula particular é uma coluna (`professor_id`), uma FK composta, um `CHECK`
> e uma segunda `EXCLUDE` em `ocupacoes_quadra` — e o tamanho disso é a decisão
> da spec, não economia. Um terceiro `origem_tipo` seria recusado por **duas**
> coisas que já existem: a coluna gerada da carteira (a INV-097 bloquearia o
> "consome crédito" que a demanda pede) e o `CHECK ocupacoes_valor_por_origem`,
> que tem ramo para `AVULSO` e `TURMA` e mais nenhum — valor sem ramo torna o
> `CHECK` falso e **toda** inserção morre.

> **A 33ª é a `20260909120000_spec040_disponibilidade_professor`**, e ao
> contrário da 32ª ela **não** é SQL manual por necessidade — é por disciplina:
> o `migrate diff` cobra as **ações referenciais**, não só as colunas, e duas
> divergências só apareceram aí (`onUpdate: NoAction` na FK composta e o
> `ON DELETE RESTRICT ON UPDATE CASCADE` da FK de empresa, copiado do molde).
> Conferido contra banco criado do zero: `No difference detected`.

> **A 32ª entrou em produção em 2026-09-08**, e a prova é o log do deployment,
> não o merge. `20260908120000_spec033_creditos_carteira` (SPEC-033/TASK-001)
> foi aplicada pelo `run_command` do App Platform — `pnpm run db:migrate:deploy
> && pnpm run start:prod` — no deployment `4be3d60e`, que ficou `ACTIVE`:
>
> ```text
> 32 migrations found in prisma/migrations
> Applying migration `20260908120000_spec033_creditos_carteira`
> All migrations have been successfully applied.
> [NestApplication] Nest application successfully started
> ```
>
> **O DEV foi alinhado no mesmo dia** pelo `db-migrate.yml` (run `34266654792`),
> e os dois canários da Neon — FIT-001 e FIT-002 — passaram **com o schema
> novo**, que é a evidência de que as triggers e constraints desta migration
> não quebram as invariantes já existentes num Postgres hospedado.

> **As três que entraram desde 2026-09-02 são da SPEC-031**, e as três já
> estão em produção:
>
> | Tabela | Para quê |
> |---|---|
> | `config_operacao_empresa` | os dois prazos de cancelamento, em horas. `NULL` = sem prazo, e é o padrão |
> | `faltas_avisadas` | o aluno avisa que vai faltar **sem sair da turma**. **SPEC-058/D5:** vira insight no painel do professor — `GET /me/teacher/agenda/{data}` devolve `faltasAvisadas` e `quemAvisou` por aula, numa consulta para o dia inteiro (uma por aula seria uma por linha da tela). Campo **aditivo**: o Cliente trata ausente como zero, para o front novo conversar com o back antigo durante o rollout |
> | `eventos_de_matricula` | auditoria da saída de turma (D21) |
>
> `faltas_avisadas` tem **quatro FKs para três pais**, todas `RESTRICT`: a
> composta com `origem_tipo` (amarra a ocorrência DE TURMA), a de tenant
> `(company_id, ocupacao_id)`, a de tenant `(company_id, aluno_id)`, e a de
> `company_id`. Duas responsabilidades não cabem numa constraint só porque
> `ocupacoes_quadra` não tem `UNIQUE (company_id, id, origem_tipo)`.
>
> E o índice `faltas_unica (ocupacao_id, aluno_id)` **é** o mecanismo da
> idempotência: medido em 2026-09-05, `DROP INDEX` faz dois `POST`
> simultâneos produzirem **duas** linhas. `createMany({ skipDuplicates })`
> sozinho não garante nada — `ON CONFLICT DO NOTHING` sem índice não tem
> conflito para detectar.

> **A planta dizia "17 tabelas e 10 enums, conferido em 2026-08-25", e estava
> defasada em SEIS tabelas.** Quatro não eram desta spec —
> `termos_da_plataforma`, `contratos_da_empresa` e `aceites` (SPEC-024) e
> `avaliacoes_de_aula` (SPEC-025) entraram sem passar por aqui. As outras duas
> são da SPEC-032.
>
> A regra do projeto é dura e existe por isto: *"mudança estrutural atualiza a
> planta do repositório afetado no mesmo ciclo. Planta desatualizada é pior
> que planta ausente, porque quem lê confia nela."* Corrigido de uma vez —
> não só a parte que eu trouxe.

| Tabela | Dono | Papel / quirk |
|---|---|---|
| `empresas` | MOD-002 | tenant. `slug` único alimenta o link público de cadastro; `permite_auto_cadastro` liga/desliga esse link. `logo_key` (SPEC-018) é o upload real e **convive** com `logo_url`, que não migra (AC-012) |
| `usuarios` | MOD-001 | identidade. E-mail único **por empresa**; o de `company_admin`/`super_admin`, único na plataforma (INV-004 reescrita pela ADR-031, SPEC-086 — três regras na migration, mais a trava por e-mail). `senha_temporaria` tranca a conta até a troca (INV-008). `foto_key` (SPEC-018) é a foto de quem **tem conta**; CHECK exige empresa, então `super_admin` não tem foto |
| `refresh_tokens` | MOD-001 | rotação por claim atômica; reuso revoga a sessão inteira. `token_hash` é **SHA-256** desde a SPEC-081 (a linha é achada pelo `jti`, e o hash só é conferido depois); linha legada em bcrypt (`$2…`) ainda confere, uma vez, até a spec de limpeza (LIM-081a) |
| `convites_aluno` | MOD-001 | `token_hash` é **sha256 determinístico**, não bcrypt — o token é a chave de busca da claim atômica (INV-009) |
| `convites_de_acesso` | MOD-001 (dados), `AcessoModule` | **SPEC-083.** O link de ativação do convite por e-mail. Mesmo `token_hash` sha256 de `convites_aluno`, mais **`impressao_credencial`** (sha256 de `usuarios.senha_hash` na emissão): a ativação a compara sob `FOR UPDATE` no usuário, e senha trocada por qualquer caminho mata o link (INV-083c). `company_id NOT NULL` + FK composta para `usuarios (company_id, id)`: `super_admin` não tem convite (INV-083d). `email_resultado`/`email_motivo`/`email_em` gravados **depois** do `COMMIT`; os dois nulos querem dizer `sem_confirmacao`. Também escrita pela **importação** (MOD-003), no SQL cru dela, com linhas que o `AcessoService` prepara |
| `pedidos_de_redefinicao` | MOD-001 (dados), `AcessoModule` | **SPEC-090.** Um pedido de "esqueci minha senha": o `email` como digitado (serve só ao teto de 3 por hora), o `token_hash` sha256 (único), `expira_em` (60 min), `usado_em` e o resultado do envio (`email_resultado`/`email_motivo`/`email_em`, o enum da SPEC-083, gravado depois do `COMMIT`). **Não tem `company_id`**: um pedido cobre N contas do mesmo e-mail, em empresas diferentes. `usado_em` fica **no pedido**, e não na conta: redefinir uma conta mata o link para todas (I6). Ninguém apaga pedido em produção (LIM-090-04) |
| `contas_da_redefinicao` | MOD-001 (dados), `AcessoModule` | **SPEC-090.** As contas que um pedido cobre, uma linha por `(pedido_id, usuario_id)` (PK), com a `impressao_credencial` (sha256 do `senha_hash` lido na emissão, sem trava): a redefinição a compara sob `FOR UPDATE` no usuário, e senha trocada por qualquer caminho tira a conta do link (INV-090b). `company_id NOT NULL` + FK composta para `usuarios (company_id, id)`, `CASCADE`: `super_admin` não tem pedido (INV-090c). FK para o pedido, `CASCADE` — **sem cascata reversa**: a última conta apagada deixa o pedido órfão, que responde `410` |
| `pedidos_reserva` | MOD-005 | idempotência **do pedido**, com fingerprint do payload. **SPEC-054/D9:** pedido sem adicional (ou com lista vazia) grava `quadraId\|data\|slots` byte a byte como antes; com adicional, ganha `\|adicionais=<id>:<q>,…` em ordem de id — a comparação é `!==`, e mudar o formato de todo pedido quebraria o replay de chaves já gravadas |
| `alunos` | MOD-003 | `status` (ativo/inativo) ≠ `vinculo` (pendente/aprovado/recusado). O segundo é INV-010 |
| `professores` | MOD-003 | `usuario_id` **anulável e único** (INV-014). Nulo é o estado normal: ficha sem acesso. `ON DELETE SET NULL` — apagar a conta não apaga o histórico de turmas. `foto_key` (SPEC-018) existe **por causa** disso: professor sem conta não teria onde guardar foto. Leitura é `coalesce(usuarios.foto_key, professores.foto_key)` — INV-034 |
| `niveis` | MOD-003 | único por `(company_id, nome)`; **e por `(company_id, id)`** (SPEC-075), o alvo das FKs compostas de `alunos`, `turmas` e `convites_aluno`. Só MOD-003 escreve — a empresa nova delega (`LevelsService.semearNiveisPadrao`) |
| `quadras` | MOD-005 | `preco_hora` é o preço **atual**; o cobrado fica em `ocupacoes_quadra.valor`. `imagem_key` é **pública** e vem com `imagem_confirmada_por`/`_em`: as três vivem e morrem juntas por CHECK (SPEC-018, decisão 1) **SPEC-057/TASK-005/D19:** `cor` (`varchar(7)`, default `#00763A`, `CHECK quadras_cor_paleta_check` com as seis cores canônicas) e `codigo_agenda` (`GENERATED ALWAYS AS IDENTITY`, `UNIQUE`, `CHECK > 0`) — o código é o que separa homônimas na agenda, e a API não o edita; a cor é auxiliar (INV-140) |
| `ocupacoes_quadra` | MOD-005 | **linha do tempo da quadra**. `origem_tipo` AVULSO/TURMA. Ocupação de turma **não tem `aluno_id`** — origem do GAP-008. **SPEC-039:** ganhou `professor_id` (nulável), e a aula particular é uma linha `AVULSO` com ele preenchido — **não** um terceiro `origem_tipo`. O professor é atributo, não origem; `origem_tipo` responde "quem criou esta ocupação", e a resposta continua sendo "um pedido avulso" **SPEC-059/D2:** a LISTAGEM (`GET /bookings`) passou a devolver `tipo` (`quadra`/`aula_particular`, derivado de `professor_id`), `professorNome` e `quadraNome`, mais a janela `de`/`ate` — só no `ItemDaListaDeReservasDto`, como o `canceladaPorMim`: pôr no DTO compartilhado obrigaria `POST` e `PATCH` a carregar duas relações para devolver o que acabaram de receber |
| `horarios_funcionamento` | MOD-005 | `quadra_id` nulo = padrão da empresa. Herança é **ausência de registro**, não cópia |
| `turmas`, `turma_alunos` | MOD-004 | recorrência semanal; gera ocupações numa janela de 8 semanas. **`turma_alunos` não tem vigência temporal** — a linha some quando o aluno sai (origem de LIM-003) |
| `presencas` | MOD-004 | o par (ocorrência, aluno). `registrado_por` anulável desde a SPEC-057 (linha do fechamento automático); a coerência com o cabeçalho é **só aplicação** (LIM-057j). `origem_tipo` é coluna **constante** que participa de FK composta para `ocupacoes_quadra(id, origem_tipo)`: é assim que INV-016 é imposta pelo banco, não por código |
| `reposicoes_de_aula` | MOD-004 | **SPEC-046.** Liga a **falta** ao lugar onde ela será reposta. `origem_tipo` é constante `TURMA` no molde de `presencas` — **`CHECK` e não `GENERATED`**, porque coluna gerada obrigaria o Prisma a declarar o campo opcional e com ele a relação inteira, o que seria mentira no tipo. **`UNIQUE (falta_id)` é a INV-118**, e é ela que torna o crédito derivado (`faltas − reposições`) seguro sob concorrência: sem ela, dois `POST` da mesma falta deixariam o crédito **negativo**. Não há coluna de saldo de propósito — seria uma terceira verdade sobre os mesmos dois fatos |
| `config_presenca_automatica` | MOD-004 | **SPEC-057/TASK-001/D3.** Singleton (`id = 1`) por banco: `instancia_id`, `ambiente` (declarado uma vez), `ativada_em` (o **corte**, fixado pelo trigger na primeira ativação e imutável) e `habilitada`. **Sem modelo Prisma, de propósito**: a aplicação só lê (raw), e a flag só muda pela função `presenca_auto_alterar` (SECURITY DEFINER, dono `presenca_auto_guardiao`). Ver "Papéis de banco" na seção 6 |
| `chamadas` | MOD-004 | **cabeçalho da chamada** (SPEC-015/INV-027), uma linha por ocorrência lançada. **SPEC-057/TASK-001:** `origem` e `origem_inicial` (`automatica`/`professor`/`gestor`/`legada_humana`, CHECK de domínio), `registrada_por` **anulável só na automática** (CHECK `chamadas_origem_autor_check`) e `fechada_automaticamente_em` (CHECK de presença + trigger de imutabilidade), que ancora os 7 dias de correção. `completude` = `completa` \| `desconhecida` \| `nao_houve`: `presencas` sozinha não distingue "completa de uma turma de 2" de "pela metade de uma turma de 10", e era daí que vinha a DEF-002. `desconhecida` marca o que foi gravado antes da correção; **`nao_houve` (SPEC-030) é a aula que não aconteceu** — cabeçalho sem nenhuma presença, e é o que tira o dia do vermelho no calendário sem mentir que a aula foi dada |
| `config_pagamento_empresa` | MOD-006 | link/WhatsApp por empresa; `company_id` único |
| `termos_da_plataforma` | MOD-009 | SPEC-024. O texto **da plataforma**, versionado. Versão publicada **nunca é editada** — publicar de novo cria versão nova, porque saber que alguém aceitou "a v1" não vale nada se a v1 não puder ser lida depois. A versão vigente é constante em código (`TERMO_VERSAO_VIGENTE`), não `MAX(versao)`: o portão roda em **toda** requisição autenticada, e um `MAX()` por requisição seria uma segunda ida ao banco para responder algo que só muda em deploy |
| `contratos_da_empresa` | MOD-009 | SPEC-024. O contrato **do clube**, versionado do mesmo jeito. `ON DELETE RESTRICT` de propósito: apagar uma empresa não pode levar embora o registro de qual texto os alunos aceitaram |
| `aceites` | MOD-009 | SPEC-024. **Append-only**, e é registro legal: guarda **qual versão** de cada texto a pessoa leu. Convive com `usuarios.termo_versao_aceita`/`contrato_versao_aceita`, que respondem "está em dia?" sem um `ORDER BY` por requisição — as duas verdades não divergem porque são escritas na mesma transação |
| `avaliacoes_de_aula` | MOD-004 | SPEC-025. A nota do aluno sobre uma aula. FK **composta** para `ocupacoes_quadra` e para `alunos` carregando a empresa — sem isso o banco aceitaria a média de uma turma agregar nota alheia, que foi exatamente o vazamento que a validação cruzada achou |
| `acoes_administrativas` | MOD-010 | **SPEC-032.** O **gesto humano**: uma por comando lógico que escreve. Append-only por trigger. A FK do autor **não** carrega a empresa, de propósito — `usuarios.company_id` é nulo para `super_admin`, e uma FK composta o impediria de ser autor de qualquer coisa (LIM-032f) |
| `eventos_de_ocupacao` | MOD-010 | **SPEC-032.** O **alvo técnico**: N por ação, um por ocupação afetada. A cisão entre as duas existe porque um evento não pode apontar para 40 ocorrências ao mesmo tempo — a v1 da spec tentava, e foi reprovada por isso. `transicao_id` casa com o da ocupação e é o que a trigger confere no `COMMIT` |
| `eventos_de_turma` | MOD-010 | **SPEC-069/D1.** O **quarto** alvo técnico, e o que faltava: `turma_professor_alterado` era a única ação do sistema sem evento nenhum — guardava autor e instante e não dizia QUAL turma. Molde literal de `eventos_de_matricula`: duas FKs compostas (ação e turma), append-only, e o índice `(company_id, acao_id)` que o `acao_exige_alvo` do Deploy 2 vai usar. A alternativa recusada era um `turma_id` anulável em `acoes_administrativas` — resolveria este alvo e abriria precedente para `quadra_id`, `aluno_id`, `professor_id` |
| `movimentos_de_credito` | **MOD-011** | **SPEC-033.** O **ledger da carteira**, append-only. O saldo em `alunos.saldo_creditos` é escrito **pela trigger do ledger**, nunca pelo serviço (INV-071), e a guarda cobre `INSERT` **e** `UPDATE` — a primeira versão só cobria `UPDATE`, e a validação cruzada inseriu um aluno com saldo 12345 e zero movimentos. Duas colunas `GENERATED ALWAYS … STORED` servem de discriminante constante em FK composta: é o que faz a devolução só apontar para um **consumo** do mesmo aluno, ocupação e valor (D5), e o que impede consumo em ocupação de **turma** (INV-097). **Únicas colunas geradas do projeto** — e é por elas que a migration desta spec é SQL manual: o `migrate diff` as transforma num `DEFAULT CASE …` que o Postgres recusa com `0A000` |
| `professores.preco_aula`, `config_operacao_empresa.preco_aula_padrao` | MOD-003 | **SPEC-047.** O preço da aula particular, **`DECIMAL(10,2)` em reais** — como `quadras.preco_hora`, e não em centavos como a carteira; a conversão mora num lugar só. As duas são **anuláveis, e nulo não é zero**: nulo no professor é *"herda o padrão do clube"*, nulo nos dois é *"este professor não dá aula particular"*. Zero seria o valor que o ledger recusa, e a aula de graça quebraria na cobrança **depois** de a tela dizer que deu certo — por isso a **INV-122** é `CHECK (... IS NULL OR ... > 0)` nas duas |
| `disponibilidades_professor` | MOD-003 | **SPEC-040.** Quando cada professor atende: uma linha por `(professor, dia_semana)`. E da **ficha**, nao da conta — `professores.usuario_id` e nulavel (INV-014) e a maioria nao tem login. **Nao tem coluna de flag**, e a ausencia dela e a decisao (D6): o molde `horarios_funcionamento` tem `fechado` porque la ha HERANCA e a quadra precisa SOBREPOR um dia aberto herdado; aqui nao ha heranca, entao a flag daria DUAS representacoes de "nao atende" e a SPEC-039 teria de lembrar de filtrar. Primeira tabela a apontar para `professores` com a empresa junto — o `UNIQUE (company_id, id)` de `professores` nasceu nesta migration, sem ele a FK composta morre com `42830` |
| `arquivos_pendentes_exclusao` | MOD-008 | fila de exclusão de objeto de storage (SPEC-017). **A única tabela sem FK para `empresas`** — precisa sobreviver à exclusão da empresa, que é justamente quando há mais objeto para apagar. `company_id` é amarrado à `key` por CHECK. **Vazia: nada escreve nela até a SPEC-018**, que é quem apaga referência |

**Constraints que o Prisma não expressa** (escritas à mão nas migrations, e
que são a garantia real):

| Constraint | Garante |
|---|---|
| `EXCLUDE USING gist ... WHERE status_pagamento <> 'cancelado'` | INV-001: sem overbooking; e cancelar **libera** o slot |
| `UNIQUE NULLS NOT DISTINCT (company_id, quadra_id, dia_semana)` | um único horário padrão por dia (PG 15+) |
| `horarios_coerencia_fechado`, `horarios_hora_cheia` | dia fechado sem horas; horário só em `HH:00` |
| `ocupacoes_valor_por_origem` | `valor` obrigatório em AVULSO, **nulo** em TURMA |
| `no_overlap_por_professor` (`EXCLUDE`, parcial, SPEC-039) | INV-105: o professor não fica em duas **aulas particulares** ao mesmo tempo. `no_overlap_por_quadra` exclui por **quadra** e não sabe de professor — duas aulas do mesmo professor em quadras diferentes passariam as duas. **Não alcança a ocorrência de TURMA** (LIM-039f): ela guarda o professor *na turma*, e o `CHECK` proíbe a coluna na linha dela; quem fecha essa metade é o gate da aplicação. O `WHERE professor_id IS NOT NULL` é sobre **tamanho de índice**, não correção — numa `EXCLUDE`, NULL nunca é igual a NULL |
| `ocupacoes_professor_so_em_avulso` (SPEC-039) | INV-106: professor só em ocupação avulsa. A ocorrência de turma já sabe do professor **pela turma**, e dois caminhos para o mesmo fato divergem no primeiro ajuste |
| `ux_ocupacoes_quadra_client_request_id` (parcial) | idempotência anterior à SPEC-011, ainda válida para linhas antigas |
| `chamadas_origem_tipo_check` + FK composta | cabeçalho de chamada só existe para aula de turma — mesma construção de `presencas` |
| `chamadas_completude_esperados_check` | `completa` exige `esperados > 0`; `desconhecida` e `nao_houve` exigem `esperados` nulo. Amarra os dois sentidos: afirmação sem lastro e lastro sem afirmação são igualmente recusados. **Enumera os três casos um a um** — a versão curta (`completude <> 'completa'`) cobriria também qualquer valor futuro, e um valor futuro que precise de `esperados` passaria calado |
| `presencas_chamada_fkey` (`ON DELETE NO ACTION`) | presença sem cabeçalho é impossível — INV-027 imposta pelo banco. `NO ACTION` e não `RESTRICT` porque apagar a ocorrência cascateia para as duas tabelas na mesma instrução; `RESTRICT` é checado na hora e abortaria |
| `arquivos_pendentes_key_da_empresa_check` | INV-030 no banco: `key LIKE 'empresas/%'` e `split_part(key,'/',2) = company_id::text`. É o que substitui a FK que esta tabela não pode ter |
| `arquivos_pendentes_erro_com_tentativa_check`, `..._lock_com_conflito_check` | erro sem tentativa é afirmação sem lastro; contador de lock e data do conflito existem ou não existem juntos |
| `movimentos_origem_causal_fkey` (6 colunas, SPEC-033/D5) | a devolução aponta para um **consumo** do mesmo aluno, ocupação e valor. O `tipo` do alvo é fixado por **coluna gerada** (`origem_tipo`), que é constante `'consumo'` na devolução — mesma construção de `presencas.origem_tipo`, levada a seis colunas |
| `movimentos_ocupacao_avulsa_fkey` (4 colunas, SPEC-033/INV-097) | consumo e devolução só alcançam ocupação **AVULSA** do próprio aluno. O `CHECK ocupacoes_valor_por_origem` não serve para isto: ele confere o **valor** da ocupação, não a origem do movimento — e a validação cruzada inseriu um consumo numa ocupação de TURMA para provar |
| `movimentos_ocupacao_por_tipo` | `consumo`/`devolucao` **exigem** `ocupacao_id`; `entrada`/`retirada` **proíbem**. Sem ele, `MATCH SIMPLE` pularia a FK de quatro colunas sempre que a coluna fosse nula, e a INV-097 não alcançaria nada |
| `ocupacao_cancelada_exige_devolucao`, `movimentos_consumo_ativo_unico` (SPEC-033) | duas `CONSTRAINT TRIGGER` **diferidas**, no molde da `ocupacao_cancelada_exige_evento`: cancelar reserva paga com crédito exige devolução **por qualquer caminho**, e há no máximo **um consumo ativo** por ocupação. Levantam SQLSTATE **customizados** (`P3301`, `P3302`) porque no `COMMIT` natural o Prisma entrega o erro sem `code`; a aplicação fecha a transação com `SET CONSTRAINTS` **das três nomeadas** e lê `P2010` + `meta.code`. Nome que não existe na lista derruba a transação inteira com `42704`, o que torna a ordem *migration antes do deploy* carga da decisão |
| `quadras_imagem_confirmada_check` (SPEC-018) | AC-007/008 no banco: `imagem_key`, `imagem_confirmada_por` e `imagem_confirmada_em` são as três nulas ou as três preenchidas. Sem isto, imagem pública sem autor seria gravável por qualquer caminho que esquecesse o campo — e a exigência de confirmação viraria aviso de tela |
| `quadras_imagem_confirmada_por_fkey` (`ON DELETE RESTRICT`) | a confirmação vale por ter nome de gente: apagar a conta não pode apagar o autor da afirmação. Mesmo regime de `chamadas.registrada_por` |
| `usuarios_foto_da_empresa_check`, `professores_foto_da_empresa_check`, `quadras_imagem_da_empresa_check`, `empresas_logo_da_empresa_check` (SPEC-018) | INV-030 por coluna de mídia: a chave gravada mora sob a empresa **da própria linha**. Pega chave adulterada no banco, que o prefixo e o escopo por token não pegam — os dois leem o mesmo token. O resto da gramática fica com `chave-de-midia.ts`, fonte única |
| `convites_de_acesso_um_vivo_por_usuario` (índice único **parcial**, SPEC-083) | INV-083b: no máximo um convite vivo (`usado_em` e `revogado_em` nulos) por usuário. Expirado continua vivo para o índice — o reenvio o revoga na mesma transação. **Não aparece no `schema.prisma`** (o Prisma não expressa `WHERE`); a violação vira `409 CONVITE_EM_EMISSAO` pelo tradutor por constraint |
| `convites_de_acesso_fim_unico`, `convites_de_acesso_email_coerente` (SPEC-083) | usado **ou** revogado, nunca os dois; `email_resultado` e `email_em` nulos juntos ou preenchidos juntos |
| `convites_de_acesso_usuario_fkey` (composta, `ON DELETE CASCADE`), `convites_de_acesso_criado_por_fkey` (simples, sem ação) | o convite não cruza empresa e não existe para `super_admin`; apagar o gestor que convidou é recusado pelo banco, em vez de decidido por ele |
| `pedidos_de_redefinicao_email_coerente` (SPEC-090) | o mesmo `CHECK` do convite: `email_resultado` e `email_em` nulos juntos ou preenchidos juntos. **O único da migration que o Prisma não expressa** — os dois índices (`…_token_hash_key`, `…_email_criado_em_idx`), a PK composta e as duas FKs estão no `schema.prisma` |
| `usuarios_foto_da_empresa_check`, parte `company_id IS NOT NULL` | consequência declarada: **`super_admin` não tem foto de perfil.** A gramática da chave começa por `empresas/<company_id>/` e não representa foto de quem não tem empresa. **Decidido em 2026-08-25** (SPEC-018/LIM-005): é conta operacional e o SAdmin não tem tela de perfil. A rota devolve 403 `PERFIL_SEM_EMPRESA` antes de tocar o storage, para o caso nunca virar 500 vindo de constraint |

### 3.1 Triggers — e são as primeiras do projeto

Conferido: **nenhuma migration anterior à SPEC-032 cria `TRIGGER` ou
`FUNCTION`.** Até aqui, toda invariante de banco era `CHECK`, `UNIQUE`, `FK`
ou `EXCLUDE`. Isso muda, e vale saber por quê antes de copiar o padrão.

| Trigger | O quê |
|---|---|
| `acoes_append_only`, `eventos_append_only` | `BEFORE UPDATE OR DELETE` — recusam alteração e remoção nas duas tabelas de auditoria |
| `ocupacao_cancelada_exige_evento` | `CONSTRAINT TRIGGER AFTER UPDATE ... DEFERRABLE INITIALLY DEFERRED` — a transição para `cancelado` exige evento **desta transição** |
| `eventos_turma_append_only` (SPEC-069/INV-069c) | a **sexta** da família, e pela função que já existia: nenhuma função nova, para que a AC-014 não tenha uma pergunta a mais a responder. Consequência operacional: a tabela entra também no conjunto `APPEND_ONLY` de `test/banco/limpar-empresa.ts`, que é outro conjunto — a sabotagem SAB-5 mostra o que acontece com só um deles |
| `eventos_matricula_append_only` (SPEC-031/D21) | a **terceira** da família, e a que faltava: `eventos_de_matricula` é auditoria como as outras duas. Consertar só duas deixaria o fluxo funcional verde e a limpeza do CI abortando |
| `movimentos_append_only`, `movimentos_atualiza_saldo`, `movimentos_consumo_ativo_unico`, `alunos_saldo_so_pelo_ledger`, `ocupacao_cancelada_exige_devolucao` (SPEC-033) | as cinco da carteira — o saldo só muda pelo ledger, e cancelar reserva paga com crédito exige a devolução no mesmo COMMIT |
| `ocupacao_reativada_exige_evento` (SPEC-035/INV-106) | **a metade que faltava da INV-064.** Espelho literal da `ocupacao_cancelada_exige_evento`, na direção contrária: `cancelado -> não-cancelado` exige evento `reativada` desta transição |
| `adicional_cabe_no_estoque`, `ocupacao_com_adicionais_confere_estoque` (SPEC-054/INV-133) | **o estoque conferido pelo banco no momento em que a unidade é tomada** — na inserção do item e quando a ocupação com item muda de intervalo ou sai de `cancelado`. `FOR UPDATE` no adicional e a soma em instrução separada de função `VOLATILE`: sob `READ COMMITTED` a segunda instrução enxerga quem venceu a espera. Recusam com `P3303` (esgotado) e `P3304` (inativo, só na inserção), e a mensagem nomeia o adicional |
| `ocupacao_marca_transacao_de_criacao`, `ocupacao_transacao_de_criacao_imutavel`, `adicionais_da_ocupacao_append_only` (SPEC-054/INV-134) | **o item só nasce na transação da reserva e não muda.** O marcador é do banco (sobrescreve o valor enviado — forjar no `INSERT` não basta) e a inserção do item exige `transacao_de_criacao IS NOT DISTINCT FROM txid_current()` |
| `adicionais_cabem_no_valor`, `valor_com_adicionais_imutavel` (SPEC-054/INV-135) | a soma dos itens cabe no `valor` da ocupação, e o `valor` de ocupação com item não muda |
| `presencas_sem_autor_humano`, `chamadas_completa_so_automatica` (SPEC-076/D10, ADR-028) | **a primeira que recusa por AUTORIA.** `BEFORE INSERT OR UPDATE`: presença com `registrado_por` preenchido, e cabeçalho `completa` de origem não automática, recebem `23514`. Quem escreve presença passou a ser só o fechamento automático (autor nulo), o refechamento do "Desfazer" (a mesma função) e a D9 do script de limpeza. **Mesma válvula** da append-only (GUC **e** `playck_test_cleanup`), que as fixtures de chamada humana legada usam por `test/banco/valvula-de-presenca.ts`. A compensatória mora **fora** de `prisma/migrations` (`prisma/rollback/076-presenca-sem-autor-humano.sql`) — migration pendente é aplicada —, e a ordem de uso é normativa: a compensatória com o binário novo no ar, **depois** o revert do merge (AC-034) |

**São 25 triggers na SPEC-076** (medido em 2026-09-26; eram dezessete na
SPEC-054 e dez antes dela; `SELECT tgname FROM pg_trigger WHERE NOT
tgisinternal`, conferido contra Postgres 18.4 local). A tabela acima nomeia as
que têm raciocínio próprio, não todas. *A
tabela chegou a ficar parada na SPEC-031 com três.*

**A SPEC-054 é a primeira em que a trigger RECUSA POR REGRA DE NEGÓCIO** — as
anteriores guardam auditoria e dinheiro contra erro de caminho. Por isso a
Entrega A (tradução de `P3303`/`P3304` no catch da criação e do movimento) subiu
**antes** da migration: o código anterior tratava a recusa como corrida perdida e
respondia `500`. Medido no ensaio de rollback: **com o código anterior a A, mover
reserva com item para horário sem estoque dá `500`; com A, `409
ESTOQUE_ESGOTADO`.**

**A INV-106 merece uma linha própria, porque ela conserta um raciocínio e não
um defeito.** A INV-064 guardava só a ida (`-> cancelado`), e isso estava
certo **enquanto não existisse caminho que descancelasse**. A SPEC-035 criou o
primeiro (`POST /classes/:turmaId/ocorrencias/:ocupacaoId/reactivate`), e a
guarda virou metade de uma. Sem a volta, a linha do tempo de uma ocupação
mostraria "cancelada por Fulano" sobre uma aula que está no ar.

Ela cobrou na primeira execução: um caso da SPEC-033 (`creditos-reserva`)
descancelava uma reserva à mão com `UPDATE` solto, para provar que a INV-098
permite um consumo novo. **O banco recusou o teste**, e o conserto foi a
simulação passar a gravar o evento — que é o que o produto faz.

**Por que trigger e não `REVOKE`.** Foi a primeira ideia e é inócua: tabela
nova no Postgres **não concede nada a `PUBLIC`**, e a aplicação conecta como
**dona do schema**. Medido, não suposto.

**Por que `DEFERRABLE INITIALLY DEFERRED`.** O evento aponta para a ocupação,
então a ordem natural do código grava a ocupação primeiro. Trigger imediata
falharia sempre. Diferida, só o `COMMIT` julga — e a ordem de escrita dentro
da transação deixa de importar.

**A consequência que morde quem escreve teste:** prova que isola casos por
**rollback nunca alcança o `COMMIT`**, e passa verde sem ter perguntado nada.
Aconteceu — quatro casos que deviam falhar passaram. Todo teste de INV-064
força `SET CONSTRAINTS ... IMMEDIATE` antes de sair.

**A válvula, e por que ela exige DUAS coisas.** A limpeza das suítes de banco
precisa apagar as tabelas append-only. A trigger só abre com o GUC
`playck.limpeza_append_only` **e** `current_user = 'playck_test_cleanup'` —
uma role criada apenas no `globalSetup` do `jest-banco`. Só o GUC não bastava:
`set_config` é chamável por qualquer código e o nome está na migration à
vista, então seria uma **porta permanente que funcionaria em produção**.

**Entrega em duas fases**, e não é preferência: o deploy do DigitalOcean
aplica migration sozinho, e o contêiner antigo serve tráfego durante o deploy.
A `expand` (tabelas, colunas, append-only) é segura junto com o código; a
`contract` (só a `ocupacao_cancelada_exige_evento`) vai **depois** que o
código que grava eventos estiver no ar. Junto, abriria uma janela em que
**todo cancelamento de cliente vira 500**.

## 4. Estrutura de pastas

```
src/
  auth/            MOD-001 — login, sessão, convites, troca de senha
  acesso/          SPEC-083 — `AcessoModule` (dados de MOD-001): o convite
                   de acesso por e-mail — emitir, consultar, ativar, a
                   situação, as rotas públicas `/public/ativacao` e o
                   tradutor por constraint. SPEC-090 — o "esqueci minha
                   senha": `redefinicao.service.ts`,
                   `redefinicao-publica.controller.ts` (duas classes:
                   `EsqueciSenhaController` em `/auth` e
                   `RedefinicaoPublicaController` em `/public/redefinicao`)
                   e `dto/redefinicao.dto.ts`. `cli/` é outra coisa, de
                   antes: o `pnpm acesso:sadmin` (super admin sem senha),
                   fora do módulo Nest
  email/           SPEC-083 — MOD-015 (Email): a porta `ProvedorDeEmail`,
                   os adaptadores Resend e memória, `email.config.ts`, o
                   escape e os modelos em `modelos/`: `convite_de_acesso`,
                   `redefinicao_de_senha` (SPEC-090) e o registro
                   `registro.ts`. **Sem controller e sem tabela**
  companies/       MOD-002 — tenants (+ rota pública por slug)
  people/          MOD-003 — alunos, professores, níveis; `importacao/`
                   (SPEC-038; SPEC-083: cinco colunas, turma, convidados;
                   SPEC-092: a exportação, no mesmo formato)
  classes/         MOD-004 — turmas, chamada e presença.
                   `estado-da-chamada.ts` é a **fonte única** do estado de
                   uma chamada (SPEC-030/INV-030b) e é importado também por
                   `frequencia/` — a regra é de MOD-004, que é dono de
                   `chamadas`. `relogio-da-presenca.ts` é o relógio
                   único do portão da chamada (SPEC-076/D11)
  courts/          MOD-005 — quadras, ocupações, horários, agenda
  payment-config/  MOD-006 — meio de pagamento e status
  frequencia/      SPEC-015 — relatórios de frequência (sem MOD próprio)
  presenca-automatica/
                   SPEC-057/TASK-001 — fechamento automático da chamada:
                   leitor do corte (`CorteDaPresenca`), worker horário
                   (`FechamentoAutomaticoService` + `AgendadorDeFechamento`),
                   trava de credencial e a CLI operacional
                   (`cli/presenca-auto.ts`). **Sem controller, e de
                   propósito**: nenhuma rota ativa ou pausa o job.
                   SPEC-076: o script de operador da limpeza
                   (`cli/limpeza-chamada.ts` + `cli/fecho-de-linhas.ts`)
  dashboard/       MOD-007 — agregações de leitura
  storage/         MOD-008 — porta, adaptador S3, validador WebP, gramática
                   da chave, StorageService, fonte única do upload, fila,
                   worker, advisory lock, limite de abuso e medidor de
                   bucket (SPEC-017). **Sem controller**
  common/          guards, decorators, **pipes**, utils, tipos, smoke;
                   `erros/` (SPEC-082: a tradução de espera e de
                   infraestrutura das rotas de matrícula) e `lock/` (a chave
                   de advisory e, SPEC-082, o prazo de espera da matrícula)
  prisma/          PrismaService (@Global)
                   `adaptador/` (SPEC-091): o conector `pg` para Workers —
                   conexão por requisição, tradução de erro, segundo plano.
                   **Desligado em Node**: só vale se a entrada do processo o
                   registrar (`registrarConector`); só `worker/entrada.js` o faz
  worker/          SPEC-091: as tarefas por cron e a porta de entrada (segredo
                   e IP). Registros em JSON de uma linha
```

**`worker/`, na raiz do repositório** (fora de `src/`), é o Back em Cloudflare
Workers: entrada, `wrangler.jsonc` e dependências próprias (`npm ci`, para não
pesar no build de Node). Lá os seis agendadores não sobem: um cron de 1 minuto
chama cada tarefa. **Ainda não publicado e sem arquivos** (o SDK da AWS é
trocado por um stub que recusa). Gate: job `worker` do `ci.yml`.

**Padrão interno de módulo:** `*.module.ts`, `*.controller.ts`,
`*.service.ts`, `*.service.spec.ts`, `dto/`. Serviço que virou fonte de
verdade transversal ganha arquivo próprio (`horario-funcionamento.service.ts`,
`agenda.service.ts`, `slots.util.ts`).

**`frequencia/` não tem controller nem MOD próprio**, e é o único assim.
(`storage/` também não tem controller, mas tem MOD — e por decisão da
SPEC-017: a rota que exercita o serviço é um controller de teste, fora do
`AppModule`, na TASK-002b. Rota de upload temporária em produção é
superfície de ataque esperando uso.) O
serviço é consumido por `ClassesModule` (relatório da turma) e por
`PeopleModule` (relatório do aluno), e `ClassesModule` já importa
`PeopleModule` — deixá-lo em qualquer um dos dois fecharia ciclo.
`forwardRef` resolveria e esconderia o problema: ele depende só do Prisma e
não pertence a nenhum dos dois.

**`courts/` concentra 4 controllers** (courts, bookings, company-settings,
agenda) porque MOD-005 é dono da linha do tempo da quadra e tudo ali a toca.
É o maior módulo do projeto — ver Gaps.

## 5. Contratos de API

**Hoje: 129 caminhos, 178 operações HTTP** (conferido em **2026-10-29**, na
branch da SPEC-092, lendo o `openapi.json` por `node`; +1 / +1 sobre o `main`
em `0ed8861`). A contagem por spec desde a SPEC-047 está no topo do arquivo.

*Registro de 2026-09-11:* **99 caminhos, 138 operações HTTP** (contra o
`openapi.json`, depois da SPEC-047). A progressão: 85/120 depois da
SPEC-040, 87/122 com a SPEC-035, 88/124 com a SPEC-036, 92/130 com a SPEC-037,
93/131 com a SPEC-038, 97/136 com as SPECs 045 e 046, **99/138 com a SPEC-047**
(`GET /me/professores` e `GET /me/professores/:id/horarios`). As duas medidas aparecem porque "rotas" é
ambíguo: uma versão desta planta dizia "41 rotas" contando caminhos, e trocar a
métrica em silêncio faria o número parecer um salto de escopo.

> **O número anterior — 55 caminhos, 78 operações — era de 2026-08-25**, e ficou
> parado por seis specs. Não é que ele estivesse errado quando escrito: é que
> planta com número datado envelhece **em silêncio**, que é o pior jeito. A
> conferência custa um comando:
> `node -e "const o=require('./openapi.json'); …"`.

**As quatro rotas da carteira** (SPEC-033): `GET`/`POST /students/:id/creditos`
para o gestor — com senha reconferida no ato e `422 SENHA_INVALIDA`, nunca
`401` — e `GET /me/creditos` para o aluno, **sem `motivo`**. Não há `PATCH` nem
`DELETE`: o ledger é append-only, e rota que não existe não precisa ser
defendida.

**A SPEC-038 acrescenta UMA rota com dois comportamentos**: `POST
/students/importar`, com `?conferir=true` validando sem escrever. Duas rotas
separadas diriam a mesma coisa e abririam a chance de a validação de uma
divergir da outra — e a que divergisse seria justamente a que escreve.

Ela reusa o `@UploadDeMidia()`, e o nome fica largo: CSV não é mídia. **A
INV-048 vale mais que o nome** — ela existe para não haver duas configurações
de upload no projeto, e o que vem junto é o teto de 2 MB com os dois portões
(`Content-Length` e streaming) e os mesmos códigos de erro.

**Só CSV, e é decisão de segurança** (LIM-038a): `.xlsx` custaria uma
dependência nova para analisar arquivo binário vindo da internet, e o
analisador de CSV que o projeto precisa cabe em ~50 linhas testáveis. O caso
que mais dá trabalho ali é o **BOM do Excel**: sem removê-lo, a primeira
coluna se chama `﻿nome` e a planilha inteira é recusada apontando para
uma coluna que, na tela do gestor, está escrita certa.

**A SPEC-092 acrescenta a volta: `GET /students/exportar`**, só
`company_admin`, que devolve **todos** os alunos do clube no formato do modelo
(BOM, `;`, CRLF), com `Turma 4…N` quando alguém passa de três e `Status` no
fim. Mora em `people/importacao/`: `planilha-de-alunos.ts` é o escritor puro
(o inverso do `csv.ts`, com a proteção contra fórmula do Excel) e
`exportacao-de-alunos.service.ts` é **uma** consulta para o clube inteiro, com
as turmas por `array_agg` (DEF-013). O handler está na `StudentsController`,
**antes** do `@Get(':id')` (o gate da SPEC-067 confere). O nome do arquivo vai
em `Content-Disposition`, e a própria resposta manda
`Access-Control-Expose-Headers: Content-Disposition` — as opções de CORS
continuam com o conjunto fechado delas. **Até a fase 2, o arquivo não volta
pela importação** (`Status` é `COLUNA_DESCONHECIDA`). O `JOIN` de turmas
também casa pelo clube (`t.company_id = a.company_id`), porque `turma_alunos`
não carrega o clube e o banco aceita a matrícula cruzada; o teste de banco
grava uma e confere que o nome da turma do outro clube não vaza.

**O `Status` tem cinco valores (D3), decididos por `statusNaPlanilha`** a partir
de `alunos.status`, `usuarios.status`, `alunos.vinculo` e
`usuarios.senha_temporaria`, lidos na mesma consulta: `desativado` >
`recusado` > `aguardando aprovação` > `pendente` > `ativo`. **E a importação
tira o `'` da exportação (D5):** a lista de caracteres de fórmula
(`CARACTERES_DE_FORMULA`, em `planilha-de-alunos.ts`) é uma só para as duas
pontas — `celulaDaPlanilha` põe o `'`, `semProtecaoDeFormula` o tira — e a
importação a aplica no `valorDe` da `conferirComContexto`, o ponto único por
onde passa toda célula lida (nome, e-mail, telefone, nível, turma 1 a 10),
antes do `trim`. O `'` antes de outro caractere fica. O teste de banco faz a
ida e volta: exporta `=Ana`, `-x@y.local`, `+55…` e `@Sab`, importa noutro
clube e confere que o gravado é idêntico. **Limite que fica, e é da regra, não
do código:** com a D5 como está escrita (a importação tira o `'` só antes de
`=`, `+`, `-`, `@`, tab ou CR), **nenhuma célula volta como um valor que já
começa com `'` seguido de um desses** — `'=x` vira `=x`, e `''=x` fica `''=x`.
A exportação de `=x` e a de `'=x` são a mesma célula, `'=x`. Três efeitos,
reproduzidos em 2026-10-29 e levados ao Israel como decisão (não consertados):
o nome `'=Ana` volta `=Ana`; o e-mail `'-x@y.com` (que a regex aceita) volta
`-x@y.com`, outra conta, sem erro; e a turma `'@Sab` não pode ser citada pela
planilha, nem pelo próprio arquivo exportado. Fechar exigiria mudar a regra
das duas pontas (proteger e tirar o `'` também antes de `'…'` seguido de
fórmula). E o `'` só sai se for o **primeiro** caractere da célula: o `trim`
vem depois, então ` '=Ana` (espaço antes, só à mão) grava `'=Ana`.

**E a importação passa a aceitar até dez colunas de turma (SPEC-092/D8).**
`Turma 1` a `Turma 3` continuam obrigatórias no cabeçalho (SPEC-091/D1);
`Turma 4` a `Turma 10` são opcionais, **em sequência**. As constantes moram no
DTO (`COLUNAS_DE_TURMA`, `MAXIMO_DE_COLUNAS_DE_TURMA`, `ColunaDeTurma`), porque
o tipo de `TurmaDaLinhaDto.coluna` sai delas — no `openapi.json` é o `enum` de
`turma 1` a `turma 10`. No `lerCabecalho`, a extra fora de sequência conta
como ausente (`PLANILHA_SEM_CABECALHO` nomeando a que falta, ou
`COLUNA_SEM_NOME` se a célula do nome estiver vazia) e `Turma 11` em diante é
`COLUNA_DESCONHECIDA` dizendo que o máximo é 10; a precedência da SPEC-091
(desconhecida → repetida → sem nome → ausente) não mudou. **Nada mudou na
regra de turma nem na escrita**: `errosDeTurma` já recebia a coluna como
texto, e as leituras e o `INSERT` de `turma_alunos` já iam em lote — o teste
de banco do DEF-040 com dez turmas conta **14 instruções da trava ao
`COMMIT`**, as mesmas de três (teto 14).

**As rotas da SPEC-037** são cinco, e a mais interessante é a que o banco
guarda:

| Rota | O quê |
|---|---|
| `GET`/`POST /planos`, `PATCH /planos/:id` | o que o clube vende. **Sem `DELETE`** — plano contratado carrega história, e `ativo: false` é a única forma de sumir com ele |
| `GET`/`POST /students/:id/matriculas` | matricular. **Sem `PATCH` nem `DELETE`** (INV-112): valor e prazo são imutáveis, e renovar é uma matrícula nova |
| `GET /me/matricula` | o plano do aluno, ou `null` — nunca `404` |

**A INV-114 é a invariante nova mais forte do dia.** *Não há matrícula sem o
contrato aceito por aquele usuário naquela versão*, e quem garante é o banco:
FK composta apontando para uma coluna `GENERATED ALWAYS … STORED` em `aceites`
que vale `'contrato'` **só** na linha de contrato. É o terceiro uso do
discriminante constante nesta base (SPEC-033/D5 foi o primeiro).

*O caso que dá sentido ao mecanismo:* sem a coluna gerada, uma `UNIQUE
(usuario_id, versao)` casaria também o aceite do **termo** de mesma versão — e
o aluno teria "aceitado o contrato" tendo aceitado outra coisa. Ensaiado com a
FK ingênua: só o caso do termo fica vermelho; o caso "sem aceite nenhum"
continua verde com o mecanismo errado.

**E o `fim` da matrícula é calculado PELO POSTGRES.** `2026-01-31 + 1 mês` é
28 de fevereiro; o `Date` do JavaScript transborda para 3 de março em
silêncio. Uma coluna gerada resolveria e não pode: `42P17`, a expressão de
`interval` não é imutável.

**As duas rotas da SPEC-036** (`GET`/`PATCH /me/cadastro`) são o "cadastro
híbrido": o gestor começa pela ficha, o aluno termina pelo app, **sobre os
mesmos sete campos**. O DTO do aluno é o MENOR e o do gestor herda dele — o
contrário (um DTO só, com o papel decidindo quais campos valem) foi recusado,
porque campos que ora valem ora não é como nasce escalada de privilégio.

A completude vem **calculada, e não há coluna** (INV-111): a SPEC-037 vai
acrescentar plano e contrato à matrícula, e uma percentagem gravada estaria
errada no dia em que isso entrar. **Ela não bloqueia nada**, e há um gate
(`completude-nao-bloqueia.spec.ts`) que varre `src/` e fica vermelho se alguém
ler a completude fora do módulo dela.

**As duas rotas da SPEC-035**, e o par delas explica a spec inteira:

| Rota | O quê |
|---|---|
| `POST /classes/:turmaId/ocorrencias/:ocupacaoId/reactivate` | desfaz o cancelamento de **uma** aula. `204`, motivo obrigatório, espelho do `/cancel` |
| `GET /classes/:id/ocorrencias-canceladas` | **a porta da anterior.** Sem ela, `reactivate` seria rota sem tela |

**A segunda é a que não parece necessária e é.** Os três filtros de
`agenda.service.ts` trazem `status_pagamento <> 'cancelado'` — certo para o
que a agenda é, e o efeito colateral é que a aula cancelada **some**. Não se
reativa o que não se vê, e a SPEC-039 já tinha pago essa lição na tela: a aula
particular existia, funcionava e ninguém a alcançava.

Ela devolve `horarioLivre` calculado na leitura, que **pode envelhecer** entre
o `GET` e o clique — quem decide é a `EXCLUDE` no `POST`. Guiar reduz o erro;
prometer seria mentir, e é a mesma divisão da janela do professor na SPEC-039.

**E o `PATCH /classes/:id` mudou de significado sem mudar de forma.** O campo
`status` era gravado e não fazia mais nada (medido: a ocupação futura ficava
viva e a quadra bloqueada). Agora inativar cancela a grade futura e reativar a
regenera — e a regeneração pode ser recusada com `409` + `conflicts[]`.

**A reposição de aula fechou o GAP-008, e a metade dele já tinha caído sem
ninguém marcar (SPEC-046).** O GAP dizia que remarcar exigia *"um dado novo (ex.
tabela de ausência por aluno/ocorrência)"* — e a SPEC-031 criou esse dado uma
semana antes, com `faltas_avisadas`. O que faltava era **repor**, e o que
impedia era uma linha: `presenca.service.ts` monta a chamada de
`turmaAluno.findMany`, então visitante de outra turma não era representável.

`reposicoes_de_aula` liga **a falta ao lugar onde ela será reposta**, e o
crédito é **derivado** (`faltas válidas − reposições`) — sem coluna de saldo,
pelo mesmo motivo do `descontoCentavos` da SPEC-037, e ao contrário da carteira
da SPEC-033, onde o saldo é gravado porque dinheiro precisa de extrato com
ordem. **A `UNIQUE (falta_id)` (INV-118) é o que torna a subtração segura**: sem
ela, dois `POST` simultâneos da mesma falta deixariam o crédito negativo.

A vaga de uma ocorrência passou a descontar as faltas avisadas e somar as
reposições, e **a vaga que a reposição usa é a que a falta liberou** — a
LIM-031d continua verdadeira sobre lista de espera e deixou de ser o fim da
história. Isso não cabe em `CHECK` nem em `EXCLUDE` (é contagem com subtração),
e está declarado assim: a garantia é `turmas FOR UPDATE` mais o **FIT-035**.

**SPEC-057/TASK-005/D17 — a conta virou de CONJUNTOS, e mora num lugar só**
(`classes/ocupacao-da-ocorrencia.ts`). A soma de contagens da SPEC-046 errava em
dois casos reais: a falta retida de quem **saiu** da turma subtraía de uma
matrícula que não existe mais (capacidade 2 aparecia com 3 vagas), e o
matriculado que também marcou reposição na mesma aula contava **duas vezes**.
Agora `ocupados = |(M − F) ∪ V|` e `vagasNaOcorrencia = max(0, capacidade −
ocupados)`, com `M` matriculados atuais, `F` faltas avisadas da aula e `V`
visitantes. **Três leitores usam a mesma função**: a agenda do gestor (dia e
semana), `ReposicaoService.oportunidades` e a recusa `TURMA_SEM_VAGA` do
`marcar` — a tela nunca anuncia vaga que o `POST` recusa. `carregarConjuntos`
faz **três consultas para a janela inteira**, nunca uma por ocorrência
(NFR-001); o resumo do mês não chama nenhuma. **Não é a capacidade de
matrícula**: `allocateStudent` continua comparando `|M|` com
`turmas.capacidade`, e vaga liberada por falta não vira matrícula.

**Agenda do gestor (SPEC-057/TASK-005).** O item ganhou `quadraCor`,
`quadraCodigoAgenda` (string decimal), `tipoVisual` (`TURMA` pela origem;
`PARTICULAR` = `AVULSO` com `professor_id`; senão `AVULSO` — derivado, sem valor
novo no banco) e as sete contagens da aula de turma (nulas nas demais). Os nomes
dos visitantes **não** vêm no item — a SPEC-034/AC-001 exige o item da semana
igual ao do dia —, e sim de `GET /agenda/ocorrencias/:ocupacaoId/visitantes`,
carregada ao abrir o diálogo: nome e nível, sem contato, `404` para ocorrência
de outra empresa, inexistente ou avulsa. **Nenhuma rota de escrita nova**: o
diálogo usa `POST`/`DELETE /classes/:id/students/:alunoId`, cuja política,
autoria e rollback de auditoria ganharam prova em banco
(`spec-057-matricula-pela-agenda.db-spec.ts`).

**Cor e código pela API.** `validarCorDeQuadra` (`courts/paleta-de-quadra.ts`)
recusa `null`, formato, fora da paleta e contraste < 3:1 com `400
COR_QUADRA_INVALIDA`; o DTO usa `@Allow()` justamente para a recusa sair com
`code` e não com a lista genérica do `ValidationPipe`. Ausente no `create` usa o
default do banco; ausente no `update` preserva. `codigoAgenda` no corpo é
recusado pelo `forbidNonWhitelisted`. O banco recusa o que passar por fora:
`23502`, `23514`, `23505` e `428C9` (identity `ALWAYS`) — provados em
`spec-057-cor-e-codigo-da-quadra.db-spec.ts`.

> **A ordem de lock desta rota é `turmas` (1) → `alunos` (2) →
> `ocupacoes_quadra` (3)** — um nível a mais que a `FaltaAvisadaService`, que
> toma 2 → 3 e declara aceita a corrida com `removeStudent`. Aqui não dá:
> capacidade é contagem, e um `allocateStudent` concorrente entre a contagem e
> a escrita produz turma acima da capacidade. *A sabotagem provou que essa
> corrida é a única que o lock da turma protege — reposição × reposição já é
> serializada pelo lock da ocupação.*

### O nível decide o acesso (SPEC-075, ADR-026)

> **O clube escolhe (SPEC-089).** `empresas.nivel_restringe_acesso` (padrão
> `false` desde a SPEC-093: clube novo nasce liberado; era `true`) liga e
> desliga tudo o que esta seção descreve. **Quem escreve é o gestor**, pelo
> `PATCH /me/company` (`nivelRestringeAcesso`, só `company_admin`, o clube do
> token), desde a SPEC-093; antes, só por SQL. **Quem lê a coluna é
> `nivelRestringe` (`nivel-efetivo.ts`), e mais ninguém**: `recusaPorNivel` e
> `conferirEdicaoDeNivel` perguntam a ela; as listas usam
> `acessoPorNivelDoAluno`, que devolve `SEM_RESTRICAO` (aceito por
> `podeEntrarPorNivel` e `filtroDeTurmaPorNivel`); a importação lê uma vez por
> lote (sob a trava, na instrução única dos dados do DEF-040, e a decisão é de
> `regraDeNivel`); o SQL do `cheiaAntesDaFila` ganhou `NOT e.nivel_restringe_acesso OR`.
>
> **Teto de idas da SPEC-082:** `entrar` e `confirmar` trazem a coluna na leitura
> de `empresas` que já faziam (do limite de turmas) e a passam ao
> `recusaPorNivel` pelo parâmetro `restringe`; o `allocateStudent` a lê **antes**
> da transação (uma ida fora do teto). Trocar a chave não toma trava (D3), e
> nenhuma das duas leituras de uma corrida é estado inválido (D2: vale para
> entrar, nunca para expulsar). **O `marcarNaTransacao` (reposição) ganhou uma
> ida dentro da transação** — ele não tem teto de idas contado; se um dia tiver,
> a coluna entra numa leitura que ele já faz.
>
> Religar a chave não tira ninguém de turma, e o par (aluno, turma) que nasceu
> com ela desligada é **antigo** para a D12: a próxima edição só é recusada se
> criar um par incompatível **novo**.

**Até a SPEC-075 o nível era recorte de tela** (INV-072a): o servidor não
recusava nada por nível. Agora ele recusa, e **a regra mora num arquivo só**,
`src/people/nivel-efetivo.ts` — sem import do Nest e sem alias de caminho, porque
o seed o importa por caminho relativo.

- **O nível EFETIVO** (D1): o do aluno, ou — para quem não tem — **o primeiro da
  empresa** (menor `ordem`, depois `created_at`, depois `id`). Resolvido na hora,
  nunca gravado. **Toda regra futura que dependa do nível lê o efetivo**, nunca
  `alunos.nivel_id` direto (ADR-026).
- **A regra** (D2): nível **exato**. ~~Turma sem nível é de todos~~ — **toda
  turma tem nível** desde a SPEC-079 (ADR-029): `POST /classes` exige
  `nivelId`, `PATCH` recusa `null` (`400`, no pipe), e a migração A deu o
  primeiro nível a toda turma sem nível; **o banco garante desde o M3**
  (`turmas.nivel_id NOT NULL`). O ramo "turma sem nível" do
  `podeEntrarPorNivel` continua no código, inalcançável (LIM-079a); o do
  `filtroDeTurmaPorNivel` saiu, porque o tipo do Prisma deixou de aceitar o
  nulo.
- **O clube nunca fica sem nível** (SPEC-079/REQ-007): `LevelsService.remove`
  conta e apaga **sob a trava de nível da empresa**, e recusa o último com `422
  ULTIMO_NIVEL_DO_CLUBE` — antes das recusas de uso, porque "mude o nível dessas
  turmas" não tem saída sem outro nível. As migrações da 079 também tomam a trava
  (a chave reproduzida em SQL, provada igual à do TypeScript) e entram **pelo
  nome** na varredura de escritores de nível.
- **Cinco gestos recusam** com `422 NIVEL_INCOMPATIVEL` e texto de quem lê
  (aluno ou gestor): `entrar`, `marcar` reposição, entrar na fila de turma e de
  aula, e **`allocateStudent` — o gestor também** (decisão 5). A recusa é a
  **última antes da de capacidade** (ou de escrever, na fila), lançada depois de
  leituras: é o que faz a **confirmação da fila herdar** a regra e **encerrar**
  a linha (`409` com o `code`).
- **As duas listas do aluno recortam no servidor**: `disponiveis` em memória,
  mantendo a turma em que ele já está; `oportunidades` **no `where`**, antes do
  `take: 200`, pelo mesmo predicado escrito para o Prisma
  (`filtroDeTurmaPorNivel`).
- **As edições de nível não criam par incompatível NOVO** (D12): nível do aluno,
  da turma, criar/reordenar nível — comparando os pares (aluno, turma) antes e
  depois da escrita, na transação, **por identidade de par**. `422
  NIVEL_INCOMPATIVEL_COM_MATRICULAS`.
- **A trava de nível da empresa** (D13): `pg_advisory_xact_lock` **bloqueante**
  com chave de `ChaveDeLock.deTexto('nivel-da-empresa:<id>')`, **primeira
  instrução** da transação dos oito caminhos que matriculam ou mudam nível (os
  cinco do Back que tocam turma e aluno, os dois de nível, e o seed). Ao contrário
  da INV-042 (advisory *depois* de lock de linha, que vale para `pg_try_…`), esta
  **espera** — por isso vem **antes** de tudo: é o **nível 0** da ordem de locks
  da SPEC-064 (turma 1, aluno 2, ocupação 3, fila 4). Medido: a transação mais
  pesada sob ela (`ClassesService.update` com nível e encontros, regenerando 24
  ocorrências) segurou **87 ms** num Postgres local. Não há promessa de latência
  (LIM-075k).
- **Empresa nova nasce com Iniciante, Intermediário e Avançado** (D7), escritos
  por **MOD-003** (`LevelsService.semearNiveisPadrao(tx)`) dentro da transação de
  `CompaniesService.create` — o `CompaniesModule` passa a importar o
  `PeopleModule` (DELTA-006 no `TARGET_ARCHITECTURE.md`; sem ciclo).
- **Integridade** (D9): as FKs de `alunos`, `turmas` e `convites_aluno` para
  `niveis` são **compostas** `(company_id, nivel_id)`; apagar nível usado por
  aluno ou turma é `RESTRICT` (o Postgres 18 devolve **`23001`**, e não `23503`;
  até o 17 é `23503`, e o código aceita os dois — ADR-034);
  convite é `SET NULL (nivel_id)`, que o Prisma não expressa (o schema documenta).

**SPEC-082 — a trava virou leitor/escritor, com prazo (2026-09-30).** Quem
**escreve** nível (editar turma com nível, editar/remover nível, editar aluno
com nível, o seed) continua tomando a trava **exclusiva**, como acima. Os três
caminhos que só **leem** o nível para matricular (`entrar`, `allocateStudent`,
`confirmar` de fila de turma) tomam a do clube em modo **compartilhado** e, na
mesma instrução, uma trava **exclusiva por aluno**
(`matricula-do-aluno:<alunoId>`) — `travarNivelDaEmpresa(tx, empresa, modo)`,
com `modo` obrigatório. Matrículas de alunos diferentes em turmas diferentes
deixam de esperar umas pelas outras; a edição de nível continua excluindo
todas; duas do mesmo aluno continuam em fila (o limite de turmas conta com
isso).

A espera da matrícula é de **2 s no total**, e não por trava: a instrução
inicial grava um prazo absoluto (`playck.prazo`, relógio do servidor), e cada
aquisição seguinte — o `FOR UPDATE` de `turmas` e de `lista_de_espera`, e as
linhas referenciadas por FK, travadas em `FOR KEY SHARE` antes de gravar —
recalcula o `lock_timeout` pelo resto do prazo, dentro da própria instrução
(`src/common/lock/prazo-de-espera.ts`). Por isso o `INSERT` em `turma_alunos`
virou SQL cru, num lugar só (`src/classes/matricula-com-prazo.ts`, com o
marcador `/* matricula-com-prazo */` por onde os dublês o roteiam). Estourou ⇒
**409 `MATRICULA_EM_ANDAMENTO`**; tempo-limite (`timeout: 8000` nas três
transações) ou pool esgotado ⇒ **503 `SERVIDOR_OCUPADO`** — traduzidos **na
borda HTTP** (`src/common/erros/erro-transitorio.ts`), pela etapa em que a
espera nasceu. `entrar` e `allocateStudent` recusam turma já cheia **antes** da
fila da trava, com uma leitura sem lock (`cheia-antes-da-fila.ts`). Gates:
`test/banco/spec-082-*.db-spec.ts` (seis arquivos), o teto de idas
(`spec-082-orcamento-da-matricula.spec.ts`: 13/17/20) e o gate das escritas
(`spec-082-escritas-com-prazo.spec.ts`).

**Os gates:** `test/banco/spec-075-*.db-spec.ts` (integridade, acesso, empresa
nova, edições), o **FIT-055** (`test/fit/spec-075-trava-de-nivel.fit-spec.ts`:
presença da trava por caminho, ordem com handshake em `pg_stat_activity`, a
corrida, o seed como processo) e a **varredura de escritores**
(`src/classes/escritores-de-matricula.spec.ts`), que falha com escritor novo de
`turma_alunos` ou `niveis`, ou chamador novo de `entrarNaTransacao`. **O "Import
boundary lint" que o `TARGET_ARCHITECTURE.md` cita não existe** — a varredura é
o que prende a fronteira de `niveis`.

**A matrícula conta as reposições das próximas aulas** (decisão do Israel,
2026-09-26, no PR da SPEC-075, depois que o FIT-035 ficou vermelho no CI).
Contar só `turma_alunos` deixava a matrícula feita **depois** de uma reposição
na última vaga de um dia passar da capacidade naquele dia — em sequência, sem
corrida. Uma função, `aulasQueAMatriculaLotaria` (`ocupacao-da-ocorrencia.ts`):
simula o aluno entre os matriculados de cada aula da turma que ainda não
terminou e aplica `calcularOcupacao`. Quatro leitores: os dois escritores
(`entrarNaTransacao` → `409 TURMA_CHEIA` com o dia; `allocateStudent` → `409
AULA_LOTADA` com o dia), a lista `disponiveis` (`motivo: TURMA_CHEIA`, uma ida
para todas as turmas) e o varredor da fila de turma (não chama; conta com o
aluno da linha, depois do último lock). E a tela do gestor sabe antes de
alocar: `GET /classes` e `GET /classes/:id` trazem `proximaAulaLotada` (a data,
ou `null`), pela mesma função com um aluno que não é de ninguém
(`ALUNO_NOVO`), só para turma com vaga de matrícula. A regra é a **ADR-027**.
Gate: `test/banco/spec-075-lotacao-da-matricula.db-spec.ts`, 24 casos, com o
"hoje" em relógio fixo (a função recebe o instante).

**O rollback das FKs de nível está pronto e provado:**
`prisma/rollback/075-fks-de-nivel-simples.sql` — fora de `prisma/migrations`,
porque migration pendente é aplicada —, executado dentro de uma transação que
desfaz por `test/banco/spec-075-rollback.db-spec.ts`. Reverter o merge do Back
não troca as FKs de volta; este arquivo é a segunda metade.

**`GET /matriculas/vencimentos` é a primeira rota de matrícula por EMPRESA
(SPEC-045).** As três que existiam eram por aluno, e a consequência era que o
gestor abria ficha por ficha para saber quem vence — medido, dez fichas no
clube de demonstração. Ela mora num controller próprio (`VencimentosController`)
e **não** em `MatriculasController`: aquele é
`@Controller('students/:alunoId/matriculas')`, e pendurar uma consulta da
empresa inteira num caminho que declara um aluno seria mentira de rota. Também
**não** entrou no `/dashboard`: aquela rota devolve três números agregados e é
lida a cada abertura do painel; uma lista ali cresceria com o clube. *A tela
junta as duas — a tela pode; a API não deve.*

**E o `status` do ALUNO era o terceiro (DEF-027), com uma diferença: ele
estava escrito.** A seção do DEF-001, em agosto, nomeou a porta —
*"`garantirVinculoAprovado` lê `vinculo`, não `status`"* — e a correção de lá
fechou `login`, `refresh`, `JwtAuthGuard` e a propagação para
`usuarios.status`, deixando essa aberta. O aluno desligado recebia `401` no
login e continuava sendo **matriculado em plano pago, reservado e alocado em
turma pelo gestor**, com o crédito dele sendo gasto. Fechado no **mesmo lugar
que a SPEC-009 escolheu**: `garantirAlunoOperante` chama
`garantirVinculoAprovado` e acrescenta o status, e as três escritas passaram a
usá-la — vínculo primeiro (`403 VINCULO_PENDENTE`), status depois (`422
ALUNO_INATIVO`). Mais `409 ALUNO_COM_COMPROMISSOS` no `PATCH /students/:id`, e
`422 PROFESSOR_INATIVO` ao dar **turma** a professor inativo (o código já
existia para a aula particular). **`MatriculasModule` passou a importar
`PeopleModule`** por causa dessa trava — sem ciclo: `PeopleModule` importa
`Frequencia` e `Storage`, e nenhum chega lá.

**E o `status` da QUADRA tinha o mesmo problema, com dinheiro dentro
(DEF-026).** `moveBooking` filtrava `status: 'ativa'` no destino desde a
SPEC-034; **criar não filtrava em lugar nenhum** — `availability` oferecia
slots, `POST /bookings` respondia `201` com o crédito debitado como `pago`, e
`agenda.service` (três filtros) escondia a linha do gestor. Cobrado por uma
quadra fora de operação, e invisível para quem poderia desfazer. Cinco portões
fecharam: `availability` devolve `estado: 'fechado'` (o vocabulário que as duas
telas já renderizam — um terceiro estado obrigaria a mexer nos dois
frontends), reservar e criar/editar turma dão `422 QUADRA_INATIVA` (`422` e não
`404`: a quadra existe e o gestor sabe, ele mesmo a desativou), `GET /courts`
filtra **por papel** (`company_admin` vê a inativa, porque é por ela que
reativa; o aluno não — e não é parâmetro de consulta de propósito, parâmetro
seria escolha de quem chama), e `PATCH /courts/:id` **recusa desativar** com
`409 QUADRA_COM_COMPROMISSOS` + `total` e `amostra` quando há compromisso
futuro. **Ele não cancela nada, e é aqui que a quadra difere da turma:**
ocorrência de turma não tem valor próprio; reserva de quadra foi paga com
crédito, e cancelá-la devolve saldo — um botão de status não move dinheiro por
efeito colateral.

**As duas rotas da disponibilidade** (SPEC-040): `PUT`/`GET
/teachers/:id/disponibilidade`. Elas são **assimétricas de propósito** — o
`GET` devolve sempre os sete dias, com `indisponivel: true` calculado nos que
não têm linha (a tela não deveria ter de saber que ausência significa algo); o
`PUT` recebe **só os dias atendidos**, porque não existe flag no modelo (D6).
`PUT` e não `PATCH`: a grade é editada inteira, e substituição total evita o
estado meio-salvo.

**A aula particular NÃO tem rota própria** (SPEC-039): `POST /bookings` ganhou
`professorId` e `valor`, e é a presença do primeiro que transforma o pedido em
aula. Uma rota `/lessons` duplicaria a `EXCLUDE`, a carteira e o cancelamento
para expressar a mesma coisa. Os códigos novos são `422
FORA_DA_DISPONIBILIDADE`, `422 PROFESSOR_INATIVO`, `422 VALOR_SEM_PROFESSOR` e
`409 PROFESSOR_INDISPONIVEL`.

**`POST /bookings/:id/cancel` deixou de responder `204`** e passou a `200` com
`{ creditoDevolvidoCentavos: number | null }` — a tela do aluno precisava saber
se o crédito voltou, e `null` distingue "não havia o que devolver" de "devolveu
zero". *A mudança quebrou o FIT-001 e o smoke do canário, os dois por
conferência incompleta: a primeira varredura não olhou `test/fit/`, a segunda
não olhou `.github/`.*

A fonte é o `openapi.json` **gerado do código**, com gate de CI
(`git diff --exit-code openapi.json`) que falha se ele ficar stale —
verificado funcionando: o arquivo commitado estava em dia. `API_CONTRACTS.md` (raiz) descreve as regras
de negócio por contrato; este documento não as duplica.

### A recorrência da turma é uma tabela filha (SPEC-019)

`turma_encontros` guarda 1..N encontros semanais por turma. As três colunas
que viviam em `turmas` saíram na contract.

**A validação vive fora do serviço** (`encontros.ts`), porque criar e editar
precisam da mesma regra e duas cópias divergiriam. Ela garante a **forma** da
recorrência — pelo menos um, fim depois do início, nenhum par sobreposto — e
**não** garante que caiba na agenda: quem faz isso é o `EXCLUDE`
`no_overlap_por_quadra`, que continua sendo a autoridade final, inclusive
sobre encontros da mesma turma (ele não sabe de qual turma vem cada ocupação).

**A INV-051 ("turma tem ≥1 encontro") NÃO é garantida pelo banco.** Postgres
não expressa "pai com pelo menos um filho" sem trigger, e este projeto tem
zero. Fica com a API e a transação, **declarado em vez de prometido** — a 1ª
rodada de dúvida da SPEC-019 derrubou a versão que prometia o contrário.

**As duas migrations têm preflight que ABORTA**, e o da contract faz três
perguntas: turma sem encontro, encontro com hora inválida, e horário antigo
sem encontro correspondente (backfill parcial). A terceira foi exigida pela
validação cruzada. **A primeira disparou de verdade** contra o harness,
nomeando as turmas — que é a diferença entre "2 turmas sem encontro" e algo
consertável.

### O caminho de erro deixou de ser afirmação (SPEC-023, 2026-08-28)

**Até 2026-08-28 a conta era `{2xx: 90, 4xx: 0}`** — medida em 2026-08-27 e
registrada como LIM-004. Todas as respostas declaradas eram de sucesso, e
**nenhum corpo de erro tinha schema**, embora sejam eles que decidem desvio
de sessão (`SENHA_TEMPORARIA` manda ao primeiro acesso, `CONTA_INATIVA`
encerra a sessão).

A SPEC-023 tirou a conta do zero: `{2xx: 93, 4xx: 5}`; a SPEC-024 levou a `{98, 6}`; a SPEC-025, a **`{2xx: 102, 4xx: 8}`**. Os cinco são os
erros de matrícula do aluno (`ALUNO_NAO_APROVADO`, `TURMA_INATIVA`,
`LIMITE_DE_TURMAS`, `TURMA_CHEIA`, `AULA_HOJE`), publicados via
`ErroDeMatriculaResponseDto`.

**A regra que sai daqui:** rota nova cujo erro **muda o que a tela mostra**
publica o schema do erro no mesmo commit. Foram três ciclos escrevendo que
contrato errado é pior que contrato ausente antes de alguém publicar o
primeiro `4xx` — aviso não é mecanismo.

### O calendário do professor (SPEC-026)

`AgendaDoProfessorService` é **serviço próprio**, e não um parâmetro no
`AgendaService` do gestor. Aquele é orientado a **quadra** e inclui reserva
avulsa — coisas que não são trabalho do professor. Acrescentar um
`professorId?` opcional lá faria uma função responder a duas perguntas
diferentes, e o `?` acabaria esquecido em alguma chamada.

**O escopo mora num método só** (`filtroDasAulasDele`): as duas rotas usam o
mesmo `where`, porque escopo repetido é escopo que um dia diverge.

**SPEC-052 — o resumo do mês diz o TIPO.** `DiaDaAgendaDoProfessorDto` ganhou
`turmas` e `particulares`, contados **no mesmo laço** de `aulas`, por
`origemTipo`: é isso que sustenta `aulas = turmas + particulares` (INV-129, só
aplicação, provada em todo dia devolvido no FIT-013). `aulas` não saiu — o
Cliente em produção lê esse campo.

**SPEC-039 — o filtro ganhou um `OR`, e as duas origens são diferentes.** Na
ocorrência de TURMA o professor vem **pela turma**; na aula particular, pela
coluna da própria ocupação — o `CHECK` proíbe a coluna na linha de turma
(INV-106), então não há caminho único. A reserva de quadra continua fora: as
duas são `AVULSO`, e o que as separa é `professor_id`.

**E a aula particular NUNCA é pendência.** Ela não tem chamada (LIM-039a):
`chamadas`/`presencas` são de turma. Sem a guarda, o `estadoDaChamada`
resolveria `pendente` em toda aula particular já terminada, e o ponto vermelho
do calendário — que existe para dizer *"você esqueceu de registrar"* — viraria
**pendência eterna que o professor não tem como limpar**, porque não existe
chamada para lançar. São duas defesas: `chamada: null` no detalhe do dia, e
`origemTipo !== 'AVULSO'` na contagem do mês. Ela conta em `aulas`, nunca em
`pendentes`.

**O estado da chamada sai resolvido, e desde a SPEC-030 vem de UM lugar** —
`src/classes/estado-da-chamada.ts`. Era a regra mais duplicada do `Back`:
**quatro** consumidores respondiam "esta aula teve chamada?" por **três**
regras diferentes, publicando o mesmo vocabulário. Uma ocorrência com
cabeçalho e zero presenças saía `feita` no calendário e `pendente` na lista
da turma.

A regra vencedora é **o cabeçalho, não a contagem de presenças**: uma turma
onde todo mundo faltou tem cabeçalho e zero presenças, e a chamada foi feita.

Os valores: `futura | em_andamento | pendente | feita | legada | nao_houve |
sem_participantes | sem_registro | cancelada`. **Desde a SPEC-076, `pendente`
não é esquecimento de ninguém:** é a aula que terminou **depois do corte** da
presença automática e que o fechamento ainda não fechou — ninguém lança
presença à mão. A que terminou sem cabeçalho **antes** do corte (ou sem corte)
é `sem_registro`, e não é pendência (D5). `legada` é `desconhecida`, de antes da
SPEC-015. `nao_houve` é a SPEC-030. `sem_participantes` é a SPEC-057.

**O relatório de frequência é a exceção declarada, e não uma regressão:** ele
não usa o estado colapsado, porque o resolvedor responde `cancelada` **antes**
de olhar o cabeçalho e a AC-005 depende de distinguir *cancelada com chamada*
de *cancelada sem*. Ele pergunta o estado ignorando o cancelamento e cruza com
o campo ao lado.

**O `DataDaAgendaParamDto` valida a data**, ao contrário da rota equivalente
do gestor: lá, `parseDateOnly('banana')` monta um `Invalid Date`, o Prisma
consulta com ele e a resposta volta **vazia** — indistinguível de "não há
aula nesse dia". Aqui é `400`.

### A chamada que ninguém marca (SPEC-076, ADR-028)

**O professor lê; ninguém grava presença à mão** (decisões 1 e 9 do Israel).
O `PUT /me/teacher/attendance/:ocupacaoId` saiu do controller, e com ele
`salvarChamada`, `SalvarChamadaDto`/`ItemChamadaDto` e `ChamadaSalvaResponseDto`
— chamado, dá `404` do roteador ("Cannot PUT"), e o FIT-076 confere a mensagem,
porque um handler que sobrasse e jogasse `NotFoundException` não diria isso.
O `GET` fica, e ganhou `estado` (pelo mesmo resolvedor das listas) e
`desfazerNaoHouveAte`.

**Quem escreve presença, depois dela:** o fechamento automático, que agora
grava **`ausente` para quem avisou falta** naquela ocorrência (D2, inverte o
LIM-057m) — a função é uma só (`gravarPresencasDoFechamento`), chamada pelo
worker e pelo refechamento do "Desfazer"; a D9 do script; e o
`registrarNaoHouve`, que só **apaga** linhas automáticas. **O banco garante a
autoria, não o escritor** (LIM-076a): os gatilhos da D10 recusam autor humano
em `presencas` e `completa` humana em `chamadas`, mas um escritor novo que
grave sem autor passaria como se fosse o worker.

**O "Desfazer" do `nao_houve` tem rota própria** (D3):
`DELETE /me/teacher/attendance/:id/nao-houve` e
`DELETE /classes/:turmaId/presencas/:id/nao-houve`, pelo mesmo portão. Só age
com `completude = 'nao_houve'` lido sob a raiz (INV-076c); sem ele, `200` com o
estado atual e nada escrito — e um retry depois do refechamento não destrói a
chamada nova. Sobre chamada que nasceu automática, **refecha na hora com o
`fechada_automaticamente_em` de antes**: apagar e deixar o worker refechar
daria um instante novo, e alternar "não aconteceu"/"desfazer" renovaria a
janela para sempre (INV-076f). Sobre registro humano, apaga o cabeçalho.
`desfazerNaoHouveAte` é o limite do portão (o fechamento + 7 dias, ou o fim da
janela retroativa da data), não nulo só com `nao_houve` gravado e dentro dele.

**Um relógio só** (D11): o portão usava três — `clock_timestamp()` no SQL para
a janela automática, `this.hoje()` para a retroativa e o relógio do Node para
"a aula já começou". Agora `RelogioDaPresenca.agora(tx)` lê
`clock_timestamp()` **uma vez por pedido**, e as três decisões usam esse
instante. É também o que deixa a prova do laço (AC-009 iii) controlar o tempo:
com o relógio injetado em `T + 7 dias + 1 s`, o `PUT …/nao-houve` dá `422
AULA_ANTIGA`.

**`sem_registro`** (D5): ver "O calendário do professor" acima. A frequência
conta essa aula em `pendentesLegadas`, com a descrição trocada ("não cobram
ação"), e não em pendência.

**O script da limpeza** (D8 e D9), `pnpm limpeza-chamada -- contar|aplicar
--ambiente <nome> --instancia <uuid> [--plano <impressão>]`, só com
`MIGRATION_DATABASE_URL`. Por empresa, numa transação: primeiro a D9 (presença
`presente` de quem avisou, em chamada **ainda** automática, vira `ausente`; a
ratificada fica, decisão 12), depois a D8 — cada aula legada sem cabeçalho
some com o **fecho de LINHAS** dela, lido do `pg_constraint` na hora, descendo
por **toda** FK (`SET NULL` inclusive: a `fila_falta_fkey` anulada numa fila
ativa cairia no `fila_credito_chk`), sob um `SAVEPOINT` próprio. O erro de um
`DELETE` do fecho volta ao savepoint e **a aula fica inteira** (o banco
protege: `eventos_de_ocupacao` é só-acréscimo); trava que não vem e timeout
desfazem a empresa. Só **ciclo de linhas** aborta — a autorreferência de
`movimentos_de_credito` é ciclo de tabela, que o fecho nunca percorre porque
nenhuma aula `TURMA` chega lá. O script **não mexe em gatilho, papel nem DDL**
(o db-spec lê o código-fonte para afirmar isso).

`contar` executa e desfaz (LIM-076i), e imprime a **impressão do plano**: o
`sha256` das raízes, de cada linha do fecho e de cada presença da D9, por
empresa, mais o catálogo alcançável e as opções. `aplicar` só roda com ela e a
confere duas vezes: antes de escrever, e em cada empresa **depois de travar as
turmas e as linhas do fecho** (`FOR UPDATE`, na ordem das camadas, da tabela e
da chave — R13). É a trava das linhas, e não a das turmas, que fecha a janela:
`entrarNaAula` é um `INSERT` direto, mas a FK dele precisa da trava de chave
da falta, e espera. Medido: 300 aulas legadas em ~5,5 s no banco local.

**O que prova cada coisa:** `spec-076-worker` (D2), `spec-076-estado` (D5, os
consumidores e o `GET`), `spec-076-nao-houve` (D3/D11, com relógio
controlado), `spec-076-autoria` (D10 pelo login runtime), `spec-076-rollback`
(a compensatória executada), `spec-076-limpeza` (D8/D9, 17 casos, dez
sabotagens) e o FIT `spec-076-chamada` (as rotas pela rede).

### A avaliação é da AULA; a média é da TURMA (SPEC-025)

`AvaliacaoDeAulaService` guarda uma nota por `(ocupacao_id, aluno_id)` e
agrega a média por `avaliacao -> ocupacao -> turma`. **A aula não tem média
própria** — decisão explícita do Israel — e o motivo é o objetivo dele:
*"identificar com facilidade os detratores"*. Média por aula quase nunca
teria volume; a **nota** por aula aponta para o dia concreto.

Três coisas moram em constantes porque são as réguas mais prováveis de mudar:
`MINIMO_PARA_MEDIA` (3, e é privacidade antes de estatística — ver
`SECURITY_PRIVACY.md`), `NOTA_MAXIMA_DE_DETRATOR` (2) e `DIAS_DE_HISTORICO`
(90).

**`GET /me/classes/anteriores` nasceu junto e não é acessório:**
`GET /me/classes` devolve só o futuro, então sem ela a avaliação seria uma
funcionalidade sem porta de entrada. As duas usam o **mesmo corte** de "já
terminou" — lista que oferece o que o servidor recusa é a armadilha do
DEF-011 por outra porta.

**SPEC-052/D6 — o professor não lê mais a média.** `GET /me/classes/:id/avaliacao`
é `@Roles('aluno')`; o professor recebe `403` sem o serviço ser chamado (INV-130,
`test/media-da-turma-por-papel.e2e-spec.ts`). Não é conserto de vazamento: a
mesma média segue pública para os alunos do clube.

**A privacidade é estrutural, não um filtro.** O aluno recebe
`MediaDaTurmaResponseDto`; o gestor recebe `AvaliacaoParaOGestorDto`. São
dois DTOs, e não um `if` no meio do caminho, para que acrescentar um campo do
lado errado seja decisão visível e não vazamento silencioso (INV-025a, com
prova sobre o JSON serializado).

### Os dois prazos, e a falta avisada (SPEC-031)

O clube configura **dois** prazos em horas — sair de turma e cancelar reserva
— e eles são independentes de propósito: a turma tem professor contratado para
a hora, a quadra não.

| Rota | Quem | O quê |
|---|---|---|
| `GET`/`PUT /company-settings/operacao` | `company_admin` | lê e grava os dois prazos. `PUT` é **substituição total** |
| `GET /me/company/operacao` | aluno, professor, gestor | a rota de *capability*: existir é o sinal de versão do rollout |
| `POST`/`DELETE /me/classes/:turmaId/aulas/:ocupacaoId/falta` | **só** `aluno` | avisar que vai faltar, e desfazer |

**`null` é "sem prazo", e é o padrão** — nunca `0`. Os dois desenham a mesma
tela e significam o oposto, e o tipo soma (`SEM_PRAZO` | `HORAS`) existe para
o `?? 0` não ser escrevível.

**A política é avaliada nos DOIS verbos da falta (D23).** Retirar o aviso
dentro do prazo é proibido igual a dá-lo: com o `DELETE` livre, o aluno
avisaria cedo e retiraria em cima da hora, terminando no estado que o prazo
existe para negar.

**A ordem de locks é normativa (D19):** `alunos FOR KEY SHARE` →
`ocupacoes_quadra FOR UPDATE`. Dois locks explícitos, na ordem do INV-029.
Travar `turmas` seria o conserto errado — pegaria o nível 1 além do 2 e do 3.

**A matrícula é consulta própria**, e não a derivação do `alunoId`. Derivar
prova identidade, não matrícula: um aluno da empresa certa, não matriculado na
turma B, passa pelas quatro FKs, porque `faltas_avisadas` não tem FK para
`turma_alunos`. Medido em 2026-09-05: sem a consulta, ele é **aceito**.

### `AULA_HOJE` deixou de existir, em quatro passos (SPEC-031/D11)

O rollout terminou em **2026-09-06**, e os quatro passos foram deploys
separados: (1) o back emite os dois códigos conforme a configuração; (2) os
frontends publicam classificando a resposta; (3) o back para de emitir
`AULA_HOJE`; (4) o código sai do `openapi.json` e os três frontends regeneram
os tipos.

**O passo 3 mudou comportamento**, deliberadamente (AC-003): empresa **sem**
prazo configurado era barrada por "tem aula hoje" em qualquer horário; agora só
o corte de `minutos <= 0` age, e o aluno sai até a aula começar.

**O passo 4 não foi remoção, foi troca.** O enum de `ErroDeMatriculaResponseDto`
listava `AULA_HOJE` e não listava `PRAZO_DE_CANCELAMENTO` — publicar só a
remoção deixaria o contrato escondendo o código que a rota devolve.

**A prova de que o rollout funcionou:** a tela do Cliente não mudou uma linha
nos passos 3 e 4, porque ela mostra a mensagem do servidor sem ramificar no
código. Há teste do contrapositivo — um código que a tela nunca viu também
aparece.

### O aluno entra e sai de turma (SPEC-023)

`MatriculaDoAlunoService` mora fora de `ClassesService` de propósito: lá é o
CRUD do gestor, e as regras do aluno são de outro ator. Misturar deixaria as
regras novas valendo, sem querer, para o caminho do gestor — o oposto do que
a spec decide (REQ-006: o gestor não perde nada).

**O que ele não reinventa é a trava.** `INV-003` é `SELECT ... FOR UPDATE` na
linha da turma e existe desde a SPEC-003; o caminho do aluno usa a mesma
trava na mesma linha. Dois caminhos de matrícula com travas diferentes seriam
duas verdades sobre a mesma vaga.

**E o fuso deixou de ser implícito.** `hojeNoFusoDoClube()`
(`courts/date-time.util.ts`) fixa `America/Sao_Paulo` porque a regra "não sai
no dia da aula" depende de qual dia é. O Brasil é UTC-3, então das 21h à
meia-noite locais o UTC já está no dia seguinte, e aula à noite é o horário
mais comum de clube de tênis.

**DEF-020 (2026-08-29) — e o parágrafo acima ficou meio certo por uma
semana.** Ele dizia, aqui, que `myUpcomingClasses` usava `Date.UTC(...)`
"até hoje". Era verdade, ficou escrito, e ninguém agiu: a SPEC-023 criou a
função para **uma** regra e deixou **seis** serviços em UTC. O Israel viu o
sintoma em produção — aula das 22h sumindo de "próximas aulas" às 21h.

Hoje `hojeNoFusoDoClube()` é a convenção **única** (7 serviços convertidos),
com `mesCorrenteNoFusoDoClube()` para os dois pontos que assumem o mês
corrente. O que mudou de verdade não foi a conversão, foi o **gate** em
`fuso-do-clube.spec.ts`: ele varre `src/` e reprova qualquer arquivo, fora do
`date-time.util.ts`, que calcule "hoje" a partir do relógio do servidor.
Documentar o defeito não o impede — foi o que este parágrafo provou.

**SPEC-042 achou a outra metade do buraco, um dia depois.** O gate procura quem
calcula "hoje" **errado**. `createBooking` não calculava "hoje" de jeito nenhum
— não havia **uma linha** de comparação temporal em todo o caminho de
`POST /bookings`, e sete ocupações nasceram no passado em produção antes de
alguém reparar. **O gate pega "hoje" errado, não "hoje" ausente**, e ausência é
o modo de falha mais silencioso dos dois.

**E o gate não prova o que parece provar, o que a SPEC-041 obrigou a escrever
aqui.** Ele varre bem — 224 arquivos, código sem comentários, com
anti-vacuidade — mas **proíbe um token só**: `getUTCFullYear()`. Um
`new Date().getTime()` passa batido, e é a forma mais natural de escrever uma
comparação de "já passou". **Gate de proibição não prova obrigação — é
categoria errada de mecanismo**, e ampliar o vocabulário não muda a categoria.
Vale como rede contra uma família conhecida de defeitos, não como garantia de
que toda comparação temporal usa o fuso do clube.

A SPEC-041 acrescentou ao arquivo `horaDeMinutos` (o inverso de
`minutosDaHora`, para levar o "agora" de volta ao formato `@db.Time` da coluna)
e `recorteTemporal`, que devolve o fragmento de `where` pronto — corte pelo
**fim** da ocupação, em duas pernas `OR`. A forma de duas pernas é correção, não
estilo: `data >= dia AND hora_fim > agora` descartaria as manhãs dos dias
futuros.

O mesmo valeu para as fixtures: elas usavam `CURRENT_DATE` (data do Postgres,
que roda em UTC) e **13 provas caíram** na hora da conversão, com
`AULA_FUTURA`. Ver `test/banco/hoje-no-clube-sql.ts`.

### Adicionais da reserva: o estoque é do banco, a ordem é da aplicação (SPEC-054)

Rotas em `API_CONTRACTS.md` (CON-005.14 a .19). O que a planta precisa guardar:

- **O valor do adicional está DENTRO de `ocupacoes_quadra.valor`.** Débito,
  `SALDO_INSUFICIENTE`, devolução, prazo e baixa não mudaram uma linha; o preço é
  lido sob a trava e congelado em `valor_unitario`.
- **Nível 2b** (`DATA_MODEL.md`): a criação trava `alunos` → `adicionais` (em ordem
  de `id`, **uma instrução por linha**, `estoque-de-adicionais.ts`) → ocupação; o
  movimento lê os itens sem trava e trava `adicionais` antes da ocupação. **A
  trava da aplicação não é o que dá correção** — tirá-la deixou o FIT-046 verde —;
  ela dá ORDEM: tirada a função de ordenar, a prova determinística
  (`spec-054-ordem-de-travas.db-spec.ts`, barreira observada em `pg_locks`) dá
  `40P01` toda vez.
- **O item é inserido por SQL cru.** A introspecção vê a coluna gerada
  `origem_da_ocupacao` como `@default(AVULSO)`, e com esse default o Prisma envia
  o valor e o Postgres recusa (`428C9`); `dbgenerated(...)` quebra o `migrate
  diff`. Ler pela API de modelo funciona.
- **A impressão digital do pedido sem adicional é byte a byte a de antes** (D9):
  replay de chave gravada pelo código anterior devolve o original, e o inverso
  também (ensaiado).
- **O classificador de recusas do catálogo classifica pela OPERAÇÃO**
  (`recusas-do-catalogo.ts`), não pelo nome da constraint, que o Prisma nem sempre
  entrega; só o `23514` de `CHECK` vira `400 VALOR_INVALIDO`.
- **Rollback:** de B para A é seguro; para antes de A, com itens no banco, é
  proibido — runbook em `OPERATIONS.md`.

### A aula particular pelo ALUNO, e a rota que a tela pediu (SPEC-047)

**O DEF-029 estava em produção**: `POST /bookings` aceitava `valor` de quem
mandasse, e o portão que existia (`VALOR_SEM_PROFESSOR`) só exigia que viesse
junto com `professorId`. Um aluno podia marcar a **própria** aula por R$ 0,01 —
e a carteira debitava exatamente isso. A trava é `422 VALOR_NAO_E_DO_ALUNO`, e
ela vem **antes** de qualquer escrita.

O preço passou a ser de tabela: `professor.preco_aula ?? config.preco_aula_padrao`,
e **não cai no preço da quadra** quando não há nenhum dos dois — `422
AULA_SEM_PRECO`. Cair na quadra seria cobrar um valor que ninguém definiu, em
silêncio.

A regra do `??` mora em **`PrecoDeAulaService.resolver`**, estática e pura. Ela
nasceu duplicada de propósito, com a condição de saída escrita no docstring
(*"se uma terceira cópia aparecer, aí a extração passa a valer a pena"*); a
terceira apareceu, e a extração foi o cumprimento daquela frase. **A consulta
NÃO foi extraída** — as três leem de formas legitimamente diferentes, e injetar
o serviço no `CourtsService` custaria os oito arquivos que o constroem à mão.

**`GET /me/professores/:id/horarios` existe porque a tela não podia decidir.**
A LIM-047e tinha declarado que a quadra viria da disponibilidade e que *"a tela
vai precisar decidir isso"*. Ao ir decidir, a tela descobriu que marcar aula
depende de três fatos e que o aluno enxerga **um**:

| Fato | Rota do aluno antes |
|---|---|
| a quadra está livre | `GET /courts/:id/availability` |
| o professor atende neste dia e hora | nenhuma — é `CompanyAdminGuard` |
| o professor já tem compromisso | nenhuma |

A rota nova cruza os três e devolve o horário **com a quadra já escolhida**,
determinística por nome. Ela não inventa política: os três códigos de recusa
(`404`, `PROFESSOR_INATIVO`, `AULA_SEM_PRECO`) são os do `createBooking`, e o
db-spec pega **cada horário oferecido e manda criar de verdade** — se um for
recusado, a tela está mentindo.

**Mora em `CourtsModule` com prefixo `me/professores`**, ao lado do
`MeProfessoresController` no caminho e longe dele na pasta: a resposta é feita
de ocupação e horário de quadra, e `CourtsModule` já importa `PeopleModule`. O
contrário seria import circular, e `forwardRef` para manter dois controllers na
mesma pasta é conserto pior que a doença.

**A única recusa que a grade NÃO antecipa é a carteira** (LIM-047f): saldo é do
aluno, a grade é do professor. Some com o dia inteiro de quem está sem crédito
trocaria *"faltam R$ 150"* por um desaparecimento sem motivo — quem fecha isso é
a tela do Cliente, mostrando saldo e preço antes da escolha.

### Resposta tipada: 16 de 90, e por que a conta começou em zero

**Até 2026-08-26 nenhuma resposta desta API declarava schema.** Contado, não
estimado: 0 com schema, 90 sem. O Nest só emite schema a partir do DTO de
**corpo de requisição**; resposta exige `@ApiResponse`/`@ApiOkResponse`
explícito, e o projeto não usava nenhum — `grep` por `@Api*Response` no
`src/` inteiro devolvia zero.

**A consequência custou um apagão em produção (DEF-012).** Os três frontends
escreviam à mão *toda* resposta, porque não havia o que gerar. Quando a
SPEC-020/TASK-003 trocou `quadra.esporte` de string para objeto, o tipo
escrito à mão do Cliente continuou dizendo `string`, o typecheck ficou verde
e três telas foram a branco.

Note a assimetria que isso explica: **no mesmo dia**, o Admin pegou um erro de
`UpdateCourtDto` — porque é **requisição**, e requisição tinha schema.

A SPEC-020/TASK-007 tipou a superfície de quadra (**10**: `/courts` × 4,
`/court-sports` e `/court-categories` × 3 cada). A SPEC-019/REQ-006
acrescentou a de turma (**6**), porque foi ela quem quebrou aquelas respostas.

São **16 das 90**. As outras 74 seguem sem schema, e a planta prefere dizer
isso a dar a impressão de que o problema está resolvido.

**A regra que saiu daí, e vale além das duas specs:** quem quebra a forma de
uma resposta paga a proteção **daquela** resposta — nem menos, nem mais.
Publicar as 74 restantes é a SPEC-021/TASK-005; virar mutirão dentro de uma
spec de produto é o erro que originou a SPEC-021 retroativa.

### O que faz um DTO de resposta valer alguma coisa

**Um DTO de resposta escrito à mão é a mesma mentira do tipo escrito à mão no
frontend**, a menos que algo o amarre ao código que produz a resposta. Há duas
amarras, e as duas foram provadas por sabotagem:

| Amarra | Onde | Prova |
|---|---|---|
| `toQuadraResponse(): QuadraResponseDto` | `courts.service.ts` | reintroduzir o DEF-012 no serviço quebra o `tsc`: *Type 'string' is not assignable to type 'OpcaoDeCatalogoResponseDto'* |
| `ConfereContraOContrato<EsporteDeQuadra>` | `catalogos-de-quadra.ts` | acrescentar um campo ao contrato que o Prisma não tem quebra o `tsc` nomeando o campo |

A segunda existe por um motivo específico: o delegate do catálogo usa
`as unknown as DelegateDeCatalogo`, e **duplo cast apaga a checagem**. Sem
essa asserção, renomear `ordem` numa migration continuaria compilando, e o
contrato publicado passaria a mentir. As duas linhas não geram código — são
uma pergunta feita ao compilador.

### `type:` explícito em todo `@ApiProperty`

Não é estilo. Neste mesmo ciclo, um `@ApiPropertyOptional({ format: 'uuid',
nullable: true })` **sem `type`** emitiu schema sem tipo, e o
`openapi-typescript` traduziu para `Record<string, never>` — objeto vazio no
lugar de um uuid. Foi achado pelo typecheck do **Admin**, não por nada aqui.

Convenções observadas: prefixo global `api/v1`; datas como `YYYY-MM-DD` e
horas como `HH:mm` em texto (colunas `@db.Date`/`@db.Time`, base 1970 para
hora); erros de domínio trazem `code` estável (`FORA_DO_EXPEDIENTE`,
`SENHA_TEMPORARIA`, `VINCULO_PENDENTE`, `IDEMPOTENCY_KEY_REUSED`,
`RESERVA_CANCELADA`, `OCUPACAO_DE_TURMA`).

## 6. Autenticação e autorização

- **Access token** JWT (~15 min) no header; **refresh token** em cookie
  `httpOnly`, `SameSite=Strict`, path `/api/v1/auth`, rotacionado a cada uso.
  **Guardado em SHA-256 desde a SPEC-081** (`src/auth/hash-do-refresh.ts`),
  conferido em tempo constante; bcrypt só para linha legada (ver seção 10, "O
  custo de cada requisição").
- **`JwtAuthGuard` faz duas coisas**: autentica **e** aplica INV-008 (conta
  com senha temporária só alcança trocar senha, `/auth/me` e logout). A trava
  mora aqui, e não num `APP_GUARD`, porque guard global roda antes do guard de
  rota — quando `request.user` ainda não existe.
- Papéis: `super_admin` (só `/companies`), `company_admin`, `aluno`,
  `professor` (SPEC-013 — só leitura, e só das próprias turmas: INV-012).
- `usuarios.status = 'inativo'` recusa login, refresh e toda rota
  autenticada (INV-013). A checagem roda **antes** do atalho de
  `@PermiteSenhaTemporaria`, senão a conta inativa trocaria a senha e
  voltaria a operar.
- **`empresas.status = 'inativa'` recusa o mesmo, desde o DEF-028.** Até
  2026-09-10 só o `login` lia o campo: quem já estava dentro seguia operando, e
  o **refresh renovava a sessão indefinidamente** (medido: duas renovações
  seguidas, `200` nas duas). É a mesma frase que o DEF-001 escreveu para a
  conta, doze linhas acima de onde faltava. O guard responde **`403
  EMPRESA_INATIVA`** — código próprio, porque a conta da pessoa está em ordem e
  quem resolve suspensão de clube é o `super_admin` — e custa **zero consulta a
  mais**: `empresa` já vinha no `select` por causa do `contratoVersaoVigente`.
  *(SPEC-081/D2: aquele `select` aninhado eram, na verdade, **duas** idas — o
  Prisma 6.19 roda sem `relationJoins`. Desde a SPEC-081 a leitura do portão é
  **uma** consulta com `LEFT JOIN empresas`, em `lerPortaoDoUsuario`.)*
  O `super_admin` não é barrado (`companyId` nulo): é ele quem reativa.
  Guards: `RolesGuard`, `CompanyAdminGuard`, `SuperAdminGuard`, `TenantGuard`.
- **Escopo por empresa vem sempre do token**, nunca de parâmetro do cliente.
- Throttle: **a chave é o usuário quando o Bearer token confere**, e o IP
  quando não confere ou não existe (SPEC-017/TASK-006). **Exceto onde o
  limite existe para conter quem ainda não é ninguém** — login, aceite de
  convite, auto-cadastro, leitura pública, com a SPEC-083 as duas rotas do
  link de ativação (`/public/ativacao`) e, com a SPEC-090, as três do
  "esqueci minha senha" (`POST /auth/esqueci-senha` com `@LimiteDeLogin()`,
  `GET`/`POST /public/redefinicao` com `@LimitePublico()`, 10 pedidos em 15
  min cada, um balde por rota) contam **sempre por IP**, via
  `@ContagemPorIp()`. Ver seção 10.
- **SPEC-083 — ativar pelo link não abre sessão.** `POST /public/ativacao`
  grava a senha e responde `204`; a pessoa entra pelo login, e passa pelos
  dois portões do `JwtAuthGuard` como qualquer conta criada pelo gestor (o do
  aceite, no primeiro acesso). Nenhum guard novo.
- **SPEC-090 — redefinir pelo link também não abre sessão.** `POST
  /public/redefinicao` grava a senha (`senha_temporaria = false`), revoga os
  refresh tokens **só daquela conta** e responde `204`; a pessoa entra pelo
  login. Nenhum guard novo.

### Papéis de banco (SPEC-057/TASK-001/D3)

**Até a TASK-001 o processo conectava como dono do schema**, e grant nenhum
separava autoridade. A migration `20260918000000_spec057_presenca_automatica_expand`
cria três papéis de grupo (sem login) e o provisionamento cria os logins:

| Grupo | Login | Pode |
|---|---|---|
| `playck_app_runtime` | `playck_runtime` (o processo) | DML nas tabelas, **só SELECT** na configuração; default privileges para tabelas futuras |
| `presenca_auto_operador` | `presenca_operador` (a CLI) | só `EXECUTE` na função operacional |
| `presenca_auto_guardiao` | — | dono da função; `UPDATE(habilitada)` |

O owner (migrador) contorna tudo isso — bypass declarado (LIM-057o) — e só o
passo de migration do `run_command` o usa (`MIGRATION_DATABASE_URL`). **A
trava de credencial do worker** (`credencial-do-worker.ts`) não é autoridade:
é fail-closed de rollout, e mantém o job parado enquanto o processo conecta
como owner ou operador. Gate: `test/banco/spec-057-presenca-automatica-banco`
(privilégios, catálogo, sabotagem de regrant) e
`spec-057-presenca-automatica-worker` (serviços pela conexão do runtime).
Roteiro operacional: `OPERATIONS.md`, "Runbook — Presença automática".

**O conjunto observável da chamada (D4/INV-144).** GET, versão e worker usam
`M ∪ V ∪ S` (o teto/piso do PUT saiu com ele, na SPEC-076) (matriculados, visitantes com reposição,
snapshot). `reposicao.service.ts` `marcar` **e** `desmarcar` tomam a mesma
raiz `turmas FOR UPDATE` → `alunos` → `ocupacoes_quadra` antes de escrever.

## 7. Regras de camada (com gate)

| Regra | Gate |
|---|---|
| Controller não contém regra de negócio — valida, resolve identidade e delega | revisão + `*.service.spec.ts` cobre a regra, não o controller |
| Só o módulo dono escreve na sua tabela; os outros chamam método público dele | testes provam a delegação (ex.: MOD-001 não chama `tx.aluno.create`) |
| Invariante crítica é constraint de banco, não `if` de aplicação | ensaio de migration tenta violar cada constraint antes de aplicar |
| **Nada dentro de `$transaction` custa uma ida ao banco por item de uma lista.** O laço que consulta por ocorrência cabe no timeout enquanto a lista é pequena, e estoura quando o produto deixa a lista crescer — foi o DEF-013 | `def-013-orcamento-da-transacao.spec.ts` monta `ClassesService`, `CourtsService` e `HorarioFuncionamentoService` de verdade e conta as idas: o teto não pode crescer com o número de encontros |
| **Erro do Prisma só vira 409 se for de dado.** Transação expirada e conexão caída não são corrida perdida — traduzi-las em "conflito de horário" faz o produto mentir sobre uma quadra vazia | `ehCorridaPerdida()` em `courts.service.ts`, com teste de P2028 nos dois caminhos de escrita. **SPEC-054/D11 — e a ordem do catch é contrato, nos dois caminhos (criar e mover):** (1) `traduzirRecusaDeEstoque` (`P3303` → `409 ESTOQUE_ESGOTADO`, `P3304` → `422 ADICIONAL_INATIVO`), (2) `ehTravaDoProfessor` → `409 PROFESSOR_INDISPONIVEL`, (3) só então corrida perdida. Recusa de negócio antes de corrida, porque retentar repete a mesma recusa e a segunda tentativa relança cru como `500` — o movimento não tinha o passo 2 e respondia `500` (**DEF-032**, reproduzido por execução em 2026-09-15). O SQLSTATE sai de `sqlstateDoErro` (`recusas-de-estoque.ts`), que lê as **duas** representações do Prisma: `meta.code` do `P2010` (SQL cru) e a mensagem do `PrismaClientUnknownRequestError` (API de modelo, sem `code`). Provas: `spec-054-entrega-a.db-spec.ts` (trigger de teste real, contagem de disparos contra retentativa) e `def-032-mover-aula-com-professor-ocupado.db-spec.ts` |
| **A política de CORS é uma LISTA EXATA, e produção a executa** (`opcoesDeCors` em `common/validation/cors.ts`; instalada por `criarAppDeProducao`) | **Três provas em camadas, e cada uma alcança o que a outra não alcança.** (1) **Forma:** `cors.spec.ts` afirma o **conjunto de chaves** `{origin, credentials, maxAge}` — não uma propriedade —, que `origin` é `Array` e nunca predicado, e que a dedução é `trim` → vazios → dedupe. Derruba curinga, `RegExp` e callback **sem depender de qual origem alguém imaginou**. (2) **Efeito:** `cors-preflight.e2e-spec.ts`, com as três origens normativas e **quatro** negativos nomeados — externa, irmão não listado, **sufixo colado** e `Origin: null` — mais um controle sem `Origin`. (3) **Ligação:** o espião em `bootstrap-de-producao.spec.ts` conta **uma** chamada com o objeto inteiro, um gate de **conjunto** afirma que só `configurar-app.ts` chama `.enableCors(` em produção, e a `AC-002` da SPEC-071 fecha a sequência do `bootstrap()`. **Limite que fica:** a camada de injeção de dependência (`APP_GUARD` e afins) não aparece em nenhuma das três — `LIM-071f`, com cinco gatilhos nomeados |
| Rota autenticada nova nasce coberta por INV-008 | está no `JwtAuthGuard`; sair da trava exige `@PermiteSenhaTemporaria()` explícito |
| **Comparação de UUID em memória não depende da grafia.** Onde os dois lados vêm do banco não há o que fazer; onde um lado vem de fora, ele é normalizado no ponto de comparação — `resolverDeLinhas` (corpo de `POST /classes`) e `TenantGuard` (params crus, porque guard roda antes de pipe) | `horario-funcionamento.service.spec.ts` ("a grafia do `quadraId` não decide a herança") e `tenant.guard.spec.ts`, os dois com par positivo e negativo e fixture de UUID **com letra hexadecimal** — `1111-…` não tem caixa, e `toUpperCase()` sobre ele é no-op |
| **UUID de rota e de corpo chegam ao handler na grafia do banco** (`UuidCanonicoPipe` em todo `@Param` de id; `@UuidNoCorpo` em todo DTO de entrada) | **Quatro camadas, e o limite de cada uma declarado ao lado dela — foi anunciar cobertura que uma camada não tinha que produziu sete rodadas de achado.** (1) **Declaração:** os dois gates leem metadado de runtime, exigem **identidade exata** do pipe com nada depois dele na cadeia, e `@Transform` que roda em `PLAIN_TO_CLASS` (um `{ toPlainOnly: true }` satisfazia a versão anterior sem normalizar nada). (2) **Descoberta:** controllers pelo grafo de módulos, métodos pelo **`MetadataScanner` do próprio Nest** — `getOwnPropertyNames` via 56 parâmetros onde o Nest registra 60, perdendo o que `CourtSportsController`/`CourtCategoriesController` herdam de `CatalogoController`; DTOs pelos `design:paramtypes` das rotas. (3) **Resultado:** `fronteira-do-uuid.http.spec.ts`, por HTTP. (4) **Bootstrap:** `bootstrap-de-producao.spec.ts` executa `criarAppDeProducao`, e **desde a SPEC-071 o `bootstrap.spec.ts` executa o `bootstrap()` inteiro**, com dois observadores complementares — log dinâmico das chamadas que atravessam `app` e `SwaggerModule`, e allowlist AST do arquivo `bootstrap.ts`. **Limite que fica:** guard roda antes de pipe e precisa de prova própria (só o `TenantGuard` lê `params` hoje). O *"nada impede o `main.ts` mexer no app depois de recebê-lo"*, que ficou aqui desde a 7ª rodada da SPEC-001, **caiu**: o `main.ts` tem duas instruções, afirmadas por AST. A fresta remanescente é outra, e está declarada — a camada de DI (`APP_GUARD` e afins) e o nível superior dos módulos que o `bootstrap.ts` importa |
| `openapi.json` nunca fica stale | CI regenera e falha em `git diff --exit-code` |
| **Rota literal nunca é registrada depois de uma paramétrica que a casaria** — foi o DEF-039: `GET /me/classes/anteriores` depois de `GET /me/classes/:id`, e o pipe de UUID respondia 400 numa rota que existia | `test/ordem-de-rota.e2e-spec.ts` (SPEC-067): monta o app pelo harness do e2e e lê a **pilha do Express** — 160 rotas, com herança e prefixo resolvidos, onde a varredura de texto via 156. Gramática fechada (literal ou `:param`): wildcard e opcional **reprovam**, em vez de passar sem ser entendidos. **Limite declarado:** um piso de 100 rotas impede o gate de ficar verde se o Express renomear a pilha — já renomeou, de `_router` para `router`, no 5 |
| Schema e banco não divergem | `prisma migrate diff` deve devolver "empty migration" |
| **O crédito de reposição diz de QUAL ocorrência nasceu** (SPEC-072/D3). `FaltaParaReporResponseDto` publica `ocupacaoId` — a ocorrência de **origem**, nunca a escolhida na reposição. Sem ele, o único dado comum entre a aula e o crédito era `turmaNome + data + horaInicio`: junção por **texto de exibição**, que o schema não torna único e que casaria o crédito errado em produção (`INV-072c`) | `test/fit/spec-072-credito-e-nivel.fit-spec.ts`, com app e Prisma reais. Prova o valor **antes e depois** de marcada a reposição — sem a metade de depois, trocar origem por destino passaria; sem a de antes, publicar o `faltaId` dentro do campo passaria no gate do `openapi.json`, que só confere que o contrato **tem** o campo |
| **Nível NUNCA foi autoridade: o servidor não recusa reposição fora do nível** (SPEC-072/INV-072a). É recorte de exibição do Cliente, e a `SPEC-072` tirou o seletor dele contando com esta frase | **prova no SERVIDOR, e é de propósito:** o mesmo `fit-spec` faz um `POST` real de aluno de nível A em turma de nível B e exige **201**. A varredura do `marcar()` confirma o desenho — entre as recusas que dependem do destino (`TURMA_INATIVA`, `OCUPACAO_CANCELADA`, `PRAZO_DE_CANCELAMENTO` por dois caminhos, `JA_MATRICULADO_NA_TURMA`, `TURMA_SEM_VAGA`), **nenhuma olha nível**. Provar isto no Cliente seria provar com serviço mockado, que não diz nada sobre o servidor — foi o **B02** da 1ª rodada de validação |

## 8. Requisitos de plataforma

Node 22+ (CI usa 22; local 24). `pnpm`. Deploy: DigitalOcean App Platform
(Basic), domínio `api.playck.com.br`. Sem fuso **configurável**: o fuso é
constante (`America/Sao_Paulo`, em `courts/date-time.util.ts`) e não vem do
relógio do servidor — **dívida consciente**, ver Gaps.

## 9. Gaps e pontos de atenção

| # | Gap | Severidade |
|---|---|---|
| 1 | ~~Professor não tem identidade~~ — **fechado em 2026-08-22 (SPEC-013)**. O que sobra: professor só lê; não há chamada/presença, e não existe modelo para isso | Baixa — escopo declarado |
| 2 | **Sem fuso horário configurável.** Constante `America/Sao_Paulo`, num arquivo só, com gate que impede um segundo lugar decidir (DEF-020). Funciona enquanto todas as empresas estiverem no mesmo fuso; vira defeito silencioso na primeira fora — e o lugar de virar campo da empresa é `date-time.util.ts` | Média — gatilho declarado |
| 3 | **Formato antigo de `POST /bookings` ainda aceito**, para não quebrar frontend em produção durante o deploy. Condição de saída no DTO | Média — dívida datada |
| 3b | **`excluirCanceladas` em `GET /bookings`, `deprecated` desde a SPEC-041.** Fica pela janela de skew entre o deploy do Back (DigitalOcean) e o do Cliente (Netlify), mais a aba que o aluno já deixou aberta. Emissor único, já removido; sai no ciclo seguinte ao deploy da Netlify. Condição de saída escrita no DTO | Baixa — dívida datada, emissor zerado |
| 3c | **A lista de reservas do aluno não tem índice que a sustente.** Não existe nenhum índice com `aluno_id` em `ocupacoes_quadra`. Medido em 2026-09-02 e adiado por isso: 100 ocupações na tabela, 12 com aluno, 6 no maior histórico — nesse tamanho índice não muda plano. Desenho pronto em SPEC-041/LIM-041i; gatilho é a primeira empresa na casa dos milhares | Baixa hoje — cresce com o volume |
| 4 | **`courts/` acumula 4 controllers e ~750 linhas de service.** Ainda coeso (tudo toca a linha do tempo), mas é o candidato natural a divisão | Média |
| 5 | Ocupação de turma não tem `aluno_id`: não há como cancelar/remarcar uma ocorrência por aluno (GAP-008). `presencas` é base para resolver, mas **não resolve** — remarcar exige estado além de presente/ausente/justificado | Média — adiado por decisão |
| 6 | Cancelar parte de um bloco de reserva não é suportado (GAP-013) | Baixa |
| 7 | **A regra do passado é assimétrica por papel, e mora só na aplicação** (SPEC-042, D-I5): o aluno não cria nem cancela horário já começado; o gestor faz os dois, porque fechar caixa e corrigir lançamento errado são trabalho real. **Não há CHECK que possa sustentar isso** — a regra depende de quem pede, e o banco não conhece papel. Sete ocupações passadas nasceram antes da guarda e **ficaram**: duas com cobrança em aberto, e apagar cobrança por script é pior que a origem | Média — invariante só de aplicação, por impossibilidade e não por descuido |
| 7 | ~~Sem e-mail de recuperação de senha (GAP-004)~~ — **fechado pela SPEC-090 (2026-10-26, branch `spec090/esqueci-senha`)**: aluno, professor e gestor pedem o link pelo próprio e-mail (`POST /auth/esqueci-senha`) e redefinem por `/public/redefinicao`. Os caminhos por autoridade (gestor gera senha do aluno e do professor; super admin, a do gestor) continuam. Fica de fora a normalização de caixa do e-mail (LIM-090-01, SPEC-051) | — |
| 8 | `seed.ts` cria dado de demonstração; recusa rodar com `NODE_ENV=production` sem variável explícita | Baixa — mitigado |
| 10 | ~~Nenhum papel de painel tem recuperação de senha~~ — **fechado para `company_admin` em 2026-08-23 (SPEC-016)**: o super admin gera senha temporária pelo SAdmin; **e, desde a SPEC-090, o próprio gestor pede o link** (vai para `URL_ADMIN`). **Sobra o `super_admin`**, que não tem papel acima para autorizar e **continua sem "esqueci minha senha"** — filtrado pelo `role` e recusado pela FK composta de `contas_da_redefinicao` (INV-090c). Runbook manual em `OPERATIONS.md`, com gatilhos declarados na LIM-010 | Média — limite declarado |
| 11 | ~~**DEF-006 — o `GET` e o `PUT` da chamada discordam sobre quem ela cobre.**~~ — **fechado em 2026-09-26 (SPEC-076)**: o `PUT` saiu, e não há mais escritor humano de presença para discordar do `GET`. `chamada()` com cabeçalho `completa` devolve o snapshot (INV-020 estrita); `salvarChamada()` recalcula `esperados` como `matriculados hoje ∪ já registrados`. Matrícula posterior a uma chamada completa faz o `PUT` do que o próprio `GET` devolveu virar 422 `CHAMADA_INCOMPLETA`, acusando aluno que a tela não mostra — e sem saída pelo produto (LIM-002: o gestor só lê) | **Alta quando ocorrer** — reproduzida em produção em 2026-08-23 |
| 12 | ~~**O histórico do gestor não expõe `completude`**~~ — **fechado em 2026-08-30 (SPEC-030)**. Ele devolvia `chamadaFeita` derivado de `presencas.length > 0`; agora devolve `estado` resolvido pela fonte única, e `registradoPor` vem do cabeçalho antes das presenças — sem isso uma aula `nao_houve`, que não tem nenhuma presença, não mostraria quem a fechou | — |
| 13 | **`ocorrenciasDaTurma` ordena `data desc` sem teto futuro**, então as ocorrências futuras ficam acima da única lançável: o card "fazer chamada" é sempre o último da lista. Medido em produção em 2026-08-23 (9º de 9 na Turma 02; 15º de 16 na turma 01, que ainda tem 8 ocupações canceladas duplicando as ativas) | Baixa — atrito na operação mais frequente do professor |
| 14 | **`PUT /courts/:id/horarios` com o corpo que o `GET` devolveu quebra a herança.** Quadra que herda o padrão devolve `origem: "herdado"` e os 7 dias herdados; salvar isso sem alterar nada cria horário próprio e a quadra para de acompanhar o padrão da empresa. **Não é defeito hoje** — a tela avisa (*"Salvar aqui cria um horário próprio para ela"*) e oferece "Voltar a usar o padrão". **Mas a segurança mora na frase da tela, não no contrato:** qualquer outro cliente que faça a ida e volta quebra a herança em silêncio | Baixa — declarada na UI, não no contrato |
| 15 | ~~**UUID de body/query sem normalização**~~ — **fechado**, e a lição custou seis rodadas. Declarei completude sobre os sítios **duas vezes, errado nas duas**, e escrevi **cinco gates seguidos** que provavam menos do que anunciavam: string, texto entre parênteses, nome de arquivo, `continue` em propriedade sem metadado, e `plainToInstance` provando metade de um decorador composto. O padrão era um só — perguntar a uma **representação** do código em vez de perguntar ao que o sistema registra e ao que o handler recebe. **`configurarApp` é o único lugar onde a configuração de app pode mudar**, e `main.ts`, `createTestApp` e a prova HTTP passam por ele — desde a SPEC-071 o `main.ts` chega lá por `bootstrap.ts`, e as duas instruções dele são gate | — |

## 10. Catálogo modular observado

| ID | Módulo | Escreve em | Invariantes |
|---|---|---|---|
| MOD-001 | AuthIdentity | `usuarios`, `refresh_tokens`, `convites_aluno` | INV-002, INV-004, INV-008, INV-009, INV-013 |
| MOD-001 (`AcessoModule`) | AcessoModule | `convites_de_acesso`, `pedidos_de_redefinicao`, `contas_da_redefinicao`; na ativação e na redefinição, `usuarios` (senha) e `refresh_tokens` (revoga) | **SPEC-083.** INV-083a a INV-083f. **SPEC-090:** INV-090a a INV-090g, o `RedefinicaoService` e as três rotas do "esqueci minha senha" — inclusive `POST /auth/esqueci-senha`, servida daqui para o `AuthModule` não importar o `AcessoModule`. Módulo Nest próprio, com os dados de MOD-001, por ciclo: `AuthModule → PeopleModule`, e o `PeopleModule` emite convite. **A importação (MOD-003) também escreve `convites_de_acesso`**, no SQL cru dela, com linhas preparadas por `AcessoService.prepararConvite` |
| **MOD-015** | **Email** | — (sem tabela; quem grava o resultado do envio é quem emitiu) | **SPEC-083.** INV-083e, INV-083f, INV-083h. Porta `ProvedorDeEmail` (token `PROVEDOR_DE_EMAIL`), que **nunca lança**; Resend em produção, memória nos testes; sem controller. **Dois modelos desde a SPEC-090** (`convite_de_acesso`, `redefinicao_de_senha`), no registro `modelos/registro.ts` |
| MOD-002 | CompanyManagement | `empresas` | INV-005 |
| MOD-003 | PeopleManagement | `alunos`, `professores`, `niveis` | INV-002, INV-006, INV-010, INV-013, INV-014 |
| MOD-004 | ClassScheduling | `turmas`, `turma_alunos`, `presencas`, `chamadas` | INV-003, INV-012, INV-015 a INV-020, INV-026, INV-027 |
| MOD-005 | CourtBooking | `quadras`, `ocupacoes_quadra`, `horarios_funcionamento`, `pedidos_reserva` | **INV-001**, INV-007, INV-011 |
| MOD-006 | PaymentHandoff | `config_pagamento_empresa` | INV-007 |
| MOD-007 | DashboardReporting | — (só leitura) | — |
| MOD-008 | StorageMedia | `arquivos_pendentes_exclusao` | INV-030 a INV-033, INV-035 a INV-039, INV-042 a INV-044, INV-046 a INV-048 |
| MOD-009 | TermosEAceites | `termos_da_plataforma`, `contratos_da_empresa`, `aceites` | SPEC-024. O portão do aceite roda no `JwtAuthGuard`, em toda requisição autenticada — e é por isso que a versão vigente é constante, não consulta |
| MOD-010 | Auditoria | `acoes_administrativas`, `eventos_de_ocupacao` | **SPEC-032.** INV-061 a INV-064, INV-077, INV-078. Não escreve em `ocupacoes_quadra`: recebe o `tx` de quem escreve, e o registrador é instanciado **pelo caso de uso** — uma instância por comando lógico é o que garante uma ação por gesto |
| **MOD-012** | **Avisos** | `assinaturas_push`, `notificacoes` | **SPEC-062 + SPEC-063 + SPEC-065.** INV-062a a INV-062h, INV-063a a INV-063c. **Dois lados que não se conhecem:** o `TickDeEnvioService` **tira** da caixa de saída (seis transições cercadas, conexão própria, fora de transação de domínio); o `EnfileiradorDeAvisos` **põe** nela, e sempre **dentro da transação do gesto** — aviso sobre gesto que voltou atrás é pior que aviso nenhum. O emissor nunca abre `origem_id`: quem enfileira já responde o prazo |
| **MOD-013** | **FilaDeEspera** | `lista_de_espera`, `notificacoes` (so o aviso do chamado) | **SPEC-064.** INV-064a a INV-064h. **Dois lados que nao se confundem:** o `FilaDeEsperaService` so grava que a pessoa quer a vaga — **nenhum `FOR UPDATE` ao entrar**, porque a unicidade e do indice parcial e o credito e elegibilidade, nao capacidade; o `VarredorDaFilaService` e quem **chama**, e ele toma a ordem canonica inteira (`1 → 3 → 4`), sem o nivel 2, porque nao escreve no aluno. **Chamar dentro da transacao do gesto inverteria `turmas` e `ocupacoes_quadra`** no caminho da falta avisada — foi o segundo bloqueio da validacao. O quinto agendador (`FILA_DE_ESPERA_INTERVALO_MS`) e o unico que, desligado, deixa PESSOAS esperando |
| **MOD-014** | **PreReserva** | `pre_reservas`, `notificacoes` (só o aviso de horário livre) | **SPEC-074.** INV-074a a INV-074i. **Quem avisa é o varredor, nunca o gesto** — nenhum dos cinco caminhos que liberam horário foi tocado, e `ocupacoes_quadra` é só LIDA, sem `FOR UPDATE`. O sexto agendador (`PRE_RESERVA_INTERVALO_MS`) e o lote (`PRE_RESERVA_LOTE`, 1 a 200) — ver a seção da pré-reserva |
| **MOD-011** | **Carteira** | `movimentos_de_credito`, e `alunos.saldo_creditos` **só pela trigger** | **SPEC-033.** INV-070, INV-071, INV-085, INV-095 a INV-098. **Três serviços, e a separação é a decisão:** `CreditosService` é o mecanismo do ledger e recebe o `tx` de quem escreve (reserva, cancelamento); `CreditosAdminService` é o caso de uso do gestor, abre a própria transação e é o único que conhece `bcrypt`; `CreditosDoAlunoService` responde `/me/creditos` **sem `motivo`** (AC-013), e a omissão está no `select`. Juntar os três faria a criação de reserva depender de `bcrypt` |

**Dependências observadas entre módulos:** `AuthModule → PeopleModule`;
`ClassesModule → CourtsModule, PeopleModule`; `CourtsModule → PeopleModule`;
`PaymentConfigModule → CourtsModule`;
`ClassesModule, PeopleModule, DashboardModule → FrequenciaModule`;
`ClassesModule, FrequenciaModule → PresencaAutomaticaModule` (SPEC-057, só
Prisma por baixo); **SPEC-083:** `PeopleModule → AcessoModule, EmailModule`,
`AcessoModule → EmailModule`, e o `AppModule` registra o `EmailModule` direto,
para a configuração ser validada no boot. Sem ciclos — o `AcessoModule` não
importa o `PeopleModule`. **SPEC-090:** `AcessoModule → StorageModule` (a logo
de cada clube na página do link, pelo `LogoDaEmpresaService`, registrado como
provider no próprio `AcessoModule`, como o `AuthModule` faz desde a SPEC-086).
**`StorageModule` não tem dependente nenhum hoje** — é fundação registrada
antes do consumidor, e quem passa a depender dela é a SPEC-018. Exporta
`StorageService` (o caminho de leitura, com a conferência obrigatória) e
`STORAGE_PROVIDER`; **não exporta a configuração**, que carrega o segredo do
Spaces.

**Duas raízes de lock, e são de naturezas diferentes.** `turmas` é a raiz do
agregado da turma (INV-029), com `FOR UPDATE` de linha. A **chave do objeto**
é a raiz do storage (INV-039), com advisory lock — e a raiz é o objeto, não o
recurso de domínio, porque o recurso disputado é o objeto no bucket.

**Ordem global (INV-042):** locks de domínio primeiro, advisory por chave
depois, nunca ao contrário; múltiplas chaves em ordem lexicográfica; e **o
worker de exclusão nunca toma lock de linha** — é a regra que mais protege,
porque ele é assíncrono e roda sozinho, o candidato natural a segurar uma
linha esperando outra coisa.

**Concorrência: `turmas` é a raiz de lock do agregado da turma (INV-029).**
Quatro caminhos a travam antes de qualquer outra linha —
`allocateStudent`, `removeStudent`, `ClassesService.update` (por
`tx.turma.update`, que já é lock exclusivo) e o portão da chamada
(`travarEValidarOcorrencia`, passo 0 de `registrarNaoHouve` e de
`desfazerNaoHouve`; até a SPEC-076 era o do `salvarChamada`, que saiu). O
script da limpeza (SPEC-076/D8) começa pelas `turmas` da empresa, em ordem de
id, e só depois trava as LINHAS do fecho. Ordem de aquisição única, logo sem
ciclo de lock.

Duas armadilhas, cada uma descoberta por uma rodada de validação cruzada:
**ler antes de travar** é ter o lock sem a garantia; e **travar e ler no
mesmo statement** também não basta, porque em `READ COMMITTED` o snapshot é
do statement e só a linha travada é reavaliada (EvalPlanQual) — as demais
relações do `JOIN` ficam no snapshot de antes da espera. Detalhe em
`DATA_MODEL.md`, seção "Concorrência".

**Cinco runners de teste, e a diferença entre eles é o que cada um consegue
reprovar:** `pnpm test` (unit, Prisma mockado), `pnpm test:e2e` (Supertest,
também mockado), **`pnpm test:banco`** — suítes que exigem Postgres real,
que o CI sobe como serviço. Mock não tem lock, snapshot nem constraint;
`test/banco/` existe porque metade das provas da SPEC-014/015 depende
exatamente disso, e a SPEC-017 acrescentou `fila-exclusao.db-spec.ts`, que é
o **ensaio de violação** das constraints da fila: cada teste tenta escrever o
estado proibido e exige que o banco recuse. A SPEC-018:TASK-001 acrescentou
`colunas-de-midia.db-spec.ts`, o mesmo ensaio para as seis colunas de mídia —
**12 dos seus 14 testes ficam vermelhos** quando as constraints são
derrubadas, e os 2 que sobrevivem são justamente os dois casos felizes.

**`pnpm run test:fit`** (`test/fit/*.fit-spec.ts`, SPEC-043, 2026-09-03) é o
**gate de concorrência como check de PR**. Sobe a aplicação REAL — `AppModule`
sem dublê de `PrismaService`, `configurarApp` do `main.ts` — em **dois apps**
(duas pools, pelo mesmo motivo que o FIT-010 abre dois `PrismaClient`) e
dispara pares de requisições HTTP concorrentes contra o Postgres 18 do
runner. FIT-001 prova quatro cenários (mesmo slot; blocos não contíguos com
conflito parcial; `encontros[]` com conflito num dia; cancelar × re-reservar
pelos três caminhos) e FIT-002 a rotação do refresh token, com o estado final
lido no banco. Roda no job **`fit-critical`** do `ci.yml`, em **toda** PR, sem
detector de paths; o ruleset de `main` exige o check no `head_sha` exato. O
FIT-001 em bash do `db-migrate.yml` ficou 26 dias sem rodar
(`AUDITORIA-2026-09-03-FIT-001.md`); o runner novo achou no primeiro run o
**DEF-023** (deadlock `40P01` entre duas reservas virava `500`). A trava
`exigirBancoLocal` continua valendo: só `localhost` — ou, para o canário
`FIT-00x Neon` do `db-migrate.yml`, o host exato de `FIT_CANARIO_HOST`, nunca
o endpoint de produção, que é recusado no código.

E **`pnpm run test:bucket`** (FIT-006), que fala com o **bucket real**. Exige
as 6 variáveis `SPACES_*` e só escreve sob um prefixo próprio. É o único
runner que consegue reprovar ACL por arquivo, CDN, assinatura que expira e
"1 objeto".

**O que a AC-009 afere do CDN mudou em 2026-08-25, e o motivo importa:** o
CDN da DigitalOcean **não repassa o `Cache-Control` do objeto** — devolve o
seu próprio, derivado do TTL do endpoint (`doctl compute cdn list` mostra
`TTL 3600`, e volta `max-age=3600`, sem o token `public`). O objeto está
certo: o teste vizinho lê o mesmo header **pelo S3** e vê
`public, max-age=3600` intacto. A prova passou a exigir a **duração** — a
mesma constante do objeto — e a ausência de `private`/`no-store`. Exigir
`public` seria cobrar do CDN algo que ele não expõe knob para fazer, e FIT
que cobra o impossível vira FIT desligado. A tabela de provas está em
`specs/changes/017-armazenamento-de-arquivo/FIT-006.md`.

Ele tem **job próprio no CI** (`fit-006`), serializado por `concurrency` — a
chave é derivada do conteúdo, então dois jobs simultâneos gerariam a mesma
chave e um apagaria o objeto que o outro lê. **Sem os secrets configurados o
job avisa em vez de passar em silêncio**: job verde sobre nada é pior que job
nenhum. **Os 6 secrets foram cadastrados em 2026-08-25**, então o aviso
acabou: o job agora barra. A *trava* da suíte tem prova separada
(`test/bucket/trava-do-bucket.e2e-spec.ts`), que roda no CI sem credencial.

**Throttle: a chave é o USUÁRIO, não o IP** (SPEC-017/TASK-006). O guard
global é o `ThrottlerPorUsuario`, e **ele confere o Bearer token ele mesmo** —
`APP_GUARD` roda antes do `JwtAuthGuard` de rota, então `request.user` ainda
não existe. A primeira versão lia `request.user` e caía no IP em silêncio;
foi a 3ª validação cruzada que pegou. É `verify`, nunca `decode`: um `sub`
não conferido daria baldes infinitos a quem trocasse o `sub`, o que é pior
que contar por IP. Sem token, o IP é o piso.

**E há rota onde identidade não pode mudar a chave.** `/auth/login` e
companhia contam sempre por IP: este produto tem **auto-cadastro**, então um
balde por conta seria o mesmo que limite nenhum. A marca `@ContagemPorIp()`
vem junto com o `@Throttle` em `LimiteDeLogin()` / `LimitePublico()`
(`common/throttle/contagem-por-ip.ts`) — as duas metades de uma decisão só,
pelo mesmo motivo da INV-048. **Rota pública nova precisa usar as fábricas**;
o gate é `contagem-por-ip.spec.ts`, que confere os handlers reais.

**Em Workers a contagem é outra** (SPEC-091/D8,
`common/throttle/contagem-do-worker.ts`): janela acima de 1 minuto conta na
tabela `limites_de_tentativa`, e o limite geral, na memória da máquina. Em Node
segue o `Map` do `@nestjs/throttler`, e a tabela fica vazia. Gate:
`test/banco/spec-091-contagem-do-worker.db-spec.ts`.

### A lista de espera: uma tabela cuja regra mais cara não cabe nela (SPEC-064)

`lista_de_espera` (migration `20260920200000`, SPEC-064/TASK-001) guarda **duas
filas com direitos diferentes na mesma tabela**: por vaga de MATRÍCULA numa
turma (`turma_id`) ou por vaga de REPOSIÇÃO numa aula (`ocupacao_id`). Nunca as
duas, nunca nenhuma — `CHECK num_nonnulls(turma_id, ocupacao_id) = 1`.

**Até aqui nada é código: são dois `CHECK`, quatro índices únicos parciais e
quatro FKs compostas.** Os índices são parciais
(`WHERE estado IN ('aguardando','chamado')`) de propósito — sem o `WHERE`, uma
única passagem pela fila proibiria a segunda para sempre. E os dois `UNIQUE` de
`estado = 'chamado'` são o que permite ao varredor da TASK-003 ser idempotente
**sem advisory lock**: dois ciclos simultâneos disputam a constraint e um perde
com `23505`.

**O que não cabe na tabela, e é a parte que custou duas rodadas de validação
independente.** A FK do crédito é
`ON DELETE SET NULL ("falta_id")` — com a coluna **nomeada**, porque um
`SET NULL` sem lista anula todas as colunas da chave, inclusive `company_id` e
`aluno_id`, que são `NOT NULL`: o `DELETE` da falta morria com `23502`. Mas
corrigir isso abriu outro buraco: o `CHECK` do crédito é avaliado **no ato do
`SET NULL`**, antes de qualquer encerramento chegar, então `DELETE → UPDATE`
morre com `23514`. Adiar não era opção — o PostgreSQL recusa
`CHECK ... DEFERRABLE` em qualquer versão.

> **A outra metade do mecanismo é de SEQUÊNCIA, e nenhuma constraint a impõe:
> encerrar a linha da fila vem ANTES de apagar a falta, na mesma transação.**

Quem escrever um segundo caminho que apague falta e não souber disso recebe
`23514` e uma mensagem que não diz o porquê. **O segundo caminho apareceu no
mesmo dia:** `limparEmpresa` (test/banco) apaga faltas, e por isso
`lista_de_espera` entrou na lista dela **antes** de `faltas_avisadas`.

A prova de que o banco entregue é este e não um parecido está em
`test/banco/spec-064-lista-de-espera.db-spec.ts`, que lê `pg_constraint` e exige
que a ação referencial nomeie **exatamente** `falta_id` — mesma família do gate
que confere o color type do PNG do badge na SPEC-063: **o artefato entregue, não
a intenção do autor.**

### Entrar e sair da fila, e a regra de crédito que estava escrita duas vezes

A **TASK-002** deu três rotas à tabela — `POST /me/fila-de-espera/turmas`,
`POST /me/fila-de-espera/aulas` e `DELETE /me/fila-de-espera/{id}` — e um módulo
próprio (`MOD-013`), não um anexo de `ClassesModule`: a fila atravessa turma e
ocorrência, e pendurá-la no arquivo mais movimentado do repositório faria o
quinto agendador nascer lá dentro.

**Dois `POST` e não um com `tipo`**, porque as duas filas têm direitos
diferentes (D1): a de turma é para qualquer aluno ativo; a de aula é **só para
quem tem crédito** (LIM-064e). Um corpo com `{ tipo, alvoId }` reescreveria em
TypeScript o `num_nonnulls = 1` que o banco já garante.

**Não há pré-checagem de duplicata.** A AC-001 é `23505 → 409 JA_NA_FILA`: entre
um `SELECT` de checagem e o `INSERT` cabe outra requisição, entre o `INSERT` e a
constraint não cabe nada. Mesma divisão de trabalho da INV-001 e da INV-118.

**E a TASK-002 tornou visível uma divergência de SPEC-046 que estava
escondida.** A conta do crédito derivado estava escrita duas vezes dentro de
`reposicao.service.ts` — uma em `meuCredito`, outra em `marcar` — e elas **não
diziam a mesma coisa**:

| | `meuCredito` (o saldo na tela) | `marcar` (a reposição de fato) |
|---|---|---|
| já reposta, em aula que o clube **cancelou** | **conta de novo** (SPEC-046/D7) | **recusa `FALTA_JA_REPOSTA`** |

Ou seja: **o saldo mostra um crédito que não pode ser gasto.** Corrigir isso é
decisão da SPEC-046 — mexer nele mudaria o saldo de quem já usa o sistema. A
regra foi extraída para `classes/credito-de-reposicao.ts`, onde as duas versões
ficam lado a lado e nomeadas (`contaComoSaldo` e `utilizavel`), e **a fila usa a
estrita**: convidar alguém com um crédito que o `marcar` vai recusar é pior que
não convidar.

### O varredor é o QUINTO agendador, e a constraint é o lock dele

A **TASK-003** deu à fila quem a movimenta. `VarredorDaFilaService` faz três
coisas por ciclo, nesta ordem, e a ordem importa:

1. **expira** chamados vencidos (`chamado_ate < now()`);
2. **encerra** linhas de alvo morto — a rede que pega o que escapar dos sete
   caminhos de domínio da TASK-004;
3. **chama** o primeiro de cada alvo com vaga, **um alvo por transação**.

Expirar **antes** de chamar libera o alvo no mesmo ciclo: sem isso o próximo da
fila esperaria mais um minuto por nada.

**A ordem canônica de quatro níveis, inteira, dentro de cada transação:**
`turmas` (1) → `ocupacoes_quadra` (3, só fila de aula) → `lista_de_espera`
(4, sempre por último). **O nível 2 (`alunos`) fica de fora com razão nomeada:**
o varredor só marca `chamado` e enfileira o aviso; quem escreve no aluno é a
confirmação, e por isso só ela tomará `alunos FOR KEY SHARE`.

**Não há advisory lock entre réplicas, e é deliberado (D8).** Chamar duas vezes
é impossível por construção — o `UNIQUE (turma_id) WHERE estado='chamado'`
recusa o segundo com `23505` e a réplica perdedora desiste daquele alvo. A
constraint já é o lock. É o oposto da purga da SPEC-065, que **apaga**: apagar
duas vezes é trabalho perdido em transação longa.

**Duas contas de capacidade, e elas não se misturam:** fila de turma usa
`|matriculados| >= capacidade` (a de `allocateStudent`); fila de aula usa
`calcularOcupacao`, por conjuntos. **Não é a fórmula da SPEC-046**, que a
SPEC-057/D17 abandonou por dar vaga fantasma — a v1 desta spec a citava, e um
varredor com ela chamaria gente para vaga inexistente.

**O aviso é gravado na MESMA transação que o `chamado`**, com
`tipo = 'lista_espera'` e `titulo = 'Sua vez'`. Ele aparece na caixa da
SPEC-065 **sem uma linha de código novo**, porque aquela caixa recorta por
exclusão (`tipo <> 'teste'`) — decisão tomada lá pensando nesta spec.

**`AgendadorDaFila` é o quinto agendador**, no mesmo molde dos quatro:
`FILA_DE_ESPERA_INTERVALO_MS`, 60 s, não sobe em teste, um ciclo por vez, roda
ao subir. **É o único dos cinco que, desligado, deixa PESSOAS esperando** — os
outros atrasam trabalho de máquina —, e por isso o desligamento sai em `warn`
com a consequência escrita.

### Confirmar compõe dois gestos que já existiam, e não os reescreve

A **TASK-003b** fechou a fila: `POST /me/fila-de-espera/{id}/confirmar` vira
**matrícula** na fila de turma e **reposição** na de aula.

**A ordem canônica inteira, e a v2 da spec não a escrevia:**

```
1  turmas FOR UPDATE              (a turma, ou a da ocupação)
2  alunos FOR KEY SHARE           (só na fila de AULA)
3  ocupacoes_quadra FOR UPDATE    (só na fila de aula)
4  lista_de_espera FOR UPDATE     (a linha do chamado, POR ÚLTIMO)
```

Dizer *"sob a ordem canônica"* sem escrevê-la foi o que permitiu o ciclo que a
1ª rodada de validação achou: o varredor segurava a turma e queria a linha; a
confirmação segurava a linha e queria a turma. **O nível 2 entra só na fila de
aula** — ela cria `reposicoes_de_aula`, a mesma escrita do `ReposicaoService`,
que toma `1→2→3`.

**Duas extrações, e nenhuma cópia de regra.** `ReposicaoService.marcar` e
`MatriculaDoAlunoService.entrar` passaram a ter o corpo da transação num método
que **recebe o `tx`** (`marcarNaTransacao`, `entrarNaTransacao`); a casca
pública continua abrindo a transação sozinha. A confirmação chama o núcleo
dentro da transação dela, e é isso que dá a AC-007: **a reposição e o
`atendida` comitam juntos, ou nenhum dos dois**.

**E a recusa é resultado de domínio, não exceção** — achado v2-03, reaberto em
v4-06. A AC-006 exige que confirmar sem vaga devolva `409` **e** deixe a linha
`encerrada`. Uma exceção lançada de dentro do callback reverteria o próprio
encerramento, e o chamado morto continuaria aparecendo para a pessoa. O serviço
devolve `{ ok: false, code }`, o encerramento comita, e o `409` é montado **no
controller**.

A fronteira entre as duas coisas é explícita: **recusa de domínio** (as duas
serviços lançam `HttpException` depois de leituras bem-sucedidas, e a transação
segue utilizável) vira resultado; **erro de banco** — um `23505` na INV-118,
por exemplo — **aborta** a transação e sobe, deixando a linha em `chamado` para
a pessoa tentar de novo ou o varredor expirar.

### A fila termina em SEIS lugares do domínio, e um deles é normativo

A **TASK-004** espalhou o encerramento pelos gestos que matam o alvo ou o
direito. `encerrarFila` é uma **função que recebe o `tx`**, não um serviço com
transação própria — o encerramento tem de comitar **com o gesto que o causou**,
senão fica a janela em que a aula já está cancelada e o varredor ainda chama
gente para ela.

| Evento | Onde | Avisa? |
|---|---|---|
| ocorrência cancelada (uma ou em massa) | `courts.service.ts` | **sim** (AC-008) |
| turma inativada | `classes.service.ts` | **sim** |
| aluno removido da turma pelo gestor | `classes.service.ts` | não |
| aluno sai da turma sozinho | `matricula-do-aluno.service.ts` | não |
| aluno inativado | `students.service.ts` | **não** (AC-010) |
| **falta retirada** | `falta-avisada.service.ts` | não — **e ANTES do `deleteMany`** |
| prazo vencido | varredor (TASK-003) | não |

**O último é o que custou duas rodadas de validação.** A FK faz
`ON DELETE SET NULL ("falta_id")` e o `fila_credito_chk` é avaliado **no ato do
`SET NULL`**: encerrar depois de apagar dá `23514`. A ordem está escrita em
comentário normativo no serviço, e há uma sabotagem que a inverte — o caso
`AC-009` fica vermelho.

**Só quem estava `chamado` é avisado**, e só quando o **alvo** morreu. Quem
apenas aguardava nunca soube que havia vaga; e quem perdeu o vínculo não recebe
nada, porque a conta está saindo do ar e a sessão acabou de ser revogada.

**O custo é fixo, e o DEF-013 cobrou por isso.** O teto do orçamento da
transação de turma subiu de 8 para 11 idas: 1 consulta de quem estava chamado,
1 `UPDATE` de encerramento, 1 `INSERT` de aviso. **Nenhuma cresce com o tamanho
da fila** — o encerramento é `updateMany` sobre uma lista de ocorrências e o
aviso é um `INSERT` de múltiplas linhas. Um laço por pessoa faria o custo de
editar o horário de uma turma depender de quantos estavam esperando por ela.

### A pré-reserva: o aviso de que o horário vagou (SPEC-074)

`pre_reservas` (migration `20260925180000`, SPEC-074/TASK-001) guarda um
**pedido de aviso** sobre um slot exato — quadra, dia, hora cheia. O aluno toca
num horário OCUPADO; quando ele vagar, **todos** que pediram recebem o aviso ao
mesmo tempo, e quem reservar primeiro fica com ele. **Nada é segurado**
(LIM-074a). A DoR custou **oito rodadas** de validação independente.

**O que é do banco:** três `CHECK`, duas FKs compostas `RESTRICT`, o índice
único **parcial** `WHERE estado = 'aguardando'` (pedir de novo depois de
cancelar ou de ser avisado passa), e o **trigger `pre_reserva_slot_imutavel`**,
que recusa mudar o slot ou o `inicio_em` depois da criação (INV-074h). Em
`notificacoes`, o par índice parcial + `CHECK` de origem do tipo `pre_reserva`.

**O relógio tem duas metades.** Na criação, `inicio_em` sai de
`instanteNoFusoDoClube(data, hora)` — o slot das 21h locais é 00h UTC do dia
seguinte. Depois, o varredor compara `inicio_em` com o `now()` **do banco**, e
não conhece fuso: `executarCiclo()` não recebe relógio nem parâmetro nenhum.

#### Quem avisa é o varredor, e isso é o desenho, não um detalhe

Um horário vaga por **cinco** caminhos, todos em `courts.service.ts`:
`cancelBooking`, `updatePaymentStatus(…, 'cancelado')`,
`cancelOneClassOccurrence`, `cancelFutureClassOccupancies` e `moveBooking` (o
slot de ORIGEM vaga sem nada ser cancelado). **Avisar no gesto** exigiria
mexer nos cinco e lembrar do sexto; **o varredor pergunta pelo ESTADO**, com a
mesma definição de "livre" da grade (`availability`). A lista dos cinco é
cobertura de regressão (AC-007), não prova de completude.

**`ocupacoes_quadra` é só LIDA, e sem `FOR UPDATE`** (INV-074g): o varredor
fica **fora** da ordem canônica de locks. A prova é a AC-021 do FIT-054, com
`lock_timeout = 1s` na URL da conexão — esperar por lock vira `55P03`, e não um
tempo medido.

#### O ciclo, e o sexto agendador

`AgendadorDaPreReserva` é o **sexto** agendador, no molde dos cinco:
`PRE_RESERVA_INTERVALO_MS`, 60 s, não sobe em teste, um ciclo por vez, roda ao
subir. **Separado do da fila por causa do interruptor:** o rollback da SPEC-064
manda derrubar o varredor da fila primeiro, e ele não pode calar este aviso.

1. **expirar** o que começou sem vagar; 2. **encerrar** quem reservou o slot
sozinho — os dois por `id IN (SELECT … FOR UPDATE SKIP LOCKED)`, nunca
esperando outra réplica;
3. **o lote** (`SeletorDoLote`): no máximo `PRE_RESERVA_LOTE` slots — **inteiro
de 1 a 200, só dígitos**, e fora disso o padrão com `warn`: a variável existe
para DESCER, não para subir. Rodízio por `min(coalesce(verificada_em,
criada_em))`: o slot que reprova no expediente vai para o fim, e pedido novo
não fura a fila;
4. **por slot, em transação própria:** aquisição por `SKIP LOCKED`, releitura
da sobreposição, encerramento de quem deixou de operar, transição com
`RETURNING` — **os avisos saem só dele** — e `INSERT … ON CONFLICT DO NOTHING`.

**Data e hora vão ao SQL como TEXTO, com `::date`/`::time`.** Um `Date` chega
como timestamp, e o cast dependeria do fuso da SESSÃO — a regra que o
`courts.service.ts` já registra (DEF-020).

**Não há número fechado de ciclos para o aviso** (LIM-074b). A promessa saiu
na 3ª rodada, depois de errar duas vezes; o que fica é observado: o log de cada
ciclo traz `candidatos` e `slotsPendentes` — **slots, e não pedidos** —, ao
lado de `duracaoMs`.

#### A costura dos testes, e o que a fecha

`SeletorDoLote` é uma classe própria para a AC-029 poder **envolvê-la** e
cancelar um pedido no meio do ciclo, sem parâmetro de teste em
`executarCiclo()`. **O boot não prova que produção registra ESTA classe** — o
Nest sobe com um seletor errado sob o mesmo token. Quem prova é a **AC-030**: o
FIT-054 sobe o `AppModule` com banco real e `PRE_RESERVA_LOTE=1`, pega o
varredor por `app.get(...)` e roda um cenário que só sai na ordem certa com o
seletor real.

**Os dois deltas de implementação, fora do write-set que a DoR declarou:**
`test/banco/limpar-empresa.ts` (o teste de cobertura reprova tabela com
`company_id` que a limpeza não conhece) e o `preReserva` no dublê do Prisma
(`test/utils/prisma-mock.ts`, que lista os delegates à mão).

### Os avisos do clube: quem põe na fila e quem tira (SPEC-062, SPEC-063)

**Esta seção chega atrasada, e o atraso é o primeiro registro dela.** A
SPEC-062 subiu o módulo `src/push/` inteiro — assinatura, caixa de saída,
tick, sete gates de segredo — **sem tocar nesta planta**, contra a regra dura do
`CLAUDE.md`. Quem lesse o catálogo modular depois daquele ciclo concluiria que o
projeto não manda push. Planta desatualizada é pior que planta ausente, porque
quem lê confia nela.

**A tabela `notificacoes` é uma caixa de saída, e os dois lados dela não se
conhecem.**

| | Quem **põe** | Quem **tira** |
|---|---|---|
| Quem é | `EnfileiradorDeAvisos` (SPEC-063) e `PushService.enfileirarTeste` (SPEC-062) | `TickDeEnvioService`, a cada 60 s |
| Onde roda | **dentro da transação do gesto** | conexão própria, **fora** de transação de domínio |
| O que sabe | quem recebe, o texto e o prazo | só as colunas da linha |

**O emissor nunca abre `origem_id`.** Foi um achado da 1ª rodada de validação da
SPEC-062: se o tick precisasse consultar a origem para descobrir o prazo, a
caixa de saída deixaria de ser caixa de saída. Por isso `expira_em` é coluna, e
**quem enfileira responde a pergunta** — `NULL` significa "sem prazo", e o TTL
vira 24 h.

**Por que o aviso nasce dentro da transação do gesto.** Se a edição da grade
falha, as linhas de aviso vão junto, sem código nenhum para isso — um aviso
sobre um gesto que voltou atrás é pior que nenhum aviso, porque a pessoa passa a
confiar num aviso que já não descreve o mundo.

E é isso que torna o `ON CONFLICT (origem_id, destinatario_id) WHERE
tipo = 'gesto' DO UPDATE` **obrigatório, não detalhe**: um `23505` dentro da
transação aborta a transação inteira, e a transação aqui é a **do próprio
gesto**. Sem ele, um aviso duplicado desfaria a edição de grade com uma
mensagem de erro que culpa notificação.

**O custo dentro da transação é fixo, e isso é gate.** O `DEF-013` conta idas ao
banco na transação de turma, porque foi um laço dentro dela que derrubou
produção com `P2028`. O enfileirador gasta **duas idas, sempre**: uma consulta
que resolve todos os destinatários e um `INSERT` com todas as linhas em
`VALUES`. Dez alunos custam o mesmo que um; o teto subiu de `5 + dias` para
`7 + dias` com o motivo registrado, como a SPEC-032 já havia feito de 3 para 5.

**O texto do aviso não carrega texto escrito por ninguém** (INV-063a). Só dia,
hora e quantidade. `Turma.nome` é texto livre e o clube escolhe — "Turma da Ana"
é nome plausível —, então quem diz *qual* turma é o `destino_url`, que carrega
**id**, nunca slug. O título vem de vocabulário fechado de três valores, e é o
que torna a regra verificável em vez de prosa.

### O QUARTO valor de `tipo`, e a guarda que passou a ter carga (SPEC-068)

A SPEC-068 acrescentou dois avisos que o card pedia e o produto não dava —
**troca de professor** e **nota de 1 ou 2 estrelas** — e as duas decisões
importantes dela são de mecanismo, não de texto.

**O `tipo` da tabela tem quatro valores, e o quarto não é gesto.** `gesto`
(SPEC-063), `teste` (SPEC-062), `lista_espera` (SPEC-064) e agora
**`avaliacao_baixa`**. A troca de professor **é** gesto e entrou no enum
`TipoDeAcao` (o catorze); a nota baixa não é — é condicional (`nota <= 2`), o
público é outro, e pôr avaliação no enum de ações faria o extrato de uma quadra
registrar um gesto que gestor nenhum fez.

**Cada `tipo` com idempotência tem o par UNIQUE + CHECK, e o par é indivisível:**

| `tipo` | Índice parcial | CHECK que o mantém vivo |
|---|---|---|
| `gesto` | `notificacoes_gesto_por_destinatario_key` | `notificacoes_gesto_tem_origem_chk` |
| `avaliacao_baixa` | `notificacoes_avaliacao_por_destinatario_key` | `notificacoes_avaliacao_tem_origem_chk` |

Sem o CHECK o índice é **letra morta e em silêncio**: no PostgreSQL `NULL` não
colide com `NULL`, então a UNIQUE parcial aceitaria quantas linhas sem origem
quisessem entrar. É por isso que a idempotência do aviso de nota baixa
**dispensa isolamento serializável** — a proteção não mora na leitura do estado
anterior, mora no banco, e o mesmo aluno em dois aparelhos resolve no
`ON CONFLICT DO NOTHING`.

**A exclusão do autor passou de `<>` para `IS DISTINCT FROM`, e isso não é
estilo.** Até 2026-09-22 a guarda `usuario_id IS NOT NULL` do professor sem
conta era **carona**: `NULL <> '<uuid>'` dá `NULL` em Postgres, não `TRUE`, e o
próprio comentário no código registrava que sabotá-la deixava a FIT-049 verde.
Com `IS DISTINCT FROM`, a guarda é a única coisa entre um `NULL` e o `INSERT` —
tirá-la produz `23502` e reprova. **A única perna anulável é
`professores.usuario_id`**: `alunos.usuario_id` é `String @unique` e
`usuarios.id` é PK, então a troca não muda nada nos outros ramos (plano
conferido: `Bitmap Heap Scan`, custo 9.52 nos dois).

**O que o extrato NÃO registra, e fica dito:** a ação `turma_professor_alterado`
não carrega evento — trocar o professor não muda ocupação nem matrícula, e não
existe tabela de evento para o fato. Ela guarda **quem** e **quando**, não
**qual turma**. Inventar um evento de ocupação para carregar o `turmaId` seria
auditoria semanticamente falsa, que é pior que auditoria incompleta. Fechar isso
é uma tabela `eventos_de_turma`, e está declarado na spec **sem dono**.

### O terceiro lado da `notificacoes`: a caixa de ENTRADA (SPEC-065)

Até aqui a tabela tinha dois lados que não se conhecem. **Agora são três**, e o
novo é o único que lê por conta de gente:

| | Põe | Tira | **Lê** |
|---|---|---|---|
| Quem | `EnfileiradorDeAvisos` | `TickDeEnvioService` | `CaixaDeAvisosService` |
| Quando | na transação do gesto | a cada 60 s | quando alguém abre `/avisos` |
| Por onde | `origem_id`, `destinatario_id` | `estado`, `proxima_tentativa_em` | `company_id`, `destinatario_id`, `criada_em` |

**A regra mais fácil de errar, e ela está no centro da spec: `expira_em` NÃO
filtra a caixa.** Aquela coluna responde *"até quando vale a pena TENTAR
enviar"* — um aviso de aula expira no fim da ocorrência porque, depois disso,
chegar ao aparelho é pior que não chegar. Quem abre a caixa amanhã está
fazendo outra pergunta: *"o que aconteceu?"*. Filtrar por ela esvaziaria
justamente os avisos que a pessoa **não viu na hora** — os que motivaram a
spec.

**Nem `estado` filtra.** A caixa mostra `sem_destino` e `falha_definitiva`
também; se espelhasse só o que o push entregou, resolveria a conveniência de
reler e **não** a perda que a LIM-062b declarava.

**O que ela NÃO devolve, e por quê:** `estado`, `tentativas`, `ultimo_erro`,
`reivindicada_por` e **`origem_id`**. O último é o perigoso — na SPEC-063 ele
aponta para `acoes_administrativas`, que carrega `autor_id`, e expô-lo
permitiria descobrir **quem** cancelou a aula. O mecanismo é `select`
explícito, uma lista do que ENTRA: com `omit`, um campo novo apareceria
sozinho no JSON.

**A purga é a única coisa do módulo que apaga dado.** De hora em hora, em
lotes de 5.000, cada lote na sua transação e sob `pg_try_advisory_xact_lock` —
e ela **nunca** apaga linha não terminal, por mais velha que seja: `pendente`
com 90 dias é defeito do tick, e apagá-la esconderia o defeito. Conta e grita
no log.

**O plano dela foi medido, não suposto** (AC-022): com 200 mil linhas e poucos
elegíveis — o caso normal —, `Index Scan` em 0,1 ms e 10 buffers. Os dois
índices que já existiam carregam `criada_em` na cauda, e é isso que dispensa um
índice de purga.

**E o `advisory-lock` saiu de `src/storage/`.** Ele nunca foi de storage: é de
lock, e agora mora em `src/common/lock/`, com o cálculo intacto — a INV-043
protege o **algoritmo**, e os `bigint` cravados no teste provam que ele não
mudou.

**Os gates da chave privada VAPID (INV-062b) rodam na CI dos quatro
repositórios** — `scripts/gate-g5-chave-privada.mjs` aqui, `gates-de-push.mjs`
nos três fronts. O aprendizado que os produziu: os primeiros gates procuravam o
**nome** da variável, e bastava cadastrá-la com outro nome para passar por
todos. **O nome não é o portador; o valor é.**

### O convite de acesso por e-mail: MOD-015 e o `AcessoModule` (SPEC-083)

*Escrita em 2026-10-04 sobre a branch `spec083/convite-por-email`
(`e3b178b`). **No ar desde 2026-10-04** (back#164 → `994a091`), com o convite
real recebido e ativado pelo Israel no mesmo dia (`OPERATIONS.md`, "Runbook —
E-mail pela Resend"). Decisão: ADR-030.*

*Desde a SPEC-090 (2026-10-26) há um segundo e-mail, a redefinição de senha,
e o registro dos modelos saiu do `convite-de-acesso.ts` para
`modelos/registro.ts`; a tabela abaixo descreve a SPEC-083. Ver "O esqueci
minha senha (SPEC-090)", no fim desta seção.*

**O produto passou a enviar um e-mail, e só um: o convite de acesso.** O gestor
o emite pela ficha do aluno ou do professor, ou marca linhas na importação; a
pessoa recebe um link de uso único e cria a própria senha. Três peças, e a
fronteira entre elas é o desenho:

| Peça | Arquivos | Faz | Não faz |
|---|---|---|---|
| **MOD-015 — Email** (`EmailModule`) | `src/email/`: `provedor-de-email.ts` (porta, motivos, blocos de 100), `resend-provedor-de-email.ts`, `memoria-provedor-de-email.ts`, `email.config.ts`, `escapar-html.ts`, `modelos/convite-de-acesso.ts` | monta e envia a mensagem; traduz o erro da Resend num dos cinco motivos | não toca o banco; não conhece convite nem pessoa além dos campos do modelo |
| **`AcessoModule`** (dados de MOD-001) | `src/acesso/`: `acesso.service.ts`, `ativacao-publica.controller.ts`, `traduzir-violacao-de-unicidade.ts`, `dto/` | emite (ficha), consulta e ativa (rotas públicas), deriva a situação; grava o resultado do envio | não importa o `PeopleModule` |
| **a importação** (MOD-003) | `src/people/importacao/` | escreve as linhas de convite no SQL cru dela, dentro da transação, e manda o lote depois do `COMMIT` | não usa o tradutor por constraint (trata o `23505` pela etapa, D3) |

**A porta nunca lança.** `enviar` e `enviarLote` devolvem, por mensagem, `{ ok:
true, id }` ou `{ ok: false, motivo }`, com `motivo` ∈ `cota`, `recusado`,
`indisponivel`, `tempo_esgotado`, `configuracao`. O convite já está gravado
quando o envio acontece — **depois do `COMMIT`** —, e uma exceção ali viraria
`500` para uma importação que deu certo. O resultado vai para
`convites_de_acesso.email_resultado`/`email_motivo`/`email_em` num `UPDATE`
seguinte; se o processo cair entre os dois, a ficha mostra `falhou` com
`sem_confirmacao`. O lote é partido em blocos de 100, uma chamada e uma chave
de idempotência por bloco (o `sha256` dos ids); o envio avulso usa
`convite-de-acesso/<id>`. Cada chamada à Resend tem teto de 10 s
(`TEMPO_MAXIMO_POR_CHAMADA_MS`).

**Só o adaptador importa `resend`** (INV-083h), e um gate varre `src/` atrás de
`from 'resend'` (`so-o-adaptador-importa-resend.spec.ts`). **Não há adaptador
de log**: logar o corpo logaria o link. O de memória é o padrão fora de
produção, e o boot avisa em `warn` quando ele está ligado.

**A configuração é validada no boot** (`email.config.ts`, no molde de
`storage.config.ts`), e é por isso que o `AppModule` registra o `EmailModule`
mesmo sem consumidor direto. Em produção não há padrão: sem `EMAIL_PROVEDOR`
(só `resend`), `RESEND_API_KEY`, `EMAIL_REMETENTE`, `EMAIL_RESPONDER_PARA` ou
`URL_CLIENTE` (`https://`, sem caminho) — e, desde a SPEC-090, `URL_ADMIN`,
pela mesma função de origem —, o app não sobe. O módulo exporta a
porta e uma configuração **sem a chave** (`CONFIGURACAO_DOS_MODELOS`); a com a
chave fica dentro dele, como o `STORAGE_CONFIG`.

**O link sai da configuração, nunca da requisição** (INV-083e):
`montarLinkDeAtivacao` monta `URL_CLIENTE/ativar/<token>` e não recebe
`Request`. O modelo escapa todo valor de pessoa (`escaparHtml`), higieniza o
nome do clube no remetente (`"<clube> via PlayCK" <EMAIL_REMETENTE>`) e tem
uma imagem só, o banner, servido pelo Cliente em `/email/playck-banner-v2.jpg`
(delta D-2026-10-14); o `/email/playck-banner.jpg` anterior continua servido
para os e-mails já enviados.

**Ativar é uma transação com o usuário travado primeiro** (D7): o bcrypt da
senha nova é calculado **antes**; dentro, localiza o convite pelo `sha256` do
token, trava o usuário (`FOR UPDATE OF u`), confere conta ativa, senha ainda
temporária, empresa ativa e a impressão da credencial, reivindica com `UPDATE
… WHERE usado_em IS NULL AND revogado_em IS NULL AND expira_em > now()` (0
linhas → `410`), grava a senha e revoga os refresh tokens. Qualquer falha é o
mesmo `410 LINK_INVALIDO`, um objeto congelado (`LINK_INVALIDO`) para o corpo
ser idêntico byte a byte. **Emitir toma a mesma trava** (`emitirNaTransacao`),
revoga o convite vivo e insere o novo — é ela que serializa ativar × reenviar.
Conta com senha própria é `409 CONTA_JA_ATIVADA`. No professor sem conta, a
conta é criada na mesma transação pelo `TeachersService` (que o
`AcessoService` recebe como função, sem importar o `PeopleModule`), e a
corrida é decidida pelo `UNIQUE` de `usuarios.email`.

**O tradutor é por constraint, e lê modelo E colunas** do `P2002`, porque o
Prisma não traz o nome da constraint (`traduzirViolacaoDeUnicidade`, com a
tabela do `meta` medido no comentário): `Usuario`/`[email]` →
`EMAIL_EM_USO`, `ConviteDeAcesso`/`[usuario_id]` → `CONVITE_EM_EMISSAO`; a
mesma coluna em `Professor`, ou o mesmo modelo com `[id]` ou `[token_hash]`,
sobe sem tradução.

**A importação** (SPEC-083/D3, D4, D5) entra no protocolo da SPEC-082 como um
escritor de `turma_alunos` a mais, pelo modo **`lote-novo`** de
`travarNivelDaEmpresa` (o terceiro valor de `ModoDaTrava`, ao lado de
`leitura` e `escrita`): a trava do clube compartilhada com o prazo de 2 s,
**sem** trava por aluno, e a recusa de matricular `aluno_id` que não saiu do
próprio `INSERT`. Depois, `FOR KEY SHARE` na empresa, nos níveis citados e no
gestor; `FOR UPDATE` nas turmas do arquivo em ordem de `id`; a conferência de
turma refeita sob as travas; quatro escritas em SQL cru e em lote (`usuarios`
→ `alunos` → `turma_alunos` → `convites_de_acesso`, os usuários em ordem de
e-mail), **cada uma precedida de uma instrução que fixa `statement_timeout` e
`lock_timeout` no que sobra do prazo**, e o `statement_timeout` devolvido ao
padrão antes do `COMMIT`. `timeout` da transação: 15 s
(`TIMEOUT_DA_IMPORTACAO_MS`). **Nenhum bcrypt dentro da transação**: as senhas
das linhas não convidadas são calculadas antes, e as convidadas recebem todas o
hash de **um** segredo descartado por importação. O `23505` é decidido pela
etapa: só na de `usuarios` a conferência é refeita, e só erro de e-mail vira
`422`; em qualquer outra, `500`.

**Três leituras entre a trava do clube e a primeira escrita (DEF-040).** A
importação com turma dava `409` em produção sem disputa nenhuma: a trava do
clube fixa o prazo de 2 s, e entre ela e o primeiro `INSERT` iam dez
instruções — a 167 ms por ida (Back em Atlanta, Neon em São Paulo), a escrita
chegava com 1 ms de prazo e estourava com `57014`. O prazo e a ordem das
travas não mudaram; as leituras foram juntadas: **(1)** as referenciadas em
`FOR KEY SHARE` trazem, na mesma instrução, as contas dos e-mails do arquivo
(o banco filtra só pelo e-mail; `contaEmConflitoNaEmpresa`, ao lado de
`conflitoDeContasDaEmpresa` em `trava-de-email.ts`, decide o conflito);
**(2)** o `FOR UPDATE` das turmas, sozinho; **(3)** `lerDadosSobATrava`, uma
instrução que devolve **dados em JSON** — matriculados (e daí os alocados),
`nivel_restringe_acesso`, as aulas futuras e as faltas e reposições delas.
**A regra continua em TypeScript**: os conjuntos saem de
`montarConjuntos` e a lotação de `primeirasAulasQueLotariam` (as metades sem
banco de `carregarConjuntos` e `aulasQueAMatriculaLotaria`, em
`ocupacao-da-ocorrencia.ts`), e a regra de nível de `regraDeNivel`. A busca
binária da aula lotada não vai mais ao banco em passo nenhum. A forma SQL de
"aula futura" (`sqlDasAulasFuturas`) mora ao lado da do Prisma, e um teste de
banco confere que concordam nos cantos. **O primeiro nível não é lido sob a
trava**: só serve à linha sem nível, que não chega à transação desde a
SPEC-091/D2; `escreverNaTransacao` afirma a premissa (lança `Error` antes de
abrir a transação). A conferência de fora usa as mesmas funções puras,
com os dados lidos pelo Prisma. Gate: o `spec-083-importacao.db-spec.ts`
conta, pelo evento `query` do Prisma, as instruções da sessão entre a trava do
clube e o `INSERT` de usuários (teto 4) e até o `ROLLBACK` de uma aula lotada
achada sob a trava (teto 3).

**A conexão fria, e o prazo próprio da importação (DEF-040, decisão do Israel
em 2026-10-28).** O gate acima conta **instruções**, não idas de rede. O Prisma
6 (motor Rust, sem `driverAdapters`) prepara cada texto de SQL na primeira vez
que ele roda numa conexão do pool — `Parse`/`Describe` numa ida, `Execute`
noutra — e só depois guarda a instrução preparada naquela conexão. Na conexão
fria, cada instrução sob a trava custa **duas** idas. Com o prazo de 2 s da
matrícula, a 167 ms por ida e o Back recém-subido, a importação com turma deu
`409` em 6 de 6 (R4 da validação). **A importação tem agora prazo próprio**,
`PRAZO_DA_IMPORTACAO_MS` em `src/people/importacao/prazo-da-importacao.ts`, no
molde da SPEC-086: **2.000 ms de espera + 14 instruções × 335 ms = 6.690 ms**.
As 14 são as da transação **da trava do clube ao `COMMIT`, inclusive**, no
pior caminho (trava, referenciadas, turmas, dados da conferência, quatro
escritas com o ajuste antes de cada uma, reposição, `COMMIT`); os 335 ms são o
que a R4 mediu por instrução fria (duas idas de 167 ms). A margem está na
contagem, declarada: o teto conta como fria e inteira toda instrução, e não
são — o ajuste repetido já está preparado, e a trava, a reposição e o
`COMMIT` não gastam prazo de escrita. Só o modo `lote-novo` da trava do clube
(`nivel-efetivo.ts`) grava esse prazo; **a matrícula continua com 2 s**
(`PRAZO_DA_MATRICULA_MS` não mudou). Travas, ordem, regras, mensagens e
etapas não mudaram. O prazo limita, no servidor, toda espera e toda execução
até o `COMMIT`, mas **não a rede** (o `statement_timeout` não conta idas): a
**posse máxima** da trava do clube pela importação é o prazo + as 14
instruções pagando a ida fria de novo —
`POSSE_MAXIMA_DA_TRAVA_DO_CLUBE_PELA_IMPORTACAO_MS`, **11.380 ms**, uma cota de
cima. O `timeout` da transação continua 20 s (`TIMEOUT_DA_IMPORTACAO_MS`),
acima do pior caso de 18,05 s (BEGIN e trava de e-mail frios + 5 s da trava de
e-mail + a posse máxima + 1 s de folga). Gates: o
`spec-083-importacao.db-spec.ts` faz o pior caminho e **conta as instruções da
trava ao `COMMIT`** (hoje 14, exatamente o teto; uma consulta a mais o deixa
vermelho, e quem a acrescentar sobe o teto e o prazo junto);
`src/people/importacao/prazo-da-importacao.spec.ts` amarra a conta, o
`timeout` e o número que cada modo da trava manda ao `set_config`; e
`test/banco/def-040-prazo-da-importacao.db-spec.ts` lê o prazo gravado na
sessão, pela rota da matrícula (2 s) e pelo controller da importação (6,69 s).
O FIT-057 (AC-045/AC-050) passou a ancorar o eixo da medição no **fim** do
prazo (origem em `playck.prazo − 2 s`), e os números dele continuam dizendo a
mesma distância do fim.

**Prova local (CLI_AUDIT, não CI), 2026-10-28:** proxy de 75 ms por sentido
(167 ms medidos por ida, mediana de `SELECT 1`), Postgres local com gatilho de
20 ms por `INSERT` nas quatro tabelas, o arquivo do sintoma (Ana Maria em três
turmas, Ana Julia em uma; 63 aulas futuras), um **Back novo por tentativa** e
a frieza conferida no log do Postgres: a conexão da trava (`pg_backend_pid`) foi
autorizada depois da subida daquele Back, e a trava foi a primeira vez daquele
texto nela. **Sem convites: 201 em 8 de 8 frias**, 12 instruções da trava ao
`COMMIT`, ~3,93 s de prazo sobrando na última escrita (`turma_alunos`).
**Com convites (pior caminho): 201 em 4 de 4 frias**, 14 instruções, ~3,39 s
sobrando na última escrita (`convites_de_acesso`). **Não provado em produção**:
a latência do Neon é a medida de 167 ms, a escrita no Neon foi emulada pelo
gatilho de 20 ms, e uma disputa real por travas consome o que sobrou do prazo.
O preço da decisão também é medido, e não estimado: quem disputa com uma
importação pode esperar por ela até 6,69 s em vez de 2 s. **Refeita em
2026-10-29, depois do conserto abaixo**, nas mesmas condições: **201 em 6 de 6
frias sem convites** (~3,94 s sobrando na última escrita) e **3 de 3 com
convites** (~3,39 s; da trava ao `COMMIT`, ~3,9 s).

**Quem espera a importação na trava do clube (revisão do 512025f).** A edição
de nível — o catálogo (`LevelsService.create/update/remove`), a turma e o
aluno quando o corpo traz `nivelId` — toma a trava do clube **exclusiva e sem
`lock_timeout`**, e espera a importação inteira. Com o `timeout` padrão do
Prisma (5 s), a edição que entrava na fila atrás de uma importação que gastava
o prazo caía em `P2028`, que esses serviços não traduzem: **500 ao gestor**
(medido: as quatro edições em 500 aos ~6,9 s, contra a importação que segurou
a trava 6,9 s). Desistir no Prisma não tirava ninguém da fila do Postgres. As
quatro transações levam agora `TIMEOUT_DA_EDICAO_DE_NIVEL_MS`
(`nivel-efetivo.ts`) = 5 s do próprio trabalho + a posse máxima + 1 s =
**17.380 ms**; a turma e o aluno só quando o corpo traz `nivelId` (sem ele não
há trava do clube). Gate: `test/banco/def-040-quem-espera-a-importacao.db-spec.ts`
põe as quatro na fila de uma importação que gasta o prazo inteiro e exige 200
nas quatro — tirar o `timeout` de qualquer uma a deixa vermelha sozinha.
Continua valendo, e é inerente à trava exclusiva: enquanto a edição espera,
matrículas do clube que chegam depois entram atrás dela na fila do Postgres.

**Limites que este ciclo mediu e NÃO resolveu (fora da decisão de 2026-10-28,
ficam para o Israel):**

- **A trava de e-mail (SPEC-086) não conta a importação.**
  `MAX_IDAS_SOB_A_TRAVA_DE_EMAIL = 12` diz que o maior escritor é o E2 (~11
  idas); a importação manda 15 instruções sob a trava de e-mail (a dela + as 14
  do teto), ~30 idas frias, e a segura até o `COMMIT`. Medido no banco local:
  um cadastro manual (E4) com um e-mail do arquivo, enquanto a importação
  espera uma turma, levou **503 `SERVIDOR_OCUPADO` aos ~5,3–5,5 s** (a
  importação desistindo com 409, ou vencendo aos 6,1 s) — com o prazo de 2 s,
  o mesmo cadastro dava **200** aos ~2,1 s, porque a importação desistia antes.
  Na prova fria sem disputa, a importação segura a trava de e-mail ~4,2 s: um
  segundo envio do mesmo arquivo fica a ~0,8 s do orçamento de 5 s. Consertar
  é mudar o orçamento da 086 (decisão de 2026-10-09) para todos os escritores,
  ou aceitar o 503 (que diz "tente de novo", e a nova tentativa dá a resposta
  certa).
- **O teto conta instruções, não volume.** O custo de 1 ms de execução por
  instrução só foi provado com 2 linhas. Medido no banco local, sem latência:
  da trava ao fim, **102 ms com 100 linhas, 265 ms com 1.000, 3.230 ms com
  5.000** (o `INSERT` em `alunos` sozinho levou 2,1 s). Somado aos ~3,3 s de
  rede fria, um arquivo de alguns milhares de linhas com turma volta a dar
  409/57014 sem disputa. O arquivo aceita até 2 MB (~15 mil linhas), mas o
  `bcrypt` antes da transação já leva ~70 ms por linha (5.000 linhas: 349 s de
  requisição). Prazo por volume, ou um teto de linhas, é regra nova. **Desde a
  SPEC-091, no máximo 30 linhas sem convite por arquivo**
  (`ALUNOS_SEM_CONVITE_DEMAIS`), o que limita o bcrypt; as convidadas seguem
  sem teto.

**Os gates**, por camada:

| Gate | Prova |
|---|---|
| `src/email/email.spec.ts` | porta, configuração (AC-030), escape e cópia literal do HTML (AC-028), remetente e `reply_to` (AC-041), blocos de 100 (AC-032) |
| `src/email/so-o-adaptador-importa-resend.spec.ts` | um arquivo só importa `resend` (AC-029) |
| `src/acesso/acesso.service.spec.ts`, `traduzir-violacao-de-unicidade.spec.ts` | situação, emissão, ativação; o tradutor |
| `src/people/importacao/sem-bcrypt-na-transacao.spec.ts` | nenhum `bcrypt` começa dentro do callback do `$transaction` (AC-014, estrutural) |
| `src/people/importacao/prazo-em-toda-escrita.spec.ts` | cada escrita vem depois do ajuste do prazo, nos dois ramos, e a reposição antes do `COMMIT` (AC-051) |
| `src/people/importacao/prazo-da-importacao.spec.ts` | o prazo da importação é 2 s + teto × custo; a posse máxima e o `timeout` da edição de nível; o `timeout` da importação cobre o pior caso; o `lote-novo` grava o prazo da importação e a `leitura` (matrícula), 2 s — conferido no texto do SQL (`$n::int * interval '1 millisecond'`), não só entre os parâmetros (DEF-040) |
| `test/banco/def-040-prazo-da-importacao.db-spec.ts` | o prazo gravado na sessão: 2 s pela rota da matrícula, 6,69 s pelo controller da importação (DEF-040) |
| `test/banco/def-040-quem-espera-a-importacao.db-spec.ts` | as quatro edições de nível (modo `escrita`) na fila de uma importação que gasta o prazo inteiro terminam em 200, nenhuma em `P2028` (DEF-040) |
| `src/classes/escritores-de-matricula.spec.ts` | conhece a importação, com o modo `lote-novo` (AC-047) |
| `src/acesso/trava-de-email.spec.ts` | `contaEmConflitoNaEmpresa` decide, conta a conta e com a chave nos dois estados, o mesmo que o filtro de `conflitoDeContasDaEmpresa` (DEF-040) |
| `test/banco/spec-083-*.db-spec.ts` (cinco arquivos) | as constraints da tabela, a corrida do professor e o `meta` real do tradutor, a importação, a importação concorrente, a unicidade inesperada |
| `test/fit/fit-056-ativacao-concorrente.fit-spec.ts`, `fit-057-importacao-concorrente.fit-spec.ts`, `spec-083-acesso.fit-spec.ts` | ativação e emissão concorrentes; a importação contra matrículas e contra si mesma, com o prazo medido por amostras (`test/fit/classificar-amostras.ts`); as rotas do acesso por HTTP |

*As provas HTTP do acesso ficaram em `test/fit/spec-083-acesso.fit-spec.ts`, e
não em `test/acesso.e2e-spec.ts`, que a TASK-004 da spec listava e não existe.*
**Estes gates rodaram no CI do merge** (run `37218674583`, `994a091`), e o
`evd.json` da SPEC-083 aponta para ele (`validar-evd.ps1` exit 0).

### O custo de cada requisição (SPEC-081)

*Escrita em 2026-10-04 sobre a branch `spec081/o-custo-de-cada-requisicao`
(sobre o `main` em `994a091`). **Nada disto está em produção**: a branch não
foi enviada. Nenhuma migration, nenhuma rota, nenhum contrato mudou; o que muda
é quanto CPU e quantas idas ao banco cada requisição custa. Medições no
`CLI_AUDIT.md` da spec.*

| Mudança | Onde | Antes | Agora |
|---|---|---|---|
| **refresh token em SHA-256** (D1) | `src/auth/hash-do-refresh.ts`, chamado por `AuthService.refresh` e pela emissão | `bcrypt.hash`/`bcrypt.compare`: ~267 ms de CPU cada, duas por refresh — e o bcrypt só lê 72 bytes, onde dois refresh do mesmo usuário são iguais | `hashDoRefresh` = SHA-256 hex; `confereHashDoRefresh` compara em tempo constante (`timingSafeEqual`). Hash `$2…` é **legado**: confere por bcrypt uma última vez e a rotação o troca por SHA-256 — o ramo sai numa spec de limpeza depois de **7 dias** do deploy (LIM-081a). Formato desconhecido recusa **antes** de comparar (401, e não 500). A unicidade da rotação continua no `UPDATE … WHERE revoked_at IS NULL`, inalterada |
| **portão do guard em uma ida** (D2) | `src/common/guards/portao-do-usuario.ts`, usado pelo `JwtAuthGuard` | `usuario.findUnique` com `empresa` aninhada = **2** consultas (sem `relationJoins`) | `lerPortaoDoUsuario`: um `$queryRaw` com `LEFT JOIN empresas` (o `super_admin` não tem empresa), devolvendo o mesmo formato. Medido: `GET /me/avisos/nao-lidos` de 3 idas no `main` para 2. O texto abre com o marcador `/* portao-do-usuario */`, por onde os dublês o roteiam (`test/utils/portao-no-duble.ts`), nunca pelo `WHERE` |
| **pool registrado na subida** (D3) | `src/prisma/pool-do-banco.ts`, chamado em `PrismaService.onModuleInit` | o tamanho do pool em produção era palpite (`núcleos × 2 + 1` sem `connection_limit`) | registra `{ evento: 'pool_do_banco', connectionLimit, poolTimeout }` — **só esses dois números** da URL, nunca usuário, host ou banco — e avisa `pool_do_banco_sem_limite` quando a URL não traz `connection_limit`. O Back não reescreve a URL. O canário `FIT-001/002 Neon` do `db-migrate.yml` ganhou a entrada `connection_limit`, para rodar com o valor de produção antes de ele ir |
| **presenças contadas por ocorrência** (D4) | `FrequenciaService.presencasPorOcorrencia` (`daTurma`, `doAluno`, `evasao`) e `PresencaService.marcadosPorOcorrencia` (lista do professor) | `_count: { presencas }` no `select`: o Prisma gera `LEFT JOIN (SELECT … FROM presencas GROUP BY …)` sobre a tabela da plataforma inteira | `$queryRaw` que conta por `p.ocupacao_id`, com o recorte das ocorrências feito no banco (frequência: `o.company_id`, `p.company_id`, `TURMA`, janela, e a turma no `daTurma`) ou `ANY` dos ids da página (lista do professor, ≤ 100 pelo `@Max(100)`); resultado em `Map<ocupacaoId, number>`. Medido no banco local: **9,6 ms** no clube da avaliação (era 80,5 ms, Seq Scan), **32,6 ms** no cenário de referência, **5,2%** entre o clube sozinho e com os outros. Acima de **7.800** ocorrências o Back registra `relatorio_acima_da_referencia` (`src/frequencia/aviso-de-referencia.ts`) |

**A precondição que a contagem assume, e de quem ela é** (v9, achado
081-V8-01; LIM-081f). O `p.company_id` entrou pela medição (sem ele o índice
`presencas_company_id_ocupacao_id_idx` não é usável), e não muda o número
**se** toda presença tem o `company_id` do clube da sua ocorrência. **Isso é
invariante de aplicação, não de constraint**: a PK global de
`ocupacoes_quadra` identifica a ocorrência, mas `presencas_ocupacao_fkey` não
leva `company_id`, e a FK composta da DEF-024 amarra a presença ao **aluno**.
Sustentam-na os escritores — o único `INSERT`
(`gravarPresencasDoFechamento`), cujos dois chamadores tiram o `company_id` da
ocorrência, e o único `UPDATE` (`aplicarD9`), que não toca `company_id` nem
`aluno_id`. Com a precondição quebrada por escrita manual, a linha divergente
**não conta** para o clube da ocorrência, nas duas contagens. **Escritor novo
de `presencas` tem de tirar o `company_id` da ocorrência.** O endurecimento
(FK composta `presencas (ocupacao_id, company_id)`) é decisão futura.

| Gate | O que prende |
|---|---|
| `src/auth/hash-do-refresh.spec.ts`, `src/auth/auth.service.spec.ts`, `test/banco/spec-081-refresh.db-spec.ts` | SHA-256 gravado, legado bcrypt aceito, formato desconhecido recusado antes da claim |
| `src/common/guards/jwt-auth.guard.spec.ts`, `test/utils/portao-no-duble.e2e-spec.ts`, `test/banco/spec-081-guard.db-spec.ts`, `scripts/conferir-diff-do-portao.mjs` | o portão em uma ida, com os mesmos portões; o script reprova se uma expectativa dos testes do guard ou dos 30 e2e foi enfraquecida (AC-009) |
| `src/prisma/pool-do-banco.spec.ts` | só os dois números saem no log |
| `src/frequencia/frequencia.service.spec.ts` (bloco "SPEC-081 AC-015") | contrato do SQL da contagem; o valor ligado ao `p.company_id` e ao `o.company_id` conferido **por posição** (AC-019) |
| `test/banco/spec-081-contagem.db-spec.ts` (**7 casos**: 5 do AC-014/015, 2 do AC-018) | a contagem por ocorrência (por turma daria Y lançada) e a presença divergente fora da conta — **1** em vez de 2 com uma presença de outro clube; `temPresenca` falso e `marcados` 0 com as duas |
| `src/frequencia/aviso-de-referencia.spec.ts` | o aviso acima do limiar, uma vez por chamada |


### O mesmo e-mail em mais de uma empresa (SPEC-086, ADR-031)

- **A regra:** aluno e professor podem ter o mesmo e-mail em empresas
  diferentes; na mesma empresa, não; gestor e super admin, nunca. Três
  constraints na migration `20261008120000_spec086_email_por_empresa`, que
  `src/acesso/traduzir-violacao-de-unicidade.ts` reconhece pela forma real do
  erro (`ehViolacaoDeEmail`: `P2002` com `[company_id, email]` ou `[email]`; o
  `EXCLUDE` como `PrismaClientUnknownRequestError` pelo nome exato — LIM-086-03).
- **A trava por e-mail** (`src/acesso/trava-de-email.ts`, o único lugar com o
  prefixo `usuarios.email:`): toda transação que cria conta (register-aluno,
  aceite de convite, gestor cria aluno, acesso do professor pelos dois caminhos,
  importação, empresa nova, novo gestor) chama `travarEmailsParaCriarConta`
  como **primeira** instrução — a função SQL toma `pg_advisory_xact_lock` por
  e-mail, em ordem, com **um** orçamento de 5 s (`PRAZO_DA_TRAVA_DE_EMAIL_MS`, 2 s + 12 idas ×
  250 ms; `playck.prazo_email`), dentro de um `timeout` explícito — **9 s nos
  sete escritores, 20 s na importação** (15 s + o orçamento) — e devolve
  o `lock_timeout` anterior no fim. A pré-conferência roda sob ela. Esgotado o
  prazo, `EsperaPorEmailEsgotada` → `503 SERVIDOR_OCUPADO`
  (`comTraducaoDaTravaDeEmail`, fora da transação). Na importação vêm dois
  orçamentos sucessivos: o do e-mail e o de hoje (clube, linhas, turmas).
- **A chave** `EMAIL_EM_VARIAS_EMPRESAS` (env do Back, padrão desligada): só as
  pré-conferências a leem. O login não.
- **O login** (`AuthService.login`) lê todas as contas do e-mail, confere a
  senha em paralelo, e com mais de uma conta aberta responde `409
  ESCOLHA_DE_EMPRESA` com um JWT de 5 min (`typ: 'escolha-de-empresa'`,
  impressões `sha256(senha_hash)`); `escolherEmpresa` abre a sessão sob `FOR
  UPDATE` da conta, com o refresh na mesma transação. A `JwtAccessStrategy`
  recusa qualquer payload com `typ`. O `AuthModule` registra o
  `LogoDaEmpresaService` (as dependências vêm do `StorageModule`), para não
  importar o `CompaniesModule`, que o importa.

### O esqueci minha senha (SPEC-090)

*Escrita em 2026-10-26 sobre a branch `spec090/esqueci-senha` (commits
`285c18d`..`98caddb`, sobre o `main` em `f13013e`). **Não está no ar**: a
branch não foi mergeada. Spec: `specs/changes/090-esqueci-minha-senha/spec.md`.*

**Quem tem conta ativa (aluno, professor ou gestor) pede um link pelo
e-mail e redefine a senha sem falar com ninguém.** Um link cobre todas as
contas do e-mail; a pessoa escolhe **uma** na página, e o link morre para
todas (I6). O `super_admin` fica de fora (LIM-010 da SPEC-016).

| Rota | Limite (por IP, balde da rota) | Faz |
|---|---|---|
| `POST /auth/esqueci-senha` `{ email }` | `@LimiteDeLogin()` — 10 / 15 min | responde **`202` vazio antes de olhar o banco**: o controller chama `solicitar` **sem `await`** (INV-090e), e o `.catch` registra só `{ evento: 'redefinicao_falhou' }`. `400` só para e-mail malformado |
| `GET /public/redefinicao/:token` | `@LimitePublico()` — 10 / 15 min | as contas que ainda aceitam o link (`usuarioId`, `papel`, `empresa.nome`, `empresa.logoUrl`), em ordem de nome do clube e id; **não consome** |
| `POST /public/redefinicao` `{ token, usuarioId, senha }` | `@LimitePublico()` — 10 / 15 min | redefine **uma** conta e responde `204`, sem sessão |

Todo `410` das duas rotas públicas é o mesmo objeto congelado,
`REDEFINICAO_INVALIDA` (`code: 'LINK_INVALIDO'`, mensagem *"Este link não vale
mais. Peça outro em "Esqueceu a senha?"."*): formato, hash inexistente, usado,
expirado, nenhuma conta aceita, conta fora do pedido, impressão que não bate.

**As três rotas moram no `AcessoModule`, inclusive a de `/auth`**
(`redefinicao-publica.controller.ts`, duas classes): o `AuthModule` importa o
`PeopleModule`, que importa o `AcessoModule`, e o caminho inverso fecharia um
ciclo. **`RedefinicaoService`** (`src/acesso/redefinicao.service.ts`):

- **`solicitar(email)`**, depois do `202`: contas com o e-mail **exato**
  (LIM-090-01), `role` aluno/professor/company_admin, conta `ativo`, empresa
  `ativa` — `senha_temporaria` **não** filtra (I4). Nenhuma → fim. **Teto de 3
  pedidos por e-mail por hora** (`TETO_DE_PEDIDOS_POR_HORA`), só aplicação.
  Pedido e contas numa transação, com a impressão do `senha_hash` lido sem
  trava; o envio depois do `COMMIT`, e o resultado num `UPDATE` seguinte.
  **Pedidos anteriores não são revogados** (I7). Papéis misturados (só por
  escrita direta no banco) não emitem: `{ evento:
  'redefinicao_papeis_misturados' }`.
- **`redefinir`** (D5): bcrypt **antes** da transação; localizar pedido e a
  linha `(pedido_id, usuario_id)`; `FOR UPDATE OF u` no dono; conferir conta
  ativa, empresa ativa e impressão; reivindicar o **pedido** com `UPDATE …
  WHERE usado_em IS NULL AND expira_em > now()` (0 linhas → `410`); senha nova
  com `senha_temporaria = false`; revogar os refresh tokens **por
  `usuario_id`**, nunca por e-mail. **Ordem de travas: `usuarios` →
  `pedidos_de_redefinicao` → `refresh_tokens`**, compatível com todo escritor
  de `refresh_tokens` (varredura na D5 da spec).
- **Efeito colateral declarado, sem código novo:** redefinir troca o
  `senha_hash`, então o convite vivo da SPEC-083 daquela conta e o token de
  escolha da SPEC-086 morrem pela impressão (AC-016).

**O link sai da configuração e do papel, nunca da requisição** (INV-090d):
`montarLinkDeRedefinicao(config, destino, token)` não recebe `Request`. Uma
conta de `company_admin` → `URL_ADMIN/redefinir-senha/<token>`; uma ou mais de
aluno/professor → `URL_CLIENTE/redefinir-senha/<token>`.

**`URL_ADMIN` entrou em `VARIAVEIS_DE_EMAIL`** (`email.config.ts`), com a
**mesma** validação de `URL_CLIENTE` — a função `origemDoCliente` virou
`origem(nome, valor, producao)`, generalizada e não copiada — e é o campo
**obrigatório** `urlAdmin` de `ConfiguracaoDosModelos`. Fora de produção, o
padrão é `http://localhost:3001`; em produção, ausente ou inválida, o app não
sobe. Em produção ela existe no App Platform desde 2026-10-26
(`https://admin.playck.com.br`).

**O segundo modelo de e-mail**, `redefinicao_de_senha`
(`src/email/modelos/redefinicao-de-senha.ts`): remetente `"PlayCK"
<EMAIL_REMETENTE>` (sem nome de clube: um e-mail pode cobrir vários),
`camposDePessoa = []` — o único dado variável é o número de contas —, chave de
idempotência `redefinicao-de-senha/<pedidoId>`,
`VALIDADE_DA_REDEFINICAO_EM_MINUTOS = 60`. **O registro `MODELOS_DE_EMAIL`
saiu do `convite-de-acesso.ts` para `src/email/modelos/registro.ts`**, com o
contrato `ModeloDeEmail` e os dois modelos; o `email.spec.ts` passou a ter um
mapa de oráculos **por modelo** (`camposDePessoa` e remetente), e um modelo do
registro sem entrada no mapa reprova.

**A limpeza dos testes** (`test/banco/limpar-empresa.ts`):
`contas_da_redefinicao` entra em `TABELAS_DA_EMPRESA` logo antes de
`usuarios`; `pedidos_de_redefinicao` **não entra** (não tem `company_id`). Na
mesma transação, um passo fixo lê **antes do laço** os pedidos com conta da
empresa (`PEDIDOS_DA_EMPRESA`) e apaga **depois** só os que ficaram sem conta
(`APAGAR_PEDIDOS_ORFAOS`) — dois comandos, e não um `WITH … DELETE`, porque no
mesmo comando o `NOT EXISTS` veria o snapshot de antes. Pedido de A+B,
limpando A: fica, com a conta de B. Órfão alheio: não é tocado.

**`ACEITAS_SEM_CORPO`** (`src/contrato-de-resposta.spec.ts`): a lista com
**só** `POST /api/v1/auth/esqueci-senha`, a única rota 2xx sem schema que não é
`204` e não é dívida — o `202` vazio é a D1. Um teste confere que cada rota da
lista existe, publica `202` e nenhum corpo.

| Gate | Prova |
|---|---|
| `test/banco/spec-090-redefinicao.db-spec.ts` | as tabelas, os índices, o `CHECK`, as FKs, o `23503` do super admin (AC-001) e a limpeza (AC-028) |
| `test/banco/limpar-empresa-cobertura.db-spec.ts` | `contas_da_redefinicao` na lista, `pedidos_de_redefinicao` fora |
| `src/acesso/redefinicao.service.spec.ts` | o serviço com Prisma dublado |
| `test/redefinicao.e2e-spec.ts` | **só a camada HTTP** (o e2e do CI não tem banco): o `202` antes de o serviço resolver (AC-004), `400`, `410` de malformado e de inexistente, limite por IP |
| `test/banco/spec-090-rotas.db-spec.ts` | as rotas por HTTP real contra Postgres: os sete casos do AC-003 e os ACs que dependem do banco (delta D-2026-10-26 da spec) |
| `test/banco/spec-090-corrida.db-spec.ts` | as corridas do AC-018, com a espera observada em `pg_stat_activity` |
| `src/email/email.spec.ts` | o modelo novo, a cópia literal dos dois ramos (uma conta, N contas), o mapa de oráculos e a `URL_ADMIN` (AC-019 a AC-021) |

## 11. Patterns observados

**Observado não é aprovado** (`A_Method_PatternMap.md`). Padrões recorrentes
neste código, com onde vê-los:

- **Paginação `{ data, page, pageSize, total }`** (SPEC-027): `quadras`,
  `ocupações`, `alunos`, `me/classes/anteriores` e
  `me/teacher/classes/:id/ocorrencias`. Duas regras que já custaram defeito:
  o **mesmo `where`** alimenta a página e a contagem — filtro diferente faz o
  rodapé mentir; e o `orderBy` termina em `{ id }`, porque `data +
  horaInicio` não é ordem total e sem desempate uma linha aparece em duas
  páginas e some de outra. **Filtro no cliente depois de paginar é sempre
  defeito** — foi por isso que `GET /bookings` ganhou `excluirCanceladas`.
  **SPEC-041/Fase B acrescentou uma terceira: quando o CONJUNTO depende do
  relógio, o instante viaja com a paginação.** A lista de reservas é cortada
  entre passado e futuro, e essa fronteira anda sozinha — às 20h59 um item está
  na página 1, às 21h00 ele saiu, e todos os outros deslizam uma posição. O
  servidor devolve o instante que usou (`referenciaTemporal`) e o cliente o
  reenvia. Trocar de aba ou filtro começa um novo, porque aí o conjunto mudou de
  propósito.
  **E ORDENAR no cliente depois de paginar é o mesmo defeito, achado só na
  SPEC-041:** o app reordenava cada página que recebia, e a lista virava um
  serrote que reiniciava a cada 20 itens. Quem pagina é quem ordena;
- **Estado resolvido no servidor, não deduzido na tela** (SPEC-026/027/030):
  a chamada de uma aula sai como `futura | em_andamento | pendente | feita |
  legada | nao_houve | sem_participantes | sem_registro | cancelada`, já
  comparada com o relógio do clube — e, desde a SPEC-076, também no `GET` da
  chamada (`estado`). A tela
  escolhe cor e texto e não conhece a regra — se conhecesse, seria a segunda
  cópia dela. **E "resolvido no servidor" não bastava:** até a SPEC-030 havia
  quatro resoluções diferentes no próprio servidor, publicando o mesmo
  vocabulário por três regras. Hoje a fonte é `estado-da-chamada.ts`, e a
  prova de sabotagem exige que mexer nele derrube prova nos quatro
  consumidores;
- **Portão de escrita extraído, não copiado** (SPEC-030, SPEC-076):
  `registrarNaoHouve` e `desfazerNaoHouve` compartilham
  `travarEValidarOcorrencia` (o primeiro a usá-lo, `salvarChamada`, saiu com o
  `PUT` na SPEC-076), e o portão lê **um relógio só** (`RelogioDaPresenca`, D11) — o bloco que
  trava a turma, relê sob o lock e recusa aula cancelada/futura/antiga. Ele
  carrega o raciocínio do bloqueador da 9ª rodada (EvalPlanQual em `READ
  COMMITTED`), e uma cópia que não acompanhasse a próxima correção reabriria
  a corrida. O papel entra como escopo opcional (`professorIdScope`), nunca
  como uma segunda cópia da regra;
- **Claim atômica** (`updateMany` com condição no `WHERE` + `count === 1`):
  rotação de refresh token e aceite de convite. Substitui ler-e-decidir, que
  não é seguro sob `READ COMMITTED`;
- **Constraint como garantia, aplicação como mensagem**: pré-checagem existe
  para o erro ser compreensível; quem garante é o banco;
- **Método público em vez de escrita cruzada**: MOD-004 e MOD-006 chamam
  MOD-005; MOD-001 chama MOD-003;
- **Fonte única de resolução**: `HorarioFuncionamentoService` responde
  "está aberto?" para disponibilidade, criação, agenda e dashboard. Quem
  pergunta muitas vezes usa `carregarLinhas()` + `resolverDeLinhas()` —
  carrega uma vez, resolve em memória. A herança fica num lugar só e o custo
  não vira função do dado (DEF-013).

`PATTERN_MAP.md` ainda não existe (ver `DOCUMENTATION_INDEX.md`).
