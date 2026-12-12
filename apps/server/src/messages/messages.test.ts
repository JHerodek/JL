import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';

import { AppError } from '../auth/errors.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW } from '../testing/fixtures.js';
import { listMessages, markMessageRead, sendMessage } from './messages.js';

const clock = { now: () => TEST_NOW };

function userIds(db: Database.Database): { anaId: string; joaoId: string; coupleId: string } {
  const row = db
    .prepare<[], { anaId: string; joaoId: string; coupleId: string }>(
      `SELECT a.id AS anaId, j.id AS joaoId, a.couple_id AS coupleId
       FROM users a JOIN users j ON j.couple_id = a.couple_id AND j.name = 'João'
       WHERE a.name = 'Ana'`,
    )
    .get();
  if (!row) {
    throw new Error('casal de teste não encontrado');
  }
  return row;
}

function errorOf(fn: () => unknown): AppError {
  try {
    fn();
  } catch (error) {
    if (error instanceof AppError) {
      return error;
    }
    throw error;
  }
  throw new Error('esperava um AppError');
}

describe('mensagens', () => {
  let db: Database.Database;
  let ids: { anaId: string; joaoId: string; coupleId: string };

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db);
    createTestCouple(db);
    ids = userIds(db);
  });

  afterEach(() => {
    db.close();
  });

  it('grava a mensagem com o id do aparelho e a devolve', () => {
    const id = randomUUID();

    const result = sendMessage(
      db,
      { id, text: 'Oi, amor', coupleId: ids.coupleId, senderId: ids.anaId },
      clock,
    );

    expect(result.created).toBe(true);
    expect(result.message).toMatchObject({
      id,
      senderId: ids.anaId,
      text: 'Oi, amor',
      readAt: null,
    });
  });

  it('reenvio com o mesmo id não duplica a mensagem', () => {
    const id = randomUUID();
    const input = { id, text: 'Oi', coupleId: ids.coupleId, senderId: ids.anaId };

    const first = sendMessage(db, input, clock);
    const second = sendMessage(db, input, clock);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.message.id).toBe(first.message.id);
    expect(db.prepare('SELECT COUNT(*) AS total FROM messages').get()).toEqual({ total: 1 });
  });

  it('recusa reutilizar um id de outra pessoa com 409', () => {
    const id = randomUUID();
    sendMessage(db, { id, text: 'Oi', coupleId: ids.coupleId, senderId: ids.anaId }, clock);

    const error = errorOf(() =>
      sendMessage(db, { id, text: 'Eu', coupleId: ids.coupleId, senderId: ids.joaoId }, clock),
    );
    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('MESSAGE_ID_CONFLICT');
  });

  it('marca como lida só pela pessoa que não enviou, uma vez', () => {
    const id = randomUUID();
    sendMessage(db, { id, text: 'Oi', coupleId: ids.coupleId, senderId: ids.anaId }, clock);

    const own = markMessageRead(
      db,
      { messageId: id, readerId: ids.anaId, coupleId: ids.coupleId },
      clock,
    );
    expect(own.changed).toBe(false);
    expect(own.message.readAt).toBeNull();

    const first = markMessageRead(
      db,
      { messageId: id, readerId: ids.joaoId, coupleId: ids.coupleId },
      clock,
    );
    expect(first.changed).toBe(true);
    expect(first.message.readAt).toBe(TEST_NOW.toISOString());

    const again = markMessageRead(
      db,
      { messageId: id, readerId: ids.joaoId, coupleId: ids.coupleId },
      {
        now: () => new Date('2026-12-12T13:00:00.000Z'),
      },
    );
    expect(again.changed).toBe(false);
    expect(again.message.readAt).toBe(TEST_NOW.toISOString());
  });

  it('não deixa marcar como lida mensagem de outro casal', () => {
    const id = randomUUID();
    sendMessage(db, { id, text: 'Oi', coupleId: ids.coupleId, senderId: ids.anaId }, clock);
    db.prepare("INSERT INTO couples (id, created_at) VALUES ('outro', ?)").run(
      TEST_NOW.toISOString(),
    );

    const error = errorOf(() =>
      markMessageRead(db, { messageId: id, readerId: 'x', coupleId: 'outro' }, clock),
    );
    expect(error.statusCode).toBe(404);
  });

  it('lista as últimas mensagens e pagina a partir do cursor "after"', () => {
    const ids3 = [randomUUID(), randomUUID(), randomUUID()];
    for (const [index, id] of ids3.entries()) {
      sendMessage(
        db,
        { id, text: `msg ${index}`, coupleId: ids.coupleId, senderId: ids.anaId },
        clock,
      );
    }

    const latest = listMessages(db, { coupleId: ids.coupleId, limit: 2 });
    expect(latest.map((m) => m.text)).toEqual(['msg 1', 'msg 2']);

    const after = listMessages(db, { coupleId: ids.coupleId, after: ids3[0], limit: 10 });
    expect(after.map((m) => m.id)).toEqual([ids3[1], ids3[2]]);
  });

  it('recusa cursor "after" que não existe neste casal', () => {
    const error = errorOf(() =>
      listMessages(db, { coupleId: ids.coupleId, after: randomUUID(), limit: 10 }),
    );
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('INVALID_CURSOR');
  });
});
