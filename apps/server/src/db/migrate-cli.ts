import { readConfig } from '../config.js';
import { openDatabase } from './open.js';
import { runMigrations } from './migrate.js';

const config = readConfig();
const db = openDatabase(config.databasePath);

try {
  const ran = runMigrations(db);
  console.log(
    ran.length === 0 ? 'Nenhuma migração pendente.' : `Migrações aplicadas: ${ran.join(', ')}`,
  );
} finally {
  db.close();
}
