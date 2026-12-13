/** Relógio e timers falsos para testar o SOS sem esperar de verdade (só para testes). */
export interface FakeClock {
  now(): number;
  setTimer(callback: () => void, ms: number): number;
  clearTimer(handle: unknown): void;
  /** Avança o tempo, disparando os timers que vencem, na ordem. */
  advance(ms: number): void;
  pending(): number;
}

export function createFakeClock(start = 0): FakeClock {
  let current = start;
  let nextId = 1;
  const timers = new Map<number, { due: number; callback: () => void }>();
  return {
    now: () => current,
    setTimer(callback, ms) {
      const id = nextId++;
      timers.set(id, { due: current + ms, callback });
      return id;
    },
    clearTimer(handle) {
      timers.delete(handle as number);
    },
    advance(ms) {
      const target = current + ms;
      for (;;) {
        let dueId: number | undefined;
        let nextDue = Infinity;
        for (const [id, timer] of timers) {
          if (timer.due <= target && timer.due < nextDue) {
            nextDue = timer.due;
            dueId = id;
          }
        }
        if (dueId === undefined) {
          break;
        }
        const timer = timers.get(dueId);
        if (!timer) {
          break;
        }
        timers.delete(dueId);
        current = timer.due;
        timer.callback();
      }
      current = target;
    },
    pending: () => timers.size,
  };
}
