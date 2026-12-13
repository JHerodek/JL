import { holdProgress, SOS_HOLD_MS } from './sos-timing';

/** Atualização do toque: a cada tique, o progresso vai de 0 a 1. */
export const HOLD_TICK_MS = 50;

export interface HoldDeps {
  now(): number;
  setTimer(callback: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  onProgress(progress: number): void;
  /** Chamado uma vez por toque completo (2 s). */
  onFire(): void;
  vibrate(): void;
}

export interface HoldController {
  press(): void;
  release(): void;
}

/**
 * Gesto de segurar: começa no toque, dispara uma vez ao completar 2 s e cancela se soltar antes.
 * Recebe o relógio e os timers de fora para poder testar sem esperar.
 */
export function createHoldController(deps: HoldDeps): HoldController {
  let startedAt: number | undefined;
  let timer: unknown;
  let fired = false;

  function stopTimer(): void {
    if (timer !== undefined) {
      deps.clearTimer(timer);
      timer = undefined;
    }
  }

  function fire(): void {
    stopTimer();
    startedAt = undefined;
    fired = true;
    deps.onProgress(1);
    deps.vibrate();
    deps.onFire();
  }

  function tick(): void {
    timer = undefined;
    if (startedAt === undefined) {
      return;
    }
    const elapsed = deps.now() - startedAt;
    if (elapsed >= SOS_HOLD_MS) {
      fire();
      return;
    }
    deps.onProgress(holdProgress(elapsed));
    timer = deps.setTimer(tick, HOLD_TICK_MS);
  }

  return {
    press() {
      if (startedAt !== undefined) {
        return;
      }
      startedAt = deps.now();
      fired = false;
      deps.vibrate();
      deps.onProgress(0);
      timer = deps.setTimer(tick, HOLD_TICK_MS);
    },
    release() {
      if (startedAt === undefined) {
        return;
      }
      // Se o tempo já completou mas o tique ainda não rodou, dispara agora (uma vez só).
      if (!fired && deps.now() - startedAt >= SOS_HOLD_MS) {
        fire();
        return;
      }
      stopTimer();
      startedAt = undefined;
      deps.onProgress(0);
    },
  };
}
