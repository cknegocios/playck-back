import type { PrismaClient } from '@prisma/client';

/**
 * ADR-034 — o SQLSTATE de um `DELETE` barrado por `ON DELETE RESTRICT`.
 *
 * Mudou no Postgres 18: `23001` (`restrict_violation`). Até o 17 é `23503`
 * (`foreign_key_violation`). O teste pergunta a versão ao servidor e exige o
 * código **exato** dela, em vez de aceitar qualquer um dos dois.
 */
export async function codigoDeRestrict(
  db: Pick<PrismaClient, '$queryRawUnsafe'>,
): Promise<'23001' | '23503'> {
  const [{ versao }] = await db.$queryRawUnsafe<{ versao: number }[]>(
    `SELECT current_setting('server_version_num')::int AS versao`,
  );
  return versao >= 180_000 ? '23001' : '23503';
}
