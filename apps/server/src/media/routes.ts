import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import { z } from 'zod';
import type { UploadMediaResponse } from '@lj/shared';

import { AppError } from '../auth/errors.js';
import { requireAuth } from '../auth/auth.js';
import {
  fileSize,
  findMedia,
  kindForMimeType,
  mediaFilePath,
  openMediaStream,
  parseRange,
  storeMedia,
} from './media.js';

export interface MediaRouteOptions {
  db: Database;
  mediaDir: string;
  now: () => Date;
}

const mediaIdParams = z.uuid();

/**
 * POST /api/v1/media (multipart, um arquivo) e GET /api/v1/media/:id (com suporte a Range).
 * Toda rota exige o token do casal (api-conventions.md).
 */
export function registerMediaRoutes(app: FastifyInstance, options: MediaRouteOptions): void {
  const { db, mediaDir, now } = options;

  app.register(
    async (api) => {
      api.post(
        '/media',
        { preHandler: requireAuth(db) },
        async (request, reply): Promise<UploadMediaResponse> => {
          const auth = request.auth;
          if (!auth) {
            throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
          }
          const part = await request.file();
          if (!part) {
            throw new AppError(400, 'VALIDATION_ERROR', 'Arquivo ausente.');
          }
          if (!kindForMimeType(part.mimetype)) {
            // Descarta o corpo antes de responder, para o cliente não ficar preso no envio.
            part.file.resume();
            throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Tipo de arquivo não aceito.');
          }

          const media = await storeMedia(
            db,
            {
              coupleId: auth.coupleId,
              uploaderId: auth.userId,
              mimeType: part.mimetype,
              content: part.file,
            },
            { mediaDir, now },
          );
          return reply.code(201).send({ media });
        },
      );

      api.get<{ Params: { id: string } }>(
        '/media/:id',
        { preHandler: requireAuth(db) },
        async (request, reply) => {
          const auth = request.auth;
          if (!auth) {
            throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
          }
          const id = mediaIdParams.safeParse(request.params.id);
          const row = id.success ? findMedia(db, id.data, auth.coupleId) : undefined;
          if (!row) {
            throw new AppError(404, 'MEDIA_NOT_FOUND', 'Mídia não encontrada.');
          }

          const path = mediaFilePath(mediaDir, row.id);
          let size: number;
          try {
            size = fileSize(path);
          } catch {
            // Metadado existe mas o arquivo sumiu: trata como não encontrado, sem vazar o caminho.
            throw new AppError(404, 'MEDIA_NOT_FOUND', 'Mídia não encontrada.');
          }

          const range = parseRange(request.headers.range, size);
          reply
            .header('Accept-Ranges', 'bytes')
            .header('Content-Type', row.mimeType)
            .header('Cache-Control', 'private, no-store')
            .header('X-Content-Type-Options', 'nosniff');
          if (range) {
            reply
              .code(206)
              .header('Content-Range', `bytes ${range.start}-${range.end}/${size}`)
              .header('Content-Length', range.end - range.start + 1);
          } else {
            reply.header('Content-Length', size);
          }
          return reply.send(openMediaStream(path, range));
        },
      );
    },
    { prefix: '/api/v1' },
  );
}
