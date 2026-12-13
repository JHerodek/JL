import type { FastifyRequest } from 'fastify';
import type { Database } from 'better-sqlite3';

import { AppError } from './errors.js';
import { hashSecret } from './crypto.js';

/** Quem está autenticado numa requisição REST ou numa conexão Socket.IO. */
export interface AuthContext {
  deviceId: string;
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

/** Confere um token em texto puro com o hash guardado. Devolve undefined se não existir. */
export function authenticateToken(db: Database, token: string): AuthContext | undefined {
  const row = db
    .prepare(
      `SELECT d.id AS deviceId, u.id AS userId, u.couple_id AS coupleId, u.name AS name
       FROM tokens t
       JOIN devices d ON d.id = t.device_id
       JOIN users u ON u.id = d.user_id
       WHERE t.token_hash = ?`,
    )
    .get(hashSecret(token)) as AuthContext | undefined;
  return row;
}

/**
 * Exige `Authorization: Bearer <token>` válido. Sem token ou com token desconhecido,
 * responde 401 (sem dizer qual dos dois).
 */
export function requireAuth(db: Database) {
  return async function authenticate(request: FastifyRequest): Promise<void> {
    const match = BEARER.exec(request.headers.authorization ?? '');
    const context = match?.[1] ? authenticateToken(db, match[1]) : undefined;
    if (!context) {
      throw new AppError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
    }
    request.auth = context;
  };
}
