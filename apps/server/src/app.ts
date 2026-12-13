import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';

import { AppError } from './auth/errors.js';
import { registerAuthRoutes } from './auth/routes.js';
import { MEDIA_MAX_UPLOAD_BYTES } from '@lj/shared';
import { registerMediaRoutes } from './media/routes.js';
import type { PushSender } from './push/fcm.js';
import { registerPushRoutes } from './push/routes.js';
import { registerDatesRoutes } from './dates/routes.js';
import { registerAgendaRoutes } from './agenda/routes.js';
import { registerMessageRoutes } from './messages/routes.js';
import { registerVaultRoutes } from './vault/routes.js';
import { registerVaultMediaRoutes } from './vault/media-routes.js';
import { attachGateway } from './realtime/gateway.js';
import { serializeError, serializeRequest } from './logging.js';
import type { Writable } from 'node:stream';

export interface BuildAppOptions {
  db: Database;
  logger?: boolean;
  /** Relógio injetável (testes de expiração). Padrão: agora. */
  now?: () => Date;
  /** Limite de pareamento por IP e minuto. Padrão: 10. */
  pairingRateLimitPerMinute?: number;
  /** Pasta dos arquivos de mídia (fora de qualquer rota estática). Padrão: data/media. */
  mediaDir?: string;
  /** Envio de push. Sem ele (desenvolvimento, testes) o servidor não avisa ninguém. */
  push?: PushSender;
  /** Janela do aviso silencioso do desenho, em ms (testes usam valor curto). */
  drawingPushDelayMs?: number;
  /** Destino dos logs (testes verificam o que sai). Padrão: stdout. */
  logStream?: Writable;
}

/** Log de acesso sem URL crua (sem id de mídia nem cursor) e erros reduzidos. */
function loggerOptions(stream: Writable | undefined) {
  return {
    serializers: { req: serializeRequest },
    ...(stream ? { stream } : {}),
  };
}

/** Monta a aplicação Fastify. O banco é injetado para facilitar testes. */
export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const {
    db,
    logger = true,
    now = () => new Date(),
    pairingRateLimitPerMinute = 10,
    mediaDir = 'data/media',
    push,
    logStream,
    drawingPushDelayMs,
  } = options;
  // Atrás do Caddy: só a rede interna do Compose (172.16.0.0/12) é confiável para X-Forwarded-For.
  // Assim request.ip é o último IP não confiável da cadeia, o que o Caddy acrescentou. Com `true`,
  // o cliente poderia forjar o primeiro item e escapar do limite de pareamento. A porta 3000 só é
  // exposta dentro do Compose (deploy/docker-compose.yml usa `expose`).
  const app = Fastify({
    logger: logger ? loggerOptions(logStream) : false,
    trustProxy: ['172.16.0.0/12'],
  });

  // Limite só nas rotas que pedirem (config.rateLimit), não globalmente.
  await app.register(rateLimit, { global: false });
  // Upload de mídia: um arquivo por requisição, sem campos de texto, no maior limite por tipo.
  await app.register(multipart, {
    limits: { files: 1, fields: 0, fileSize: MEDIA_MAX_UPLOAD_BYTES },
  });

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
    request.log.error({ err: serializeError(error) }, 'erro não tratado');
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
  registerVaultRoutes(app, db);
  registerVaultMediaRoutes(app, { db, mediaDir, now });
  registerMediaRoutes(app, { db, mediaDir, now });
  registerPushRoutes(app, db);
  registerDatesRoutes(app, db, now);
  registerAgendaRoutes(app, db, now);

  const io = attachGateway(app.server, {
    db,
    now,
    ...(push ? { push } : {}),
    ...(drawingPushDelayMs !== undefined ? { drawingPushDelayMs } : {}),
    logError: (message, error) => app.log.error({ err: serializeError(error) }, message),
  });
  // io.close() fecharia o servidor HTTP que o Fastify também fecha; aqui basta
  // encerrar o engine e as conexões de Socket.IO.
  app.addHook('onClose', async () => {
    io.disconnectSockets(true);
    io.engine.close();
  });

  return app;
}
