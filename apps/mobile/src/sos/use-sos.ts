import { useSyncExternalStore } from 'react';

import { sosSession } from './sos-device';
import type { SosState } from './sos-session';

/** Estado atual do SOS (idle ou ativo), atualizado sempre que muda. */
export function useSosState(): SosState {
  return useSyncExternalStore(sosSession.subscribe, sosSession.getState);
}
