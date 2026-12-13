import { SOCKET_EVENTS, socketAckSchema, type LocationUpdatePayload } from '@lj/shared';

import { openRealtime } from '../chat/realtime';

/**
 * Envia uma posição com uma conexão de socket curta. Usada pela tarefa em segundo plano, que
 * roda sem a árvore do app: abre, manda, espera o ack e fecha.
 */
export async function sendLocationOnce(
  session: { baseUrl: string; token: string },
  payload: LocationUpdatePayload,
): Promise<boolean> {
  const socket = openRealtime(session.baseUrl, session.token);
  try {
    const ack = socketAckSchema.parse(
      await socket.emitWithAck(SOCKET_EVENTS.locationUpdate, payload),
    );
    return 'data' in ack;
  } catch {
    return false;
  } finally {
    socket.disconnect();
  }
}
