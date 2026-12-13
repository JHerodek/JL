import type { Database } from 'better-sqlite3';
import { drawingStrokeSchema, type DrawingStroke } from '@lj/shared';

interface StrokeRow {
  stroke: string;
}

/**
 * Grava um lote de traços do casal. Traço com id já gravado é ignorado, então reenviar o lote
 * não duplica. Devolve só os traços que entraram agora, para o repasse não repetir o que já
 * estava no outro aparelho.
 */
export function addStrokes(
  db: Database,
  input: { coupleId: string; senderId: string; strokes: DrawingStroke[]; now: Date },
): DrawingStroke[] {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO drawing_strokes (id, couple_id, sender_id, stroke, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  return db.transaction(() => {
    const added: DrawingStroke[] = [];
    for (const stroke of input.strokes) {
      const result = insert.run(
        stroke.id,
        input.coupleId,
        input.senderId,
        JSON.stringify(stroke),
        input.now.toISOString(),
      );
      if (result.changes > 0) {
        added.push(stroke);
      }
    }
    return added;
  })();
}

/** Apaga o desenho atual do casal. Devolve quantos traços saíram. */
export function clearDrawing(db: Database, input: { coupleId: string }): number {
  return db.prepare('DELETE FROM drawing_strokes WHERE couple_id = ?').run(input.coupleId).changes;
}

/** Estado atual do desenho do casal, na ordem em que foi feito. */
export function listStrokes(db: Database, input: { coupleId: string }): DrawingStroke[] {
  const rows = db
    .prepare('SELECT stroke FROM drawing_strokes WHERE couple_id = ? ORDER BY seq ASC')
    .all(input.coupleId) as StrokeRow[];
  return rows.map((row) => drawingStrokeSchema.parse(JSON.parse(row.stroke)));
}
