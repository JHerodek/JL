import type { Database } from 'better-sqlite3';
import { cryptoEnvelopeSchema, type CryptoEnvelope, type VaultMessage } from '@lj/shared';

import { AppError } from '../auth/errors.js';

export interface VaultOptions {
  now: () => Date;
}

interface VaultRow {
  seq: number;
  id: string;
  coupleId: string;
  senderId: string;
  envelope: string;
  createdAt: string;
}

const SELECT_VAULT = `
  SELECT seq, id, couple_id AS coupleId, sender_id AS senderId, envelope,
         created_at AS createdAt
  FROM vault_messages`;

function toVaultMessage(row: VaultRow): VaultMessage {
  return {
    id: row.id,
    senderId: row.senderId,
    envelope: cryptoEnvelopeSchema.parse(JSON.parse(row.envelope)),
    createdAt: row.createdAt,
  };
}

function findRow(db: Database, id: string): VaultRow | undefined {
  return db.prepare(`${SELECT_VAULT} WHERE id = ?`).get(id) as VaultRow | undefined;
}

/**
 * Grava uma mensagem da área +18. Reenvio com o mesmo id e mesmo conteúdo devolve a
 * gravada sem duplicar. Id reaproveitado com outro remetente, outro casal ou outro
 * envelope é recusado com 409.
 */
export function sendVaultMessage(
  db: Database,
  input: { id: string; envelope: CryptoEnvelope; coupleId: string; senderId: string },
  { now }: VaultOptions,
): { message: VaultMessage; created: boolean } {
  const envelopeJson = JSON.stringify(input.envelope);
  return db.transaction(() => {
    const existing = findRow(db, input.id);
    if (existing) {
      const sameContent = existing.envelope === envelopeJson;
      if (
        existing.coupleId !== input.coupleId ||
        existing.senderId !== input.senderId ||
        !sameContent
      ) {
        throw new AppError(409, 'VAULT_MESSAGE_ID_CONFLICT', 'Este id de mensagem já está em uso.');
      }
      return { message: toVaultMessage(existing), created: false };
    }

    db.prepare(
      `INSERT INTO vault_messages (id, couple_id, sender_id, envelope, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(input.id, input.coupleId, input.senderId, envelopeJson, now().toISOString());

    const row = findRow(db, input.id);
    if (!row) {
      throw new Error('mensagem da área recém-gravada não encontrada');
    }
    return { message: toVaultMessage(row), created: true };
  })();
}

/**
 * Lista as mensagens da área do casal. Sem cursor, devolve as últimas; com `after`, as seguintes;
 * com `before`, as `limit` anteriores ao cursor, em ordem crescente.
 */
export function listVaultMessages(
  db: Database,
  input: { coupleId: string; after?: string; before?: string; limit: number },
): VaultMessage[] {
  if (input.before !== undefined) {
    const cursor = findRow(db, input.before);
    if (!cursor || cursor.coupleId !== input.coupleId) {
      throw new AppError(400, 'INVALID_CURSOR', 'Cursor de mensagens inválido.');
    }
    const rows = db
      .prepare(
        `SELECT * FROM (${SELECT_VAULT} WHERE couple_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?)
         ORDER BY seq ASC`,
      )
      .all(input.coupleId, cursor.seq, input.limit) as VaultRow[];
    return rows.map(toVaultMessage);
  }

  if (input.after === undefined) {
    const rows = db
      .prepare(
        `SELECT * FROM (${SELECT_VAULT} WHERE couple_id = ? ORDER BY seq DESC LIMIT ?)
         ORDER BY seq ASC`,
      )
      .all(input.coupleId, input.limit) as VaultRow[];
    return rows.map(toVaultMessage);
  }

  const cursor = findRow(db, input.after);
  if (!cursor || cursor.coupleId !== input.coupleId) {
    throw new AppError(400, 'INVALID_CURSOR', 'Cursor de mensagens inválido.');
  }

  const rows = db
    .prepare(`${SELECT_VAULT} WHERE couple_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?`)
    .all(input.coupleId, cursor.seq, input.limit) as VaultRow[];
  return rows.map(toVaultMessage);
}
