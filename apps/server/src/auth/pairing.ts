import { randomUUID } from 'node:crypto';

import type { Database } from 'better-sqlite3';
import type { StartPairingResponse, JoinPairingResponse } from '@lj/shared';

import { AppError } from './errors.js';
import { generatePairingCode, generateToken, hashSecret } from './crypto.js';

/** Validade do código de pareamento. */
export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;

/** Um casal tem exatamente duas pessoas. */
const MAX_USERS_PER_COUPLE = 2;

/**
 * Tabelas com `couple_id`, na ordem em que podem ser apagadas. `messages` vem antes de `media`
 * porque aponta para ela; tudo vem antes de `users` e `couples`.
 */
const COUPLE_SCOPED_TABLES = [
  'messages',
  'vault_messages',
  'media',
  'vault_media',
  'drawing_strokes',
  'locations',
  'sos_alerts',
  'couple_start_dates',
  'special_dates',
  'list_items',
  'appointments',
  'moods',
  'pairing_codes',
] as const;

export interface PairingOptions {
  now: () => Date;
}

/**
 * Primeiro aparelho: cria o casal, a pessoa, o aparelho e o token, e gera o código
 * para o segundo aparelho. Recusado se já existir casal (não há cadastro público), exceto
 * quando o casal existente é um pareamento que não terminou (ver `findAbandonedCouple`).
 */
export function startPairing(
  db: Database,
  name: string,
  { now }: PairingOptions,
): StartPairingResponse {
  const createdAt = now();

  return db.transaction((): StartPairingResponse => {
    const existing = db.prepare('SELECT COUNT(*) AS total FROM couples').get() as { total: number };
    if (existing.total > 0) {
      const abandoned = findAbandonedCouple(db, createdAt);
      if (abandoned === undefined) {
        throw new AppError(409, 'COUPLE_ALREADY_EXISTS', 'Este servidor já tem um casal pareado.');
      }
      deleteCouple(db, abandoned);
    }

    const coupleId = randomUUID();
    const userId = randomUUID();
    const token = generateToken();
    const code = generatePairingCode();
    const expiresAt = new Date(createdAt.getTime() + PAIRING_CODE_TTL_MS);

    db.prepare('INSERT INTO couples (id, created_at) VALUES (?, ?)').run(
      coupleId,
      createdAt.toISOString(),
    );
    insertPerson(db, { userId, coupleId, name, token, createdAt });
    db.prepare(
      'INSERT INTO pairing_codes (id, couple_id, code_hash, expires_at, used_at) VALUES (?, ?, ?, ?, NULL)',
    ).run(randomUUID(), coupleId, hashSecret(code), expiresAt.toISOString());

    return { token, pairingCode: code, expiresAt: expiresAt.toISOString() };
  })();
}

/**
 * Segundo aparelho: usa o código (uso único, expira em 10 min) para entrar no casal.
 * Recusado se o código for inválido ou já usado, expirado, ou se o casal já tiver duas pessoas.
 */
export function joinPairing(
  db: Database,
  input: { code: string; name: string },
  { now }: PairingOptions,
): JoinPairingResponse {
  const at = now();

  return db.transaction((): JoinPairingResponse => {
    const row = db
      .prepare(
        'SELECT id, couple_id AS coupleId, expires_at AS expiresAt, used_at AS usedAt FROM pairing_codes WHERE code_hash = ?',
      )
      .get(hashSecret(input.code)) as
      { id: string; coupleId: string; expiresAt: string; usedAt: string | null } | undefined;

    if (!row || row.usedAt !== null) {
      throw new AppError(400, 'INVALID_PAIRING_CODE', 'Código de pareamento inválido ou já usado.');
    }
    if (new Date(row.expiresAt).getTime() <= at.getTime()) {
      throw new AppError(410, 'PAIRING_CODE_EXPIRED', 'Código de pareamento expirado.');
    }

    const members = db
      .prepare('SELECT COUNT(*) AS total FROM users WHERE couple_id = ?')
      .get(row.coupleId) as { total: number };
    if (members.total >= MAX_USERS_PER_COUPLE) {
      throw new AppError(409, 'COUPLE_FULL', 'Este casal já está completo.');
    }

    const userId = randomUUID();
    const token = generateToken();
    insertPerson(db, { userId, coupleId: row.coupleId, name: input.name, token, createdAt: at });
    db.prepare('UPDATE pairing_codes SET used_at = ? WHERE id = ?').run(at.toISOString(), row.id);

    return { token };
  })();
}

/**
 * Pareamento que não terminou: o único casal tem só uma pessoa e nenhum código válido
 * (código expirado ou resposta do `/pairing/start` perdida). Só nesse caso o casal pode ser refeito.
 */
function findAbandonedCouple(db: Database, at: Date): string | undefined {
  const couples = db.prepare('SELECT id FROM couples').all() as { id: string }[];
  const couple = couples.length === 1 ? couples[0] : undefined;
  if (couple === undefined) {
    return undefined;
  }
  const coupleId = couple.id;

  const members = db
    .prepare('SELECT COUNT(*) AS total FROM users WHERE couple_id = ?')
    .get(coupleId) as { total: number };
  if (members.total !== 1) {
    return undefined;
  }

  const validCodes = db
    .prepare(
      'SELECT COUNT(*) AS total FROM pairing_codes WHERE couple_id = ? AND used_at IS NULL AND expires_at > ?',
    )
    .get(coupleId, at.toISOString()) as { total: number };
  return validCodes.total === 0 ? coupleId : undefined;
}

/** Apaga o casal e tudo que referencia suas pessoas, aparelhos e tokens. Filhos antes de pais. */
function deleteCouple(db: Database, coupleId: string): void {
  const userIds = 'SELECT id FROM users WHERE couple_id = ?';
  const deviceIds = `SELECT id FROM devices WHERE user_id IN (${userIds})`;
  db.prepare(`DELETE FROM push_tokens WHERE device_id IN (${deviceIds})`).run(coupleId);
  db.prepare(`DELETE FROM tokens WHERE device_id IN (${deviceIds})`).run(coupleId);
  db.prepare(`DELETE FROM devices WHERE user_id IN (${userIds})`).run(coupleId);
  for (const table of COUPLE_SCOPED_TABLES) {
    db.prepare(`DELETE FROM ${table} WHERE couple_id = ?`).run(coupleId);
  }
  db.prepare('DELETE FROM users WHERE couple_id = ?').run(coupleId);
  db.prepare('DELETE FROM couples WHERE id = ?').run(coupleId);
}

function insertPerson(
  db: Database,
  input: { userId: string; coupleId: string; name: string; token: string; createdAt: Date },
): void {
  const deviceId = randomUUID();
  const stamp = input.createdAt.toISOString();

  db.prepare('INSERT INTO users (id, couple_id, name, created_at) VALUES (?, ?, ?, ?)').run(
    input.userId,
    input.coupleId,
    input.name,
    stamp,
  );
  db.prepare('INSERT INTO devices (id, user_id, created_at) VALUES (?, ?, ?)').run(
    deviceId,
    input.userId,
    stamp,
  );
  db.prepare('INSERT INTO tokens (id, device_id, token_hash, created_at) VALUES (?, ?, ?, ?)').run(
    randomUUID(),
    deviceId,
    hashSecret(input.token),
    stamp,
  );
}
