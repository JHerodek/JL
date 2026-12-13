import type { Database } from 'better-sqlite3';
import type { LocationEntry, LocationUpdatePayload } from '@lj/shared';

interface LocationRow {
  userId: string;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  takenAt: string;
}

/** Guarda a última posição da pessoa, sobrescrevendo a anterior. Nunca guarda histórico. */
export function saveLocation(
  db: Database,
  input: { coupleId: string; userId: string; payload: LocationUpdatePayload; now: Date },
): LocationEntry {
  const { payload } = input;
  db.prepare(
    `INSERT INTO locations (user_id, couple_id, latitude, longitude, accuracy_m, taken_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       couple_id = excluded.couple_id,
       latitude = excluded.latitude,
       longitude = excluded.longitude,
       accuracy_m = excluded.accuracy_m,
       taken_at = excluded.taken_at,
       updated_at = excluded.updated_at`,
  ).run(
    input.userId,
    input.coupleId,
    payload.latitude,
    payload.longitude,
    payload.accuracyM ?? null,
    payload.takenAt,
    input.now.toISOString(),
  );
  return {
    userId: input.userId,
    latitude: payload.latitude,
    longitude: payload.longitude,
    ...(payload.accuracyM !== undefined ? { accuracyM: payload.accuracyM } : {}),
    takenAt: payload.takenAt,
  };
}

/** Apaga a última posição da pessoa (ao pausar). Nada fica guardado enquanto estiver pausada. */
export function clearLocation(db: Database, input: { userId: string }): void {
  db.prepare('DELETE FROM locations WHERE user_id = ?').run(input.userId);
}

/** Última posição de cada pessoa do casal. */
export function listLocations(db: Database, input: { coupleId: string }): LocationEntry[] {
  const rows = db
    .prepare(
      `SELECT user_id AS userId, latitude, longitude, accuracy_m AS accuracyM, taken_at AS takenAt
       FROM locations WHERE couple_id = ?`,
    )
    .all(input.coupleId) as LocationRow[];
  return rows.map((row) => ({
    userId: row.userId,
    latitude: row.latitude,
    longitude: row.longitude,
    ...(row.accuracyM !== null ? { accuracyM: row.accuracyM } : {}),
    takenAt: row.takenAt,
  }));
}
