import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS, type LocationEntry } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';
import { listLocations } from './location.js';

const fix = (latitude: number, takenAt = '2026-12-13T10:00:00.000Z') => ({
  latitude,
  longitude: -46.6333,
  accuracyM: 8,
  takenAt,
});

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

function nextEvent<T>(socket: Socket, name: string): Promise<T> {
  return new Promise((resolve) => {
    socket.once(name, (payload: T) => resolve(payload));
  });
}

describe('localização no servidor', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let url: string;
  let couple: TestCouple;
  let coupleId: string;
  const sockets: Socket[] = [];

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    coupleId = (db.prepare('SELECT id FROM couples LIMIT 1').get() as { id: string }).id;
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

  function client(token: string | undefined): Socket {
    const socket = connect(url, token);
    sockets.push(socket);
    return socket;
  }

  it('a posição de um chega ao outro celular, com o id de quem enviou', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);

    const received = nextEvent<LocationEntry>(joao, SOCKET_EVENTS.locationUpdate);
    const ack = (await ana.emitWithAck(SOCKET_EVENTS.locationUpdate, fix(-23.55))) as {
      data: LocationEntry;
    };

    expect(ack.data.latitude).toBe(-23.55);
    const entry = await received;
    expect(entry.latitude).toBe(-23.55);
    expect(entry.accuracyM).toBe(8);
    expect(entry.userId).toBe(ack.data.userId);
  });

  it('guarda só a última posição de cada pessoa: um envio sobrescreve o anterior', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.locationUpdate, fix(-23.55));
    await ana.emitWithAck(SOCKET_EVENTS.locationUpdate, fix(-23.56, '2026-12-13T10:05:00.000Z'));

    const stored = listLocations(db, { coupleId });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.latitude).toBe(-23.56);
    const count = db.prepare('SELECT COUNT(*) AS n FROM locations').get() as { n: number };
    expect(count.n).toBe(1);
  });

  it('quem conecta depois recebe a última posição de cada pessoa do casal', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.locationUpdate, fix(-23.55));

    const joao = client(couple.joao.token);
    const state = nextEvent<{ locations: LocationEntry[] }>(joao, SOCKET_EVENTS.locationState);
    await opened(joao);

    const { locations } = await state;
    expect(locations).toHaveLength(1);
    expect(locations[0]?.latitude).toBe(-23.55);
  });

  it('recusa payload fora do formato, com ponto fora de faixa ou campo extra', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);

    const outOfRange = (await ana.emitWithAck(SOCKET_EVENTS.locationUpdate, {
      ...fix(-23.55),
      latitude: 123,
    })) as { error: { code: string } };
    const extra = (await ana.emitWithAck(SOCKET_EVENTS.locationUpdate, {
      ...fix(-23.55),
      address: 'rua fictícia',
    })) as { error: { code: string } };

    expect(outOfRange.error.code).toBe('VALIDATION_ERROR');
    expect(extra.error.code).toBe('VALIDATION_ERROR');
    expect(listLocations(db, { coupleId })).toEqual([]);
  });
});
