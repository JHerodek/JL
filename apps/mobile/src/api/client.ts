/** Quem valida a resposta: qualquer esquema com `parse` (zod do @lj/shared, por exemplo). */
export interface Parser<T> {
  parse(input: unknown): T;
}

/** Erro devolvido pelo servidor no formato { error: { code, message } }, ou erro de rede. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiClientOptions {
  baseUrl: string;
  /** Token do aparelho, ou null antes do pareamento. */
  getToken: () => Promise<string | null>;
  fetchImpl?: FetchLike;
}

export interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  parser: Parser<T>;
  /** Rotas de pareamento não enviam token. */
  auth?: boolean;
  query?: Record<string, string | number | undefined>;
}

export interface ApiClient {
  request<T>(path: string, options: RequestOptions<T>): Promise<T>;
}

export function createApiClient({ baseUrl, getToken, fetchImpl }: ApiClientOptions): ApiClient {
  const doFetch: FetchLike = fetchImpl ?? ((input, init) => fetch(input, init));

  return {
    async request<T>(path: string, options: RequestOptions<T>): Promise<T> {
      const url = new URL(`${baseUrl}${path}`);
      for (const [key, value] of Object.entries(options.query ?? {})) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      }

      const headers: Record<string, string> = { accept: 'application/json' };
      if (options.body !== undefined) {
        headers['content-type'] = 'application/json';
      }
      if (options.auth !== false) {
        const token = await getToken();
        if (token) {
          headers.authorization = `Bearer ${token}`;
        }
      }

      let response: Response;
      try {
        response = await doFetch(url.toString(), {
          method: options.method ?? 'GET',
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
        });
      } catch {
        throw new ApiError(0, 'NETWORK_ERROR', 'Sem conexão com o servidor.');
      }

      const json: unknown = await response.json().catch(() => undefined);
      if (!response.ok) {
        const error = readErrorBody(json);
        throw new ApiError(response.status, error.code, error.message);
      }
      return options.parser.parse(json);
    },
  };
}

function readErrorBody(json: unknown): { code: string; message: string } {
  if (typeof json === 'object' && json !== null && 'error' in json) {
    const error = (json as { error: unknown }).error;
    if (typeof error === 'object' && error !== null) {
      const { code, message } = error as { code?: unknown; message?: unknown };
      return {
        code: typeof code === 'string' ? code : 'HTTP_ERROR',
        message: typeof message === 'string' ? message : 'Erro na requisição.',
      };
    }
  }
  return { code: 'HTTP_ERROR', message: 'Erro na requisição.' };
}
