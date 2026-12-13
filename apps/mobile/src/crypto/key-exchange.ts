import type { SodiumCore } from './cipher';

/**
 * Formato do QR de troca de chave no pareamento presencial. A chave viaja só de um celular
 * para o outro, por QR, e nunca passa pelo servidor.
 */
export const KEY_QR_PREFIX = 'lj-vault-key:v1:';

const KEY_LENGTH = 32;

export function encodeKeyPayload(sodium: SodiumCore, key: Uint8Array): string {
  if (key.length !== KEY_LENGTH) {
    throw new Error('chave com tamanho inválido');
  }
  return `${KEY_QR_PREFIX}${sodium.to_base64(key)}`;
}

/** Lê o QR escaneado. Devolve undefined se não for uma chave válida deste formato. */
export function decodeKeyPayload(sodium: SodiumCore, text: string): Uint8Array | undefined {
  if (!text.startsWith(KEY_QR_PREFIX)) {
    return undefined;
  }
  try {
    const key = sodium.from_base64(text.slice(KEY_QR_PREFIX.length));
    return key.length === KEY_LENGTH ? key : undefined;
  } catch {
    return undefined;
  }
}
