import type { CryptoEnvelope, MediaKind } from '@lj/shared';

import type { LocalMedia } from '../outbox/outbox';
import type { SodiumCore, VaultCipher } from '../crypto/cipher';
import { withPhotoBytes, type PhotoSourceDeps } from './photo-source';
import { sealVaultAttachmentMessage, sealVaultMedia } from './vault-flow';
import {
  oneOf,
  VAULT_AUDIO_MIME_TYPES,
  VAULT_PHOTO_MIME_TYPES,
  VAULT_VIDEO_MIME_TYPES,
  type VaultAttachment,
} from './vault-payload';

export interface SendAttachmentDeps {
  cipher: VaultCipher;
  sodium: SodiumCore;
  key: Uint8Array;
  /** Lê o arquivo escolhido e apaga a cópia do cache depois (privacy.md). */
  source: PhotoSourceDeps;
  /** Envia os bytes cifrados (com o tipo, para o limite de tamanho) e devolve o id do servidor. */
  upload: (ciphertext: Uint8Array, kind: MediaKind) => Promise<{ id: string }>;
}

/** O MIME pertence ao tipo de mídia (foto, áudio ou vídeo)? */
export function mimeAllowed(kind: MediaKind, mimeType: string): boolean {
  switch (kind) {
    case 'image':
      return oneOf(mimeType, VAULT_PHOTO_MIME_TYPES) !== undefined;
    case 'audio':
      return oneOf(mimeType, VAULT_AUDIO_MIME_TYPES) !== undefined;
    case 'video':
      return oneOf(mimeType, VAULT_VIDEO_MIME_TYPES) !== undefined;
  }
}

/**
 * Monta o anexo com o tipo da mensagem. MIME fora da lista do tipo vira undefined, e nada é
 * enviado ao servidor nesse caso.
 */
export function buildAttachment(
  kind: MediaKind,
  mediaId: string,
  nonce: string,
  mimeType: string,
): VaultAttachment | undefined {
  switch (kind) {
    case 'image': {
      const type = oneOf(mimeType, VAULT_PHOTO_MIME_TYPES);
      return type ? { type: 'photo', mediaId, nonce, mimeType: type } : undefined;
    }
    case 'audio': {
      const type = oneOf(mimeType, VAULT_AUDIO_MIME_TYPES);
      return type ? { type: 'audio', mediaId, nonce, mimeType: type } : undefined;
    }
    case 'video': {
      const type = oneOf(mimeType, VAULT_VIDEO_MIME_TYPES);
      return type ? { type: 'video', mediaId, nonce, mimeType: type } : undefined;
    }
  }
}

/**
 * Cifra um arquivo do aparelho (foto, áudio ou vídeo), envia os bytes cifrados e devolve o
 * envelope da mensagem, que leva o id do servidor e o nonce. A cópia do cache é apagada mesmo
 * se a cifra ou o envio falharem. Devolve undefined para um MIME que não é do tipo informado.
 */
export async function sealAttachment(
  deps: SendAttachmentDeps,
  media: LocalMedia,
  kind: MediaKind,
): Promise<CryptoEnvelope | undefined> {
  if (!mimeAllowed(kind, media.mimeType)) {
    await deps.source.remove(media.uri).catch(() => undefined);
    return undefined;
  }
  const { cipher, sodium, key } = deps;
  const attachment = await withPhotoBytes(media.uri, deps.source, async (bytes) => {
    const sealed = sealVaultMedia(cipher, sodium, key, bytes);
    const { id } = await deps.upload(sealed.ciphertext, kind);
    return buildAttachment(kind, id, sealed.nonce, media.mimeType);
  });
  return attachment ? sealVaultAttachmentMessage(cipher, key, attachment) : undefined;
}
