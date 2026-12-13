import { SOCKET_EVENTS, socketAckSchema, type DrawingStroke } from '@lj/shared';

import type { RealtimeSocket } from '../chat/realtime';

/**
 * Envia um lote de traços pelo socket. Sem conexão devolve false: o desenho ao vivo não guarda
 * fila offline (F4-T02); os traços continuam na tela de quem desenhou.
 */
export async function sendStrokeBatch(
  socket: RealtimeSocket | null,
  strokes: DrawingStroke[],
): Promise<boolean> {
  if (!socket || !socket.connected) {
    return false;
  }
  try {
    const ack = socketAckSchema.parse(
      await socket.emitWithAck(SOCKET_EVENTS.drawingStroke, { strokes }),
    );
    return 'data' in ack;
  } catch {
    return false;
  }
}

/** Pede a limpeza do desenho do casal. */
export async function sendClearDrawing(
  socket: RealtimeSocket | null,
  id: string,
): Promise<boolean> {
  if (!socket || !socket.connected) {
    return false;
  }
  try {
    const ack = socketAckSchema.parse(await socket.emitWithAck(SOCKET_EVENTS.drawingClear, { id }));
    return 'data' in ack;
  } catch {
    return false;
  }
}
