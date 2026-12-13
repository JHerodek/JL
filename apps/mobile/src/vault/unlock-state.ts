/**
 * Máquina de estados do acesso à área +18 (F3-T03). Só a função pura fica aqui; o hook
 * faz a biometria e a escuta do app em segundo plano.
 *
 *   fechada --gesto--> autenticando --sucesso--> aberta
 *   autenticando --falha--> fechada
 *   aberta --segundo plano / bloqueio--> fechada
 *   autenticando --segundo plano--> fechada (a resposta da biometria é descartada)
 */
export type VaultUnlockState = 'closed' | 'authenticating' | 'open';

export type VaultUnlockEvent =
  | { type: 'gesture' }
  | { type: 'auth_succeeded' }
  | { type: 'auth_failed' }
  | { type: 'app_inactive' }
  | { type: 'lock' };

/** Tempo de pressão no título da conversa para acionar o gesto (decisão de F3-T03). */
export const VAULT_GESTURE_HOLD_MS = 2000;

export function reduceVaultUnlock(
  state: VaultUnlockState,
  event: VaultUnlockEvent,
): VaultUnlockState {
  switch (event.type) {
    case 'gesture':
      return state === 'closed' ? 'authenticating' : state;
    case 'auth_succeeded':
      return state === 'authenticating' ? 'open' : state;
    case 'auth_failed':
      return state === 'authenticating' ? 'closed' : state;
    case 'app_inactive':
    case 'lock':
      return 'closed';
  }
}
