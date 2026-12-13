import {
  createReadStream,
  createWriteStream,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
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

/** Estouro do limite durante o envio: interrompe a cópia sem guardar o que já chegou. */
class SizeLimitExceeded extends Error {}

/**
 * Grava os bytes cifrados em stream: conta os bytes e aborta acima do limite do tipo. Escreve num
 * arquivo `.part` e só renomeia para o nome final quando tudo chegou; em erro, apaga o `.part`.
 * A memória fica constante, mesmo com vídeo perto do limite.
 */
export async function storeVaultMedia(
  db: Database,
  input: {
    mediaDir: string;
    coupleId: string;
    uploaderId: string;
    kind: MediaKind;
    content: Readable;
    now: Date;
  },
): Promise<{ id: string; sizeBytes: number }> {
  const limit = vaultMediaMaxBytes(input.kind);
  const id = randomUUID();
  mkdirSync(vaultDir(input.mediaDir), { recursive: true });
  const finalPath = vaultFilePath(input.mediaDir, id);
  const partPath = `${finalPath}.part`;

  let sizeBytes = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      sizeBytes += chunk.length;
      if (sizeBytes > limit) {
        callback(new SizeLimitExceeded());
        return;
      }
      callback(null, chunk);
    },
  });

  try {
    await pipeline(input.content, counter, createWriteStream(partPath, { flags: 'w' }));
  } catch (error) {
    rmSync(partPath, { force: true });
    if (error instanceof SizeLimitExceeded) {
      throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Arquivo grande demais.');
    }
    throw error;
  }

  if (sizeBytes === 0) {
    rmSync(partPath, { force: true });
    throw new AppError(400, 'VALIDATION_ERROR', 'Arquivo vazio.');
  }

  renameSync(partPath, finalPath);
  db.prepare(
    `INSERT INTO vault_media (id, couple_id, uploader_id, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(id, input.coupleId, input.uploaderId, sizeBytes, input.now.toISOString());
  return { id, sizeBytes };
}

/**
 * Abre uma mídia da área para leitura em stream, só do próprio casal. Outro casal recebe 404.
 */
export function openVaultMedia(
  db: Database,
  input: { mediaDir: string; coupleId: string; id: string },
): { stream: ReturnType<typeof createReadStream>; sizeBytes: number } {
  const row = db
    .prepare(
      'SELECT id, couple_id AS coupleId, size_bytes AS sizeBytes FROM vault_media WHERE id = ?',
    )
    .get(input.id) as VaultMediaRow | undefined;
  if (!row || row.coupleId !== input.coupleId) {
    throw new AppError(404, 'MEDIA_NOT_FOUND', 'Mídia não encontrada.');
  }
  const path = vaultFilePath(input.mediaDir, row.id);
  // statSync falha cedo (arquivo sumiu) em vez de deixar o stream errar depois do cabeçalho.
  statSync(path);
  return { stream: createReadStream(path), sizeBytes: row.sizeBytes };
}
