import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import {
  joinPairingResponseSchema,
  meResponseSchema,
  startPairingResponseSchema,
} from '@lj/shared';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';

const START = new Date('2026-12-12T12:00:00.000Z');

describe('rotas de pareamento e autenticação', () => {
  let db: Database.Database;
  let app: FastifyInstance;

  async function setup(pairingRateLimitPerMinute = 10): Promise<void> {
    db = openDatabase(':memory:');
    runMigrations(db);
    app = await buildApp({
      db,
      logger: false,
      now: () => START,
      pairingRateLimitPerMinute,
    });
  }

  beforeEach(async () => {
    await setup();
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  async function startCouple(name = 'Ana') {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/pairing/start',
      payload: { name },
    });
    return response;
  }

  it('POST /pairing/start cria o casal e responde 201 no formato do contrato', async () => {
    const response = await startCouple();

    expect(response.statusCode).toBe(201);
    expect(startPairingResponseSchema.safeParse(response.json()).success).toBe(true);
  });

  it('POST /pairing/start recusa um segundo casal com 409', async () => {
    await startCouple();

    const response = await startCouple('Outra');

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('COUPLE_ALREADY_EXISTS');
  });

  it('POST /pairing/start rejeita nome vazio com 400', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/pairing/start',
      payload: { name: '   ' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /pairing/join com o código devolve token de 201', async () => {
    const started = (await startCouple()).json<{ pairingCode: string }>();

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/pairing/join',
      payload: { code: started.pairingCode, name: 'João' },
    });

    expect(response.statusCode).toBe(201);
    expect(joinPairingResponseSchema.safeParse(response.json()).success).toBe(true);
  });

  it('GET /me sem token responde 401', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/me' });

    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe('UNAUTHORIZED');
  });

  it('GET /me com token inválido responde 401', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: 'Bearer token-que-nao-existe' },
    });

    expect(response.statusCode).toBe(401);
  });

  it('GET /me com token válido responde 200 com a pessoa autenticada', async () => {
    const started = (await startCouple('Ana')).json<{ token: string }>();

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${started.token}` },
    });

    expect(response.statusCode).toBe(200);
    const body = meResponseSchema.parse(response.json());
    expect(body.name).toBe('Ana');
  });

  it('o aparelho que entrou recebe um token que também autentica', async () => {
    const started = (await startCouple('Ana')).json<{ token: string; pairingCode: string }>();
    const joined = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/pairing/join',
        payload: { code: started.pairingCode, name: 'João' },
      })
    ).json<{ token: string }>();

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${joined.token}` },
    });

    expect(me.json().name).toBe('João');
    expect(me.json().coupleId).toBe(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/me',
          headers: { authorization: `Bearer ${started.token}` },
        })
      ).json().coupleId,
    );
  });

  it('limita tentativas de pareamento por IP com 429', async () => {
    await app.close();
    db.close();
    await setup(2);

    const attempt = () =>
      app.inject({
        method: 'POST',
        url: '/api/v1/pairing/join',
        payload: { code: '000000', name: 'Teste' },
      });

    expect((await attempt()).statusCode).toBe(400);
    expect((await attempt()).statusCode).toBe(400);
    const limited = await attempt();
    expect(limited.statusCode).toBe(429);
    expect(limited.json().error.code).toBe('RATE_LIMITED');
  });
});
