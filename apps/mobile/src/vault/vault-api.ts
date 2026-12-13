import { listVaultMessagesResponseSchema, type MediaKind, type VaultMessage } from '@lj/shared';

export class VaultApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`vault api ${status} ${code}`);
    this.name = 'VaultApiError';
  }
}

export interface VaultApiOptions {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

/** Cópia exata dos bytes em ArrayBuffer (o tipo que o fetch aceita sem ambiguidade). */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

async function failureCode(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'error' in body) {
      const error = (body as { error: unknown }).error;
      if (typeof error === 'object' && error !== null && 'code' in error) {
        const code = (error as { code: unknown }).code;
        if (typeof code === 'string') {
          return code;
        }
      }
    }
  } catch {
    // Corpo que não é JSON: o status já diz o suficiente.
  }
  return 'UNKNOWN';
}

/**
 * Envia os bytes cifrados de um arquivo (foto, áudio ou vídeo) e devolve o id que o servidor
 * gerou. O tipo vai na URL só para o servidor aplicar o limite de tamanho da mídia comum.
 */
export async function uploadVaultMedia(
  options: VaultApiOptions,
  ciphertext: Uint8Array,
  kind: MediaKind = 'image',
): Promise<{ id: string }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`${options.baseUrl}/api/v1/vault/media?kind=${kind}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${options.token}`,
      'content-type': 'application/octet-stream',
    },
    body: toArrayBuffer(ciphertext),
  });
  if (response.status !== 201) {
    throw new VaultApiError(response.status, await failureCode(response));
  }
  const body = (await response.json()) as { id: string };
  return { id: body.id };
}

/** Baixa os bytes cifrados de uma foto da área. */
export async function downloadVaultMedia(
  options: VaultApiOptions,
  mediaId: string,
): Promise<Uint8Array> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`${options.baseUrl}/api/v1/vault/media/${mediaId}`, {
    headers: { authorization: `Bearer ${options.token}` },
  });
  if (!response.ok) {
    throw new VaultApiError(response.status, await failureCode(response));
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Mensagens da área. Sem `after`, as últimas; com `after`, as que vieram depois dessa mensagem.
 */
export async function listVaultMessages(
  options: VaultApiOptions,
  query: { after?: string; limit?: number } = {},
): Promise<VaultMessage[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const params = new URLSearchParams();
  if (query.after !== undefined) {
    params.set('after', query.after);
  }
  if (query.limit !== undefined) {
    params.set('limit', String(query.limit));
  }
  const suffix = params.size > 0 ? `?${params.toString()}` : '';
  const response = await fetchImpl(`${options.baseUrl}/api/v1/vault/messages${suffix}`, {
    headers: { authorization: `Bearer ${options.token}` },
  });
  if (!response.ok) {
    throw new VaultApiError(response.status, await failureCode(response));
  }
  return listVaultMessagesResponseSchema.parse(await response.json()).messages;
}
