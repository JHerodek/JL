import { useSyncExternalStore } from 'react';

import {
  applyIncomingSos,
  NO_INCOMING,
  type IncomingSos,
  type IncomingSosEvent,
} from './incoming-sos';

/** Estado do SOS recebido, compartilhado entre o receptor e a tela de alerta. */
let current: IncomingSos = NO_INCOMING;
const listeners = new Set<() => void>();

export function getIncoming(): IncomingSos {
  return current;
}

export function subscribeIncoming(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Aplica um evento recebido e avisa quem está ouvindo. Alertas de `ownUserId` são ignorados. */
export function receiveSosEvent(
  event: IncomingSosEvent,
  payload: unknown,
  ownUserId: string,
): void {
  const next = applyIncomingSos(current, event, payload, ownUserId);
  if (next === current) {
    return;
  }
  current = next;
  for (const listener of listeners) {
    listener();
  }
}

/** Só para testes: volta ao estado inicial. */
export function resetIncomingForTests(): void {
  current = NO_INCOMING;
}

export function useIncoming(): IncomingSos {
  return useSyncExternalStore(subscribeIncoming, getIncoming);
}
