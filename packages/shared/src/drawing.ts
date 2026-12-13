import { z } from 'zod';

/**
 * Desenho ao vivo (F4). Coordenadas normalizadas de 0 a 1 para o tamanho da tela, assim cada
 * aparelho desenha na própria resolução. Um traço é um id, uma cor, uma espessura e os pontos.
 */
export const DRAWING_MAX_STROKES_PER_BATCH = 50;
export const DRAWING_MAX_POINTS_PER_STROKE = 500;

export const drawingPointSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
});

export const drawingStrokeSchema = z
  .object({
    id: z.uuid(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    width: z.number().int().min(1).max(30),
    points: z.array(drawingPointSchema).min(1).max(DRAWING_MAX_POINTS_PER_STROKE),
  })
  .strict();

/** Payload de `drawing:stroke`: um lote de traços (o app agrupa os pontos antes de enviar). */
export const sendDrawingStrokesPayloadSchema = z
  .object({
    strokes: z.array(drawingStrokeSchema).min(1).max(DRAWING_MAX_STROKES_PER_BATCH),
  })
  .strict();

/** Payload de `drawing:clear`: apaga o desenho atual do casal. */
export const clearDrawingPayloadSchema = z.object({ id: z.uuid() }).strict();

/** Estado atual do desenho, enviado a quem conecta. */
export const drawingStateSchema = z.object({
  strokes: z.array(drawingStrokeSchema),
});

export type DrawingPoint = z.infer<typeof drawingPointSchema>;
export type DrawingStroke = z.infer<typeof drawingStrokeSchema>;
export type SendDrawingStrokesPayload = z.infer<typeof sendDrawingStrokesPayloadSchema>;
export type ClearDrawingPayload = z.infer<typeof clearDrawingPayloadSchema>;
export type DrawingState = z.infer<typeof drawingStateSchema>;
