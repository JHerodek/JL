import { randomUUID } from 'node:crypto';

import { uploadMedia, mediaUrl } from './upload';
import type { LocalMedia } from '../outbox/outbox';

const BASE = 'https://lj.exemplo.test';
const media: LocalMedia = { uri: 'file:///foto.jpg', mimeType: 'image/jpeg', name: 'foto.jpg' };

function respond(status: number, body?: unknown) {
  return async () =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
}

describe('uploadMedia', () => {
  it('envia multipart com o token e devolve o id da mídia criada', async () => {
    const mediaId = randomUUID();
    const calls: Array<{ url: string; init?: RequestInit }> = [];

    const result = await uploadMedia({
      baseUrl: BASE,
      token: 'token-ficticio',
      media,
      fetchImpl: async (url, init) => {
        calls.push({ url, ...(init ? { init } : {}) });
        return respond(201, {
          media: {
            id: mediaId,
            kind: 'image',
            mimeType: 'image/jpeg',
            sizeBytes: 10,
            createdAt: '2026-12-12T12:00:00.000Z',
          },
        })();
      },
    });

    expect(result).toEqual({ kind: 'uploaded', mediaId, mediaKind: 'image' });
    expect(calls[0]?.url).toBe(`${BASE}/api/v1/media`);
    expect(calls[0]?.init?.method).toBe('POST');
    expect(calls[0]?.init?.body).toBeInstanceOf(FormData);
    expect(new Headers(calls[0]?.init?.headers).get('authorization')).toBe('Bearer token-ficticio');
  });

  it('sem token não tenta enviar e pede nova tentativa', async () => {
    const result = await uploadMedia({
      baseUrl: BASE,
      token: null,
      media,
      fetchImpl: async () => {
        throw new Error('não deveria chamar a rede');
      },
    });

    expect(result).toEqual({ kind: 'retry' });
  });

  it('tipo ou tamanho recusados pelo servidor são definitivos', async () => {
    for (const status of [400, 413, 415]) {
      const result = await uploadMedia({
        baseUrl: BASE,
        token: 'x',
        media,
        fetchImpl: respond(status, { error: { code: 'X', message: 'x' } }),
      });
      expect(result).toEqual({ kind: 'rejected' });
    }
  });

  it('sem conexão, erro do servidor ou resposta inesperada pede nova tentativa', async () => {
    const offline = await uploadMedia({
      baseUrl: BASE,
      token: 'x',
      media,
      fetchImpl: async () => {
        throw new TypeError('network down');
      },
    });
    const serverError = await uploadMedia({
      baseUrl: BASE,
      token: 'x',
      media,
      fetchImpl: respond(500),
    });
    const badBody = await uploadMedia({
      baseUrl: BASE,
      token: 'x',
      media,
      fetchImpl: respond(201, { nada: true }),
    });

    expect(offline).toEqual({ kind: 'retry' });
    expect(serverError).toEqual({ kind: 'retry' });
    expect(badBody).toEqual({ kind: 'retry' });
  });
});

describe('mediaUrl', () => {
  it('monta a URL de download autenticado (sem token na URL)', () => {
    const id = randomUUID();

    expect(mediaUrl(BASE, id)).toBe(`${BASE}/api/v1/media/${id}`);
  });
});
