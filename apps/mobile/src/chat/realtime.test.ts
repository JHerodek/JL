import { randomUUID } from 'node:crypto';

import { sendOverSocket, type RealtimeSocket } from './realtime';

function fakeSocket(connected: boolean, ack: () => Promise<unknown>): RealtimeSocket {
  return {
    connected,
    on() {},
    emitWithAck: ack,
    disconnect() {},
  };
}

const item = { id: randomUUID(), text: 'oi', createdAt: '2026-12-12T12:00:00.000Z' };
const message = {
  id: item.id,
  senderId: 'ana',
  text: 'oi',
  createdAt: '2026-12-12T12:00:00.000Z',
  readAt: null,
};

describe('sendOverSocket', () => {
  it('sem conexão não tenta enviar e pede nova tentativa', async () => {
    const socket = fakeSocket(false, async () => {
      throw new Error('não deveria ser chamado');
    });

    await expect(sendOverSocket(socket, item)).resolves.toEqual({ kind: 'retry' });
  });

  it('ack com data válida vira mensagem enviada', async () => {
    const socket = fakeSocket(true, async () => ({ data: message }));

    await expect(sendOverSocket(socket, item)).resolves.toEqual({ kind: 'sent', message });
  });

  it('ack de validação ou conflito é recusa definitiva', async () => {
    const validation = fakeSocket(true, async () => ({
      error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos.' },
    }));
    const conflict = fakeSocket(true, async () => ({
      error: { code: 'MESSAGE_ID_CONFLICT', message: 'id em uso' },
    }));

    await expect(sendOverSocket(validation, item)).resolves.toEqual({ kind: 'rejected' });
    await expect(sendOverSocket(conflict, item)).resolves.toEqual({ kind: 'rejected' });
  });

  it('erro interno ou ack sem resposta pede nova tentativa', async () => {
    const internal = fakeSocket(true, async () => ({
      error: { code: 'INTERNAL_ERROR', message: 'erro' },
    }));
    const timeout = fakeSocket(true, async () => {
      throw new Error('timeout');
    });

    await expect(sendOverSocket(internal, item)).resolves.toEqual({ kind: 'retry' });
    await expect(sendOverSocket(timeout, item)).resolves.toEqual({ kind: 'retry' });
  });
});
