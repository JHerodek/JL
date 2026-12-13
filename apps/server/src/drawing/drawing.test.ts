import { randomUUID } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS, type DrawingStroke } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';
import { listStrokes } from './drawing.js';

function stroke(color = '#7a1d2e'): DrawingStroke {
  return {
    id: randomUUID(),
    color,
    width: 4,
    points: [
      { x: 0.1, y: 0.2 },
      { x: 0.3, y: 0.4 },
    ],
  };
}

function connect(url: string, token: string | undefined): Socket {
  return io(url, {
    auth: token === undefined ? {} : { token },
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
}

function opened(socket: Socket): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
}

/** Próximo evento com o nome dado, já com o payload. */
function nextEvent<T>(socket: Socket, name: string): Promise<T> {
  return new Promise((resolve) => {
    socket.once(name, (payload: T) => resolve(payload));
  });
}

describe('desenho ao vivo no servidor', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let url: string;
  let couple: TestCouple;
  const sockets: Socket[] = [];

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    app = await buildApp({ db, logger: false, now: () => TEST_NOW, mediaDir: '/tmp/x' });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const address = app.server.address();
    if (typeof address !== 'object' || address === null) {
      throw new Error('servidor sem porta');
    }
    url = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }
    await app.close();
    db.close();
  });

  function coupleId(): string {
    return (db.prepare('SELECT id FROM couples LIMIT 1').get() as { id: string }).id;
  }

  function client(token: string | undefined): Socket {
    const socket = connect(url, token);
    sockets.push(socket);
    return socket;
  }

  it('recusa conexão sem token', async () => {
    const socket = client(undefined);
    await expect(opened(socket)).rejects.toThrow('UNAUTHORIZED');
  });

  it('um lote de traços chega ao outro aparelho', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);

    const batch = [stroke(), stroke('#c9a227')];
    const received = nextEvent<{ strokes: DrawingStroke[] }>(joao, SOCKET_EVENTS.drawingStroke);
    const ack = (await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, { strokes: batch })) as {
      data: { saved: number };
    };

    expect(ack.data.saved).toBe(2);
    expect((await received).strokes).toEqual(batch);
  });

  it('reenviar o mesmo lote não duplica nem repassa de novo', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);
    const batch = [stroke()];
    await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, { strokes: batch });

    const again = (await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, { strokes: batch })) as {
      data: { saved: number };
    };

    expect(again.data.saved).toBe(0);
    expect(listStrokes(db, { coupleId: coupleId() })).toHaveLength(1);
  });

  it('quem conecta depois recebe o desenho atual', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    const batch = [stroke(), stroke()];
    await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, { strokes: batch });

    const joao = client(couple.joao.token);
    const state = nextEvent<{ strokes: DrawingStroke[] }>(joao, SOCKET_EVENTS.drawingState);
    await opened(joao);

    expect((await state).strokes).toEqual(batch);
  });

  it('limpar apaga o desenho para quem está conectado e para quem conectar depois', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);
    await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, { strokes: [stroke()] });

    const cleared = nextEvent<{ id: string }>(joao, SOCKET_EVENTS.drawingClear);
    const id = randomUUID();
    await ana.emitWithAck(SOCKET_EVENTS.drawingClear, { id });

    expect((await cleared).id).toBe(id);
    expect(listStrokes(db, { coupleId: coupleId() })).toEqual([]);
  });

  it('recusa traço com ponto fora de 0 a 1 ou cor inválida, sem gravar nada', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    const badPoint = { ...stroke(), points: [{ x: 2, y: 0.5 }] };
    const badColor = { ...stroke(), color: 'vermelho' };

    const first = (await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, {
      strokes: [badPoint],
    })) as { error: { code: string } };
    const second = (await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, {
      strokes: [badColor],
    })) as { error: { code: string } };

    expect(first.error.code).toBe('VALIDATION_ERROR');
    expect(second.error.code).toBe('VALIDATION_ERROR');
    expect(listStrokes(db, { coupleId: coupleId() })).toEqual([]);
  });

  it('o desenho de um casal não aparece para outro casal', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, { strokes: [stroke()] });

    expect(listStrokes(db, { coupleId: 'outro-casal' })).toEqual([]);
  });
});
