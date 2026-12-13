import * as Notifications from 'expo-notifications';

import type { PushDeps } from './push-registration';

/** Mostra o aviso mesmo com o app aberto (o padrão do Expo esconde). */
export function configureNotificationDisplay(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Adaptador do expo-notifications: no Android, o token é o FCM do aparelho
 * (depende de google-services.json, ver checklist do PR).
 */
export function expoPushDeps(saveToken: (token: string) => Promise<void>): PushDeps {
  return {
    requestPermission: async () => (await Notifications.requestPermissionsAsync()).granted,
    getToken: async () => {
      try {
        const token = await Notifications.getDevicePushTokenAsync();
        return token.type === 'android' ? token.data : undefined;
      } catch {
        return undefined;
      }
    },
    saveToken,
  };
}
