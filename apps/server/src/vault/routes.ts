import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import { listVaultMessagesQuerySchema, type ListVaultMessagesResponse } from '@lj/shared';

import { AppError } from '../auth/errors.js';
import { requireAuth } from '../auth/auth.js';
import { listVaultMessages } from './vault.js';

/** GET /api/v1/vault/messages?after=<id>&limit=<n>: recupera a área +18 perdida offline. */
export function registerVaultRoutes(app: FastifyInstance, db: Database): void {
  app.register(
    async (api) => {
      api.get(
        '/vault/messages',
        { preHandler: requireAuth(db) },
        async (request): Promise<ListVaultMessagesResponse> => {
          const query = listVaultMessagesQuerySchema.safeParse(request.query);
          if (!query.success) {
            throw new AppError(400, 'VALIDATION_ERROR', 'Parâmetros inválidos.');
          }
          const auth = request.auth;
          if (!auth) {
            throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
          }
          const messages = listVaultMessages(db, {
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
