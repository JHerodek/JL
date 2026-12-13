import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Fix } from './send-policy';

/**
 * Estado da localização no aparelho: se o compartilhamento está pausado e a última posição
 * enviada (para o critério de envio). Guarda só isso; nada de histórico (privacy.md).
 */
const PAUSED_KEY = 'lj.location.paused.v1';
const LAST_KEY = 'lj.location.last.v1';

export async function isLocationPaused(): Promise<boolean> {
  return (await AsyncStorage.getItem(PAUSED_KEY)) === '1';
}

export async function setLocationPaused(paused: boolean): Promise<void> {
  await AsyncStorage.setItem(PAUSED_KEY, paused ? '1' : '0');
}

export async function readLastSent(): Promise<Fix | undefined> {
  return parseFix(await AsyncStorage.getItem(LAST_KEY));
}

export async function writeLastSent(fix: Fix): Promise<void> {
  await AsyncStorage.setItem(LAST_KEY, JSON.stringify(fix));
}

/** Lê a última posição guardada; devolve undefined se estiver corrompida. */
export function parseFix(raw: string | null): Fix | undefined {
  if (!raw) {
    return undefined;
  }
  try {
    const value = JSON.parse(raw) as Partial<Fix>;
    if (
      typeof value.latitude === 'number' &&
      typeof value.longitude === 'number' &&
      typeof value.takenAt === 'number'
    ) {
      return { latitude: value.latitude, longitude: value.longitude, takenAt: value.takenAt };
    }
  } catch {
    // Dado corrompido: trata como se nada tivesse sido enviado.
  }
  return undefined;
}
