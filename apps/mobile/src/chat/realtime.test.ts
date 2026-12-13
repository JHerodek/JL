import { randomUUID } from 'node:crypto';

import type { UploadResult } from '../media/upload';
import type { OutboxItem } from '../outbox/outbox';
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
  mediaId: null,
  mediaKind: null,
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

describe('sendOverSocket com foto', () => {
  const mediaId = randomUUID();
  const photoItem: OutboxItem = {
    ...item,
    media: { uri: 'file:///foto.jpg', mimeType: 'image/jpeg', name: 'foto.jpg' },
  };

  function recordingSocket(connected: boolean, ack: () => Promise<unknown>) {
    const emitted: unknown[] = [];
    const socket: RealtimeSocket = {
      connected,
      on() {},
      emitWithAck: async (_event, payload) => {
        emitted.push(payload);
        return ack();
      },
      disconnect() {},
    };
    return { socket, emitted };
  }

  it('envia a foto antes e manda o mediaId junto da mensagem', async () => {
    const { socket, emitted } = recordingSocket(true, async () => ({
      data: { ...message, mediaId },
    }));
    const uploads: string[] = [];
    const upload = async (): Promise<UploadResult> => {
      uploads.push('foto');
      return { kind: 'uploaded', mediaId, mediaKind: 'image' };
    };

    const result = await sendOverSocket(socket, photoItem, upload);

    expect(uploads).toHaveLength(1);
    expect(emitted[0]).toEqual({ id: item.id, text: 'oi', mediaId });
    expect(result.kind).toBe('sent');
  });

  it('foto recusada pelo servidor vira recusa definitiva, sem enviar a mensagem', async () => {
    const { socket, emitted } = recordingSocket(true, async () => ({ data: message }));

    const result = await sendOverSocket(socket, photoItem, async () => ({ kind: 'rejected' }));

    expect(result).toEqual({ kind: 'rejected' });
    expect(emitted).toHaveLength(0);
  });

  it('falha no upload pede nova tentativa sem enviar a mensagem', async () => {
    const { socket, emitted } = recordingSocket(true, async () => ({ data: message }));

    const result = await sendOverSocket(socket, photoItem, async () => ({ kind: 'retry' }));

    expect(result).toEqual({ kind: 'retry' });
    expect(emitted).toHaveLength(0);
  });

  it('se a mensagem falhar depois do upload, guarda o mediaId para não reenviar a foto', async () => {
    const { socket } = recordingSocket(true, async () => {
      throw new Error('timeout');
    });

    const result = await sendOverSocket(socket, photoItem, async () => ({
      kind: 'uploaded',
      mediaId,
      mediaKind: 'image',
    }));

    expect(result).toEqual({ kind: 'retry', patch: { mediaId } });
  });

  it('com mediaId já guardado, não envia a foto de novo', async () => {
    const { socket, emitted } = recordingSocket(true, async () => ({
      data: { ...message, mediaId },
    }));
    const itemWithId: OutboxItem = { ...photoItem, mediaId };

    const result = await sendOverSocket(socket, itemWithId, async () => {
      throw new Error('não deveria enviar a foto de novo');
    });

    expect(result.kind).toBe('sent');
    expect(emitted[0]).toEqual({ id: item.id, text: 'oi', mediaId });
  });
});

describe('sendOverSocket com foto no cache', () => {
  const media = { uri: 'file:///cache/foto.jpg', mimeType: 'image/jpeg', name: 'foto.jpg' };
  const item = { id: 'm1', text: 'legenda', createdAt: '2026-12-12T12:00:00.000Z', media };

  it('arquivo que sumiu do cache é recusado de vez, sem tentar o upload', async () => {
    let uploads = 0;
    const socket = fakeSocket(true, async () => {
      throw new Error('não deveria enviar a mensagem');
    });

    const result = await sendOverSocket(
      socket,
      item,
      async () => {
        uploads += 1;
        return { kind: 'retry' };
      },
      () => false,
    );

    expect(result).toEqual({ kind: 'rejected' });
    expect(uploads).toBe(0);
  });

  it('arquivo que existe segue para o upload normalmente', async () => {
    let uploads = 0;
    const socket = fakeSocket(true, async () => ({
      error: { code: 'INTERNAL_ERROR', message: 'x' },
    }));

    const result = await sendOverSocket(
      socket,
      item,
      async () => {
        uploads += 1;
        return { kind: 'retry' };
      },
      () => true,
    );

    expect(uploads).toBe(1);
    expect(result).toEqual({ kind: 'retry' });
  });
});
