import { ApiError, createApiClient } from './client';
import { createEndpoints } from './endpoints';
import { meResponseSchema } from '@lj/shared';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('createApiClient', () => {
  it('envia o token no cabeçalho Authorization e lê a resposta com o esquema', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const client = createApiClient({
      baseUrl: 'https://lj.example.test',
      getToken: async () => 'tok-123',
      fetchImpl: async (url, init) => {
        calls.push({ url, init });
        return jsonResponse(200, { userId: 'u1', coupleId: 'c1', name: 'Ana' });
      },
    });

    const me = await createEndpoints(client).me();

    expect(me).toEqual({ userId: 'u1', coupleId: 'c1', name: 'Ana' });
    expect(calls[0]?.url).toBe('https://lj.example.test/api/v1/me');
    expect(new Headers(calls[0]?.init?.headers).get('authorization')).toBe('Bearer tok-123');
  });

  it('não envia token nas rotas de pareamento', async () => {
    let headers: Headers | undefined;
    const client = createApiClient({
      baseUrl: 'https://lj.example.test',
      getToken: async () => 'tok-123',
      fetchImpl: async (_url, init) => {
        headers = new Headers(init?.headers);
        return jsonResponse(201, { token: 'novo' });
      },
    });

    await createEndpoints(client).joinPairing({ code: '123456', name: 'João' });

    expect(headers?.get('authorization')).toBeNull();
  });

  it('transforma erro do servidor em ApiError com o código', async () => {
    const client = createApiClient({
      baseUrl: 'https://lj.example.test',
      getToken: async () => null,
      fetchImpl: async () =>
        jsonResponse(410, { error: { code: 'PAIRING_CODE_EXPIRED', message: 'expirado' } }),
    });

    const error = await createEndpoints(client)
      .joinPairing({ code: '123456', name: 'João' })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 410, code: 'PAIRING_CODE_EXPIRED' });
  });

  it('erro de rede vira ApiError com código NETWORK_ERROR', async () => {
    const client = createApiClient({
      baseUrl: 'https://lj.example.test',
      getToken: async () => 'tok',
      fetchImpl: async () => {
        throw new TypeError('network down');
      },
    });

    await expect(createEndpoints(client).me()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('resposta fora do contrato falha ao ser lida', async () => {
    const client = createApiClient({
      baseUrl: 'https://lj.example.test',
      getToken: async () => 'tok',
      fetchImpl: async () => jsonResponse(200, { name: 'sem ids' }),
    });

    await expect(createEndpoints(client).me()).rejects.toThrow();
    expect(() => meResponseSchema.parse({ name: 'sem ids' })).toThrow();
  });

  it('monta a query de listagem sem parâmetros vazios', async () => {
    let url = '';
    const client = createApiClient({
      baseUrl: 'https://lj.example.test',
      getToken: async () => 'tok',
      fetchImpl: async (requested) => {
        url = requested;
        return jsonResponse(200, { messages: [] });
      },
    });

    await createEndpoints(client).listMessages({ after: undefined, limit: 20 });

    expect(url).toBe('https://lj.example.test/api/v1/messages?limit=20');
  });
});
