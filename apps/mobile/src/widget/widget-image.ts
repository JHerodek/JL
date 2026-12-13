/**
 * Imagem do widget como `data:` URI. O widget roda sem a tela do app, então a imagem vem em
 * base64 junto do próprio PNG.
 */
/** URI de PNG em base64, no formato que o widget aceita como imagem. */
export type WidgetPngUri = `data:image/png;base64,${string}`;

export function pngDataUri(base64: string): WidgetPngUri {
  return `data:image/png;base64,${base64}`;
}

/** Nome do arquivo com o último PNG do desenho, no armazenamento do app (não é mídia da área). */
export const WIDGET_PNG_NAME = 'lj-widget-drawing.png';
