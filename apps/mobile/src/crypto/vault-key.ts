import type { SodiumCore } from './cipher';
import { decodeKeyPayload } from './key-exchange';
import { createVaultKeyStore, type SecretStore } from './key-store';

/**
 * Devolve a chave do casal guardada no aparelho. Se ainda não existir, gera uma nova
 * (32 bytes aleatórios) e guarda. A chave só sai daqui para o QR presencial.
 */
export async function loadOrCreateVaultKey(
  store: SecretStore,
  sodium: SodiumCore,
): Promise<Uint8Array> {
  const keyStore = createVaultKeyStore(store, sodium);
  const existing = await keyStore.load();
  if (existing) {
    return existing;
  }
  const key = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES);
  await keyStore.save(key);
  return key;
}

/** Troca a chave guardada pela recebida pelo QR (pareamento presencial). */
export async function replaceVaultKey(
  store: SecretStore,
  sodium: SodiumCore,
  key: Uint8Array,
): Promise<void> {
  await createVaultKeyStore(store, sodium).save(key);
}

/**
 * Lê o texto de um QR escaneado e, se for uma chave válida, troca a chave guardada.
 * Devolve false para QR de outro formato, sem alterar nada.
 */
export async function acceptScannedVaultKey(
  store: SecretStore,
  sodium: SodiumCore,
  text: string,
): Promise<boolean> {
  const key = decodeKeyPayload(sodium, text);
  if (!key) {
    return false;
  }
  await replaceVaultKey(store, sodium, key);
  return true;
}
