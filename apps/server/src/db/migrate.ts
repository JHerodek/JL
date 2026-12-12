import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Database } from 'better-sqlite3';

/** Pasta com os arquivos `NNNN_nome.sql`, em ordem. Em dist/, o build copia para cá. */
export const MIGRATIONS_DIR = fileURLToPath(new URL('./migrations', import.meta.url));

const MIGRATION_FILE = /^\d{4}_[a-z0-9_]+\.sql$/;

/**
 * Aplica as migrações pendentes, cada uma numa transação. Já aplicadas são
 * registradas em `schema_migrations` e não rodam de novo. Devolve os ids aplicados nesta chamada.
 */
export function runMigrations(db: Database, dir: string = MIGRATIONS_DIR): string[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);

  const applied = new Set(
    db
      .prepare<[], { id: string }>('SELECT id FROM schema_migrations')
      .all()
      .map((row) => row.id),
  );

  const files = readdirSync(dir)
    .filter((name) => MIGRATION_FILE.test(name))
    .sort();

  const ran: string[] = [];
  for (const file of files) {
    const id = file.replace(/\.sql$/, '');
    if (applied.has(id)) {
      continue;
    }

    const sql = readFileSync(join(dir, file), 'utf8');
    const apply = db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)').run(
        id,
        new Date().toISOString(),
      );
    });
    apply();
    ran.push(id);
  }

  return ran;
}
