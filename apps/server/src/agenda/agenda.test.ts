import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import type { Appointment, AgendaResponse } from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';

describe('agenda do casal (rotas)', () => {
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
  const body = (title: string, startsAt: string, remindBeforeMin = 30) => ({
    title,
    startsAt,
    remindBeforeMin,
  });

  it('cria, lista em ordem de horário e mostra para os dois', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/v1/agenda',
      headers: auth(couple.ana.token),
      payload: body('Jantar', '2026-12-20T22:00:00.000Z'),
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/agenda',
      headers: auth(couple.joao.token),
      payload: body('Cinema', '2026-12-15T23:00:00.000Z', 60),
    });

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/agenda',
      headers: auth(couple.ana.token),
    });

    expect(list.json<AgendaResponse>().appointments.map((item) => item.title)).toEqual([
      'Cinema',
      'Jantar',
    ]);
    expect(list.json<AgendaResponse>().appointments[0]).toMatchObject({
      remindBeforeMin: 60,
      createdBy: expect.any(String),
    });
  });

  it('edita um compromisso (troca horário e lembrete)', async () => {
    const created = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/agenda',
        headers: auth(couple.ana.token),
        payload: body('Médico', '2026-12-18T13:00:00.000Z'),
      })
    ).json<Appointment>();

    const updated = await app.inject({
      method: 'PUT',
      url: `/api/v1/agenda/${created.id}`,
      headers: auth(couple.ana.token),
      payload: body('Médico', '2026-12-18T14:00:00.000Z', 120),
    });

    expect(updated.statusCode).toBe(200);
    expect(updated.json<Appointment>()).toMatchObject({
      startsAt: '2026-12-18T14:00:00.000Z',
      remindBeforeMin: 120,
    });
  });

  it('apaga um compromisso; apagar de novo ou um id inexistente dá 404', async () => {
    const created = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/agenda',
        headers: auth(couple.ana.token),
        payload: body('Viagem', '2026-12-30T12:00:00.000Z', 1440),
      })
    ).json<Appointment>();

    const removed = await app.inject({
      method: 'DELETE',
      url: `/api/v1/agenda/${created.id}`,
      headers: auth(couple.joao.token),
    });
    const again = await app.inject({
      method: 'DELETE',
      url: `/api/v1/agenda/${created.id}`,
      headers: auth(couple.joao.token),
    });

    expect(removed.statusCode).toBe(204);
    expect(again.statusCode).toBe(404);
  });

  it('editar um id inexistente dá 404', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/v1/agenda/nao-existe',
      headers: auth(couple.ana.token),
      payload: body('X', '2026-12-30T12:00:00.000Z'),
    });
    expect(res.statusCode).toBe(404);
  });

  it('recusa horário fora do formato, lembrete fora de faixa e título vazio', async () => {
    const badDate = await app.inject({
      method: 'POST',
      url: '/api/v1/agenda',
      headers: auth(couple.ana.token),
      payload: body('X', '2026-12-30 12:00'),
    });
    const badRemind = await app.inject({
      method: 'POST',
      url: '/api/v1/agenda',
      headers: auth(couple.ana.token),
      payload: body('X', '2026-12-30T12:00:00.000Z', 999999),
    });
    const emptyTitle = await app.inject({
      method: 'POST',
      url: '/api/v1/agenda',
      headers: auth(couple.ana.token),
      payload: body('  ', '2026-12-30T12:00:00.000Z'),
    });

    expect(badDate.statusCode).toBe(400);
    expect(badRemind.statusCode).toBe(400);
    expect(emptyTitle.statusCode).toBe(400);
  });

  it('rotas da agenda exigem autenticação', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/agenda' });
    expect(res.statusCode).toBe(401);
  });
});
