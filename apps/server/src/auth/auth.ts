import type { FastifyRequest } from 'fastify';
import type { Database } from 'better-sqlite3';

import { AppError } from './errors.js';
import { hashSecret } from './crypto.js';

/** Quem está autenticado na requisição. */
export interface AuthContext {
  userId: string;
  coupleId: string;
  name: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

const BEARER = /^Bearer\s+(\S+)$/;

/**
 * Exige `Authorization: Bearer <token>` válido. O token é comparado pelo hash no banco.
 * Sem token ou com token desconhecido, responde 401 (sem dizer qual dos dois).
 */
export function requireAuth(db: Database) {
  return async function authenticate(request: FastifyRequest): Promise<void> {
    const match = BEARER.exec(request.headers.authorization ?? '');
    if (!match?.[1]) {
      throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
    }

    const row = db
      .prepare(
        `SELECT u.id AS userId, u.couple_id AS coupleId, u.name AS name
         FROM tokens t
         JOIN devices d ON d.id = t.device_id
         JOIN users u ON u.id = d.user_id
         WHERE t.token_hash = ?`,
      )
      .get(hashSecret(match[1])) as AuthContext | undefined;

    if (!row) {
      throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
    }
    request.auth = row;
  };
}
