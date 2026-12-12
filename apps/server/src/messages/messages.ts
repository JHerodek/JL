import type { Database } from 'better-sqlite3';
import type { Message } from '@lj/shared';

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
}

const SELECT_MESSAGE = `
  SELECT seq, id, couple_id AS coupleId, sender_id AS senderId, text,
         created_at AS createdAt, read_at AS readAt
  FROM messages`;

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    senderId: row.senderId,
    text: row.text,
    createdAt: row.createdAt,
    readAt: row.readAt,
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
  input: { id: string; text: string; coupleId: string; senderId: string },
  { now }: MessageOptions,
): { message: Message; created: boolean } {
  return db.transaction(() => {
    const existing = findRow(db, input.id);
    if (existing) {
      if (existing.coupleId !== input.coupleId || existing.senderId !== input.senderId) {
        throw new AppError(409, 'MESSAGE_ID_CONFLICT', 'Este id de mensagem já está em uso.');
      }
      return { message: toMessage(existing), created: false };
    }

    db.prepare(
      'INSERT INTO messages (id, couple_id, sender_id, text, created_at, read_at) VALUES (?, ?, ?, ?, ?, NULL)',
    ).run(input.id, input.coupleId, input.senderId, input.text, now().toISOString());

    const inserted = findRow(db, input.id);
    if (!inserted) {
      throw new Error('mensagem recém-gravada não encontrada');
    }
    return { message: toMessage(inserted), created: true };
  })();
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
 * depois dele (cursor = id já recebido). Sem `after`, devolve as últimas `limit`.
 */
export function listMessages(
  db: Database,
  input: { coupleId: string; after?: string; limit: number },
): Message[] {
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
