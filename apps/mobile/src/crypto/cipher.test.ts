import sodium from 'libsodium-wrappers';

import { createVaultCipher, VaultCryptoError, type SodiumCore } from './cipher';
import { decodeKeyPayload, encodeKeyPayload } from './key-exchange';
import { createVaultKeyStore, VAULT_KEY_NAME, type SecretStore } from './key-store';

let core: SodiumCore;

beforeAll(async () => {
  await sodium.ready;
  core = sodium as unknown as SodiumCore;
});

describe('cifra da área +18', () => {
  it('texto vai e volta igual com a mesma chave', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();

    const envelope = cipher.sealText(key, 'mensagem secreta ção ✓');

    expect(cipher.openText(key, envelope)).toBe('mensagem secreta ção ✓');
  });

  it('arquivo (bytes) vai e volta igual', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const data = new Uint8Array([0, 1, 2, 250, 251, 252]);

    const envelope = cipher.sealBytes(key, data);

    expect(cipher.openBytes(key, envelope)).toEqual(data);
  });

  it('o envelope enviado ao servidor não contém o texto puro', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const plain = 'segredo-do-casal-ficticio';

    const wire = JSON.stringify(cipher.sealText(key, plain));

    expect(wire).not.toContain(plain);
    expect(wire).not.toContain(core.to_base64(core.from_string(plain)));
  });

  it('cada envelope usa um nonce novo, mesmo para o mesmo texto', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();

    const first = cipher.sealText(key, 'igual');
    const second = cipher.sealText(key, 'igual');

    expect(first.nonce).not.toBe(second.nonce);
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it('chave errada não abre (VaultCryptoError)', () => {
    const cipher = createVaultCipher(core);
    const envelope = cipher.sealText(cipher.generateKey(), 'oi');

    expect(() => cipher.openText(cipher.generateKey(), envelope)).toThrow(VaultCryptoError);
  });

  it('conteúdo adulterado não abre (VaultCryptoError)', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const envelope = cipher.sealText(key, 'oi');
    const tampered = { ...envelope, ciphertext: flipLastChar(envelope.ciphertext) };

    expect(() => cipher.openText(key, tampered)).toThrow(VaultCryptoError);
  });

  it('envelope de formato errado é recusado (VaultCryptoError)', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();

    expect(() => cipher.openText(key, { texto: 'puro' })).toThrow(VaultCryptoError);
    expect(() => cipher.openText(key, 'texto puro')).toThrow(VaultCryptoError);
  });

  it('chave com tamanho errado é recusada antes de cifrar', () => {
    const cipher = createVaultCipher(core);

    expect(() => cipher.sealText(new Uint8Array(16), 'oi')).toThrow(VaultCryptoError);
  });
});

describe('guarda da chave', () => {
  function memorySecretStore(): SecretStore & { values: Map<string, string> } {
    const values = new Map<string, string>();
    return {
      values,
      async getItemAsync(key) {
        return values.get(key) ?? null;
      },
      async setItemAsync(key, value) {
        values.set(key, value);
      },
    };
  }

  it('salva e carrega a chave pelo armazenamento seguro, sob o nome da versão', async () => {
    const store = memorySecretStore();
    const keys = createVaultKeyStore(store, core);
    const key = createVaultCipher(core).generateKey();

    await keys.save(key);
    const loaded = await keys.load();

    expect(store.values.has(VAULT_KEY_NAME)).toBe(true);
    expect(loaded).toEqual(key);
  });

  it('sem chave salva, devolve undefined', async () => {
    const keys = createVaultKeyStore(memorySecretStore(), core);

    await expect(keys.load()).resolves.toBeUndefined();
  });
});

describe('QR de troca de chave', () => {
  it('a chave vai e volta pelo formato do QR', () => {
    const key = createVaultCipher(core).generateKey();

    const payload = encodeKeyPayload(core, key);

    expect(payload.startsWith('lj-vault-key:v1:')).toBe(true);
    expect(decodeKeyPayload(core, payload)).toEqual(key);
  });

  it('QR de outro formato ou chave de tamanho errado é ignorado', () => {
    expect(decodeKeyPayload(core, 'https://exemplo.test')).toBeUndefined();
    expect(
      decodeKeyPayload(core, `lj-vault-key:v1:${core.to_base64(new Uint8Array(8))}`),
    ).toBeUndefined();
    expect(decodeKeyPayload(core, 'lj-vault-key:v1:@@@')).toBeUndefined();
  });
});

/** Troca o último caractere do base64 por outro válido, garantindo que o texto mudou. */
function flipLastChar(text: string): string {
  const last = text.at(-1);
  const replacement = last === 'A' ? 'B' : 'A';
  return text.slice(0, -1) + replacement;
}
