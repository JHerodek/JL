import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';

import { buildApp } from './app.js';
import { openDatabase } from './db/open.js';
import { runMigrations } from './db/migrate.js';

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
