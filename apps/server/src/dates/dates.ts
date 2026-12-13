import { randomUUID } from 'node:crypto';

import type { Database } from 'better-sqlite3';
import type { DatesResponse, SpecialDate } from '@lj/shared';

import { AppError } from '../auth/errors.js';

/** Dia de início e datas especiais do casal. */
export function getDates(db: Database, input: { coupleId: string }): DatesResponse {
  const start = db
    .prepare('SELECT started_on AS startedOn FROM couple_start_dates WHERE couple_id = ?')
    .get(input.coupleId) as { startedOn: string } | undefined;
  const specialDates = db
    .prepare(
      `SELECT id, label, on_date AS date FROM special_dates
       WHERE couple_id = ? ORDER BY on_date, label`,
    )
    .all(input.coupleId) as SpecialDate[];
  return { startedOn: start?.startedOn ?? null, specialDates };
}

/** Grava o dia de início do casal (substitui o anterior). */
export function setStartDate(
  db: Database,
  input: { coupleId: string; startedOn: string; now: Date },
): void {
  db.prepare(
    `INSERT INTO couple_start_dates (couple_id, started_on, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(couple_id) DO UPDATE SET started_on = excluded.started_on, updated_at = excluded.updated_at`,
  ).run(input.coupleId, input.startedOn, input.now.toISOString());
}

/** Cria uma data especial do casal. */
export function addSpecialDate(
  db: Database,
  input: { coupleId: string; label: string; date: string; now: Date },
): SpecialDate {
  const id = randomUUID();
  db.prepare(
    'INSERT INTO special_dates (id, couple_id, label, on_date, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(id, input.coupleId, input.label, input.date, input.now.toISOString());
  return { id, label: input.label, date: input.date };
}

/** Apaga uma data especial, só se for do casal. Data de outro casal ou inexistente: 404. */
export function deleteSpecialDate(db: Database, input: { coupleId: string; id: string }): void {
  const result = db
    .prepare('DELETE FROM special_dates WHERE id = ? AND couple_id = ?')
    .run(input.id, input.coupleId);
  if (result.changes === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Data não encontrada.');
  }
}
