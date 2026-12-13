import type { Database } from 'better-sqlite3';
import type { MediaKind, Message } from '@lj/shared';

import { AppError } from '../auth/errors.js';

export interface MessageOptions {
  now: () => Date;
}

interface MessageRow {
  seq: number;
  id: string;
  coupleId: string;
  senderId: string;
  text: string;
  createdAt: string;
  readAt: string | null;
  mediaId: string | null;
  mediaKind: MediaKind | null;
}

const SELECT_MESSAGE = `
  SELECT seq, id, couple_id AS coupleId, sender_id AS senderId, text,
         created_at AS createdAt, read_at AS readAt, media_id AS mediaId,
         (SELECT kind FROM media WHERE media.id = messages.media_id) AS mediaKind
  FROM messages`;

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    senderId: row.senderId,
    text: row.text,
    createdAt: row.createdAt,
    readAt: row.readAt,
    mediaId: row.mediaId,
    mediaKind: row.mediaKind,
  };
}

function findRow(db: Database, id: string): MessageRow | undefined {
  return db.prepare(`${SELECT_MESSAGE} WHERE id = ?`).get(id) as MessageRow | undefined;
}

/**
 * Grava uma mensagem do casal. Se o id já existir (reenvio do aparelho), devolve a
 * mensagem gravada com `created: false` e não grava de novo. Id usado por outra pessoa ou
 * outro casal é recusado com 409.
 */
export function sendMessage(
  db: Database,
  input: {
    id: string;
    text: string;
    coupleId: string;
    senderId: string;
    mediaId?: string | undefined;
  },
  { now }: MessageOptions,
): { message: Message; created: boolean } {
  return db.transaction(() => {
    const existing = findRow(db, input.id);
    if (existing) {
      const sameMedia = existing.mediaId === (input.mediaId ?? null);
      if (
        existing.coupleId !== input.coupleId ||
        existing.senderId !== input.senderId ||
        !sameMedia
      ) {
        throw new AppError(409, 'MESSAGE_ID_CONFLICT', 'Este id de mensagem já está em uso.');
      }
      return { message: toMessage(existing), created: false };
    }

    if (input.mediaId !== undefined) {
      checkMediaAvailable(db, input.mediaId, input.coupleId);
    }

    db.prepare(
      `INSERT INTO messages (id, couple_id, sender_id, text, created_at, read_at, media_id)
       VALUES (?, ?, ?, ?, ?, NULL, ?)`,
    ).run(
      input.id,
      input.coupleId,
      input.senderId,
      input.text,
      now().toISOString(),
      input.mediaId ?? null,
    );

    const inserted = findRow(db, input.id);
    if (!inserted) {
      throw new Error('mensagem recém-gravada não encontrada');
    }
    return { message: toMessage(inserted), created: true };
  })();
}

/**
 * A mídia tem de existir, ser do próprio casal e ainda não estar anexada a outra mensagem.
 * Mídia de outro casal ou inexistente responde 404, sem revelar qual dos dois.
 */
function checkMediaAvailable(db: Database, mediaId: string, coupleId: string): void {
  const media = db.prepare('SELECT couple_id AS coupleId FROM media WHERE id = ?').get(mediaId) as
    { coupleId: string } | undefined;
  if (!media || media.coupleId !== coupleId) {
    throw new AppError(404, 'MEDIA_NOT_FOUND', 'Mídia não encontrada.');
  }
  const used = db.prepare('SELECT 1 FROM messages WHERE media_id = ?').get(mediaId);
  if (used) {
    throw new AppError(409, 'MEDIA_ALREADY_SENT', 'Esta mídia já foi enviada.');
  }
}

/**
 * Marca como lida pela pessoa que não enviou. Idempotente: a primeira leitura vale.
 * Mensagem de outro casal ou inexistente responde 404. Devolve `changed` só quando gravou.
 */
export function markMessageRead(
  db: Database,
  input: { messageId: string; readerId: string; coupleId: string },
  { now }: MessageOptions,
): { message: Message; changed: boolean } {
  return db.transaction(() => {
    const row = findRow(db, input.messageId);
    if (!row || row.coupleId !== input.coupleId) {
      throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Mensagem não encontrada.');
    }

    const canMark = row.senderId !== input.readerId && row.readAt === null;
    if (canMark) {
      db.prepare('UPDATE messages SET read_at = ? WHERE id = ?').run(
        now().toISOString(),
        input.messageId,
      );
    }

    const updated = findRow(db, input.messageId);
    if (!updated) {
      throw new Error('mensagem sumiu durante a leitura');
    }
    return { message: toMessage(updated), changed: canMark };
  })();
}

/**
 * Lista mensagens do casal em ordem de chegada. Com `after`, devolve as mensagens
 * depois dele (cursor = id já recebido). Com `before`, as `limit` anteriores a ele, em
 * ordem crescente. Sem cursor, devolve as últimas `limit`.
 */
export function listMessages(
  db: Database,
  input: { coupleId: string; after?: string; before?: string; limit: number },
): Message[] {
  if (input.before !== undefined) {
    const cursor = findRow(db, input.before);
    if (!cursor || cursor.coupleId !== input.coupleId) {
      throw new AppError(400, 'INVALID_CURSOR', 'Cursor de mensagens inválido.');
    }
    const rows = db
      .prepare(
        `SELECT * FROM (${SELECT_MESSAGE} WHERE couple_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?)
         ORDER BY seq ASC`,
      )
      .all(input.coupleId, cursor.seq, input.limit) as MessageRow[];
    return rows.map(toMessage);
  }

  if (input.after === undefined) {
    const rows = db
      .prepare(
        `SELECT * FROM (${SELECT_MESSAGE} WHERE couple_id = ? ORDER BY seq DESC LIMIT ?)
         ORDER BY seq ASC`,
      )
      .all(input.coupleId, input.limit) as MessageRow[];
    return rows.map(toMessage);
  }

  const cursor = findRow(db, input.after);
  if (!cursor || cursor.coupleId !== input.coupleId) {
    throw new AppError(400, 'INVALID_CURSOR', 'Cursor de mensagens inválido.');
  }

  const rows = db
    .prepare(`${SELECT_MESSAGE} WHERE couple_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?`)
    .all(input.coupleId, cursor.seq, input.limit) as MessageRow[];
  return rows.map(toMessage);
}
