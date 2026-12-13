import sodium from 'libsodium-wrappers';

import type { SodiumCore } from './cipher';
import { decodeKeyPayload, encodeKeyPayload, KEY_QR_PREFIX } from './key-exchange';
import { VAULT_KEY_NAME, type SecretStore } from './key-store';
import { acceptScannedVaultKey, loadOrCreateVaultKey, replaceVaultKey } from './vault-key';

let core: SodiumCore;

beforeAll(async () => {
  await sodium.ready;
  core = sodium as unknown as SodiumCore;
});

function memoryStore(): SecretStore & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    async getItemAsync(key) {
      return items.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      items.set(key, value);
    },
  };
}

describe('chave do casal', () => {
  it('gera uma chave de 32 bytes na primeira vez e reaproveita nas seguintes', async () => {
    const store = memoryStore();

    const first = await loadOrCreateVaultKey(store, core);
    const second = await loadOrCreateVaultKey(store, core);

    expect(first).toHaveLength(32);
    expect(second).toEqual(first);
    expect(store.items.has(VAULT_KEY_NAME)).toBe(true);
  });

  it('guarda a chave só no store seguro, em base64, e não em texto puro', async () => {
    const store = memoryStore();
    const key = await loadOrCreateVaultKey(store, core);

    const stored = store.items.get(VAULT_KEY_NAME) ?? '';

    expect(stored).toBe(core.to_base64(key));
  });

  it('troca a chave guardada pela recebida no QR', async () => {
    const store = memoryStore();
    await loadOrCreateVaultKey(store, core);
    const received = core.randombytes_buf(32);

    await replaceVaultKey(store, core, received);

    expect(await loadOrCreateVaultKey(store, core)).toEqual(received);
  });
});

describe('QR de troca de chave', () => {
  it('a chave vai e volta pelo QR', async () => {
    const key = core.randombytes_buf(32);

    const text = encodeKeyPayload(core, key);

    expect(text.startsWith(KEY_QR_PREFIX)).toBe(true);
    expect(decodeKeyPayload(core, text)).toEqual(key);
  });

  it('rejeita QR de outro formato, base64 inválido ou tamanho errado', () => {
    expect(decodeKeyPayload(core, 'https://exemplo.invalido')).toBeUndefined();
    expect(decodeKeyPayload(core, `${KEY_QR_PREFIX}!!!`)).toBeUndefined();
    expect(
      decodeKeyPayload(core, `${KEY_QR_PREFIX}${core.to_base64(core.randombytes_buf(16))}`),
    ).toBeUndefined();
  });

  it('não gera QR com chave de tamanho errado', () => {
    expect(() => encodeKeyPayload(core, core.randombytes_buf(16))).toThrow();
  });
});

describe('leitura do QR no pareamento', () => {
  it('aceita a chave do QR do outro celular e guarda', async () => {
    const store = memoryStore();
    const other = core.randombytes_buf(32);

    const accepted = await acceptScannedVaultKey(store, core, encodeKeyPayload(core, other));

    expect(accepted).toBe(true);
    expect(await loadOrCreateVaultKey(store, core)).toEqual(other);
  });

  it('recusa QR inválido sem trocar a chave guardada', async () => {
    const store = memoryStore();
    const current = await loadOrCreateVaultKey(store, core);

    const accepted = await acceptScannedVaultKey(store, core, 'https://exemplo.invalido');

    expect(accepted).toBe(false);
    expect(await loadOrCreateVaultKey(store, core)).toEqual(current);
  });
});
