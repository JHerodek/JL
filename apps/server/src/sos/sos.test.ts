import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS, type SosAlert } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import type { PushMessage, PushSender } from '../push/fcm.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';

const position = (latitude: number, takenAt = '2026-12-13T10:00:00.000Z') => ({
  latitude,
  longitude: -46.6333,
  accuracyM: 8,
  takenAt,
});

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

describe('SOS no servidor', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let url: string;
  let couple: TestCouple;
  let pushed: PushMessage[];
  const sockets: Socket[] = [];

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    // Cada pessoa tem um aparelho com token de push fictício (o aviso vai para o parceiro).
    const now = TEST_NOW.toISOString();
    const users = db.prepare('SELECT id, name FROM users').all() as Array<{
      id: string;
      name: string;
    }>;
    for (const user of users) {
      const device = `device-${user.name}`;
      db.prepare('INSERT INTO devices (id, user_id, created_at) VALUES (?, ?, ?)').run(
        device,
        user.id,
        now,
      );
      db.prepare('INSERT INTO push_tokens (device_id, token, updated_at) VALUES (?, ?, ?)').run(
        device,
        `token-${user.name}-ficticio`,
        now,
      );
    }
    pushed = [];
    const push: PushSender = {
      send: async (message) => {
        pushed.push(message);
        return 'sent';
      },
    };
    app = await buildApp({ db, logger: false, now: () => TEST_NOW, mediaDir: '/tmp/x', push });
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

  function activeCount(): number {
    const row = db
      .prepare("SELECT COUNT(*) AS n FROM sos_alerts WHERE status = 'active'")
      .get() as { n: number };
    return row.n;
  }

  it('o disparo chega ao parceiro e envia um push com o aviso de SOS', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);

    const received = nextEvent<SosAlert>(joao, SOCKET_EVENTS.sosTrigger);
    const ack = (await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, position(-23.55))) as {
      data: SosAlert;
    };

    expect(ack.data.status).toBe('active');
    const alert = await received;
    expect(alert.id).toBe(ack.data.id);
    expect(alert.latitude).toBe(-23.55);
    await vi.waitFor(() => expect(pushed).toHaveLength(1));
    expect(pushed[0]?.body).toBe('Alerta de SOS: seu parceiro precisa de você.');
    expect(pushed[0]?.body).not.toMatch(/-23|-46/);
    expect(pushed[0]?.channelId).toBe('sos-alarm');
  });

  it('a localização atualizada chega ao parceiro enquanto o alerta está ativo', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);
    await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, position(-23.55));

    const moved = nextEvent<SosAlert>(joao, SOCKET_EVENTS.sosLocation);
    await ana.emitWithAck(SOCKET_EVENTS.sosLocation, position(-23.6, '2026-12-13T10:03:00.000Z'));

    const alert = await moved;
    expect(alert.latitude).toBe(-23.6);
    expect(alert.status).toBe('active');
  });

  it('recusa atualizar localização quando não há alerta ativo', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);

    const ack = (await ana.emitWithAck(SOCKET_EVENTS.sosLocation, position(-23.6))) as {
      error: { code: string };
    };

    expect(ack.error.code).toBe('NO_ACTIVE_SOS');
  });

  it('"Estou bem" encerra o alerta e avisa o parceiro', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);
    await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, position(-23.55));

    const resolved = nextEvent<SosAlert>(joao, SOCKET_EVENTS.sosResolve);
    const ack = (await ana.emitWithAck(SOCKET_EVENTS.sosResolve, {})) as {
      data: { resolved: boolean };
    };

    expect(ack.data.resolved).toBe(true);
    expect((await resolved).status).toBe('resolved');
    expect(activeCount()).toBe(0);
  });

  it('depois de encerrar, nenhuma linha do usuário fica em sos_alerts (sem histórico de posição)', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);
    await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, position(-23.55));
    await ana.emitWithAck(SOCKET_EVENTS.sosLocation, position(-23.56, '2026-12-13T10:05:00.000Z'));

    const resolved = nextEvent<SosAlert>(joao, SOCKET_EVENTS.sosResolve);
    await ana.emitWithAck(SOCKET_EVENTS.sosResolve, {});
    expect((await resolved).status).toBe('resolved');

    const rows = db
      .prepare(
        `SELECT COUNT(*) AS total FROM sos_alerts s
         JOIN users u ON u.id = s.user_id WHERE u.name = ?`,
      )
      .get(couple.ana.name) as { total: number };
    expect(rows.total).toBe(0);
  });

  it('disparo repetido não duplica o alerta nem envia outro push', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);

    const first = (await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, position(-23.55))) as {
      data: SosAlert;
    };
    const second = (await ana.emitWithAck(
      SOCKET_EVENTS.sosTrigger,
      position(-23.56, '2026-12-13T10:01:00.000Z'),
    )) as { data: SosAlert };

    expect(second.data.id).toBe(first.data.id);
    expect(second.data.latitude).toBe(-23.56);
    expect(activeCount()).toBe(1);
    await vi.waitFor(() => expect(pushed).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(pushed).toHaveLength(1);
  });

  it('depois de encerrar, um novo disparo abre outro alerta', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    const first = (await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, position(-23.55))) as {
      data: SosAlert;
    };
    await ana.emitWithAck(SOCKET_EVENTS.sosResolve, {});

    const again = (await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, position(-23.57))) as {
      data: SosAlert;
    };

    expect(again.data.id).not.toBe(first.data.id);
    expect(activeCount()).toBe(1);
    await vi.waitFor(() => expect(pushed).toHaveLength(2));
  });

  it('quem conecta depois do disparo recebe em sos:state o alerta ativo do parceiro', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, position(-23.55));

    const joao = client(couple.joao.token);
    const state = nextEvent<{ alerts: SosAlert[] }>(joao, SOCKET_EVENTS.sosState);
    await opened(joao);

    const { alerts } = await state;
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ status: 'active', latitude: -23.55 });
  });

  it('recusa payload fora do formato', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);

    const ack = (await ana.emitWithAck(SOCKET_EVENTS.sosTrigger, {
      ...position(-23.55),
      latitude: 123,
    })) as { error: { code: string } };

    expect(ack.error.code).toBe('VALIDATION_ERROR');
    expect(activeCount()).toBe(0);
  });
});
