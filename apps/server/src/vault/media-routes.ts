import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import type { Readable } from 'node:stream';
import { mediaKindSchema } from '@lj/shared';
import { z } from 'zod';

import { AppError } from '../auth/errors.js';
import { requireAuth } from '../auth/auth.js';
import {
  openVaultMedia,
  storeVaultMedia,
  vaultMediaMaxBytes,
  VAULT_MEDIA_MAX_BYTES,
} from './media.js';

export interface VaultMediaRouteOptions {
  db: Database;
  mediaDir: string;
  now: () => Date;
}

const idParams = z.uuid();

function isReadable(value: unknown): value is Readable {
  return typeof (value as Readable | undefined)?.pipe === 'function';
}

/** Tipo informado pelo app na rota de envio: define o limite de tamanho (foto, áudio ou vídeo). */
const uploadQuerySchema = z.object({ kind: mediaKindSchema.default('image') });

/**
 * POST /api/v1/vault/media (corpo: bytes cifrados, application/octet-stream) e
 * GET /api/v1/vault/media/:id. Mídia da área fica separada da mídia comum e nunca tem URL
 * pública: toda rota exige o token do casal.
 */
export function registerVaultMediaRoutes(
  app: FastifyInstance,
  options: VaultMediaRouteOptions,
): void {
  const { db, mediaDir, now } = options;

  app.register(
    async (api) => {
      // O corpo chega como stream e é gravado sem juntar tudo na memória (storeVaultMedia conta os bytes).
      api.addContentTypeParser(
        'application/octet-stream',
        { bodyLimit: VAULT_MEDIA_MAX_BYTES },
        (_request, payload, done) => done(null, payload),
      );

      api.post('/vault/media', { preHandler: requireAuth(db) }, async (request, reply) => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        if (!isReadable(request.body)) {
          throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envie bytes cifrados.');
        }
        const query = uploadQuerySchema.safeParse(request.query);
        if (!query.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Tipo de mídia inválido.');
        }
        // Tamanho declarado acima do limite: recusa sem ler o corpo. Sem declaração, o contador
        // de storeVaultMedia interrompe a cópia no limite.
        const declared = Number(request.headers['content-length']);
        if (Number.isFinite(declared) && declared > vaultMediaMaxBytes(query.data.kind)) {
          throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Arquivo grande demais.');
        }
        const stored = await storeVaultMedia(db, {
          mediaDir,
          coupleId: auth.coupleId,
          uploaderId: auth.userId,
          kind: query.data.kind,
          content: request.body,
          now: now(),
        });
        reply.code(201);
        return stored;
      });

      api.get('/vault/media/:id', { preHandler: requireAuth(db) }, async (request, reply) => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        const id = idParams.safeParse((request.params as { id?: string }).id);
        if (!id.success) {
          throw new AppError(404, 'MEDIA_NOT_FOUND', 'Mídia não encontrada.');
        }
        const { stream, sizeBytes } = openVaultMedia(db, {
          mediaDir,
          coupleId: auth.coupleId,
          id: id.data,
        });
        reply
          .header('Content-Type', 'application/octet-stream')
          .header('Content-Length', sizeBytes)
          .header('Cache-Control', 'private, no-store')
          .header('X-Content-Type-Options', 'nosniff');
        return stream;
      });
    },
    { prefix: '/api/v1' },
  );
}
