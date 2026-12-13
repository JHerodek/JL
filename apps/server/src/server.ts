import { buildApp } from './app.js';
import { readConfig } from './config.js';
import { openDatabase } from './db/open.js';
import { runMigrations } from './db/migrate.js';
import { createFcmSender, readServiceAccount } from './push/fcm.js';

async function main(): Promise<void> {
  const config = readConfig();
  const db = openDatabase(config.databasePath);
  runMigrations(db);

  const push = config.fcmServiceAccountPath
    ? createFcmSender({ serviceAccount: readServiceAccount(config.fcmServiceAccountPath) })
    : undefined;
  if (!push) {
    console.warn('Push desligado: defina FCM_SERVICE_ACCOUNT_PATH para avisar o outro celular.');
  }

  const app = await buildApp({ db, mediaDir: config.mediaDir, ...(push ? { push } : {}) });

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
