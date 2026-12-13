import { uploadMediaResponseSchema, type MediaKind } from '@lj/shared';

import type { LocalMedia } from '../outbox/outbox';
import type { FetchLike } from '../api/client';

export type UploadResult =
  /** Enviada: o servidor devolveu o id da mídia. */
  | { kind: 'uploaded'; mediaId: string; mediaKind: MediaKind }
  /** Sem conexão, sessão ou erro do servidor: tenta de novo depois. */
  | { kind: 'retry' }
  /** Recusada de forma definitiva (tipo ou tamanho): a mensagem não deve ser enviada. */
  | { kind: 'rejected' };

export interface UploadOptions {
  baseUrl: string;
  token: string | null;
  media: LocalMedia;
  fetchImpl?: FetchLike;
}

/** Status que nunca vão ser aceitos, então não adianta tentar de novo. */
const PERMANENT_STATUSES = new Set([400, 413, 415]);

/**
 * Envia a foto para `POST /api/v1/media` (multipart, um arquivo). Não usa o cliente JSON
 * porque o corpo é um arquivo do aparelho.
 */
export async function uploadMedia(options: UploadOptions): Promise<UploadResult> {
  const { baseUrl, token, media } = options;
  const doFetch: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  if (!token) {
    return { kind: 'retry' };
  }

  const form = new FormData();
  // O React Native aceita este formato de arquivo local no FormData.
  form.append('file', {
    uri: media.uri,
    type: media.mimeType,
    name: media.name,
  } as unknown as Blob);

  let response: Response;
  try {
    response = await doFetch(`${baseUrl}/api/v1/media`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      body: form,
    });
  } catch {
    return { kind: 'retry' };
  }

  if (response.status === 201) {
    const parsed = uploadMediaResponseSchema.safeParse(
      await response.json().catch(() => undefined),
    );
    if (parsed.success) {
      return { kind: 'uploaded', mediaId: parsed.data.media.id, mediaKind: parsed.data.media.kind };
    }
    return { kind: 'retry' };
  }
  if (PERMANENT_STATUSES.has(response.status)) {
    return { kind: 'rejected' };
  }
  return { kind: 'retry' };
}

/** URL de download de uma mídia. Precisa do token no cabeçalho `Authorization`. */
export function mediaUrl(baseUrl: string, mediaId: string): string {
  return `${baseUrl}/api/v1/media/${mediaId}`;
}
