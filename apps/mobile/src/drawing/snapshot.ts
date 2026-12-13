import type { DrawingStroke } from '@lj/shared';

/**
 * Imagem PNG do desenho atual (F4-T03), para o widget. Esta parte não fala com o Skia
 * diretamente: recebe as dependências, o que deixa o teste sem módulo nativo.
 */
export interface SnapshotSurface {
  drawPath(path: unknown, paint: unknown): void;
  /** PNG com os pixels desenhados, ou null se o Skia não conseguiu codificar. */
  encodePng(): Uint8Array | null;
}

export interface SnapshotDeps {
  makeSurface(width: number, height: number): SnapshotSurface | null;
  makePath(stroke: DrawingStroke, width: number, height: number): unknown;
  makePaint(color: string, strokeWidth: number): unknown;
}

export interface SnapshotSize {
  width: number;
  height: number;
}

/**
 * Desenha os traços numa superfície do tamanho pedido e devolve o PNG. Sem traços, devolve
 * uma imagem vazia (transparente). Tamanho zero ou superfície indisponível devolvem undefined.
 */
export function renderDrawingPng(
  strokes: readonly DrawingStroke[],
  size: SnapshotSize,
  deps: SnapshotDeps,
): Uint8Array | undefined {
  if (size.width <= 0 || size.height <= 0) {
    return undefined;
  }
  const surface = deps.makeSurface(size.width, size.height);
  if (!surface) {
    return undefined;
  }
  for (const stroke of strokes) {
    surface.drawPath(
      deps.makePath(stroke, size.width, size.height),
      deps.makePaint(stroke.color, stroke.width),
    );
  }
  return surface.encodePng() ?? undefined;
}
