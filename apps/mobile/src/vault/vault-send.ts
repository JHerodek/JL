import { SOCKET_EVENTS, socketAckSchema, vaultMessageSchema } from '@lj/shared';

import type { RealtimeSocket } from '../chat/realtime';
import type { VaultQueueItem, VaultSendResult } from './vault-queue';

/** Códigos de recusa definitiva da área: o servidor nunca aceitaria esse envelope. */
const PERMANENT_VAULT_ERRORS = new Set(['VALIDATION_ERROR', 'VAULT_MESSAGE_ID_CONFLICT']);

/**
 * Envia um envelope da fila pelo socket e interpreta o ack. Sem socket conectado, ou com erro
 * passageiro, devolve `retry` para a mensagem ficar na fila.
 */
export async function sendQueuedEnvelope(
  socket: RealtimeSocket | null,
  item: VaultQueueItem,
): Promise<VaultSendResult> {
  if (!socket || !socket.connected) {
    return { kind: 'retry' };
  }
  try {
    const ack = socketAckSchema.parse(
      await socket.emitWithAck(SOCKET_EVENTS.vaultNew, { id: item.id, envelope: item.envelope }),
    );
    if ('data' in ack) {
      return { kind: 'sent', message: vaultMessageSchema.parse(ack.data) };
    }
    return PERMANENT_VAULT_ERRORS.has(ack.error.code) ? { kind: 'rejected' } : { kind: 'retry' };
  } catch {
    return { kind: 'retry' };
  }
}
