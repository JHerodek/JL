import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import { appointmentRequestSchema } from '@lj/shared';

import { AppError } from '../auth/errors.js';
import { requireAuth } from '../auth/auth.js';
import {
  createAppointment,
  deleteAppointment,
  listAppointments,
  updateAppointment,
} from './agenda.js';

/** Rotas da agenda do casal (F6-T04). Todas exigem autenticação do casal. */
export function registerAgendaRoutes(app: FastifyInstance, db: Database, now: () => Date): void {
  app.register(
    async (api) => {
      const guard = { preHandler: requireAuth(db) };

      const authOf = (request: { auth?: { coupleId: string; userId: string } }) => {
        if (!request.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        return request.auth;
      };

      const parseBody = (raw: unknown) => {
        const body = appointmentRequestSchema.safeParse(raw);
        if (!body.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Compromisso inválido.');
        }
        return body.data;
      };

      api.get('/agenda', guard, async (request) => {
        const auth = authOf(request);
        return { appointments: listAppointments(db, { coupleId: auth.coupleId }) };
      });

      api.post('/agenda', guard, async (request, reply) => {
        const auth = authOf(request);
        const created = createAppointment(db, {
          coupleId: auth.coupleId,
          userId: auth.userId,
          body: parseBody(request.body),
          now: now(),
        });
        return reply.code(201).send(created);
      });

      api.put<{ Params: { id: string } }>('/agenda/:id', guard, async (request) => {
        const auth = authOf(request);
        return updateAppointment(db, {
          coupleId: auth.coupleId,
          id: request.params.id,
          body: parseBody(request.body),
          now: now(),
        });
      });

      api.delete<{ Params: { id: string } }>('/agenda/:id', guard, async (request, reply) => {
        const auth = authOf(request);
        deleteAppointment(db, { coupleId: auth.coupleId, id: request.params.id });
        return reply.code(204).send();
      });
    },
    { prefix: '/api/v1' },
  );
}
