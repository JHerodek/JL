import type { DrawingStroke } from '@lj/shared';

/** Tipo do aviso silencioso que o servidor manda quando o desenho muda (F4-T04). */
export const DRAWING_PUSH_KIND = 'drawing';

/** Nome da tarefa que roda com o app fechado quando chega o aviso. */
export const DRAWING_PUSH_TASK = 'lj-drawing-push';

/** Proporção usada se nunca foi salva uma (tela de desenho ainda não aberta). */
export const DEFAULT_ASPECT = 1;

/**
 * Lê o tipo do aviso. No Android o expo-notifications entrega os dados do FCM em
 * `data.dataString` (JSON); aceita também `data.kind` direto, para testes e outras entregas.
 */
export function isDrawingPush(payload: unknown): boolean {
  const data = readRecord(payload)?.data;
  const record = readRecord(data);
  if (!record) {
    return false;
  }
  if (record.kind === DRAWING_PUSH_KIND) {
    return true;
  }
  if (typeof record.dataString !== 'string') {
    return false;
  }
  try {
    return readRecord(JSON.parse(record.dataString))?.kind === DRAWING_PUSH_KIND;
  } catch {
    return false;
  }
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Proporção válida para a renderização: número positivo e finito, senão o padrão. */
export function normalizeAspect(aspect: number | undefined): number {
  return typeof aspect === 'number' && Number.isFinite(aspect) && aspect > 0
    ? aspect
    : DEFAULT_ASPECT;
}

export interface DrawingPushDeps {
  /** Desenho atual do servidor; undefined se não conectou ou o formato veio errado. */
  fetchStrokes(): Promise<DrawingStroke[] | undefined>;
  readAspect(): Promise<number | undefined>;
  render(strokes: readonly DrawingStroke[], aspect: number): Uint8Array | undefined;
  publish(png: Uint8Array): Promise<void>;
}

/**
 * Busca o desenho, renderiza e atualiza o widget. Devolve true se publicou. Não faz nada além
 * disso: sem desenho válido, o widget continua com a imagem anterior.
 */
export async function refreshDrawingFromPush(deps: DrawingPushDeps): Promise<boolean> {
  const strokes = await deps.fetchStrokes();
  if (!strokes) {
    return false;
  }
  const png = deps.render(strokes, normalizeAspect(await deps.readAspect()));
  if (!png) {
    return false;
  }
  await deps.publish(png);
  return true;
}
