import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Database } from 'better-sqlite3';
import { MEDIA_SIZE_LIMITS_BYTES, type MediaKind } from '@lj/shared';

import { AppError } from '../auth/errors.js';

/** Overhead da cifra por arquivo (tag de 16 bytes e folga para o cabeçalho do envelope). */
const CIPHER_OVERHEAD_BYTES = 1024;

/**
 * Limite do envelope por tipo: o mesmo da mídia comum (packages/shared, MEDIA_SIZE_LIMITS_BYTES),
 * mais o overhead da cifra. O servidor só sabe o tipo informado na rota, nunca o conteúdo.
 */
export function vaultMediaMaxBytes(kind: MediaKind): number {
  return MEDIA_SIZE_LIMITS_BYTES[kind] + CIPHER_OVERHEAD_BYTES;
}

/** Teto do parser de corpo: o maior limite entre os tipos (vídeo). */
export const VAULT_MEDIA_MAX_BYTES = vaultMediaMaxBytes('video');

interface VaultMediaRow {
  id: string;
  coupleId: string;
  sizeBytes: number;
}

function vaultDir(mediaDir: string): string {
  return join(mediaDir, 'vault');
}

function vaultFilePath(mediaDir: string, id: string): string {
  return join(vaultDir(mediaDir), `${id}.bin`);
}

/** Grava os bytes cifrados e devolve o id gerado pelo servidor. */
export function storeVaultMedia(
  db: Database,
  input: {
    mediaDir: string;
    coupleId: string;
    uploaderId: string;
    kind: MediaKind;
    content: Buffer;
    now: Date;
  },
): { id: string; sizeBytes: number } {
  if (input.content.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Arquivo vazio.');
  }
  if (input.content.length > vaultMediaMaxBytes(input.kind)) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Arquivo grande demais.');
  }
  const id = randomUUID();
  mkdirSync(vaultDir(input.mediaDir), { recursive: true });
  writeFileSync(vaultFilePath(input.mediaDir, id), input.content, { flag: 'wx' });
  db.prepare(
    `INSERT INTO vault_media (id, couple_id, uploader_id, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(id, input.coupleId, input.uploaderId, input.content.length, input.now.toISOString());
  return { id, sizeBytes: input.content.length };
}

/** Lê os bytes de uma mídia da área, só do próprio casal. Outro casal recebe 404. */
export function readVaultMedia(
  db: Database,
  input: { mediaDir: string; coupleId: string; id: string },
): Buffer {
  const row = db
    .prepare(
      'SELECT id, couple_id AS coupleId, size_bytes AS sizeBytes FROM vault_media WHERE id = ?',
    )
    .get(input.id) as VaultMediaRow | undefined;
  if (!row || row.coupleId !== input.coupleId) {
    throw new AppError(404, 'MEDIA_NOT_FOUND', 'Mídia não encontrada.');
  }
  return readFileSync(vaultFilePath(input.mediaDir, row.id));
}
