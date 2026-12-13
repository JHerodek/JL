/**
 * Suspende o bloqueio automático da área +18 enquanto um seletor do sistema (ex.: galeria) está
 * aberto. O seletor tira o app do primeiro plano; sem esta suspensão a área fecharia no meio do
 * envio. Ao sair do app de vez, o bloqueio volta a valer normalmente.
 */
let holds = 0;

/** Executa `run` com o bloqueio automático suspenso e libera ao terminar, mesmo com erro. */
export async function holdAutoLock<T>(run: () => Promise<T>): Promise<T> {
  holds += 1;
  try {
    return await run();
  } finally {
    holds -= 1;
  }
}

export function isAutoLockHeld(): boolean {
  return holds > 0;
}
