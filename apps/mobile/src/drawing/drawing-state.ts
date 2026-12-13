import { drawingStateSchema, type DrawingStroke } from '@lj/shared';

/** Junta traços sem repetir o id, mantendo a ordem de chegada. */
export function mergeStrokes(current: DrawingStroke[], incoming: DrawingStroke[]): DrawingStroke[] {
  const seen = new Set(current.map((stroke) => stroke.id));
  const fresh = incoming.filter((stroke) => !seen.has(stroke.id));
  return fresh.length === 0 ? current : [...current, ...fresh];
}

/**
 * Estado do servidor ao (re)conectar: ele é a verdade. Traços da tela que não estão nele (apagados
 * pelo parceiro enquanto estávamos offline) saem. Estado fora do formato mantém a tela como está.
 */
export function applyServerState(current: DrawingStroke[], raw: unknown): DrawingStroke[] {
  const incoming = readDrawingState(raw);
  return incoming ? [...incoming] : current;
}

/** Estado enviado pelo servidor a quem conecta. Formato fora do esquema vira undefined. */
export function readDrawingState(raw: unknown): DrawingStroke[] | undefined {
  const parsed = drawingStateSchema.safeParse(raw);
  return parsed.success ? parsed.data.strokes : undefined;
}
