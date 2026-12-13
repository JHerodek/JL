import { CRYPTO_ALGORITHM, CRYPTO_ENVELOPE_VERSION, type CryptoEnvelope } from '@lj/shared';

import { VaultCryptoError, type SodiumCore, createVaultCipher } from '../crypto/cipher';
import {
  decodeVaultPayload,
  encodeVaultPayload,
  type VaultPayload,
  type VaultPhotoMimeType,
} from './vault-payload';

export type VaultCipher = ReturnType<typeof createVaultCipher>;

/** Cifra o texto de uma mensagem da área. */
export function sealVaultText(cipher: VaultCipher, key: Uint8Array, text: string): CryptoEnvelope {
  return cipher.sealText(key, encodeVaultPayload({ type: 'text', text }));
}

/**
 * Cifra os bytes de uma foto. Devolve os bytes cifrados (que vão para o servidor) e o nonce
 * (que vai dentro da mensagem, cifrado de novo).
 */
export function sealVaultPhoto(
  cipher: VaultCipher,
  sodium: SodiumCore,
  key: Uint8Array,
  bytes: Uint8Array,
): { ciphertext: Uint8Array; nonce: string } {
  const envelope = cipher.sealBytes(key, bytes);
  return {
    ciphertext: sodium.from_base64(envelope.ciphertext),
    nonce: envelope.nonce,
  };
}

/** Mensagem de foto: o conteúdo com o id do servidor e o nonce, cifrado no envelope da mensagem. */
export function sealVaultPhotoMessage(
  cipher: VaultCipher,
  key: Uint8Array,
  photo: { mediaId: string; nonce: string; mimeType: VaultPhotoMimeType },
): CryptoEnvelope {
  return cipher.sealText(key, encodeVaultPayload({ type: 'photo', ...photo }));
}

/** Abre a mensagem da área. Chave errada ou envelope adulterado devolve undefined. */
export function openVaultMessage(
  cipher: VaultCipher,
  key: Uint8Array,
  envelope: unknown,
): VaultPayload | undefined {
  try {
    return decodeVaultPayload(cipher.openText(key, envelope));
  } catch (error) {
    if (error instanceof VaultCryptoError) {
      return undefined;
    }
    throw error;
  }
}

/** Abre os bytes de uma foto, com os bytes cifrados baixados do servidor e o nonce da mensagem. */
export function openVaultPhoto(
  cipher: VaultCipher,
  sodium: SodiumCore,
  key: Uint8Array,
  photo: { nonce: string },
  ciphertext: Uint8Array,
): Uint8Array {
  return cipher.openBytes(key, {
    v: CRYPTO_ENVELOPE_VERSION,
    alg: CRYPTO_ALGORITHM,
    nonce: photo.nonce,
    ciphertext: sodium.to_base64(ciphertext),
  });
}

/**
 * Foto para exibir: data URI em base64 padrão, montada só em memória. Nada vai para disco
 * nem para a galeria (privacy.md).
 */
export function photoDataUri(
  sodium: SodiumCore,
  mimeType: VaultPhotoMimeType,
  bytes: Uint8Array,
): string {
  return `data:${mimeType};base64,${sodium.to_base64(bytes, sodium.base64_variants.ORIGINAL)}`;
}
