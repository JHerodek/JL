import * as LocalAuthentication from 'expo-local-authentication';

import { strings } from '../strings';

/**
 * Pede a biometria do aparelho (ou o bloqueio de tela, se o aparelho permitir). Só
 * `success: true` abre a área; qualquer outro resultado mantém fechada.
 */
export async function authenticateForVault(): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: strings.vault.promptMessage,
    cancelLabel: strings.vault.cancel,
  });
  return result.success;
}
