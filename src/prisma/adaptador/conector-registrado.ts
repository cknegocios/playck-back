import type { SqlDriverAdapterFactory } from '@prisma/driver-adapter-utils';

/**
 * SPEC-091/D4 — quem escolhe o conector é a **entrada** do processo, antes de
 * o Nest subir. Sem registro, o `PrismaService` usa o motor nativo, que é o
 * caso da DigitalOcean, dos testes e das CLIs.
 */
let registrado: SqlDriverAdapterFactory | undefined;

export function registrarConector(
  fabrica: SqlDriverAdapterFactory | undefined,
): void {
  registrado = fabrica;
}

/** Em Workers não há processo vivo: temporizador não serve (SPEC-091/D9). */
export function emWorkers(): boolean {
  return registrado !== undefined;
}

export function conectorRegistrado(): SqlDriverAdapterFactory | undefined {
  return registrado;
}
