import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseVaultQueue, type VaultQueueItem, type VaultQueueStore } from './vault-queue';

/**
 * Fila da área no AsyncStorage, uma chave por pessoa. Guarda só envelopes cifrados (o texto e a
 * mídia já estão cifrados); a chave da área continua no SecureStore.
 */
export function createVaultQueueStorage(userId: string): VaultQueueStore {
  const key = `lj.vault-queue.v1.${userId}`;
  return {
    async load(): Promise<VaultQueueItem[]> {
      return parseVaultQueue(await AsyncStorage.getItem(key));
    },
    async save(items: VaultQueueItem[]): Promise<void> {
      await AsyncStorage.setItem(key, JSON.stringify(items));
    },
  };
}
