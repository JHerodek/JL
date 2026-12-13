/** Dependências do registro: permissão, token do aparelho e envio do token ao servidor. */
export interface PushDeps {
  requestPermission(): Promise<boolean>;
  /** Token FCM do aparelho, ou undefined se o aparelho não der um (ex.: sem Google Play). */
  getToken(): Promise<string | undefined>;
  saveToken(token: string): Promise<void>;
}

export type PushRegistrationResult = 'registered' | 'denied' | 'unavailable' | 'failed';

/**
 * Pede permissão, pega o token FCM e manda ao servidor. Se o envio falhar, devolve
 * `failed`: a próxima abertura da tela tenta de novo.
 */
export async function registerPushToken(deps: PushDeps): Promise<PushRegistrationResult> {
  if (!(await deps.requestPermission())) {
    return 'denied';
  }
  const token = await deps.getToken();
  if (!token) {
    return 'unavailable';
  }
  try {
    await deps.saveToken(token);
    return 'registered';
  } catch {
    return 'failed';
  }
}
