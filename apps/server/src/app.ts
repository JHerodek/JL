import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';

import { AppError } from './auth/errors.js';
import { registerAuthRoutes } from './auth/routes.js';
import { registerMessageRoutes } from './messages/routes.js';
import { attachGateway } from './realtime/gateway.js';

export interface BuildAppOptions {
  db: Database;
  logger?: boolean;
  /** Relógio injetável (testes de expiração). Padrão: agora. */
  now?: () => Date;
  /** Limite de pareamento por IP e minuto. Padrão: 10. */
  pairingRateLimitPerMinute?: number;
}

/** Monta a aplicação Fastify. O banco é injetado para facilitar testes. */
export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { db, logger = true, now = () => new Date(), pairingRateLimitPerMinute = 10 } = options;
  const app = Fastify({ logger });

  // Limite só nas rotas que pedirem (config.rateLimit), não globalmente.
  await app.register(rateLimit, { global: false });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: { code: error.code, message: error.message },
      });
    }
    if (error.statusCode === 429) {
      return reply.code(429).send({
        error: { code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde um minuto.' },
      });
    }
    if (error.statusCode !== undefined && error.statusCode < 500) {
      return reply.code(error.statusCode).send({
        error: { code: 'BAD_REQUEST', message: 'Requisição inválida.' },
      });
    }
    request.log.error({ err: error }, 'erro não tratado');
    return reply.code(500).send({
      error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' },
    });
  });

  // Sem autenticação: é o único endpoint fora de /api/v1 (api-conventions.md).
  app.get('/health', async (_request, reply) => {
    try {
      db.prepare('SELECT 1').get();
      return { status: 'ok' };
    } catch {
      return reply.code(503).send({ status: 'error' });
    }
  });

  app.decorateRequest('auth', undefined);
  registerAuthRoutes(app, { db, now, pairingRateLimitPerMinute });
  registerMessageRoutes(app, db);

  const io = attachGateway(app.server, {
    db,
    now,
    logError: (message, error) => app.log.error({ err: error }, message),
  });
  // io.close() fecharia o servidor HTTP que o Fastify também fecha; aqui basta
  // encerrar o engine e as conexões de Socket.IO.
  app.addHook('onClose', async () => {
    io.disconnectSockets(true);
    io.engine.close();
  });

  return app;
}
