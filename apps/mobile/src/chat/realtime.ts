import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS, messageSchema, type Message } from '@lj/shared';

import type { OutboxItem, SendResult } from '../outbox/outbox';

/** Recorte do socket usado pelo controlador. Facilita testes com um socket falso. */
export interface RealtimeSocket {
  readonly connected: boolean;
  on(event: string, listener: (payload?: unknown) => void): void;
  emitWithAck(event: string, payload: unknown): Promise<unknown>;
  disconnect(): void;
}

const ACK_TIMEOUT_MS = 10_000;

/** Códigos de recusa definitiva: a mensagem nunca vai ser aceita, então sai da fila. */
const PERMANENT_ERRORS = new Set(['VALIDATION_ERROR', 'MESSAGE_ID_CONFLICT']);

/** Abre o socket com o token no handshake. A reconexão automática fica com o socket.io. */
export function openRealtime(baseUrl: string, token: string): RealtimeSocket {
  const socket: Socket = io(baseUrl, {
    auth: { token },
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelayMax: 10_000,
  });

  return {
    get connected() {
      return socket.connected;
    },
    on(event, listener) {
      socket.on(event, listener);
    },
    emitWithAck(event, payload) {
      return socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, payload);
    },
    disconnect() {
      socket.disconnect();
    },
  };
}

/** Envia uma mensagem da fila pelo socket e interpreta o ack. */
export async function sendOverSocket(
  socket: RealtimeSocket,
  item: OutboxItem,
): Promise<SendResult> {
  if (!socket.connected) {
    return { kind: 'retry' };
  }

  let ack: unknown;
  try {
    ack = await socket.emitWithAck(SOCKET_EVENTS.messageNew, { id: item.id, text: item.text });
  } catch {
    // Sem resposta no prazo: pode ter sido gravada, então tenta de novo (o id evita duplicar).
    return { kind: 'retry' };
  }

  const error = readAckError(ack);
  if (error) {
    return PERMANENT_ERRORS.has(error) ? { kind: 'rejected' } : { kind: 'retry' };
  }

  const data = readAckData(ack);
  const parsed = messageSchema.safeParse(data);
  if (!parsed.success) {
    return { kind: 'retry' };
  }
  return { kind: 'sent', message: parsed.data };
}

function readAckError(ack: unknown): string | undefined {
  if (typeof ack === 'object' && ack !== null && 'error' in ack) {
    const error = (ack as { error: unknown }).error;
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code: unknown }).code;
      return typeof code === 'string' ? code : 'UNKNOWN';
    }
    return 'UNKNOWN';
  }
  return undefined;
}

function readAckData(ack: unknown): unknown {
  if (typeof ack === 'object' && ack !== null && 'data' in ack) {
    return (ack as { data: unknown }).data;
  }
  return undefined;
}

/** Lê uma mensagem recebida por evento; devolve undefined se não tiver o formato esperado. */
export function readIncomingMessage(payload: unknown): Message | undefined {
  const parsed = messageSchema.safeParse(payload);
  return parsed.success ? parsed.data : undefined;
}
