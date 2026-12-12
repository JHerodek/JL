/**
 * Endereço do servidor, vindo de EXPO_PUBLIC_API_URL (ver .env.example).
 * Sem barra no fim. Lança erro claro se estiver vazio.
 */
export function readApiUrl(value: string | undefined): string {
  const trimmed = value?.trim().replace(/\/+$/, '') ?? '';
  if (trimmed === '') {
    throw new Error('EXPO_PUBLIC_API_URL não configurado');
  }
  return trimmed;
}

export const API_URL = (): string => readApiUrl(process.env.EXPO_PUBLIC_API_URL);
