import * as SecureStore from 'expo-secure-store';

import type { SecretStore } from './key-store';

/** Adaptador do expo-secure-store para a interface usada pela chave do casal. */
export const expoSecretStore: SecretStore = {
  getItemAsync: (key) => SecureStore.getItemAsync(key),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value),
};
