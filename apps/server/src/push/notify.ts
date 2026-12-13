import type { Database } from 'better-sqlite3';

import type { PushSender } from './fcm.js';

/** Tipo do que foi enviado. O aviso mostra só o tipo, nunca o conteúdo. */
export type PushKind = 'text' | 'image' | 'audio' | 'video';

export const PUSH_TITLE = 'LJ';

/**
 * Texto do aviso. Não inclui o texto da mensagem nem o conteúdo da mídia: quem recebe vê
 * só quem enviou e o tipo (privacy.md: nada de preview em notificação).
 */
export function pushBodyFor(kind: PushKind, senderName: string): string {
  switch (kind) {
    case 'image':
      return `${senderName} enviou uma foto`;
    case 'audio':
      return `${senderName} enviou um áudio`;
    case 'video':
      return `${senderName} enviou um vídeo`;
    default:
      return `${senderName} enviou uma mensagem`;
  }
}

export interface NotifyOptions {
  db: Database;
  sender: PushSender;
  coupleId: string;
  senderId: string;
  senderName: string;
  kind: PushKind;
  /** Erros de envio vão para cá, sem conteúdo. */
  logError?: (message: string) => void;
}

/**
 * Avisa a outra pessoa do casal em todos os aparelhos com token. Token recusado pelo FCM
 * (`unregistered`) é apagado, para não tentar de novo.
 */
export async function notifyPartner(options: NotifyOptions): Promise<void> {
  const { db, sender, coupleId, senderId, senderName, kind, logError = () => undefined } = options;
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
      body: pushBodyFor(kind, senderName),
    });
    if (outcome === 'unregistered') {
      db.prepare('DELETE FROM push_tokens WHERE device_id = ?').run(target.deviceId);
    } else if (outcome === 'failed') {
      logError('falha ao enviar notificação push');
    }
  }
}
