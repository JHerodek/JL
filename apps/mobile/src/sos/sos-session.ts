import { SOS_MAX_SHARE_MS, SOS_RESEND_MS } from './sos-timing';

/** Posição do aparelho, já no formato que o servidor aceita. */
export interface SosPosition {
  latitude: number;
  longitude: number;
  accuracyM?: number;
  takenAt: string;
}

export interface SosDeps {
  now(): number;
  setTimer(callback: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  /** Posição atual, ou undefined se o aparelho não tem uma. */
  position(): Promise<SosPosition | undefined>;
  /** Envia `sos:trigger`; devolve o id do alerta, ou undefined se o servidor não aceitou. */
  trigger(position: SosPosition): Promise<string | undefined>;
  /** Envia `sos:location`; devolve se o servidor confirmou. */
  location(alertId: string, position: SosPosition): Promise<boolean>;
  /** Envia `sos:resolve`; devolve se o servidor confirmou. */
  resolve(alertId: string): Promise<boolean>;
}

export type SosState =
  | { status: 'idle'; error?: 'no-position' | 'failed' }
  | { status: 'active'; alertId: string; startedAt: number; resolveFailed?: boolean };

export type TriggerOutcome = 'started' | 'already' | 'no-position' | 'failed';

export interface SosSession {
  getState(): SosState;
  subscribe(listener: () => void): () => void;
  trigger(): Promise<TriggerOutcome>;
  /** "Estou bem": encerra o alerta. Se o servidor não confirmar, o alerta segue ativo. */
  resolve(): Promise<boolean>;
  /** Fecha a mensagem de erro, sem mudar o alerta. */
  dismissError(): void;
}

const IDLE: SosState = { status: 'idle' };

/**
 * Estado do SOS no aparelho: dispara uma vez, reenvia a posição a cada 15 s por até 30 min e
 * encerra com "Estou bem". Depois de encerrar, ou ao expirar o tempo, não manda mais posição.
 */
export function createSosSession(deps: SosDeps): SosSession {
  let state: SosState = IDLE;
  let timer: unknown;
  const listeners = new Set<() => void>();

  function set(next: SosState): void {
    state = next;
    for (const listener of listeners) {
      listener();
    }
  }

  function stopTimer(): void {
    if (timer !== undefined) {
      deps.clearTimer(timer);
      timer = undefined;
    }
  }

  function scheduleNext(): void {
    timer = deps.setTimer(() => void onTick(), SOS_RESEND_MS);
  }

  async function onTick(): Promise<void> {
    timer = undefined;
    const active = state;
    if (active.status !== 'active') {
      return;
    }
    if (deps.now() - active.startedAt >= SOS_MAX_SHARE_MS) {
      // Tempo de compartilhamento esgotado: para de enviar, mas o alerta segue até "Estou bem".
      return;
    }
    const position = await deps.position();
    if (position && state === active) {
      await deps.location(active.alertId, position);
    }
    if (state === active) {
      scheduleNext();
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async trigger() {
      if (state.status === 'active') {
        return 'already';
      }
      const position = await deps.position();
      if (!position) {
        set({ status: 'idle', error: 'no-position' });
        return 'no-position';
      }
      const alertId = await deps.trigger(position);
      if (!alertId) {
        set({ status: 'idle', error: 'failed' });
        return 'failed';
      }
      set({ status: 'active', alertId, startedAt: deps.now() });
      scheduleNext();
      return 'started';
    },
    dismissError() {
      if (state.status === 'idle' && state.error) {
        set(IDLE);
      }
    },
    async resolve() {
      const active = state;
      if (active.status !== 'active') {
        return true;
      }
      const confirmed = await deps.resolve(active.alertId);
      if (!confirmed) {
        // Sem confirmação o alerta segue ativo, para a pessoa tentar "Estou bem" de novo.
        set({ ...active, resolveFailed: true });
        return false;
      }
      stopTimer();
      set(IDLE);
      return true;
    },
  };
}
