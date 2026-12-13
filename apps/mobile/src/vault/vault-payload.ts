/**
 * Conteúdo de uma mensagem da área +18, como fica DENTRO do envelope cifrado. O servidor não
 * vê nada disto: só o envelope. A foto fica no servidor como bytes cifrados; o nonce dela
 * vem aqui, junto do id.
 */
export const VAULT_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type VaultPhotoMimeType = (typeof VAULT_PHOTO_MIME_TYPES)[number];

export type VaultPayload =
  | { type: 'text'; text: string }
  | { type: 'photo'; mediaId: string; nonce: string; mimeType: VaultPhotoMimeType };

export function encodeVaultPayload(payload: VaultPayload): string {
  return JSON.stringify(payload);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Lê o conteúdo decifrado. Devolve undefined para qualquer coisa fora do formato. */
export function decodeVaultPayload(json: string): VaultPayload | undefined {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (!isRecord(value)) {
    return undefined;
  }
  if (value.type === 'text' && typeof value.text === 'string') {
    return { type: 'text', text: value.text };
  }
  if (
    value.type === 'photo' &&
    typeof value.mediaId === 'string' &&
    typeof value.nonce === 'string' &&
    typeof value.mimeType === 'string' &&
    (VAULT_PHOTO_MIME_TYPES as readonly string[]).includes(value.mimeType)
  ) {
    return {
      type: 'photo',
      mediaId: value.mediaId,
      nonce: value.nonce,
      mimeType: value.mimeType as VaultPhotoMimeType,
    };
  }
  return undefined;
}
