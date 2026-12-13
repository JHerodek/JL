import { randomUUID } from 'node:crypto';

import type { Database } from 'better-sqlite3';
import type { SosAlert, SosPositionPayload } from '@lj/shared';

import { AppError } from '../auth/errors.js';

interface AlertRow {
  id: string;
  userId: string;
  status: 'active' | 'resolved';
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  takenAt: string;
}

function toAlert(row: AlertRow): SosAlert {
  return {
    id: row.id,
    userId: row.userId,
    status: row.status,
    latitude: row.latitude,
    longitude: row.longitude,
    ...(row.accuracyM !== null ? { accuracyM: row.accuracyM } : {}),
    takenAt: row.takenAt,
  };
}

const SELECT_ALERT = `SELECT id, user_id AS userId, status, latitude, longitude,
  accuracy_m AS accuracyM, taken_at AS takenAt FROM sos_alerts`;

/**
 * Alertas ativos do parceiro. Quem conecta depois do disparo (app fechado, por exemplo) recebe
 * esses alertas, para a tela de alerta abrir mesmo assim.
 */
export function activeAlertsOfPartner(
  db: Database,
  input: { coupleId: string; userId: string },
): SosAlert[] {
  const rows = db
    .prepare(`${SELECT_ALERT} WHERE couple_id = ? AND user_id <> ? AND status = 'active'`)
    .all(input.coupleId, input.userId) as AlertRow[];
  return rows.map(toAlert);
}

/** Alerta ativo da pessoa, se houver. */
export function activeAlertOf(db: Database, userId: string): SosAlert | undefined {
  const row = db.prepare(`${SELECT_ALERT} WHERE user_id = ? AND status = 'active'`).get(userId) as
    AlertRow | undefined;
  return row ? toAlert(row) : undefined;
}

export interface TriggerResult {
  alert: SosAlert;
  /** `false` quando já havia um alerta ativo: a posição é atualizada, sem novo aviso. */
  created: boolean;
}

/**
 * Dispara o SOS. Um alerta ativo por pessoa: se já existe, só atualiza a posição e não cria outro
 * (o parceiro não recebe um segundo aviso).
 */
export function triggerSos(
  db: Database,
  input: { coupleId: string; userId: string; payload: SosPositionPayload; now: Date },
): TriggerResult {
  const existing = activeAlertOf(db, input.userId);
  if (existing) {
    updatePosition(db, input.userId, input.payload, input.now);
    return {
      alert: {
        id: existing.id,
        userId: existing.userId,
        status: 'active',
        ...positionOf(input.payload),
      },
      created: false,
    };
  }
  const id = randomUUID();
  const stamp = input.now.toISOString();
  db.prepare(
    `INSERT INTO sos_alerts (id, couple_id, user_id, status, latitude, longitude, accuracy_m,
       taken_at, created_at, updated_at)
     VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.coupleId,
    input.userId,
    input.payload.latitude,
    input.payload.longitude,
    input.payload.accuracyM ?? null,
    input.payload.takenAt,
    stamp,
    stamp,
  );
  return {
    alert: { id, userId: input.userId, status: 'active', ...positionOf(input.payload) },
    created: true,
  };
}

/** Atualiza a posição do alerta ativo (`sos:location`). Sem alerta ativo, recusa. */
export function updateSosLocation(
  db: Database,
  input: { userId: string; payload: SosPositionPayload; now: Date },
): SosAlert {
  const active = activeAlertOf(db, input.userId);
  if (!active) {
    throw new AppError(409, 'NO_ACTIVE_SOS', 'Não há alerta de SOS ativo.');
  }
  updatePosition(db, input.userId, input.payload, input.now);
  return { id: active.id, userId: active.userId, status: 'active', ...positionOf(input.payload) };
}

/** Encerra o alerta ativo ("Estou bem"). Idempotente: sem alerta ativo, não muda nada. */
export function resolveSos(
  db: Database,
  input: { userId: string; now: Date },
): { alert: SosAlert; changed: boolean } | undefined {
  const active = activeAlertOf(db, input.userId);
  if (!active) {
    return undefined;
  }
  const stamp = input.now.toISOString();
  db.prepare(
    `UPDATE sos_alerts SET status = 'resolved', resolved_at = ?, updated_at = ?
     WHERE user_id = ? AND status = 'active'`,
  ).run(stamp, stamp, input.userId);
  return { alert: { ...active, status: 'resolved' }, changed: true };
}

function updatePosition(
  db: Database,
  userId: string,
  payload: SosPositionPayload,
  now: Date,
): void {
  db.prepare(
    `UPDATE sos_alerts SET latitude = ?, longitude = ?, accuracy_m = ?, taken_at = ?, updated_at = ?
     WHERE user_id = ? AND status = 'active'`,
  ).run(
    payload.latitude,
    payload.longitude,
    payload.accuracyM ?? null,
    payload.takenAt,
    now.toISOString(),
    userId,
  );
}

function positionOf(
  payload: SosPositionPayload,
): Pick<SosAlert, 'latitude' | 'longitude' | 'accuracyM' | 'takenAt'> {
  return {
    latitude: payload.latitude,
    longitude: payload.longitude,
    ...(payload.accuracyM !== undefined ? { accuracyM: payload.accuracyM } : {}),
    takenAt: payload.takenAt,
  };
}
