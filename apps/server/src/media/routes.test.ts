import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { MEDIA_SIZE_LIMITS_BYTES, uploadMediaResponseSchema } from '@lj/shared';

import { buildApp } from '../app.js';
import { hashSecret } from '../auth/crypto.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';
import { parseRange } from './media.js';

const BOUNDARY = 'lj-test-boundary';

/** Corpo multipart com um único arquivo, como o app envia. */
function multipartFile(mimeType: string, data: Buffer): { payload: Buffer; contentType: string } {
  const head = `--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="teste.bin"\r\nContent-Type: ${mimeType}\r\n\r\n`;
  const tail = `\r\n--${BOUNDARY}--\r\n`;
  return {
    payload: Buffer.concat([Buffer.from(head), data, Buffer.from(tail)]),
    contentType: `multipart/form-data; boundary=${BOUNDARY}`,
  };
}

describe('mídia: POST e GET /api/v1/media', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let couple: TestCouple;
  let mediaDir: string;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    mediaDir = mkdtempSync(join(tmpdir(), 'lj-media-'));
    app = await buildApp({ db, logger: false, now: () => TEST_NOW, mediaDir });
  });

  afterEach(async () => {
    await app.close();
    db.close();
    rmSync(mediaDir, { recursive: true, force: true });
  });

  function upload(token: string | undefined, mimeType: string, data: Buffer) {
    const { payload, contentType } = multipartFile(mimeType, data);
    return app.inject({
      method: 'POST',
      url: '/api/v1/media',
      headers: {
        'content-type': contentType,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      payload,
    });
  }

  async function uploadImage(data: Buffer) {
    const response = await upload(couple.ana.token, 'image/jpeg', data);
    expect(response.statusCode).toBe(201);
    return uploadMediaResponseSchema.parse(response.json()).media;
  }

  it('aceita upload válido, grava o arquivo com nome gerado e registra os metadados', async () => {
    const data = randomBytes(2048);

    const response = await upload(couple.ana.token, 'image/jpeg', data);

    expect(response.statusCode).toBe(201);
    const { media } = uploadMediaResponseSchema.parse(response.json());
    expect(media).toMatchObject({ kind: 'image', mimeType: 'image/jpeg', sizeBytes: 2048 });
    expect(readdirSync(mediaDir)).toEqual([media.id]);
    expect(db.prepare('SELECT size_bytes AS s FROM media WHERE id = ?').get(media.id)).toEqual({
      s: 2048,
    });
  });

  it('recusa tipo de arquivo não aceito (415) e não grava nada', async () => {
    const response = await upload(couple.ana.token, 'text/plain', Buffer.from('oi'));

    expect(response.statusCode).toBe(415);
    expect(response.json().error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(readdirSync(mediaDir)).toEqual([]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM media').get()).toEqual({ n: 0 });
  });

  it('recusa arquivo maior que o limite do tipo (413) e apaga o que foi gravado', async () => {
    const tooBig = Buffer.alloc(MEDIA_SIZE_LIMITS_BYTES.image + 1, 1);

    const response = await upload(couple.ana.token, 'image/jpeg', tooBig);

    expect(response.statusCode).toBe(413);
    expect(response.json().error.code).toBe('MEDIA_TOO_LARGE');
    expect(readdirSync(mediaDir)).toEqual([]);
  });

  it('exige token para enviar (401)', async () => {
    const response = await upload(undefined, 'image/jpeg', Buffer.from('x'));

    expect(response.statusCode).toBe(401);
  });

  it('baixa a mídia com o mesmo conteúdo para quem tem token', async () => {
    const data = randomBytes(4096);
    const media = await uploadImage(data);

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${media.id}`,
      headers: { authorization: `Bearer ${couple.joao.token}` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.rawPayload.equals(data)).toBe(true);
    expect(response.headers['content-type']).toBe('image/jpeg');
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('recusa download sem token (401)', async () => {
    const media = await uploadImage(Buffer.from('abc'));

    const response = await app.inject({ method: 'GET', url: `/api/v1/media/${media.id}` });

    expect(response.statusCode).toBe(401);
  });

  it('responde 206 com o trecho pedido em Range', async () => {
    const data = Buffer.from('0123456789');
    const media = await uploadImage(data);

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${media.id}`,
      headers: { authorization: `Bearer ${couple.ana.token}`, range: 'bytes=2-5' },
    });

    expect(response.statusCode).toBe(206);
    expect(response.body).toBe('2345');
    expect(response.headers['content-range']).toBe('bytes 2-5/10');
    expect(response.headers['content-length']).toBe('4');
    expect(response.headers['accept-ranges']).toBe('bytes');
  });

  it('responde 416 para Range fora do arquivo', async () => {
    const media = await uploadImage(Buffer.from('0123456789'));

    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${media.id}`,
      headers: { authorization: `Bearer ${couple.ana.token}`, range: 'bytes=50-60' },
    });

    expect(response.statusCode).toBe(416);
  });

  it('não entrega mídia de outro casal nem id inexistente (404)', async () => {
    const media = await uploadImage(Buffer.from('segredo'));
    // Outro casal, criado direto no banco só para o teste de isolamento.
    db.prepare('INSERT INTO couples (id, created_at) VALUES (?, ?)').run(
      'outro-casal',
      TEST_NOW.toISOString(),
    );
    db.prepare('INSERT INTO users (id, couple_id, name, created_at) VALUES (?, ?, ?, ?)').run(
      'outro-usuario',
      'outro-casal',
      'Fictícia',
      TEST_NOW.toISOString(),
    );
    const otherToken = 'token-de-outro-casal';
    db.prepare('INSERT INTO devices (id, user_id, created_at) VALUES (?, ?, ?)').run(
      'outro-aparelho',
      'outro-usuario',
      TEST_NOW.toISOString(),
    );
    db.prepare(
      'INSERT INTO tokens (id, device_id, token_hash, created_at) VALUES (?, ?, ?, ?)',
    ).run('outro-token', 'outro-aparelho', hashSecret(otherToken), TEST_NOW.toISOString());

    const otherCouple = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${media.id}`,
      headers: { authorization: `Bearer ${otherToken}` },
    });
    const missing = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${randomUUID()}`,
      headers: { authorization: `Bearer ${couple.ana.token}` },
    });

    expect(otherCouple.statusCode).toBe(404);
    expect(missing.statusCode).toBe(404);
    expect(existsSync(join(mediaDir, media.id))).toBe(true);
  });
});

describe('parseRange', () => {
  it('lê intervalos simples, abertos e sufixos', () => {
    expect(parseRange('bytes=0-3', 10)).toEqual({ start: 0, end: 3 });
    expect(parseRange('bytes=4-', 10)).toEqual({ start: 4, end: 9 });
    expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 });
  });

  it('ignora cabeçalho ausente, de sintaxe desconhecida ou com vários intervalos', () => {
    expect(parseRange(undefined, 10)).toBeUndefined();
    expect(parseRange('items=0-1', 10)).toBeUndefined();
    expect(parseRange('bytes=0-1,4-5', 10)).toBeUndefined();
  });

  it('recusa intervalo que cai fora do arquivo', () => {
    expect(() => parseRange('bytes=10-12', 10)).toThrow();
    expect(() => parseRange('bytes=0-1', 0)).toThrow();
  });
});
