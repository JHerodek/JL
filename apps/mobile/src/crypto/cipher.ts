import {
  cryptoEnvelopeSchema,
  CRYPTO_ALGORITHM,
  CRYPTO_ENVELOPE_VERSION,
  type CryptoEnvelope,
} from '@lj/shared';

/**
 * Subconjunto da API do libsodium usado aqui. O `react-native-libsodium` e o
 * `libsodium-wrappers` têm as mesmas funções, então o mesmo código roda no app e nos testes.
 */
export interface SodiumCore {
  readonly crypto_aead_xchacha20poly1305_ietf_KEYBYTES: number;
  readonly crypto_aead_xchacha20poly1305_ietf_NPUBBYTES: number;
  randombytes_buf(length: number): Uint8Array;
  crypto_aead_xchacha20poly1305_ietf_encrypt(
    message: Uint8Array,
    additionalData: Uint8Array | null,
    secretNonce: null,
    publicNonce: Uint8Array,
    key: Uint8Array,
  ): Uint8Array;
  crypto_aead_xchacha20poly1305_ietf_decrypt(
    secretNonce: null,
    ciphertext: Uint8Array,
    additionalData: Uint8Array | null,
    publicNonce: Uint8Array,
    key: Uint8Array,
  ): Uint8Array;
  readonly base64_variants: { readonly ORIGINAL: number };
  to_base64(input: Uint8Array, variant?: number): string;
  from_base64(input: string): Uint8Array;
  from_string(input: string): Uint8Array;
  to_string(input: Uint8Array): string;
}

/** Erro de cifra: envelope inválido, chave errada ou conteúdo adulterado. Não diz qual. */
export class VaultCryptoError extends Error {
  constructor(message = 'Não foi possível abrir o conteúdo cifrado.') {
    super(message);
    this.name = 'VaultCryptoError';
  }
}

/** Domínio da cifra: amarra o envelope à área +18, para não aceitar dado de outro uso. */
const ASSOCIATED_DATA_LABEL = 'lj-vault-v1';

/**
 * Cifra da área +18 (XChaCha20-Poly1305). Cada envelope usa um nonce novo. A chave tem
 * 32 bytes e nunca sai do aparelho.
 */
export function createVaultCipher(sodium: SodiumCore) {
  const keyBytes = sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES;
  const nonceBytes = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
  const associated = sodium.from_string(ASSOCIATED_DATA_LABEL);

  function checkKey(key: Uint8Array): void {
    if (key.length !== keyBytes) {
      throw new VaultCryptoError('Chave da área +18 com tamanho inválido.');
    }
  }

  function sealBytes(key: Uint8Array, plain: Uint8Array): CryptoEnvelope {
    checkKey(key);
    const nonce = sodium.randombytes_buf(nonceBytes);
    const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plain,
      associated,
      null,
      nonce,
      key,
    );
    return {
      v: CRYPTO_ENVELOPE_VERSION,
      alg: CRYPTO_ALGORITHM,
      nonce: sodium.to_base64(nonce),
      ciphertext: sodium.to_base64(ciphertext),
    };
  }

  function openBytes(key: Uint8Array, envelope: unknown): Uint8Array {
    checkKey(key);
    const parsed = cryptoEnvelopeSchema.safeParse(envelope);
    if (!parsed.success) {
      throw new VaultCryptoError('Envelope cifrado inválido.');
    }
    try {
      return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        sodium.from_base64(parsed.data.ciphertext),
        associated,
        sodium.from_base64(parsed.data.nonce),
        key,
      );
    } catch {
      throw new VaultCryptoError();
    }
  }

  return {
    /** Chave nova de 32 bytes (só para o pareamento inicial). */
    generateKey(): Uint8Array {
      return sodium.randombytes_buf(keyBytes);
    },
    sealText(key: Uint8Array, text: string): CryptoEnvelope {
      return sealBytes(key, sodium.from_string(text));
    },
    openText(key: Uint8Array, envelope: unknown): string {
      return sodium.to_string(openBytes(key, envelope));
    },
    sealBytes,
    openBytes,
  };
}

export type VaultCipher = ReturnType<typeof createVaultCipher>;
