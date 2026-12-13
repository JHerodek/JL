import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import { specialDateRequestSchema, startDateRequestSchema } from '@lj/shared';

import { AppError } from '../auth/errors.js';
import { requireAuth } from '../auth/auth.js';
import { addSpecialDate, deleteSpecialDate, getDates, setStartDate } from './dates.js';

/** Rotas de datas do casal (F6-T01). Todas exigem autenticação do casal. */
export function registerDatesRoutes(app: FastifyInstance, db: Database, now: () => Date): void {
  app.register(
    async (api) => {
      const guard = { preHandler: requireAuth(db) };

      api.get('/dates', guard, async (request) => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        return getDates(db, { coupleId: auth.coupleId });
      });

      api.put('/dates/start', guard, async (request, reply) => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        const body = startDateRequestSchema.safeParse(request.body);
        if (!body.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Data de início inválida.');
        }
        setStartDate(db, { coupleId: auth.coupleId, startedOn: body.data.startedOn, now: now() });
        return reply.code(204).send();
      });

      api.post('/dates/special', guard, async (request, reply) => {
        const auth = request.auth;
        if (!auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
        }
        const body = specialDateRequestSchema.safeParse(request.body);
        if (!body.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Data especial inválida.');
        }
        const created = addSpecialDate(db, {
          coupleId: auth.coupleId,
          label: body.data.label,
          date: body.data.date,
          now: now(),
        });
        return reply.code(201).send(created);
      });

      api.delete<{ Params: { id: string } }>(
        '/dates/special/:id',
        guard,
        async (request, reply) => {
          const auth = request.auth;
          if (!auth) {
            throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
          }
          deleteSpecialDate(db, { coupleId: auth.coupleId, id: request.params.id });
          return reply.code(204).send();
        },
      );
    },
    { prefix: '/api/v1' },
  );
}
