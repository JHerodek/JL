import { randomUUID } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS, type Message } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';

type Ack = { data: { message?: Message } & Message } | { error: { code: string; message: string } };

function connect(url: string, token: string | undefined): Socket {
  return io(url, {
    auth: token === undefined ? {} : { token },
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
}

function waitConnected(socket: Socket): Promise<void> {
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

describe('gateway Socket.IO', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let url: string;
  let couple: TestCouple;
  const sockets: Socket[] = [];

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    app = await buildApp({ db, logger: false, now: () => TEST_NOW });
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

  async function pair(): Promise<{ ana: Socket; joao: Socket }> {
    const ana = connect(url, couple.ana.token);
    const joao = connect(url, couple.joao.token);
    sockets.push(ana, joao);
    await Promise.all([waitConnected(ana), waitConnected(joao)]);
    return { ana, joao };
  }

  it('recusa conexão sem token', async () => {
    const anon = connect(url, undefined);
    sockets.push(anon);

    await expect(waitConnected(anon)).rejects.toThrow('UNAUTHORIZED');
  });

  it('recusa conexão com token inválido', async () => {
    const bogus = connect(url, 'token-que-nao-existe');
    sockets.push(bogus);

    await expect(waitConnected(bogus)).rejects.toThrow('UNAUTHORIZED');
  });

  it('A envia e B recebe a mensagem em tempo real', async () => {
    const { ana, joao } = await pair();
    const id = randomUUID();

    const received = nextEvent<Message>(joao, SOCKET_EVENTS.messageNew);
    const ack = await ana.emitWithAck(SOCKET_EVENTS.messageNew, { id, text: 'Oi, amor' });

    const delivered = await received;
    expect(delivered).toMatchObject({ id, text: 'Oi, amor', readAt: null });
    expect(ack as Ack).toMatchObject({ data: { id, text: 'Oi, amor' } });
  });

  it('reenvio com o mesmo id não duplica nem repassa de novo', async () => {
    const { ana, joao } = await pair();
    const id = randomUUID();
    let deliveries = 0;
    joao.on(SOCKET_EVENTS.messageNew, () => {
      deliveries += 1;
    });

    await ana.emitWithAck(SOCKET_EVENTS.messageNew, { id, text: 'Oi' });
    const second = await ana.emitWithAck(SOCKET_EVENTS.messageNew, { id, text: 'Oi' });
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(second as Ack).toMatchObject({ data: { id } });
    expect(deliveries).toBe(1);
    expect(db.prepare('SELECT COUNT(*) AS total FROM messages').get()).toEqual({ total: 1 });
  });

  it('recusa payload inválido com erro no ack', async () => {
    const { ana } = await pair();

    const ack = await ana.emitWithAck(SOCKET_EVENTS.messageNew, { id: 'nao-e-uuid', text: '' });

    expect(ack).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos.' } });
  });

  it('B marca como lida e A recebe a confirmação', async () => {
    const { ana, joao } = await pair();
    const id = randomUUID();
    await ana.emitWithAck(SOCKET_EVENTS.messageNew, { id, text: 'Oi' });

    const readEvent = nextEvent<Message>(ana, SOCKET_EVENTS.messageRead);
    const ack = await joao.emitWithAck(SOCKET_EVENTS.messageRead, { messageId: id });

    const read = await readEvent;
    expect(read.id).toBe(id);
    expect(read.readAt).toBe(TEST_NOW.toISOString());
    expect(ack as Ack).toMatchObject({ data: { id, readAt: TEST_NOW.toISOString() } });
  });
});

describe('gateway da área +18 (vault:new)', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let url: string;
  let couple: TestCouple;
  const sockets: Socket[] = [];

  const vaultEnvelope = {
    v: 1,
    alg: 'xchacha20poly1305-ietf',
    nonce: 'nonce-fake-0123456789',
    ciphertext: 'cifrado-fake-AAAA',
  };

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    app = await buildApp({ db, logger: false, now: () => TEST_NOW });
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

  async function pair(): Promise<{ ana: Socket; joao: Socket }> {
    const ana = connect(url, couple.ana.token);
    const joao = connect(url, couple.joao.token);
    sockets.push(ana, joao);
    await Promise.all([waitConnected(ana), waitConnected(joao)]);
    return { ana, joao };
  }

  it('A envia envelope e B recebe; o servidor guarda só o envelope', async () => {
    const { ana, joao } = await pair();
    const id = randomUUID();

    const received = nextEvent<{ id: string; envelope: unknown }>(joao, SOCKET_EVENTS.vaultNew);
    const ack = await ana.emitWithAck(SOCKET_EVENTS.vaultNew, { id, envelope: vaultEnvelope });

    expect(await received).toMatchObject({ id, envelope: vaultEnvelope });
    expect(ack as Ack).toMatchObject({ data: { id, envelope: vaultEnvelope } });
    expect(db.prepare('SELECT COUNT(*) AS total FROM vault_messages').get()).toEqual({ total: 1 });
  });

  it('recusa texto em claro no lugar do envelope', async () => {
    const { ana } = await pair();

    const ack = await ana.emitWithAck(SOCKET_EVENTS.vaultNew, {
      id: randomUUID(),
      text: 'segredo em claro',
    });

    expect(ack).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos.' } });
    expect(db.prepare('SELECT COUNT(*) AS total FROM vault_messages').get()).toEqual({ total: 0 });
  });

  it('recusa envelope com campo extra que carregue texto', async () => {
    const { ana } = await pair();

    const ack = await ana.emitWithAck(SOCKET_EVENTS.vaultNew, {
      id: randomUUID(),
      envelope: { ...vaultEnvelope, plaintext: 'segredo' },
    });

    expect(ack).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos.' } });
  });

  it('reenvio do mesmo id não repassa de novo', async () => {
    const { ana, joao } = await pair();
    const id = randomUUID();
    let deliveries = 0;
    joao.on(SOCKET_EVENTS.vaultNew, () => {
      deliveries += 1;
    });

    await ana.emitWithAck(SOCKET_EVENTS.vaultNew, { id, envelope: vaultEnvelope });
    await ana.emitWithAck(SOCKET_EVENTS.vaultNew, { id, envelope: vaultEnvelope });
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(deliveries).toBe(1);
  });
});

describe('gateway do SOS: quem dispara não recebe o próprio alarme', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let url: string;
  let couple: TestCouple;
  const sockets: Socket[] = [];

  const position = { latitude: -23.55, longitude: -46.63, takenAt: TEST_NOW.toISOString() };

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    app = await buildApp({ db, logger: false, now: () => TEST_NOW });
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

  /** Ana com dois aparelhos (um dispara o SOS, outro é o dela também) e João com um. */
  async function connectThree(): Promise<{ anaSos: Socket; anaOther: Socket; joao: Socket }> {
    const anaSos = connect(url, couple.ana.token);
    const anaOther = connect(url, couple.ana.token);
    const joao = connect(url, couple.joao.token);
    sockets.push(anaSos, anaOther, joao);
    await Promise.all([waitConnected(anaSos), waitConnected(anaOther), waitConnected(joao)]);
    return { anaSos, anaOther, joao };
  }

  function collect(socket: Socket, name: string): unknown[] {
    const received: unknown[] = [];
    socket.on(name, (payload: unknown) => {
      received.push(payload);
    });
    return received;
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

  it('sos:trigger de A chega ao parceiro e não ao outro aparelho de A', async () => {
    const { anaSos, anaOther, joao } = await connectThree();
    const onOwnOther = collect(anaOther, SOCKET_EVENTS.sosTrigger);
    const onPartner = collect(joao, SOCKET_EVENTS.sosTrigger);

    const ack = await anaSos.emitWithAck(SOCKET_EVENTS.sosTrigger, position);
    await settle();

    expect(ack).toMatchObject({ data: { status: 'active' } });
    expect(onPartner).toHaveLength(1);
    expect(onPartner[0]).toMatchObject({ status: 'active' });
    expect(onOwnOther).toEqual([]);
  });

  it('sos:location de A chega ao parceiro e não ao outro aparelho de A', async () => {
    const { anaSos, anaOther, joao } = await connectThree();
    await anaSos.emitWithAck(SOCKET_EVENTS.sosTrigger, position);
    const onOwnOther = collect(anaOther, SOCKET_EVENTS.sosLocation);
    const onPartner = collect(joao, SOCKET_EVENTS.sosLocation);

    await anaSos.emitWithAck(SOCKET_EVENTS.sosLocation, { ...position, latitude: -23.6 });
    await settle();

    expect(onPartner).toHaveLength(1);
    expect(onPartner[0]).toMatchObject({ latitude: -23.6, status: 'active' });
    expect(onOwnOther).toEqual([]);
  });

  it('sos:resolve de A chega ao parceiro e não ao outro aparelho de A', async () => {
    const { anaSos, anaOther, joao } = await connectThree();
    await anaSos.emitWithAck(SOCKET_EVENTS.sosTrigger, position);
    const onOwnOther = collect(anaOther, SOCKET_EVENTS.sosResolve);
    const onPartner = collect(joao, SOCKET_EVENTS.sosResolve);

    await anaSos.emitWithAck(SOCKET_EVENTS.sosResolve, {});
    await settle();

    expect(onPartner).toHaveLength(1);
    expect(onPartner[0]).toMatchObject({ status: 'resolved' });
    expect(onOwnOther).toEqual([]);
  });

  it('"Estou bem" repetido responde resolved: true nas duas vezes e o parceiro recebe só um', async () => {
    const { anaSos, joao } = await connectThree();
    await anaSos.emitWithAck(SOCKET_EVENTS.sosTrigger, position);
    const onPartner = collect(joao, SOCKET_EVENTS.sosResolve);

    const first = await anaSos.emitWithAck(SOCKET_EVENTS.sosResolve, {});
    const second = await anaSos.emitWithAck(SOCKET_EVENTS.sosResolve, {});
    await settle();

    expect(first).toEqual({ data: { resolved: true } });
    expect(second).toEqual({ data: { resolved: true } });
    expect(onPartner).toHaveLength(1);
  });

  it('"Estou bem" sem alerta ativo responde resolved: true e não avisa o parceiro', async () => {
    const { anaSos, joao } = await connectThree();
    const onPartner = collect(joao, SOCKET_EVENTS.sosResolve);

    const ack = await anaSos.emitWithAck(SOCKET_EVENTS.sosResolve, {});
    await settle();

    expect(ack).toEqual({ data: { resolved: true } });
    expect(onPartner).toEqual([]);
  });

  it('ao conectar sem alerta do parceiro, recebe sos:state com lista vazia', async () => {
    const joao = connect(url, couple.joao.token);
    sockets.push(joao);
    const states = collect(joao, SOCKET_EVENTS.sosState);

    await waitConnected(joao);
    await settle();

    expect(states).toEqual([{ alerts: [] }]);
  });

  it('ao conectar com alerta ativo do parceiro, sos:state traz o alerta', async () => {
    const anaSos = connect(url, couple.ana.token);
    sockets.push(anaSos);
    await waitConnected(anaSos);
    await anaSos.emitWithAck(SOCKET_EVENTS.sosTrigger, position);

    const joao = connect(url, couple.joao.token);
    sockets.push(joao);
    const states = collect(joao, SOCKET_EVENTS.sosState);
    await waitConnected(joao);
    await settle();

    expect(states).toHaveLength(1);
    expect(states[0]).toMatchObject({
      alerts: [{ status: 'active', latitude: position.latitude }],
    });
  });

  it('ao conectar, o próprio alerta não aparece em sos:state', async () => {
    const anaSos = connect(url, couple.ana.token);
    sockets.push(anaSos);
    await waitConnected(anaSos);
    await anaSos.emitWithAck(SOCKET_EVENTS.sosTrigger, position);

    const anaOther = connect(url, couple.ana.token);
    sockets.push(anaOther);
    const states = collect(anaOther, SOCKET_EVENTS.sosState);
    await waitConnected(anaOther);
    await settle();

    expect(states).toEqual([{ alerts: [] }]);
  });
});
