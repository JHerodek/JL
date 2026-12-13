import { generateKeyPairSync, createVerify } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { createFcmSender, signAssertion, type FetchLike, type ServiceAccount } from './fcm.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const serviceAccount: ServiceAccount = {
  project_id: 'projeto-ficticio',
  client_email: 'conta@projeto-ficticio.example',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

interface Call {
  url: string;
  init?: RequestInit;
}

/** Fetch falso: responde o OAuth e o FCM conforme `fcmResponse`. */
function fakeFetch(fcmResponse: () => Response) {
  const calls: Call[] = [];
  let oauthCalls = 0;
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, ...(init ? { init } : {}) });
    if (url === 'https://oauth2.googleapis.com/token') {
      oauthCalls += 1;
      return new Response(JSON.stringify({ access_token: 'acesso-ficticio', expires_in: 3600 }), {
        status: 200,
      });
    }
    return fcmResponse();
  };
  return { fetchImpl, calls, oauthCalls: () => oauthCalls };
}

const ok = () => new Response(JSON.stringify({ name: 'projects/x/messages/1' }), { status: 200 });

describe('assinatura do JWT', () => {
  it('é um RS256 verificável com a chave pública e com as claims da conta de serviço', () => {
    const now = Date.UTC(2026, 11, 13, 12, 0, 0);
    const assertion = signAssertion(serviceAccount, now);
    const [header, claims, signature] = assertion.split('.');

    const verifier = createVerify('RSA-SHA256').update(`${header}.${claims}`);
    expect(verifier.verify(publicPem, signature ?? '', 'base64url')).toBe(true);

    const payload = JSON.parse(Buffer.from(claims ?? '', 'base64url').toString('utf8'));
    expect(payload).toMatchObject({
      iss: serviceAccount.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: Math.floor(now / 1000),
    });
  });
});

describe('createFcmSender', () => {
  it('envia título e corpo sem conteúdo extra, com o token do aparelho', async () => {
    const fake = fakeFetch(ok);
    const sender = createFcmSender({ serviceAccount, fetchImpl: fake.fetchImpl });

    const outcome = await sender.send({
      token: 'token-ficticio-do-aparelho',
      title: 'LJ',
      body: 'João enviou uma foto',
    });

    expect(outcome).toBe('sent');
    const send = fake.calls.find((call) => call.url.includes('messages:send'));
    expect(send?.url).toBe('https://fcm.googleapis.com/v1/projects/projeto-ficticio/messages:send');
    const body = JSON.parse(String(send?.init?.body));
    expect(body.message).toEqual({
      token: 'token-ficticio-do-aparelho',
      notification: { title: 'LJ', body: 'João enviou uma foto' },
      android: { priority: 'HIGH' },
    });
  });

  it('o aviso de SOS vai para o canal de alarme, com prioridade alta', async () => {
    const fake = fakeFetch(ok);
    const sender = createFcmSender({ serviceAccount, fetchImpl: fake.fetchImpl });

    await sender.send({
      token: 'token-ficticio-do-aparelho',
      title: 'LJ',
      body: 'Alerta de SOS',
      channelId: 'sos-alarm',
    });

    const send = fake.calls.find((call) => call.url.includes('messages:send'));
    const body = JSON.parse(String(send?.init?.body));
    expect(body.message.android).toEqual({
      priority: 'HIGH',
      notification: { channel_id: 'sos-alarm' },
    });
  });

  it('reaproveita o token de acesso até perto de vencer', async () => {
    let clock = 0;
    const fake = fakeFetch(ok);
    const sender = createFcmSender({
      serviceAccount,
      fetchImpl: fake.fetchImpl,
      now: () => clock,
    });
    const message = { token: 'token-ficticio-do-aparelho', title: 'LJ', body: 'x' };

    await sender.send(message);
    clock += 60 * 60 * 1000 - 120_000;
    await sender.send(message);
    clock += 60 * 60 * 1000;
    await sender.send(message);

    expect(fake.oauthCalls()).toBe(2);
  });

  it('token que o FCM diz não existir vira "unregistered"', async () => {
    const fake = fakeFetch(
      () =>
        new Response(
          JSON.stringify({
            error: {
              status: 'NOT_FOUND',
              details: [{ errorCode: 'UNREGISTERED' }],
            },
          }),
          { status: 404 },
        ),
    );
    const sender = createFcmSender({ serviceAccount, fetchImpl: fake.fetchImpl });

    await expect(
      sender.send({ token: 'token-ficticio-antigo', title: 'LJ', body: 'x' }),
    ).resolves.toBe('unregistered');
  });

  it('erro do FCM ou do OAuth vira "failed", sem lançar', async () => {
    const fcmDown = createFcmSender({
      serviceAccount,
      fetchImpl: fakeFetch(() => new Response('{}', { status: 500 })).fetchImpl,
    });
    const oauthDown = createFcmSender({
      serviceAccount,
      fetchImpl: async () => new Response('{}', { status: 401 }),
    });

    await expect(fcmDown.send({ token: 'token-ficticio', title: 'LJ', body: 'x' })).resolves.toBe(
      'failed',
    );
    await expect(oauthDown.send({ token: 'token-ficticio', title: 'LJ', body: 'x' })).resolves.toBe(
      'failed',
    );
  });
});
