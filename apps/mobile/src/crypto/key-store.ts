import type { SodiumCore } from './cipher';

/** Recorte do expo-secure-store usado aqui (facilita testes com memória). */
export interface SecretStore {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}

/** Nome do item no Keystore. Versão no nome para trocar o formato sem ambiguidade. */
export const VAULT_KEY_NAME = 'lj.vault.key.v1';

/**
 * Guarda a chave do casal só no armazenamento seguro do aparelho (expo-secure-store).
 * Nunca vai para o AsyncStorage, para o servidor, para log ou para git.
 */
export function createVaultKeyStore(store: SecretStore, sodium: SodiumCore) {
  return {
    async load(): Promise<Uint8Array | undefined> {
      const stored = await store.getItemAsync(VAULT_KEY_NAME);
      return stored ? sodium.from_base64(stored) : undefined;
    },
    async save(key: Uint8Array): Promise<void> {
      await store.setItemAsync(VAULT_KEY_NAME, sodium.to_base64(key));
    },
  };
}
