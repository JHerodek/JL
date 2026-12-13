import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';

/** Resultado de um envio: `unregistered` significa que o token não vale mais (aparelho desinstalado). */
export type PushOutcome = 'sent' | 'unregistered' | 'failed';

export interface PushMessage {
  token: string;
  title: string;
  body: string;
  /** Canal de notificação do Android. Sem ele, o canal padrão. */
  channelId?: string;
}

/** Aviso sem notificação: o app acorda em segundo plano com estes dados (F4-T04). */
export interface SilentPushMessage {
  token: string;
  data: Record<string, string>;
}

export interface PushSender {
  send(message: PushMessage): Promise<PushOutcome>;
  /** Push de dados sem notificação. Opcional: o FCM real tem; testes podem omitir. */
  sendSilent?(message: SilentPushMessage): Promise<PushOutcome>;
}

/** Campos do JSON da conta de serviço do Google (só os que usamos). */
const serviceAccountSchema = z.object({
  project_id: z.string().min(1),
  client_email: z.string().min(1),
  private_key: z.string().min(1),
});

export type ServiceAccount = z.infer<typeof serviceAccountSchema>;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface FcmOptions {
  serviceAccount: ServiceAccount;
  fetchImpl?: FetchLike;
  now?: () => number;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const JWT_LIFETIME_S = 3600;
/** Renova o token de acesso 60 s antes de vencer. */
const RENEW_MARGIN_MS = 60_000;

/** Lê a conta de serviço de um arquivo JSON fora do git (caminho em FCM_SERVICE_ACCOUNT_PATH). */
export function readServiceAccount(path: string): ServiceAccount {
  return serviceAccountSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}

/**
 * Envia notificações pela API HTTP v1 do FCM, sem o SDK do Firebase: assina um JWT com a
 * chave da conta de serviço e troca por um token de acesso (cacheado até perto de vencer).
 */
export function createFcmSender(options: FcmOptions): PushSender {
  const { serviceAccount } = options;
  const doFetch: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const now = options.now ?? (() => Date.now());
  const sendUrl = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;
  let cached: { token: string; expiresAt: number } | undefined;

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt - RENEW_MARGIN_MS > now()) {
      return cached.token;
    }
    const assertion = signAssertion(serviceAccount, now());
    const response = await doFetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
    });
    if (!response.ok) {
      throw new Error(`troca de token OAuth recusada: ${response.status}`);
    }
    const json = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof json.access_token !== 'string' || typeof json.expires_in !== 'number') {
      throw new Error('resposta OAuth sem token de acesso');
    }
    cached = { token: json.access_token, expiresAt: now() + json.expires_in * 1000 };
    return cached.token;
  }

  async function post(token: string, message: unknown): Promise<PushOutcome> {
    try {
      const access = await accessToken();
      const response = await doFetch(sendUrl, {
        method: 'POST',
        headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
        body: JSON.stringify({ message: { token, ...(message as object) } }),
      });
      if (response.ok) {
        return 'sent';
      }
      const json = (await response.json().catch(() => undefined)) as unknown;
      return isUnregistered(json) ? 'unregistered' : 'failed';
    } catch {
      // Sem conteúdo no log: só o fato de a falha ter acontecido.
      return 'failed';
    }
  }

  return {
    async sendSilent(message: SilentPushMessage): Promise<PushOutcome> {
      return post(message.token, { data: message.data, android: { priority: 'HIGH' } });
    },
    async send(message: PushMessage): Promise<PushOutcome> {
      try {
        const access = await accessToken();
        const response = await doFetch(sendUrl, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${access}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token: message.token,
              notification: { title: message.title, body: message.body },
              android: {
                priority: 'HIGH',
                ...(message.channelId ? { notification: { channel_id: message.channelId } } : {}),
              },
            },
          }),
        });
        if (response.ok) {
          return 'sent';
        }
        const json = (await response.json().catch(() => undefined)) as unknown;
        return isUnregistered(json) ? 'unregistered' : 'failed';
      } catch {
        // Sem conteúdo no log: só o fato de a falha ter acontecido.
        return 'failed';
      }
    },
  };
}

/** Monta o JWT (RS256) que o Google troca por um token de acesso. */
export function signAssertion(serviceAccount: ServiceAccount, nowMs: number): string {
  const issuedAt = Math.floor(nowMs / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: issuedAt,
      exp: issuedAt + JWT_LIFETIME_S,
    }),
  );
  const input = `${header}.${claims}`;
  const signature = createSign('RSA-SHA256')
    .update(input)
    .sign(serviceAccount.private_key, 'base64url');
  return `${input}.${signature}`;
}

function base64url(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64url');
}

function isUnregistered(body: unknown): boolean {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return false;
  }
  const details = (body as { error: { details?: unknown } }).error.details;
  return (
    Array.isArray(details) &&
    details.some(
      (detail: unknown) =>
        typeof detail === 'object' &&
        detail !== null &&
        (detail as { errorCode?: unknown }).errorCode === 'UNREGISTERED',
    )
  );
}
