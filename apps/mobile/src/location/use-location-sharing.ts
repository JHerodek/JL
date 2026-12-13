import { useEffect } from 'react';

import { startSharing } from './location-sharing';

/** Liga o compartilhamento ao entrar na conta. Sem permissão, ou pausado, não faz nada. */
export function useLocationSharing(enabled: boolean): void {
  useEffect(() => {
    if (enabled) {
      void startSharing().catch(() => undefined);
    }
  }, [enabled]);
}
