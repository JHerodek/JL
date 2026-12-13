import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';

describe('PUT /api/v1/devices/push-token', () => {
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

  function put(token: string | undefined, body: unknown) {
    return app.inject({
      method: 'PUT',
      url: '/api/v1/devices/push-token',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      payload: body as Record<string, unknown>,
    });
  }

  it('exige token (401)', async () => {
    const response = await put(undefined, { token: 'token-ficticio-do-aparelho' });

    expect(response.statusCode).toBe(401);
  });

  it('recusa corpo inválido (400)', async () => {
    const response = await put(couple.ana.token, { token: 'curto' });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('guarda o token do aparelho e atualiza no segundo envio', async () => {
    expect((await put(couple.ana.token, { token: 'token-um-ficticio' })).statusCode).toBe(204);
    expect((await put(couple.ana.token, { token: 'token-dois-ficticio' })).statusCode).toBe(204);

    const rows = db.prepare('SELECT token FROM push_tokens').all();
    expect(rows).toEqual([{ token: 'token-dois-ficticio' }]);
  });

  it('um token que já era de outro aparelho passa a ser só deste', async () => {
    await put(couple.ana.token, { token: 'token-compartilhado-ficticio' });
    await put(couple.joao.token, { token: 'token-compartilhado-ficticio' });

    const rows = db.prepare('SELECT COUNT(*) AS n FROM push_tokens').get();
    expect(rows).toEqual({ n: 1 });
  });
});

describe('DELETE /api/v1/devices/push-token', () => {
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

  function remove(token: string | undefined) {
    return app.inject({
      method: 'DELETE',
      url: '/api/v1/devices/push-token',
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  it('exige token (401)', async () => {
    const response = await remove(undefined);

    expect(response.statusCode).toBe(401);
  });

  it('apaga o token do aparelho que chamou e responde 204', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/v1/devices/push-token',
      headers: { authorization: `Bearer ${couple.ana.token}` },
      payload: { token: 'token-ana-ficticio' },
    });
    await app.inject({
      method: 'PUT',
      url: '/api/v1/devices/push-token',
      headers: { authorization: `Bearer ${couple.joao.token}` },
      payload: { token: 'token-joao-ficticio' },
    });

    const response = await remove(couple.ana.token);

    expect(response.statusCode).toBe(204);
    const rows = db.prepare('SELECT token FROM push_tokens').all();
    expect(rows).toEqual([{ token: 'token-joao-ficticio' }]);
  });

  it('chamada repetida também responde 204, mesmo sem token guardado', async () => {
    expect((await remove(couple.ana.token)).statusCode).toBe(204);
    expect((await remove(couple.ana.token)).statusCode).toBe(204);
  });
});
