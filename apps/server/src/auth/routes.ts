import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import { joinPairingRequestSchema, startPairingRequestSchema, type MeResponse } from '@lj/shared';

import { AppError } from './errors.js';
import { requireAuth } from './auth.js';
import { joinPairing, startPairing } from './pairing.js';

export interface AuthRoutesOptions {
  db: Database;
  now: () => Date;
  /** Máximo de chamadas por minuto e por IP nas rotas de pareamento. */
  pairingRateLimitPerMinute: number;
}

/** Rotas de pareamento (sem token) e de identidade (com token), em /api/v1. */
export function registerAuthRoutes(app: FastifyInstance, options: AuthRoutesOptions): void {
  const { db, now, pairingRateLimitPerMinute } = options;
  const pairingRateLimit = { max: pairingRateLimitPerMinute, timeWindow: '1 minute' };

  app.register(
    async (api) => {
      api.post(
        '/pairing/start',
        { config: { rateLimit: pairingRateLimit } },
        async (request, reply) => {
          const body = startPairingRequestSchema.safeParse(request.body);
          if (!body.success) {
            throw new AppError(400, 'VALIDATION_ERROR', 'Nome inválido.');
          }
          const result = startPairing(db, body.data.name, { now });
          return reply.code(201).send(result);
        },
      );

      api.post(
        '/pairing/join',
        { config: { rateLimit: pairingRateLimit } },
        async (request, reply) => {
          const body = joinPairingRequestSchema.safeParse(request.body);
          if (!body.success) {
            throw new AppError(400, 'VALIDATION_ERROR', 'Código ou nome inválido.');
          }
          const result = joinPairing(db, body.data, { now });
          return reply.code(201).send(result);
        },
      );

      api.get('/me', { preHandler: requireAuth(db) }, async (request): Promise<MeResponse> => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        return { userId: auth.userId, coupleId: auth.coupleId, name: auth.name };
      });
    },
    { prefix: '/api/v1' },
  );
}
