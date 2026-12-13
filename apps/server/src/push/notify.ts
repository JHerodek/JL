import type { Database } from 'better-sqlite3';

import type { PushSender } from './fcm.js';

/** Tipo do que foi enviado. O aviso mostra só o tipo, nunca o conteúdo. */
export type PushKind = 'text' | 'image' | 'audio' | 'video';

export const PUSH_TITLE = 'LJ';

/**
 * Texto do aviso. Genérico, como manda privacy.md: não mostra quem enviou, o tipo nem o conteúdo
 * (sem preview em notificação). O parâmetro fica para não quebrar as chamadas; não é usado.
 */
export function pushBodyFor(): string {
  return 'Nova mensagem';
}

export interface NotifyOptions {
  db: Database;
  sender: PushSender;
  coupleId: string;
  senderId: string;
  senderName: string;
  kind: PushKind;
  /** Texto do aviso. Padrão: o genérico de `pushBodyFor` (sem conteúdo). */
  body?: string;
  /** Canal do Android, para o aviso de SOS tocar como alarme. */
  channelId?: string;
  /** Erros de envio vão para cá, sem conteúdo. */
  logError?: (message: string) => void;
}

/**
 * Avisa a outra pessoa do casal em todos os aparelhos com token. Token recusado pelo FCM
 * (`unregistered`) é apagado, para não tentar de novo.
 */
export async function notifyPartner(options: NotifyOptions): Promise<void> {
  const { db, sender, coupleId, senderId, logError = () => undefined } = options;
  const body = options.body ?? pushBodyFor();
  const channelId = options.channelId;
  const targets = db
    .prepare(
      `SELECT pt.device_id AS deviceId, pt.token AS token
       FROM push_tokens pt
       JOIN devices d ON d.id = pt.device_id
       JOIN users u ON u.id = d.user_id
       WHERE u.couple_id = ? AND u.id <> ?`,
    )
    .all(coupleId, senderId) as Array<{ deviceId: string; token: string }>;

  for (const target of targets) {
    const outcome = await sender.send({
      token: target.token,
      title: PUSH_TITLE,
      body,
      ...(channelId ? { channelId } : {}),
    });
    if (outcome === 'unregistered') {
      db.prepare('DELETE FROM push_tokens WHERE device_id = ? AND token = ?').run(
        target.deviceId,
        target.token,
      );
    } else if (outcome === 'failed') {
      logError('falha ao enviar notificação push');
    }
  }
}

export interface SilentNotifyOptions {
  db: Database;
  sender: PushSender & { sendSilent: NonNullable<PushSender['sendSilent']> };
  coupleId: string;
  senderId: string;
  /** Dados do aviso. Não pode conter conteúdo: é só o tipo do evento (F4-T04). */
  data: Record<string, string>;
  logError?: (message: string) => void;
}

/**
 * Avisa a outra pessoa, sem notificação, para o app atualizar em segundo plano. Mesmo tratamento
 * de token recusado de `notifyPartner`.
 */
export async function notifyPartnerSilently(options: SilentNotifyOptions): Promise<void> {
  const { db, sender, coupleId, senderId, data, logError = () => undefined } = options;
  const targets = db
    .prepare(
      `SELECT pt.device_id AS deviceId, pt.token AS token
       FROM push_tokens pt
       JOIN devices d ON d.id = pt.device_id
       JOIN users u ON u.id = d.user_id
       WHERE u.couple_id = ? AND u.id <> ?`,
    )
    .all(coupleId, senderId) as Array<{ deviceId: string; token: string }>;

  for (const target of targets) {
    const outcome = await sender.sendSilent({ token: target.token, data });
    if (outcome === 'unregistered') {
      db.prepare('DELETE FROM push_tokens WHERE device_id = ? AND token = ?').run(
        target.deviceId,
        target.token,
      );
    } else if (outcome === 'failed') {
      logError('falha ao enviar aviso silencioso');
    }
  }
}
