import { randomUUID } from 'node:crypto';

import type { Database } from 'better-sqlite3';
import type { Appointment, AppointmentRequest } from '@lj/shared';

import { AppError } from '../auth/errors.js';

interface AppointmentRow {
  id: string;
  title: string;
  startsAt: string;
  remindBeforeMin: number;
  createdBy: string;
}

const SELECT = `SELECT id, title, starts_at AS startsAt, remind_before_min AS remindBeforeMin,
  created_by AS createdBy FROM appointments`;

/** Compromissos do casal, do mais próximo para o mais distante. */
export function listAppointments(db: Database, input: { coupleId: string }): Appointment[] {
  return (
    db
      .prepare(`${SELECT} WHERE couple_id = ? ORDER BY starts_at, id`)
      .all(input.coupleId) as AppointmentRow[]
  ).map((row) => ({ ...row }));
}

export function createAppointment(
  db: Database,
  input: { coupleId: string; userId: string; body: AppointmentRequest; now: Date },
): Appointment {
  const id = randomUUID();
  const stamp = input.now.toISOString();
  db.prepare(
    `INSERT INTO appointments (id, couple_id, title, starts_at, remind_before_min, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.coupleId,
    input.body.title,
    input.body.startsAt,
    input.body.remindBeforeMin,
    input.userId,
    stamp,
    stamp,
  );
  return {
    id,
    title: input.body.title,
    startsAt: input.body.startsAt,
    remindBeforeMin: input.body.remindBeforeMin,
    createdBy: input.userId,
  };
}

/** Troca os dados de um compromisso do casal. Compromisso inexistente: 404. */
export function updateAppointment(
  db: Database,
  input: { coupleId: string; id: string; body: AppointmentRequest; now: Date },
): Appointment {
  const existing = db
    .prepare(`${SELECT} WHERE id = ? AND couple_id = ?`)
    .get(input.id, input.coupleId) as AppointmentRow | undefined;
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Compromisso não encontrado.');
  }
  db.prepare(
    `UPDATE appointments SET title = ?, starts_at = ?, remind_before_min = ?, updated_at = ?
     WHERE id = ? AND couple_id = ?`,
  ).run(
    input.body.title,
    input.body.startsAt,
    input.body.remindBeforeMin,
    input.now.toISOString(),
    input.id,
    input.coupleId,
  );
  return {
    ...existing,
    title: input.body.title,
    startsAt: input.body.startsAt,
    remindBeforeMin: input.body.remindBeforeMin,
  };
}

export function deleteAppointment(db: Database, input: { coupleId: string; id: string }): void {
  const result = db
    .prepare('DELETE FROM appointments WHERE id = ? AND couple_id = ?')
    .run(input.id, input.coupleId);
  if (result.changes === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Compromisso não encontrado.');
  }
}
