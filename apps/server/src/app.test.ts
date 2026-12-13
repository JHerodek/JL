import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';

import { buildApp } from './app.js';
import { openDatabase } from './db/open.js';
import { runMigrations } from './db/migrate.js';

describe('limite de pareamento por IP real (atrás do Caddy)', () => {
  // O Caddy conecta a partir da rede interna do Compose (172.16.0.0/12); o cliente real
  // chega no X-Forwarded-For, com o IP que o Caddy acrescentou no fim da lista.
  const CADDY_ADDRESS = '172.18.0.5';

  let db: Database.Database | undefined;
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
    if (db?.open) {
      db.close();
    }
    app = undefined;
    db = undefined;
  });

  async function startApp() {
    db = openDatabase(':memory:');
    runMigrations(db);
    const server = await buildApp({ db, logger: false, pairingRateLimitPerMinute: 2 });
    app = server;
    // Corpo inválido: a resposta é 400, mas a requisição conta para o limite.
    return (forwardedFor: string) =>
      server.inject({
        method: 'POST',
        url: '/api/v1/pairing/start',
        headers: { 'x-forwarded-for': forwardedFor },
        remoteAddress: CADDY_ADDRESS,
        payload: {},
      });
  }

  it('clientes diferentes atrás do Caddy têm limites separados', async () => {
    const post = await startApp();

    expect((await post('203.0.113.1')).statusCode).toBe(400);
    expect((await post('203.0.113.1')).statusCode).toBe(400);
    expect((await post('203.0.113.1')).statusCode).toBe(429);

    expect((await post('203.0.113.2')).statusCode).toBe(400);
  });

  it('X-Forwarded-For forjado pelo cliente não muda o IP contado', async () => {
    const post = await startApp();

    // O que o cliente escreve fica à esquerda; o Caddy acrescenta o IP real à direita.
    expect((await post('198.51.100.1, 203.0.113.9')).statusCode).toBe(400);
    expect((await post('198.51.100.2, 203.0.113.9')).statusCode).toBe(400);
    expect((await post('198.51.100.3, 203.0.113.9')).statusCode).toBe(429);
  });
});

describe('GET /health', () => {
  let app: FastifyInstance | undefined;
  let db: Database.Database | undefined;

  afterEach(async () => {
    await app?.close();
    if (db?.open) {
      db.close();
    }
    app = undefined;
    db = undefined;
  });

  it('responde 200 quando o banco está acessível', async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    app = await buildApp({ db, logger: false });

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('responde 503 quando o banco não responde', async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    app = await buildApp({ db, logger: false });
    db.close();

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'error' });
  });
});
