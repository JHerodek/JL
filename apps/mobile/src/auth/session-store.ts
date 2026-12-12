import * as SecureStore from 'expo-secure-store';

/** Sessão do aparelho. O token é segredo: fica só no armazenamento seguro do Android. */
export interface Session {
  token: string;
  userId: string;
  coupleId: string;
  name: string;
}

const KEY = 'lj.session.v1';

/** Valida o JSON guardado. Devolve null se estiver vazio, corrompido ou incompleto. */
export function parseSession(raw: string | null): Session | null {
  if (!raw) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) {
      return null;
    }
    const { token, userId, coupleId, name } = value as Record<string, unknown>;
    if (
      typeof token === 'string' &&
      typeof userId === 'string' &&
      typeof coupleId === 'string' &&
      typeof name === 'string' &&
      token !== ''
    ) {
      return { token, userId, coupleId, name };
    }
    return null;
  } catch {
    return null;
  }
}

export async function readSession(): Promise<Session | null> {
  return parseSession(await SecureStore.getItemAsync(KEY));
}

export async function writeSession(session: Session): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
