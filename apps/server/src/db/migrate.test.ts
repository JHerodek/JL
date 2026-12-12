import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';

import { MIGRATIONS_DIR, runMigrations } from './migrate.js';
import { openDatabase } from './open.js';

/** Quantas migrações existem no projeto: o teste não precisa mudar a cada nova tarefa. */
const EXPECTED_MIGRATIONS = readdirSync(MIGRATIONS_DIR).filter((name) =>
  name.endsWith('.sql'),
).length;

function tableNames(db: Database.Database): string[] {
  return db
    .prepare<[], { name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => row.name);
}

describe('runMigrations', () => {
  let workDir: string;
  let db: Database.Database;

  beforeEach(() => {
    workDir = mkdtempSync(join(tmpdir(), 'lj-migrate-'));
    db = openDatabase(join(workDir, 'test.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(workDir, { recursive: true, force: true });
  });

  it('aplica as migrações do projeto num banco temporário', () => {
    const ran = runMigrations(db);

    expect(ran).toHaveLength(EXPECTED_MIGRATIONS);
    expect(ran[0]).toBe('0001_base');
    expect(tableNames(db)).toEqual(
      expect.arrayContaining([
        'app_meta',
        'schema_migrations',
        'couples',
        'users',
        'tokens',
        'messages',
      ]),
    );
  });

  it('não reaplica migrações já registradas', () => {
    runMigrations(db);

    expect(runMigrations(db)).toEqual([]);
    const row = db
      .prepare<[], { total: number }>('SELECT COUNT(*) AS total FROM schema_migrations')
      .get();
    expect(row?.total).toBe(EXPECTED_MIGRATIONS);
  });

  it('desfaz a migração que falha e mantém as anteriores', () => {
    const dir = join(workDir, 'migrations');
    mkdirSync(dir);
    writeFileSync(join(dir, '0001_ok.sql'), 'CREATE TABLE ok_table (id INTEGER);');
    writeFileSync(
      join(dir, '0002_broken.sql'),
      'CREATE TABLE half_table (id INTEGER); SELECT * FROM missing_table;',
    );

    expect(() => runMigrations(db, dir)).toThrow();

    const tables = tableNames(db);
    expect(tables).toContain('ok_table');
    expect(tables).not.toContain('half_table');
    const row = db.prepare<[], { id: string }>('SELECT id FROM schema_migrations').all();
    expect(row.map((r) => r.id)).toEqual(['0001_ok']);
  });
});
