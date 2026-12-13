import { createReadStream, createWriteStream, mkdirSync, statSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import type { Database } from 'better-sqlite3';
import { MEDIA_MIME_TYPES, MEDIA_SIZE_LIMITS_BYTES, type Media, type MediaKind } from '@lj/shared';

import { AppError } from '../auth/errors.js';

export interface MediaOptions {
  /** Pasta fora de qualquer rota estática; os arquivos são lidos só pela API autenticada. */
  mediaDir: string;
  now: () => Date;
}

interface MediaRow {
  id: string;
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

/** Caminho do arquivo de uma mídia. O nome é só o id gerado pelo servidor. */
export function mediaFilePath(mediaDir: string, id: string): string {
  return join(mediaDir, id);
}

/** Tipo de mídia para um MIME aceito, ou undefined se o MIME não for aceito. */
export function kindForMimeType(mimeType: string): MediaKind | undefined {
  return MEDIA_MIME_TYPES[mimeType];
}

/**
 * Grava o arquivo em disco e registra os metadados. Se o tamanho passar do limite do
 * tipo, apaga o arquivo e responde 413. Erros de gravação também apagam o arquivo parcial.
 */
export async function storeMedia(
  db: Database,
  input: { coupleId: string; uploaderId: string; mimeType: string; content: Readable },
  options: MediaOptions,
): Promise<Media> {
  const kind = kindForMimeType(input.mimeType);
  if (!kind) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Tipo de arquivo não aceito.');
  }

  const id = randomUUID();
  const path = mediaFilePath(options.mediaDir, id);
  mkdirSync(options.mediaDir, { recursive: true });

  try {
    await pipeline(input.content, createWriteStream(path, { flags: 'wx' }));
  } catch (error) {
    unlinkSafe(path);
    if (isFileTooLarge(error)) {
      throw tooLarge();
    }
    throw error;
  }

  const sizeBytes = statSync(path).size;
  if (sizeBytes > MEDIA_SIZE_LIMITS_BYTES[kind]) {
    unlinkSafe(path);
    throw tooLarge();
  }

  const createdAt = options.now().toISOString();
  try {
    db.prepare(
      `INSERT INTO media (id, couple_id, uploader_id, kind, mime_type, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, input.coupleId, input.uploaderId, kind, input.mimeType, sizeBytes, createdAt);
  } catch (error) {
    unlinkSafe(path);
    throw error;
  }

  return { id, kind, mimeType: input.mimeType, sizeBytes, createdAt };
}

/**
 * Busca a mídia só dentro do casal de quem pede. Mídia de outro casal, ou inexistente,
 * devolve undefined: a rota responde 404 nos dois casos, sem revelar qual.
 */
export function findMedia(db: Database, id: string, coupleId: string): MediaRow | undefined {
  return db
    .prepare(
      `SELECT id, kind, mime_type AS mimeType, size_bytes AS sizeBytes, created_at AS createdAt
       FROM media WHERE id = ? AND couple_id = ?`,
    )
    .get(id, coupleId) as MediaRow | undefined;
}

export type ByteRange = { start: number; end: number };

/**
 * Lê um `Range: bytes=...` de um intervalo. Devolve undefined sem cabeçalho, com sintaxe
 * desconhecida ou com múltiplos intervalos (responde-se o arquivo inteiro). Lança 416 se o
 * intervalo existe na sintaxe mas cai fora do arquivo.
 */
export function parseRange(header: string | undefined, size: number): ByteRange | undefined {
  if (!header) {
    return undefined;
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  // Sintaxe que não entendemos é ignorada (arquivo inteiro), como manda a RFC 9110.
  if (!match || (match[1] === '' && match[2] === '')) {
    return undefined;
  }
  const [, rawStart = '', rawEnd = ''] = match;
  let start: number;
  let end: number;
  if (rawStart === '') {
    // Sufixo: os últimos N bytes.
    const suffix = Number(rawEnd);
    start = Math.max(size - suffix, 0);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
  }
  if (size === 0 || start >= size || start > end) {
    throw unsatisfiable();
  }
  return { start, end };
}

/** Abre o arquivo (ou só um trecho dele) para enviar na resposta. */
export function openMediaStream(path: string, range?: ByteRange): Readable {
  return range
    ? createReadStream(path, { start: range.start, end: range.end })
    : createReadStream(path);
}

export function fileSize(path: string): number {
  return statSync(path).size;
}

function unlinkSafe(path: string): void {
  try {
    unlinkSync(path);
  } catch {
    // Já removido ou nunca criado: nada a fazer.
  }
}

function isFileTooLarge(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'FST_REQ_FILE_TOO_LARGE'
  );
}

function tooLarge(): AppError {
  return new AppError(413, 'MEDIA_TOO_LARGE', 'Arquivo maior que o limite deste tipo.');
}

function unsatisfiable(): AppError {
  return new AppError(416, 'RANGE_NOT_SATISFIABLE', 'Intervalo de bytes inválido.');
}
