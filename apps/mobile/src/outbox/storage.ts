import AsyncStorage from '@react-native-async-storage/async-storage';

import type { OutboxItem, OutboxStore } from './outbox';

/**
 * Fila persistida no AsyncStorage, uma chave por pessoa. Guarda só o texto pendente;
 * o token continua no SecureStore.
 */
export function createOutboxStorage(userId: string): OutboxStore {
  const key = `lj.outbox.v1.${userId}`;
  return {
    async load(): Promise<OutboxItem[]> {
      const raw = await AsyncStorage.getItem(key);
      return parseOutbox(raw);
    },
    async save(items: OutboxItem[]): Promise<void> {
      await AsyncStorage.setItem(key, JSON.stringify(items));
    },
  };
}

/** Lê a fila guardada; devolve lista vazia se estiver corrompida. Exportado para testes. */
export function parseOutbox(raw: string | null): OutboxItem[] {
  if (!raw) {
    return [];
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) {
      return [];
    }
    return value.filter(isOutboxItem);
  } catch {
    return [];
  }
}

function isOutboxItem(value: unknown): value is OutboxItem {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.text === 'string' &&
    typeof item.createdAt === 'string'
  );
}
