import type { Database } from 'better-sqlite3';
import type { MoodEntry, MoodKey, MoodState } from '@lj/shared';

interface MoodRow {
  userId: string;
  mood: MoodKey | null;
  updatedAt: string;
}

/** Humor de cada pessoa do casal (última escolha). */
export function listMoods(db: Database, input: { coupleId: string }): MoodState {
  const rows = db
    .prepare(
      'SELECT user_id AS userId, mood, updated_at AS updatedAt FROM moods WHERE couple_id = ?',
    )
    .all(input.coupleId) as MoodRow[];
  return { moods: rows };
}

/** Guarda o humor da pessoa, substituindo o anterior. `null` limpa. */
export function saveMood(
  db: Database,
  input: { coupleId: string; userId: string; mood: MoodKey | null; now: Date },
): MoodEntry {
  const stamp = input.now.toISOString();
  db.prepare(
    `INSERT INTO moods (user_id, couple_id, mood, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET mood = excluded.mood, updated_at = excluded.updated_at`,
  ).run(input.userId, input.coupleId, input.mood, stamp);
  return { userId: input.userId, mood: input.mood, updatedAt: stamp };
}
