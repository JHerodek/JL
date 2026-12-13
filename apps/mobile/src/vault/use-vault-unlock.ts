import { useCallback, useEffect, useReducer } from 'react';
import { AppState } from 'react-native';

import { isAutoLockHeld } from './auto-lock-guard';
import { authenticateForVault } from './unlock-biometrics';
import { reduceVaultUnlock, type VaultUnlockState } from './unlock-state';

/** Estado do acesso à área +18 e as ações do gesto, da biometria e do bloqueio. */
export function useVaultUnlock(authenticate: () => Promise<boolean> = authenticateForVault) {
  const [state, dispatch] = useReducer(reduceVaultUnlock, 'closed' satisfies VaultUnlockState);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      // Seletor de foto aberto: o app sai do primeiro plano de propósito; não fecha a área.
      if (next !== 'active' && !isAutoLockHeld()) {
        dispatch({ type: 'app_inactive' });
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (state !== 'authenticating') {
      return;
    }
    let cancelled = false;
    authenticate().then(
      (ok) => {
        if (!cancelled) {
          dispatch({ type: ok ? 'auth_succeeded' : 'auth_failed' });
        }
      },
      () => {
        if (!cancelled) {
          dispatch({ type: 'auth_failed' });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [state, authenticate]);

  const open = useCallback(() => dispatch({ type: 'gesture' }), []);
  const lock = useCallback(() => dispatch({ type: 'lock' }), []);

  return { state, open, lock };
}
