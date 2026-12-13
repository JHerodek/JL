import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import { pushTokenRequestSchema } from '@lj/shared';

import { AppError } from '../auth/errors.js';
import { requireAuth } from '../auth/auth.js';

/** PUT /api/v1/devices/push-token: guarda o token FCM do aparelho que chama. */
export function registerPushRoutes(app: FastifyInstance, db: Database): void {
  app.register(
    async (api) => {
      api.put('/devices/push-token', { preHandler: requireAuth(db) }, async (request, reply) => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        const body = pushTokenRequestSchema.safeParse(request.body);
        if (!body.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Token de notificação inválido.');
        }
        const token = body.data.token;
        db.transaction(() => {
          // Um token pertence a um aparelho só: se outro aparelho o tinha, solta.
          db.prepare('DELETE FROM push_tokens WHERE token = ? AND device_id <> ?').run(
            token,
            auth.deviceId,
          );
          db.prepare(
            `INSERT INTO push_tokens (device_id, token, updated_at) VALUES (?, ?, ?)
               ON CONFLICT(device_id) DO UPDATE SET token = excluded.token, updated_at = excluded.updated_at`,
          ).run(auth.deviceId, token, new Date().toISOString());
        })();
        return reply.code(204).send();
      });

      /** DELETE /api/v1/devices/push-token: apaga o token do aparelho que chama (ex.: ao sair). */
      api.delete('/devices/push-token', { preHandler: requireAuth(db) }, async (request, reply) => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        db.prepare('DELETE FROM push_tokens WHERE device_id = ?').run(auth.deviceId);
        return reply.code(204).send();
      });
    },
    { prefix: '/api/v1' },
  );
}
