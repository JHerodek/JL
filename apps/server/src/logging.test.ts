import { PassThrough } from 'node:stream';

import { afterEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';

import { buildApp } from './app.js';
import { openDatabase } from './db/open.js';
import { runMigrations } from './db/migrate.js';
import { serializeError, serializeRequest } from './logging.js';
import { createTestCouple, TEST_NOW } from './testing/fixtures.js';

const MEDIA_ID = '11111111-2222-4333-8444-555555555555';
const CURSOR = '66666666-7777-4888-8999-aaaaaaaaaaaa';

describe('logs do servidor sem conteúdo nem caminho de mídia', () => {
  let app: FastifyInstance | undefined;
  let db: Database.Database | undefined;

  afterEach(async () => {
    await app?.close();
    db?.close();
    app = undefined;
    db = undefined;
  });

  it('o serializador de requisição usa o padrão da rota e nunca a URL crua', () => {
    expect(
      serializeRequest({
        method: 'GET',
        routeOptions: { url: '/api/v1/vault/media/:id' },
      }),
    ).toEqual({ method: 'GET', route: '/api/v1/vault/media/:id' });
    expect(serializeRequest({ method: 'GET' })).toEqual({
      method: 'GET',
      route: '(rota não encontrada)',
    });
  });

  it('o erro vira só tipo e código: mensagem e pilha ficam de fora', () => {
    const error = Object.assign(new Error('SELECT * FROM messages WHERE body = "segredo"'), {
      code: 'SQLITE_ERROR',
    });
    const reduced = serializeError(error);
    expect(reduced).toEqual({ type: 'Error', code: 'SQLITE_ERROR' });
    expect(JSON.stringify(reduced)).not.toContain('segredo');
  });

  it('acesso a mídia e a mensagens não grava id de mídia nem cursor no log', async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    createTestCouple(db);
    const stream = new PassThrough();
    let output = '';
    stream.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    app = await buildApp({ db, logStream: stream, now: () => TEST_NOW, mediaDir: '/tmp/x' });

    await app.inject({ method: 'GET', url: `/api/v1/media/${MEDIA_ID}?token=abc` });
    await app.inject({ method: 'GET', url: `/api/v1/vault/media/${MEDIA_ID}` });
    await app.inject({ method: 'GET', url: `/api/v1/messages?after=${CURSOR}` });
    await new Promise((resolve) => setImmediate(resolve));

    expect(output).toContain('/api/v1/vault/media/:id');
    expect(output).not.toContain(MEDIA_ID);
    expect(output).not.toContain(CURSOR);
    expect(output).not.toContain('token=abc');
  });

  it('erro 500 não grava o texto do erro no log', async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    const stream = new PassThrough();
    let output = '';
    stream.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    app = await buildApp({ db, logStream: stream, now: () => TEST_NOW, mediaDir: '/tmp/x' });
    app.get('/explodir', async () => {
      throw Object.assign(new Error('texto íntimo do casal'), { code: 'BOOM' });
    });

    const response = await app.inject({ method: 'GET', url: '/explodir' });
    await new Promise((resolve) => setImmediate(resolve));

    expect(response.statusCode).toBe(500);
    expect(output).toContain('erro não tratado');
    expect(output).not.toContain('texto íntimo do casal');
  });
});
