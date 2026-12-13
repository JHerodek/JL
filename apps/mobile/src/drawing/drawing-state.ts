import { drawingStateSchema, type DrawingStroke } from '@lj/shared';

/** Junta traços sem repetir o id, mantendo a ordem de chegada. */
export function mergeStrokes(current: DrawingStroke[], incoming: DrawingStroke[]): DrawingStroke[] {
  const seen = new Set(current.map((stroke) => stroke.id));
  const fresh = incoming.filter((stroke) => !seen.has(stroke.id));
  return fresh.length === 0 ? current : [...current, ...fresh];
}

/** Estado enviado pelo servidor a quem conecta. Formato fora do esquema vira undefined. */
export function readDrawingState(raw: unknown): DrawingStroke[] | undefined {
  const parsed = drawingStateSchema.safeParse(raw);
  return parsed.success ? parsed.data.strokes : undefined;
}
