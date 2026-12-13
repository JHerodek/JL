import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import { listMessagesQuerySchema, type ListMessagesResponse } from '@lj/shared';

import { AppError } from '../auth/errors.js';
import { requireAuth } from '../auth/auth.js';
import { listMessages } from './messages.js';

/** GET /api/v1/messages?after=<id>&limit=<n>: recupera o que foi perdido offline. */
export function registerMessageRoutes(app: FastifyInstance, db: Database): void {
  app.register(
    async (api) => {
      api.get(
        '/messages',
        { preHandler: requireAuth(db) },
        async (request): Promise<ListMessagesResponse> => {
          const query = listMessagesQuerySchema.safeParse(request.query);
          if (!query.success) {
            throw new AppError(400, 'VALIDATION_ERROR', 'Parâmetros inválidos.');
          }
          const auth = request.auth;
          if (!auth) {
            throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
          }
          const messages = listMessages(db, {
            coupleId: auth.coupleId,
            after: query.data.after,
            before: query.data.before,
            limit: query.data.limit,
          });
          return { messages };
        },
      );
    },
    { prefix: '/api/v1' },
  );
}
