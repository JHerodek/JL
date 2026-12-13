import { randomUUID } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';
import type { CryptoEnvelope } from '@lj/shared';

import { buildApp } from '../app.js';
import { authenticateToken } from '../auth/auth.js';
import { AppError } from '../auth/errors.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';
import { listVaultMessages, sendVaultMessage } from './vault.js';

/** Envelope fictício (o servidor não decifra; só valida o formato). */
function envelope(seed: string): CryptoEnvelope {
  return {
    v: 1,
    alg: 'xchacha20poly1305-ietf',
    nonce: `nonce-${seed}-0123456789`,
    ciphertext: `cifrado-${seed}-AAAA`,
  };
}

const now = () => TEST_NOW;

describe('área +18 no servidor', () => {
  let db: Database.Database;
  let couple: TestCouple;
  let ids: { userId: string; coupleId: string };
  let partnerIds: { userId: string; coupleId: string };

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    const ana = authenticateToken(db, couple.ana.token);
    const joao = authenticateToken(db, couple.joao.token);
    if (!ana || !joao) {
      throw new Error('tokens de teste inválidos');
    }
    ids = ana;
    partnerIds = joao;
  });

  afterEach(() => {
    db.close();
  });

  it('grava o envelope e devolve a mensagem', () => {
    const id = randomUUID();

    const result = sendVaultMessage(
      db,
      { id, envelope: envelope('a'), coupleId: ids.coupleId, senderId: ids.userId },
      { now },
    );

    expect(result.created).toBe(true);
    expect(result.message).toEqual({
      id,
      senderId: ids.userId,
      envelope: envelope('a'),
      createdAt: TEST_NOW.toISOString(),
    });
  });

  it('guarda só o envelope cifrado, sem texto em claro no banco', () => {
    sendVaultMessage(
      db,
      { id: randomUUID(), envelope: envelope('b'), coupleId: ids.coupleId, senderId: ids.userId },
      { now },
    );

    const row = db.prepare('SELECT envelope FROM vault_messages').get() as { envelope: string };
    expect(JSON.parse(row.envelope)).toEqual(envelope('b'));
    const columns = (
      db.prepare('PRAGMA table_info(vault_messages)').all() as Array<{ name: string }>
    ).map((column) => column.name);
    expect(columns).not.toContain('text');
  });

  it('reenvio com o mesmo id e conteúdo não duplica', () => {
    const id = randomUUID();
    const input = { id, envelope: envelope('c'), coupleId: ids.coupleId, senderId: ids.userId };

    const first = sendVaultMessage(db, input, { now });
    const second = sendVaultMessage(db, input, { now });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(db.prepare('SELECT COUNT(*) AS total FROM vault_messages').get()).toEqual({ total: 1 });
  });

  it('recusa id reaproveitado com outro conteúdo, remetente ou casal', () => {
    const id = randomUUID();
    sendVaultMessage(
      db,
      { id, envelope: envelope('d'), coupleId: ids.coupleId, senderId: ids.userId },
      { now },
    );

    const attempts = [
      { envelope: envelope('outro'), coupleId: ids.coupleId, senderId: ids.userId },
      { envelope: envelope('d'), coupleId: ids.coupleId, senderId: partnerIds.userId },
      { envelope: envelope('d'), coupleId: 'outro-casal', senderId: ids.userId },
    ];
    for (const attempt of attempts) {
      expect(() => sendVaultMessage(db, { id, ...attempt }, { now })).toThrow(AppError);
    }
  });

  it('lista só o próprio casal, em ordem, e aceita cursor', () => {
    const first = randomUUID();
    const second = randomUUID();
    sendVaultMessage(
      db,
      { id: first, envelope: envelope('e'), coupleId: ids.coupleId, senderId: ids.userId },
      { now },
    );
    sendVaultMessage(
      db,
      { id: second, envelope: envelope('f'), coupleId: ids.coupleId, senderId: partnerIds.userId },
      { now },
    );

    expect(listVaultMessages(db, { coupleId: ids.coupleId, limit: 50 }).map((m) => m.id)).toEqual([
      first,
      second,
    ]);
    expect(
      listVaultMessages(db, { coupleId: ids.coupleId, after: first, limit: 50 }).map((m) => m.id),
    ).toEqual([second]);
    expect(() =>
      listVaultMessages(db, { coupleId: 'outro-casal', after: first, limit: 50 }),
    ).toThrow(AppError);
  });
});

describe('área +18: paginação para trás com "before"', () => {
  it('devolve as anteriores ao cursor, em ordem, sem repetir', () => {
    const db = openDatabase(':memory:');
    runMigrations(db);
    const couple = createTestCouple(db);
    const ana = authenticateToken(db, couple.ana.token);
    if (!ana) {
      throw new Error('token de teste inválido');
    }
    const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    ids.forEach((id, index) => {
      sendVaultMessage(
        db,
        { id, envelope: envelope(`p${index}`), coupleId: ana.coupleId, senderId: ana.userId },
        { now },
      );
    });

    const lastTwo = listVaultMessages(db, { coupleId: ana.coupleId, limit: 2 });
    expect(lastTwo.map((m) => m.id)).toEqual([ids[2], ids[3]]);

    const before = listVaultMessages(db, {
      coupleId: ana.coupleId,
      before: lastTwo[0]?.id,
      limit: 2,
    });
    expect(before.map((m) => m.id)).toEqual([ids[0], ids[1]]);
  });

  it('recusa cursor "before" de outro casal', () => {
    const db = openDatabase(':memory:');
    runMigrations(db);
    const couple = createTestCouple(db);
    const ana = authenticateToken(db, couple.ana.token);
    if (!ana) {
      throw new Error('token de teste inválido');
    }
    const id = randomUUID();
    sendVaultMessage(
      db,
      { id, envelope: envelope('x'), coupleId: ana.coupleId, senderId: ana.userId },
      { now },
    );
    expect(() => listVaultMessages(db, { coupleId: 'outro-casal', before: id, limit: 50 })).toThrow(
      AppError,
    );
  });
});

describe('GET /api/v1/vault/messages', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let couple: TestCouple;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    app = await buildApp({ db, logger: false, now: () => TEST_NOW });
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  it('exige autenticação', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/vault/messages' });
    expect(response.statusCode).toBe(401);
  });

  it('devolve as mensagens do casal autenticado', async () => {
    const ana = authenticateToken(db, couple.ana.token);
    if (!ana) {
      throw new Error('token inválido');
    }
    const id = randomUUID();
    sendVaultMessage(
      db,
      { id, envelope: envelope('g'), coupleId: ana.coupleId, senderId: ana.userId },
      { now },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/vault/messages',
      headers: { authorization: `Bearer ${couple.joao.token}` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      messages: [
        { id, senderId: ana.userId, envelope: envelope('g'), createdAt: TEST_NOW.toISOString() },
      ],
    });
  });
});
