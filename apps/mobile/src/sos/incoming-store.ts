import { useSyncExternalStore } from 'react';

import { applyIncomingSos, NO_INCOMING, type IncomingSos } from './incoming-sos';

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

/** Aplica um evento recebido do parceiro e avisa quem está ouvindo. */
export function receiveSosEvent(event: 'trigger' | 'location' | 'resolve', payload: unknown): void {
  const next = applyIncomingSos(current, event, payload);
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
