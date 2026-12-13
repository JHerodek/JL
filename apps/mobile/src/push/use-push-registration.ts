import { useEffect } from 'react';

import { createApiClient } from '../api/client';
import { createEndpoints } from '../api/endpoints';
import { useSession } from '../auth/session';
import { API_URL } from '../config';
import { configureNotificationDisplay, expoPushDeps } from './expo-push';
import { registerPushToken } from './push-registration';

/**
 * Registra o token de push ao entrar com sessão. Roda de novo quando a sessão muda,
 * então um envio que falhou é tentado na próxima abertura das abas.
 */
export function usePushRegistration(): void {
  const { session } = useSession();
  const token = session?.token ?? null;

  useEffect(() => {
    if (!token) {
      return;
    }
    configureNotificationDisplay();
    const endpoints = createEndpoints(
      createApiClient({ baseUrl: API_URL(), getToken: async () => token }),
    );
    void registerPushToken(expoPushDeps((fcmToken) => endpoints.savePushToken(fcmToken)));
  }, [token]);
}
