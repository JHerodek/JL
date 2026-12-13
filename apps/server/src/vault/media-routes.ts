import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import { mediaKindSchema } from '@lj/shared';
import { z } from 'zod';

import { AppError } from '../auth/errors.js';
import { requireAuth } from '../auth/auth.js';
import { readVaultMedia, storeVaultMedia, VAULT_MEDIA_MAX_BYTES } from './media.js';

export interface VaultMediaRouteOptions {
  db: Database;
  mediaDir: string;
  now: () => Date;
}

const idParams = z.uuid();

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
      api.addContentTypeParser(
        'application/octet-stream',
        { parseAs: 'buffer', bodyLimit: VAULT_MEDIA_MAX_BYTES },
        (_request, body, done) => done(null, body),
      );

      api.post('/vault/media', { preHandler: requireAuth(db) }, async (request, reply) => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        if (!Buffer.isBuffer(request.body)) {
          throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envie bytes cifrados.');
        }
        const query = uploadQuerySchema.safeParse(request.query);
        if (!query.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Tipo de mídia inválido.');
        }
        const stored = storeVaultMedia(db, {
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
        const bytes = readVaultMedia(db, { mediaDir, coupleId: auth.coupleId, id: id.data });
        reply
          .header('Content-Type', 'application/octet-stream')
          .header('Cache-Control', 'private, no-store')
          .header('X-Content-Type-Options', 'nosniff');
        return bytes;
      });
    },
    { prefix: '/api/v1' },
  );
}
