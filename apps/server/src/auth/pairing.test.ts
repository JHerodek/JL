import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';

import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { authenticateToken } from './auth.js';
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

describe('pareamento que não terminou pode ser refeito', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db);
  });

  afterEach(() => {
    db.close();
  });

  it('código expirado: /pairing/start recria o casal, e o token antigo deixa de autenticar', () => {
    const first = startPairing(db, 'Ana', clockAt(START));
    const later = new Date(START.getTime() + PAIRING_CODE_TTL_MS);
    expect(
      errorOf(() => joinPairing(db, { code: first.pairingCode, name: 'João' }, clockAt(later)))
        .code,
    ).toBe('PAIRING_CODE_EXPIRED');

    const second = startPairing(db, 'Ana', clockAt(later));

    expect(second.token).not.toBe(first.token);
    expect(db.prepare('SELECT COUNT(*) AS total FROM couples').get()).toEqual({ total: 1 });
    expect(db.prepare('SELECT COUNT(*) AS total FROM users').get()).toEqual({ total: 1 });
    expect(authenticateToken(db, first.token)).toBeUndefined();
    expect(authenticateToken(db, second.token)).toMatchObject({ name: 'Ana' });
  });

  it('o casal recriado aceita o pareamento normal com o código novo', () => {
    startPairing(db, 'Ana', clockAt(START));
    const later = new Date(START.getTime() + PAIRING_CODE_TTL_MS);
    const second = startPairing(db, 'Ana', clockAt(later));

    const joined = joinPairing(db, { code: second.pairingCode, name: 'João' }, clockAt(later));

    expect(authenticateToken(db, joined.token)).toMatchObject({ name: 'João' });
    expect(db.prepare('SELECT COUNT(*) AS total FROM users').get()).toEqual({ total: 2 });
  });

  it('a recriação apaga os dados do casal antigo, sem linha órfã', () => {
    const first = startPairing(db, 'Ana', clockAt(START));
    const oldUser = db.prepare('SELECT id FROM users').get() as { id: string };
    const oldCouple = db.prepare('SELECT id FROM couples').get() as { id: string };
    db.prepare(
      'INSERT INTO locations (user_id, couple_id, latitude, longitude, taken_at, updated_at) VALUES (?, ?, -23.55, -46.63, ?, ?)',
    ).run(oldUser.id, oldCouple.id, START.toISOString(), START.toISOString());
    const later = new Date(START.getTime() + PAIRING_CODE_TTL_MS);

    startPairing(db, 'Ana', clockAt(later));

    expect(db.prepare('SELECT COUNT(*) AS total FROM locations').get()).toEqual({ total: 0 });
    expect(
      db.prepare('SELECT COUNT(*) AS total FROM devices WHERE user_id = ?').get(oldUser.id),
    ).toEqual({
      total: 0,
    });
    expect(
      db.prepare('SELECT COUNT(*) AS total FROM couples WHERE id = ?').get(oldCouple.id),
    ).toEqual({
      total: 0,
    });
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(authenticateToken(db, first.token)).toBeUndefined();
  });

  it('código válido pendente: /pairing/start continua dando 409 e o casal fica como está', () => {
    startPairing(db, 'Ana', clockAt(START));

    const error = errorOf(() => startPairing(db, 'Outra', clockAt(START)));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('COUPLE_ALREADY_EXISTS');
    expect(db.prepare('SELECT COUNT(*) AS total FROM users').get()).toEqual({ total: 1 });
  });

  it('casal completo: /pairing/start continua dando 409, mesmo com código expirado', () => {
    const { pairingCode } = startPairing(db, 'Ana', clockAt(START));
    joinPairing(db, { code: pairingCode, name: 'João' }, clockAt(START));
    const later = new Date(START.getTime() + PAIRING_CODE_TTL_MS);

    const error = errorOf(() => startPairing(db, 'Outra', clockAt(later)));

    expect(error.statusCode).toBe(409);
    expect(error.code).toBe('COUPLE_ALREADY_EXISTS');
    expect(db.prepare('SELECT COUNT(*) AS total FROM users').get()).toEqual({ total: 2 });
  });
});
