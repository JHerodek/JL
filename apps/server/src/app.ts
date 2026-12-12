import Fastify, { type FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';

export interface BuildAppOptions {
  db: Database;
  logger?: boolean;
}

/** Monta a aplicação Fastify. O banco é injetado para facilitar testes. */
export function buildApp({ db, logger = true }: BuildAppOptions): FastifyInstance {
  const app = Fastify({ logger });

  // Sem autenticação: é o único endpoint fora de /api/v1 (api-conventions.md).
  app.get('/health', async (_request, reply) => {
    try {
      db.prepare('SELECT 1').get();
      return { status: 'ok' };
    } catch {
      return reply.code(503).send({ status: 'error' });
    }
  });

  return app;
}
