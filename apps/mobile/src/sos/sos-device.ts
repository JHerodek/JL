import * as Location from 'expo-location';
import { SOCKET_EVENTS, sosAlertSchema, socketAckSchema } from '@lj/shared';

import { readSession } from '../auth/session-store';
import { API_URL } from '../config';
import { openRealtime } from '../chat/realtime';
import { createSosSession, type SosPosition, type SosSession } from './sos-session';
import { createSosSocket } from './sos-socket';

/** Conexão do SOS: aberta com o token da sessão atual e refeita quando o token muda. */
const connection = createSosSocket((token) => openRealtime(API_URL(), token));

/** Ao sair da sessão, fecha a conexão do SOS (o token deixa de valer). */
export function closeSosConnection(): void {
  connection.close();
}

async function emit(event: string, payload: unknown): Promise<unknown> {
  const session = await readSession();
  if (!session) {
    return undefined;
  }
  const socket = connection.forToken(session.token);
  try {
    const ack = socketAckSchema.parse(await socket.emitWithAck(event, payload));
    return 'data' in ack ? ack.data : undefined;
  } catch {
    return undefined;
  }
}

/** Posição atual; se não der, a última conhecida. Pede a permissão se ainda não tem. */
async function currentPosition(): Promise<SosPosition | undefined> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return undefined;
    }
    const fix =
      (await Location.getCurrentPositionAsync({
        accuracy: Location.LocationAccuracy.Balanced,
      }).catch(() => null)) ?? (await Location.getLastKnownPositionAsync());
    if (!fix) {
      return undefined;
    }
    return {
      latitude: fix.coords.latitude,
      longitude: fix.coords.longitude,
      ...(fix.coords.accuracy !== null && fix.coords.accuracy !== undefined
        ? { accuracyM: fix.coords.accuracy }
        : {}),
      takenAt: new Date(fix.timestamp).toISOString(),
    };
  } catch {
    return undefined;
  }
}

/** Sessão do SOS ligada ao servidor e ao GPS do aparelho. Uma só, no app inteiro. */
export const sosSession: SosSession = createSosSession({
  now: () => Date.now(),
  setTimer: (callback, ms) => setTimeout(callback, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  position: currentPosition,
  trigger: async (position) => {
    const data = await emit(SOCKET_EVENTS.sosTrigger, position);
    const parsed = sosAlertSchema.safeParse(data);
    return parsed.success ? parsed.data.id : undefined;
  },
  location: async (_alertId, position) =>
    (await emit(SOCKET_EVENTS.sosLocation, position)) !== undefined,
  resolve: async () => {
    const data = (await emit(SOCKET_EVENTS.sosResolve, {})) as { resolved?: unknown } | undefined;
    return data !== undefined && data.resolved === true;
  },
});
