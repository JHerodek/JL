import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS, type MoodEntry, type MoodState } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';

function connect(url: string, token: string): Socket {
  return io(url, {
    auth: { token },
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

function nextEvent<T>(socket: Socket, name: string): Promise<T> {
  return new Promise((resolve) => {
    socket.once(name, (payload: T) => resolve(payload));
  });
}

describe('humor do dia no servidor', () => {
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

  function client(token: string): Socket {
    const socket = connect(url, token);
    sockets.push(socket);
    return socket;
  }

  it('o humor escolhido chega ao parceiro', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);

    const received = nextEvent<MoodEntry>(joao, SOCKET_EVENTS.moodUpdate);
    const ack = (await ana.emitWithAck(SOCKET_EVENTS.moodUpdate, { mood: 'calm' })) as {
      data: MoodEntry;
    };

    expect((await received).mood).toBe('calm');
    expect(ack.data.mood).toBe('calm');
  });

  it('trocar o humor substitui o anterior; null limpa', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.moodUpdate, { mood: 'tired' });
    await ana.emitWithAck(SOCKET_EVENTS.moodUpdate, { mood: 'happy' });

    const joao = client(couple.joao.token);
    const state = nextEvent<MoodState>(joao, SOCKET_EVENTS.moodState);
    await opened(joao);
    expect((await state).moods.map((entry) => entry.mood)).toEqual(['happy']);

    await ana.emitWithAck(SOCKET_EVENTS.moodUpdate, { mood: null });
    const count = db.prepare('SELECT COUNT(*) AS n FROM moods').get() as { n: number };
    expect(count.n).toBe(1);
  });

  it('humor fora da lista é recusado', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);

    const ack = (await ana.emitWithAck(SOCKET_EVENTS.moodUpdate, { mood: 'furioso' })) as {
      error: { code: string };
    };

    expect(ack.error.code).toBe('VALIDATION_ERROR');
  });
});
