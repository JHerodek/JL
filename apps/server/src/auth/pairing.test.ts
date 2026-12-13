import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';

import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { hashSecret } from './crypto.js';
import { AppError } from './errors.js';
import { PAIRING_CODE_TTL_MS, joinPairing, startPairing } from './pairing.js';

const START = new Date('2026-12-12T12:00:00.000Z');
const clockAt = (date: Date) => ({ now: () => date });

function errorOf(fn: () => unknown): AppError {
  try {
    fn();
  } catch (error) {
    if (error instanceof AppError) {
      return error;
    }
    throw error;
  }
  throw new Error('esperava um AppError');
}

describe('pareamento', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db);
  });

  afterEach(() => {
    db.close();
  });

  it('o primeiro aparelho cria o casal e recebe token e código de 6 dígitos', () => {
    const result = startPairing(db, 'Ana', clockAt(START));

    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.pairingCode).toMatch(/^\d{6}$/);
    expect(new Date(result.expiresAt).getTime()).toBe(START.getTime() + PAIRING_CODE_TTL_MS);
    expect(db.prepare('SELECT COUNT(*) AS total FROM couples').get()).toEqual({ total: 1 });
  });

  it('guarda token e código só como hash, nunca em texto puro', () => {
    const { token, pairingCode } = startPairing(db, 'Ana', clockAt(START));

    const stored = db
      .prepare<[], { value: string }>(
        `SELECT token_hash AS value FROM tokens
         UNION ALL SELECT code_hash AS value FROM pairing_codes`,
      )
      .all()
      .map((row) => row.value);
    expect(stored).toContain(hashSecret(token));
    expect(stored).toContain(hashSecret(pairingCode));
    expect(stored).not.toContain(token);
    expect(stored).not.toContain(pairingCode);
  });

  it('recusa criar outro casal quando já existe um', () => {
    startPairing(db, 'Ana', clockAt(START));

    const error = errorOf(() => startPairing(db, 'Outra', clockAt(START)));
    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('COUPLE_ALREADY_EXISTS');
  });

  it('o segundo aparelho entra com o código e o casal fica com duas pessoas', () => {
    const { pairingCode } = startPairing(db, 'Ana', clockAt(START));

    const joined = joinPairing(
      db,
      { code: pairingCode, name: 'João' },
      clockAt(new Date(START.getTime() + 60_000)),
    );

    expect(joined.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(db.prepare('SELECT COUNT(*) AS total FROM users').get()).toEqual({ total: 2 });
  });

  it('recusa código já usado', () => {
    const { pairingCode } = startPairing(db, 'Ana', clockAt(START));
    joinPairing(db, { code: pairingCode, name: 'João' }, clockAt(START));

    const error = errorOf(() =>
      joinPairing(db, { code: pairingCode, name: 'Outro' }, clockAt(START)),
    );
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('INVALID_PAIRING_CODE');
  });

  it('recusa código expirado após 10 minutos', () => {
    const { pairingCode } = startPairing(db, 'Ana', clockAt(START));
    const later = new Date(START.getTime() + PAIRING_CODE_TTL_MS);

    const error = errorOf(() =>
      joinPairing(db, { code: pairingCode, name: 'João' }, clockAt(later)),
    );
    expect(error.statusCode).toBe(410);
    expect(error.code).toBe('PAIRING_CODE_EXPIRED');
  });

  it('recusa código desconhecido', () => {
    startPairing(db, 'Ana', clockAt(START));

    const error = errorOf(() => joinPairing(db, { code: '000000', name: 'João' }, clockAt(START)));
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('INVALID_PAIRING_CODE');
  });

  it('recusa um terceiro aparelho quando o casal já tem duas pessoas', () => {
    const { pairingCode } = startPairing(db, 'Ana', clockAt(START));
    joinPairing(db, { code: pairingCode, name: 'João' }, clockAt(START));

    // Código válido e não usado, inserido direto: o casal já está completo.
    db.prepare(
      'INSERT INTO pairing_codes (id, couple_id, code_hash, expires_at, used_at) VALUES (?, (SELECT id FROM couples LIMIT 1), ?, ?, NULL)',
    ).run(
      'extra',
      hashSecret('123456'),
      new Date(START.getTime() + PAIRING_CODE_TTL_MS).toISOString(),
    );

    const error = errorOf(() =>
      joinPairing(db, { code: '123456', name: 'Terceiro' }, clockAt(START)),
    );
    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('COUPLE_FULL');
  });
});
