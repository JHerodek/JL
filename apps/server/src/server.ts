import { buildApp } from './app.js';
import { readConfig } from './config.js';
import { openDatabase } from './db/open.js';
import { runMigrations } from './db/migrate.js';

async function main(): Promise<void> {
  const config = readConfig();
  const db = openDatabase(config.databasePath);
  runMigrations(db);

  const app = await buildApp({ db, mediaDir: config.mediaDir });

  const shutdown = async (): Promise<void> => {
    await app.close();
    db.close();
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());

  await app.listen({ host: config.host, port: config.port });
}

main().catch((error: unknown) => {
  console.error('Falha ao iniciar o servidor:', error);
  process.exit(1);
});
