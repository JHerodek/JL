import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import type { DatesResponse } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';

describe('datas do casal (rotas)', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let couple: TestCouple;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    app = await buildApp({ db, logger: false, now: () => TEST_NOW, mediaDir: '/tmp/x' });
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  it('sem data cadastrada, GET devolve início nulo e lista vazia', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/dates',
      headers: auth(couple.ana.token),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json<DatesResponse>()).toEqual({ startedOn: null, specialDates: [] });
  });

  it('o dia de início é compartilhado: quem grava e quem lê veem a mesma data', async () => {
    const put = await app.inject({
      method: 'PUT',
      url: '/api/v1/dates/start',
      headers: auth(couple.ana.token),
      payload: { startedOn: '2024-12-13' },
    });
    const read = await app.inject({
      method: 'GET',
      url: '/api/v1/dates',
      headers: auth(couple.joao.token),
    });

    expect(put.statusCode).toBe(204);
    expect(read.json<DatesResponse>().startedOn).toBe('2024-12-13');
  });

  it('data de início inválida é recusada com VALIDATION_ERROR', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/v1/dates/start',
      headers: auth(couple.ana.token),
      payload: { startedOn: '2024-02-30' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('data especial: criar, listar e apagar; o outro celular vê a mesma lista', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/dates/special',
      headers: auth(couple.ana.token),
      payload: { label: 'Primeiro encontro', date: '2019-05-10' },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json<{ id: string }>().id;

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/dates',
      headers: auth(couple.joao.token),
    });
    expect(list.json<DatesResponse>().specialDates).toEqual([
      { id, label: 'Primeiro encontro', date: '2019-05-10' },
    ]);

    const removed = await app.inject({
      method: 'DELETE',
      url: `/api/v1/dates/special/${id}`,
      headers: auth(couple.joao.token),
    });
    expect(removed.statusCode).toBe(204);
  });

  it('data especial com rótulo vazio ou data inexistente é recusada', async () => {
    const emptyLabel = await app.inject({
      method: 'POST',
      url: '/api/v1/dates/special',
      headers: auth(couple.ana.token),
      payload: { label: '   ', date: '2019-05-10' },
    });
    const impossible = await app.inject({
      method: 'POST',
      url: '/api/v1/dates/special',
      headers: auth(couple.ana.token),
      payload: { label: 'Algo', date: '2019-02-30' },
    });

    expect(emptyLabel.statusCode).toBe(400);
    expect(impossible.statusCode).toBe(400);
  });

  it('apagar data inexistente dá 404', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/api/v1/dates/special/nao-existe',
      headers: auth(couple.ana.token),
    });

    expect(res.statusCode).toBe(404);
  });

  it('rotas de datas exigem autenticação', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/dates' });

    expect(res.statusCode).toBe(401);
  });
});
