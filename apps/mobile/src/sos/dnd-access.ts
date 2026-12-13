import { Linking, Platform } from 'react-native';

/**
 * Abre a tela do Android onde o usuário libera o acesso ao Não Perturbe para este app. Sem esse
 * acesso, o canal de alarme não consegue tocar no modo Não Perturbe (F5-T06).
 */
export async function openDndAccessSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    await Linking.sendIntent('android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS');
    return true;
  } catch {
    return false;
  }
}
