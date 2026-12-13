import type { Database } from 'better-sqlite3';
import type { ListChange, ListItem, ListState } from '@lj/shared';

import { AppError } from '../auth/errors.js';

interface ItemRow {
  id: string;
  list: ListItem['list'];
  text: string;
  done: number;
  removed: number;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

const SELECT_ITEM = `SELECT id, list, text, done, removed, created_at AS createdAt,
  updated_at AS updatedAt, updated_by AS updatedBy FROM list_items`;

function toItem(row: ItemRow): ListItem {
  return {
    id: row.id,
    list: row.list,
    text: row.text,
    done: row.done === 1,
    removed: row.removed === 1,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

/** Itens do casal que não foram apagados, do mais antigo para o mais novo. */
export function listItems(db: Database, input: { coupleId: string }): ListState {
  const rows = db
    .prepare(`${SELECT_ITEM} WHERE couple_id = ? AND removed = 0 ORDER BY created_at, id`)
    .all(input.coupleId) as ItemRow[];
  return { items: rows.map(toItem) };
}

/**
 * Aplica uma mudança de item. Criar exige texto. Campos omitidos ficam como estão. Cada escrita
 * grava o horário do servidor, então em caso de edição simultânea a última escrita vence.
 */
export function applyListChange(
  db: Database,
  input: { coupleId: string; userId: string; change: ListChange; now: Date },
): ListItem {
  const { change } = input;
  const stamp = input.now.toISOString();
  const owner = db
    .prepare('SELECT couple_id AS coupleId FROM list_items WHERE id = ?')
    .get(change.id) as { coupleId: string } | undefined;
  if (owner && owner.coupleId !== input.coupleId) {
    throw new AppError(409, 'ID_CONFLICT', 'Item já existe.');
  }

  const existing = owner
    ? (db
        .prepare(`${SELECT_ITEM} WHERE id = ? AND couple_id = ?`)
        .get(change.id, input.coupleId) as ItemRow | undefined)
    : undefined;

  if (!existing) {
    if (change.text === undefined) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Texto do item é obrigatório para criar.');
    }
    const done = change.done ?? false;
    const removed = change.removed ?? false;
    db.prepare(
      `INSERT INTO list_items (id, couple_id, list, text, done, removed, created_at, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      change.id,
      input.coupleId,
      change.list,
      change.text,
      done ? 1 : 0,
      removed ? 1 : 0,
      stamp,
      stamp,
      input.userId,
    );
    return {
      id: change.id,
      list: change.list,
      text: change.text,
      done,
      removed,
      createdAt: stamp,
      updatedAt: stamp,
      updatedBy: input.userId,
    };
  }

  if (existing.list !== change.list) {
    throw new AppError(400, 'VALIDATION_ERROR', 'O item pertence a outra lista.');
  }
  const text = change.text ?? existing.text;
  const done = change.done ?? existing.done === 1;
  const removed = change.removed ?? existing.removed === 1;
  db.prepare(
    `UPDATE list_items SET text = ?, done = ?, removed = ?, updated_at = ?, updated_by = ?
     WHERE id = ? AND couple_id = ?`,
  ).run(text, done ? 1 : 0, removed ? 1 : 0, stamp, input.userId, change.id, input.coupleId);
  return {
    id: existing.id,
    list: existing.list,
    text,
    done,
    removed,
    createdAt: existing.createdAt,
    updatedAt: stamp,
    updatedBy: input.userId,
  };
}
