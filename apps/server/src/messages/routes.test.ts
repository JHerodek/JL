import { randomUUID } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { listMessagesResponseSchema } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';
import { sendMessage } from './messages.js';

describe('GET /api/v1/messages', () => {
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

  it('exige token (401 sem ele)', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/messages' });

    expect(response.statusCode).toBe(401);
  });

  it('devolve as mensagens do casal para quem está autenticado', async () => {
    const owner = db
      .prepare<[], { coupleId: string; userId: string }>(
        "SELECT couple_id AS coupleId, id AS userId FROM users WHERE name = 'Ana'",
      )
      .get();
    if (!owner) {
      throw new Error('casal de teste não encontrado');
    }
    sendMessage(
      db,
      { id: randomUUID(), text: 'Oi', coupleId: owner.coupleId, senderId: owner.userId },
      { now: () => TEST_NOW },
    );

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/messages?limit=10',
      headers: { authorization: `Bearer ${couple.joao.token}` },
    });

    expect(response.statusCode).toBe(200);
    const body = listMessagesResponseSchema.parse(response.json());
    expect(body.messages.map((m) => m.text)).toEqual(['Oi']);
  });

  it('recusa cursor "after" de outro casal com 400', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/messages?after=${randomUUID()}`,
      headers: { authorization: `Bearer ${couple.ana.token}` },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('INVALID_CURSOR');
  });

  it('recusa "after" e "before" juntos com 400', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/messages?after=${randomUUID()}&before=${randomUUID()}`,
      headers: { authorization: `Bearer ${couple.ana.token}` },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('rejeita limite fora da faixa com 400', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/messages?limit=500',
      headers: { authorization: `Bearer ${couple.ana.token}` },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });
});
