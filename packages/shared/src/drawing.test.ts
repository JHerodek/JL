import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  DRAWING_MAX_STROKES_PER_BATCH,
  clearDrawingPayloadSchema,
  drawingStrokeSchema,
  sendDrawingStrokesPayloadSchema,
} from './drawing.js';

const stroke = () => ({
  id: randomUUID(),
  color: '#7a1d2e',
  width: 4,
  points: [{ x: 0, y: 1 }],
});

describe('esquemas do desenho ao vivo', () => {
  it('aceita traço com coordenadas de 0 a 1 e cor hexadecimal', () => {
    expect(drawingStrokeSchema.safeParse(stroke()).success).toBe(true);
  });

  it('recusa ponto fora de 0 a 1, cor que não é hex e campo extra', () => {
    expect(drawingStrokeSchema.safeParse({ ...stroke(), points: [{ x: 1.5, y: 0 }] }).success).toBe(
      false,
    );
    expect(drawingStrokeSchema.safeParse({ ...stroke(), color: 'red' }).success).toBe(false);
    expect(drawingStrokeSchema.safeParse({ ...stroke(), text: 'extra' }).success).toBe(false);
  });

  it('lote tem de 1 a 50 traços', () => {
    expect(sendDrawingStrokesPayloadSchema.safeParse({ strokes: [] }).success).toBe(false);
    const tooMany = Array.from({ length: DRAWING_MAX_STROKES_PER_BATCH + 1 }, stroke);
    expect(sendDrawingStrokesPayloadSchema.safeParse({ strokes: tooMany }).success).toBe(false);
    expect(sendDrawingStrokesPayloadSchema.safeParse({ strokes: [stroke()] }).success).toBe(true);
  });

  it('limpar exige um id de uuid', () => {
    expect(clearDrawingPayloadSchema.safeParse({ id: randomUUID() }).success).toBe(true);
    expect(clearDrawingPayloadSchema.safeParse({ id: 'nao-e-uuid' }).success).toBe(false);
  });
});
