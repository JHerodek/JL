import {
  VaultApiError,
  downloadVaultMedia,
  listVaultMessages,
  uploadVaultMedia,
} from './vault-api';

const base = { baseUrl: 'https://servidor.exemplo', token: 'token-fake' };

describe('cliente HTTP da área +18', () => {
  it('envia bytes cifrados como octet-stream com o token', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ id: 'abc', sizeBytes: 3 }), { status: 201 });
    }) as typeof fetch;

    const result = await uploadVaultMedia({ ...base, fetchImpl }, new Uint8Array([1, 2, 3]));

    expect(result).toEqual({ id: 'abc' });
    expect(seen?.url).toBe('https://servidor.exemplo/api/v1/vault/media?kind=image');
    expect(seen?.init.method).toBe('POST');
    expect(seen?.init.headers).toMatchObject({
      authorization: 'Bearer token-fake',
      'content-type': 'application/octet-stream',
    });
  });

  it('erro do servidor vira VaultApiError com o código', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'x' } }), {
        status: 413,
      })) as typeof fetch;

    await expect(
      uploadVaultMedia({ ...base, fetchImpl }, new Uint8Array([1])),
    ).rejects.toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('baixa os bytes da foto', async () => {
    const fetchImpl = (async () =>
      new Response(new Uint8Array([9, 8, 7]), { status: 200 })) as typeof fetch;

    expect(await downloadVaultMedia({ ...base, fetchImpl }, 'abc')).toEqual(
      new Uint8Array([9, 8, 7]),
    );
  });

  it('lista as mensagens validando o formato', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ messages: [] }), { status: 200 })) as typeof fetch;

    expect(await listVaultMessages({ ...base, fetchImpl })).toEqual([]);
  });

  it('erro sem JSON vira VaultApiError com o status e código UNKNOWN', async () => {
    const fetchImpl = (async () => new Response('não json', { status: 500 })) as typeof fetch;

    const failure = await listVaultMessages({ ...base, fetchImpl }).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(VaultApiError);
    expect(failure).toMatchObject({ status: 500, code: 'UNKNOWN' });
  });

  it('pede só as mensagens depois do cursor, com o limite de página', async () => {
    let seenUrl = '';
    const fetchImpl = (async (url: string) => {
      seenUrl = url;
      return new Response(JSON.stringify({ messages: [] }), { status: 200 });
    }) as typeof fetch;

    await listVaultMessages(
      { ...base, fetchImpl },
      { after: '2f1e0c4a-0000-4000-8000-000000000001', limit: 50 },
    );

    expect(seenUrl).toBe(
      'https://servidor.exemplo/api/v1/vault/messages?after=2f1e0c4a-0000-4000-8000-000000000001&limit=50',
    );
  });
});
