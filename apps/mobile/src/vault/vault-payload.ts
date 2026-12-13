/**
 * Conteúdo de uma mensagem da área +18, como fica DENTRO do envelope cifrado. O servidor não
 * vê nada disto: só o envelope. Foto, áudio e vídeo ficam no servidor como bytes cifrados; o
 * nonce de cada um vem aqui, junto do id.
 */
export const VAULT_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const VAULT_AUDIO_MIME_TYPES = ['audio/mp4', 'audio/aac', 'audio/ogg'] as const;
export const VAULT_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const;

export type VaultPhotoMimeType = (typeof VAULT_PHOTO_MIME_TYPES)[number];
export type VaultAudioMimeType = (typeof VAULT_AUDIO_MIME_TYPES)[number];
export type VaultVideoMimeType = (typeof VAULT_VIDEO_MIME_TYPES)[number];

/** Anexo cifrado no servidor: o id é do servidor e o nonce abre os bytes baixados. */
export type VaultAttachment =
  | { type: 'photo'; mediaId: string; nonce: string; mimeType: VaultPhotoMimeType }
  | { type: 'audio'; mediaId: string; nonce: string; mimeType: VaultAudioMimeType }
  | { type: 'video'; mediaId: string; nonce: string; mimeType: VaultVideoMimeType };

export type VaultPayload = { type: 'text'; text: string } | VaultAttachment;

export function encodeVaultPayload(payload: VaultPayload): string {
  return JSON.stringify(payload);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

/** Lê um anexo do conteúdo decifrado. Tipo ou MIME fora da lista viram undefined. */
function decodeAttachment(value: Record<string, unknown>): VaultAttachment | undefined {
  if (typeof value.mediaId !== 'string' || typeof value.nonce !== 'string') {
    return undefined;
  }
  const { mediaId, nonce } = value;
  switch (value.type) {
    case 'photo': {
      const mimeType = oneOf(value.mimeType, VAULT_PHOTO_MIME_TYPES);
      return mimeType ? { type: 'photo', mediaId, nonce, mimeType } : undefined;
    }
    case 'audio': {
      const mimeType = oneOf(value.mimeType, VAULT_AUDIO_MIME_TYPES);
      return mimeType ? { type: 'audio', mediaId, nonce, mimeType } : undefined;
    }
    case 'video': {
      const mimeType = oneOf(value.mimeType, VAULT_VIDEO_MIME_TYPES);
      return mimeType ? { type: 'video', mediaId, nonce, mimeType } : undefined;
    }
    default:
      return undefined;
  }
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
  return decodeAttachment(value);
}
