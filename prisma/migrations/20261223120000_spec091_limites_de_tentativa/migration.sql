-- SPEC-091/D8 — os limites de tentativa com janela acima de 1 minuto (login,
-- páginas públicas, upload, teste de push). Em Workers cada máquina tem a
-- própria memória: contado lá, o "10 a cada 15 minutos" do login viraria 10 por
-- máquina.
--
-- `chave` é o sha256 da rota com o IP ou o usuário (`generateKey` do throttler):
-- nenhum IP e nenhum id ficam legíveis aqui.
CREATE TABLE "limites_de_tentativa" (
  "chave" TEXT NOT NULL,
  "tentativas" TIMESTAMPTZ(6)[] NOT NULL,
  "bloqueado_ate" TIMESTAMPTZ(6),
  "expira_em" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "limites_de_tentativa_pkey" PRIMARY KEY ("chave")
);

CREATE INDEX "limites_de_tentativa_expira_em_idx" ON "limites_de_tentativa"("expira_em");
