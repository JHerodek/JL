import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS, type ListItem, type ListState } from '@lj/shared';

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

describe('listas do casal no servidor', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let url: string;
  let couple: TestCouple;
  let clock: Date;
  const sockets: Socket[] = [];

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    clock = TEST_NOW;
    app = await buildApp({ db, logger: false, now: () => clock, mediaDir: '/tmp/x' });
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

  it('um item criado, marcado e removido por um chega ao outro celular', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);

    const created = nextEvent<ListItem>(joao, SOCKET_EVENTS.listItemUpdated);
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'leite',
      list: 'shopping',
      text: 'Leite',
    });
    expect((await created).text).toBe('Leite');

    const checked = nextEvent<ListItem>(joao, SOCKET_EVENTS.listItemUpdated);
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'leite',
      list: 'shopping',
      done: true,
    });
    expect((await checked).done).toBe(true);

    const removed = nextEvent<ListItem>(joao, SOCKET_EVENTS.listItemUpdated);
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'leite',
      list: 'shopping',
      removed: true,
    });
    expect((await removed).removed).toBe(true);
  });

  it('quem conecta recebe a lista sem os itens apagados', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'pao',
      list: 'shopping',
      text: 'Pão',
    });
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'ovo',
      list: 'shopping',
      text: 'Ovo',
    });
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'ovo',
      list: 'shopping',
      removed: true,
    });

    const joao = client(couple.joao.token);
    const state = nextEvent<ListState>(joao, SOCKET_EVENTS.listState);
    await opened(joao);

    expect((await state).items.map((item) => item.id)).toEqual(['pao']);
  });

  it('edição simultânea do mesmo campo: a última escrita (horário do servidor) fica', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 't1',
      list: 'tasks',
      text: 'Lavar louça',
    });

    clock = new Date('2026-12-13T12:00:00.000Z');
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 't1',
      list: 'tasks',
      text: 'Lavar a louça',
    });
    clock = new Date('2026-12-13T12:00:05.000Z');
    const last = (await joao.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 't1',
      list: 'tasks',
      text: 'Lavar louça e panelas',
    })) as { data: ListItem };

    expect(last.data.text).toBe('Lavar louça e panelas');
    expect(last.data.updatedAt).toBe('2026-12-13T12:00:05.000Z');
    expect(last.data.updatedBy).toBeTruthy();
  });

  it('edições em campos diferentes do mesmo item se somam', async () => {
    const ana = client(couple.ana.token);
    const joao = client(couple.joao.token);
    await Promise.all([opened(ana), opened(joao)]);
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 't2',
      list: 'tasks',
      text: 'Pagar conta',
    });

    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, { id: 't2', list: 'tasks', done: true });
    const edited = (await joao.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 't2',
      list: 'tasks',
      text: 'Pagar a conta de luz',
    })) as { data: ListItem };

    expect(edited.data).toMatchObject({ text: 'Pagar a conta de luz', done: true });
  });

  it('recusa criar sem texto, mudar a lista de um item e payload fora do formato', async () => {
    const ana = client(couple.ana.token);
    await opened(ana);
    await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'x1',
      list: 'shopping',
      text: 'Arroz',
    });

    const noText = (await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'x2',
      list: 'shopping',
    })) as {
      error: { code: string };
    };
    const otherList = (await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'x1',
      list: 'tasks',
      done: true,
    })) as { error: { code: string } };
    const invalid = (await ana.emitWithAck(SOCKET_EVENTS.listItemUpdated, {
      id: 'x3',
      list: 'outra',
      text: 'Nada',
    })) as { error: { code: string } };

    expect(noText.error.code).toBe('VALIDATION_ERROR');
    expect(otherList.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.error.code).toBe('VALIDATION_ERROR');
  });
});
