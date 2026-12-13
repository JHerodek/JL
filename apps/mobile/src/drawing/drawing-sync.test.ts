import { randomUUID } from 'node:crypto';

import type { DrawingStroke } from '@lj/shared';

import type { RealtimeSocket } from '../chat/realtime';
import { sendClearDrawing, sendStrokeBatch } from './drawing-sync';

function fakeSocket(connected: boolean, ack: unknown, sent: unknown[] = []): RealtimeSocket {
  return {
    connected,
    on: () => undefined,
    emitWithAck: async (_event, payload) => {
      sent.push(payload);
      return ack;
    },
    disconnect: () => undefined,
  };
}

const stroke: DrawingStroke = {
  id: randomUUID(),
  color: '#7A1F35',
  width: 4,
  points: [{ x: 0.5, y: 0.5 }],
};

describe('envio do desenho pelo socket', () => {
  it('sem conexão, o lote não é enviado e devolve false', async () => {
    const sent: unknown[] = [];
    expect(await sendStrokeBatch(fakeSocket(false, { data: {} }, sent), [stroke])).toBe(false);
    expect(sent).toEqual([]);
  });

  it('com ack de sucesso devolve true; ack de erro devolve false', async () => {
    expect(await sendStrokeBatch(fakeSocket(true, { data: { saved: 1 } }), [stroke])).toBe(true);
    expect(
      await sendStrokeBatch(
        fakeSocket(true, { error: { code: 'VALIDATION_ERROR', message: 'x' } }),
        [stroke],
      ),
    ).toBe(false);
  });

  it('limpar envia o id e devolve o resultado do ack', async () => {
    const sent: unknown[] = [];
    const id = randomUUID();
    expect(await sendClearDrawing(fakeSocket(true, { data: { cleared: true } }, sent), id)).toBe(
      true,
    );
    expect(sent).toEqual([{ id }]);
  });
});
