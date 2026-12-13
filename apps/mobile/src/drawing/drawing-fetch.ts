import { SOCKET_EVENTS, type DrawingStroke } from '@lj/shared';

import { openRealtime } from '../chat/realtime';
import { readDrawingState } from './drawing-state';

const FETCH_TIMEOUT_MS = 8000;

/**
 * Abre um socket curto, espera o `drawing:state` que o servidor manda a quem conecta, e fecha.
 * Usado pela tarefa em segundo plano. Sem resposta no prazo, devolve undefined.
 */
export function fetchDrawingOnce(
  baseUrl: string,
  token: string,
): Promise<DrawingStroke[] | undefined> {
  return new Promise((resolve) => {
    const socket = openRealtime(baseUrl, token);
    const finish = (value: DrawingStroke[] | undefined) => {
      clearTimeout(timer);
      socket.disconnect();
      resolve(value);
    };
    const timer = setTimeout(() => finish(undefined), FETCH_TIMEOUT_MS);
    socket.on(SOCKET_EVENTS.drawingState, (raw?: unknown) => finish(readDrawingState(raw)));
  });
}
