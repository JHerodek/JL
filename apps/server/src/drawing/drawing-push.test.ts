import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import type { PushSender, SilentPushMessage } from '../push/fcm.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';

const STROKE_ID = '11111111-1111-4111-8111-111111111111';
const CLEAR_ID = '22222222-2222-4222-8222-222222222222';

function opened(socket: Socket): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
}

function strokeBatch(id: string) {
  return {
    strokes: [{ id, color: '#7A1F35', width: 4, points: [{ x: 0.1, y: 0.2 }] }],
  };
}

describe('aviso silencioso do desenho (F4-T04)', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let url: string;
  let couple: TestCouple;
  let silent: SilentPushMessage[];
  const sockets: Socket[] = [];

  /** Sobe o app com um banco novo e a janela de aviso informada. */
  async function start(drawingPushDelayMs: number): Promise<void> {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    const now = TEST_NOW.toISOString();
    const users = db.prepare('SELECT id, name FROM users').all() as Array<{
      id: string;
      name: string;
    }>;
    for (const user of users) {
      db.prepare('INSERT INTO devices (id, user_id, created_at) VALUES (?, ?, ?)').run(
        `device-${user.name}`,
        user.id,
        now,
      );
      db.prepare('INSERT INTO push_tokens (device_id, token, updated_at) VALUES (?, ?, ?)').run(
        `device-${user.name}`,
        `token-${user.name}-ficticio`,
        now,
      );
    }
    silent = [];
    const push: PushSender = {
      send: async () => 'sent',
      sendSilent: async (message) => {
        silent.push(message);
        return 'sent';
      },
    };
    app = await buildApp({
      db,
      logger: false,
      now: () => TEST_NOW,
      mediaDir: '/tmp/x',
      push,
      drawingPushDelayMs,
    });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const address = app.server.address();
    if (typeof address !== 'object' || address === null) {
      throw new Error('servidor sem porta');
    }
    url = `http://127.0.0.1:${address.port}`;
  }

  beforeEach(async () => {
    await start(0);
  });

  afterEach(async () => {
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }
    await app.close();
    db.close();
  });

  function client(token: string): Socket {
    const socket = io(url, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    return socket;
  }

  it('um traço do desenho avisa o parceiro com dados sem conteúdo e sem notificação', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.drawingStroke, strokeBatch(STROKE_ID));

    await vitestWaitFor(() => expect(silent).toHaveLength(1));
    expect(silent[0]).toEqual({ token: 'token-João-ficticio', data: { kind: 'drawing' } });
  });

  it('limpar o desenho também avisa o parceiro', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.drawingClear, { id: CLEAR_ID });

    await vitestWaitFor(() => expect(silent).toHaveLength(1));
    expect(silent[0]).toEqual({ token: 'token-João-ficticio', data: { kind: 'drawing' } });
  });

  it('vários traços seguidos viram um aviso só, dentro da janela de espera', async () => {
    await app.close();
    db.close();
    await start(300);
    const ana = client(couple.ana.token);
    await opened(ana);

    for (let i = 0; i < 3; i += 1) {
      await ana.emitWithAck(
        SOCKET_EVENTS.drawingStroke,
        strokeBatch(`${STROKE_ID.slice(0, -1)}${i}`),
      );
    }
    expect(silent).toHaveLength(0);

    await vitestWaitFor(() => expect(silent).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(silent).toHaveLength(1);
  });
});

/** Espera uma condição por polling curto, sem depender de fake timers. */
async function vitestWaitFor(assertion: () => void, timeoutMs = 2000): Promise<void> {
  const started = Date.now();
  for (;;) {
    try {
      assertion();
      return;
    } catch (error) {
      if (Date.now() - started > timeoutMs) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
}
