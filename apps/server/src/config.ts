export interface ServerConfig {
  host: string;
  port: number;
  databasePath: string;
  mediaDir: string;
  /** Arquivo JSON da conta de serviço do Firebase. Sem ele, o push fica desligado. */
  fcmServiceAccountPath?: string;
}

/**
 * Lê a configuração das variáveis de ambiente (ver .env.example).
 * Valores padrão servem para desenvolvimento local; segredos não entram aqui.
 */
export function readConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number(env.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválida: ${env.PORT ?? ''}`);
  }

  return {
    host: env.HOST ?? '0.0.0.0',
    port,
    databasePath: env.DATABASE_PATH ?? 'data/lj.db',
    mediaDir: env.MEDIA_DIR ?? 'data/media',
    ...(env.FCM_SERVICE_ACCOUNT_PATH
      ? { fcmServiceAccountPath: env.FCM_SERVICE_ACCOUNT_PATH }
      : {}),
  };
}
