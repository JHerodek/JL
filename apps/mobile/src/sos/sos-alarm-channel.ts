import * as Notifications from 'expo-notifications';

/** Canal do alarme. O servidor envia o push do SOS com este id (ver `SOS_PUSH_CHANNEL`). */
export const SOS_ALARM_CHANNEL = 'sos-alarm';

/**
 * Cria o canal de alarme: importância máxima, vibração e permissão para furar o Não Perturbe.
 * O aparelho só deixa o som passar com o acesso ao Não Perturbe liberado pelo usuário.
 */
export async function ensureSosAlarmChannel(name: string): Promise<void> {
  await Notifications.setNotificationChannelAsync(SOS_ALARM_CHANNEL, {
    name,
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 800, 400, 800],
    bypassDnd: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}
