import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';

import { buildApp } from '../app.js';
import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple, TEST_NOW, type TestCouple } from '../testing/fixtures.js';
import { VAULT_MEDIA_MAX_BYTES, vaultMediaMaxBytes } from './media.js';

describe('mídia cifrada da área +18', () => {
  let db: Database.Database;
  let app: FastifyInstance;
  let mediaDir: string;
  let couple: TestCouple;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    runMigrations(db);
    couple = createTestCouple(db);
    mediaDir = mkdtempSync(join(tmpdir(), 'lj-vault-media-'));
    app = await buildApp({ db, logger: false, now: () => TEST_NOW, mediaDir });
  });

  afterEach(async () => {
    await app.close();
    db.close();
    rmSync(mediaDir, { recursive: true, force: true });
  });

  function upload(token: string | undefined, payload: Buffer, kind?: string) {
    return app.inject({
      method: 'POST',
      url: `/api/v1/vault/media${kind ? `?kind=${kind}` : ''}`,
      headers: {
        'content-type': 'application/octet-stream',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      payload,
    });
  }

  it('exige autenticação para enviar e ler', async () => {
    const sent = await upload(undefined, Buffer.from('bytes'));
    expect(sent.statusCode).toBe(401);

    const read = await app.inject({ method: 'GET', url: '/api/v1/vault/media/0' });
    expect(read.statusCode).toBe(401);
  });

  it('guarda os bytes e devolve o id e o tamanho; a leitura devolve os mesmos bytes', async () => {
    const bytes = Buffer.from([1, 2, 3, 250, 251, 252]);

    const sent = await upload(couple.ana.token, bytes);
    expect(sent.statusCode).toBe(201);
    const { id, sizeBytes } = sent.json() as { id: string; sizeBytes: number };
    expect(sizeBytes).toBe(bytes.length);

    const read = await app.inject({
      method: 'GET',
      url: `/api/v1/vault/media/${id}`,
      headers: { authorization: `Bearer ${couple.joao.token}` },
    });
    expect(read.statusCode).toBe(200);
    expect(read.rawPayload.equals(bytes)).toBe(true);
    expect(read.headers['cache-control']).toBe('private, no-store');
    expect(read.headers['content-type']).toBe('application/octet-stream');
  });

  it('não entrega mídia a outro casal', async () => {
    const sent = await upload(couple.ana.token, Buffer.from('segredo'));
    const { id } = sent.json() as { id: string };
    // O servidor só pareia um casal; cria outro no banco só para provar o isolamento.
    db.prepare('INSERT INTO couples (id, created_at) VALUES (?, ?)').run(
      'outro-casal',
      TEST_NOW.toISOString(),
    );
    db.prepare('UPDATE vault_media SET couple_id = ?').run('outro-casal');

    const read = await app.inject({
      method: 'GET',
      url: `/api/v1/vault/media/${id}`,
      headers: { authorization: `Bearer ${couple.joao.token}` },
    });

    expect(read.statusCode).toBe(404);
  });

  it('upload acima do limite do tipo responde 413 e não deixa arquivo parcial', async () => {
    const tooBig = await upload(
      couple.ana.token,
      Buffer.alloc(vaultMediaMaxBytes('image') + 1),
      'image',
    );
    expect(tooBig.statusCode).toBe(413);
    expect(tooBig.json().error.code).toBe('PAYLOAD_TOO_LARGE');

    const vaultDir = join(mediaDir, 'vault');
    const leftovers = existsSync(vaultDir) ? readdirSync(vaultDir) : [];
    expect(leftovers).toEqual([]);
  });

  it('recusa envelope vazio e acima do limite', async () => {
    expect((await upload(couple.ana.token, Buffer.alloc(0))).statusCode).toBe(400);
    const tooBig = await upload(couple.ana.token, Buffer.alloc(VAULT_MEDIA_MAX_BYTES + 1));
    expect([413, 400]).toContain(tooBig.statusCode);
  });

  it('id inválido na leitura responde 404 sem vazar detalhe', async () => {
    const read = await app.inject({
      method: 'GET',
      url: '/api/v1/vault/media/nao-e-uuid',
      headers: { authorization: `Bearer ${couple.ana.token}` },
    });
    expect(read.statusCode).toBe(404);
  });

  it('áudio usa o limite da mídia comum (10 MB), não o do vídeo', async () => {
    const audioMax = vaultMediaMaxBytes('audio');
    expect(audioMax).toBeLessThan(vaultMediaMaxBytes('video'));

    expect((await upload(couple.ana.token, Buffer.alloc(audioMax), 'audio')).statusCode).toBe(201);
    const tooBig = await upload(couple.ana.token, Buffer.alloc(audioMax + 1), 'audio');
    expect(tooBig.statusCode).toBe(413);
  });

  it('vídeo aceita até o limite de vídeo; tipo desconhecido é recusado', async () => {
    const videoMax = vaultMediaMaxBytes('video');
    expect((await upload(couple.ana.token, Buffer.alloc(videoMax), 'video')).statusCode).toBe(201);
    expect((await upload(couple.ana.token, Buffer.from('x'), 'documento')).statusCode).toBe(400);
  });

  it('guarda os bytes opacos: no disco fica exatamente o que foi enviado', async () => {
    const cipherBytes = Buffer.from('não é mídia, é só um blob cifrado qualquer');
    const sent = await upload(couple.ana.token, cipherBytes, 'audio');
    const { id } = sent.json() as { id: string };
    const onDisk = readFileSync(join(mediaDir, 'vault', `${id}.bin`));
    expect(onDisk.equals(cipherBytes)).toBe(true);
  });
});
