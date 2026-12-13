import { randomUUID } from 'node:crypto';

import type { DrawingStroke } from '@lj/shared';

import { mergeStrokes, readDrawingState } from './drawing-state';

const stroke = (id = randomUUID()): DrawingStroke => ({
  id,
  color: '#7A1F35',
  width: 3,
  points: [{ x: 0.2, y: 0.3 }],
});

describe('estado do desenho no app', () => {
  it('mesclar não repete traço com o mesmo id e mantém a ordem', () => {
    const a = stroke();
    const b = stroke();
    const merged = mergeStrokes([a], [a, b]);
    expect(merged.map((item) => item.id)).toEqual([a.id, b.id]);
    expect(mergeStrokes(merged, [b])).toBe(merged);
  });

  it('lê o estado do servidor e recusa o que não tem o formato', () => {
    const a = stroke();
    expect(readDrawingState({ strokes: [a] })).toEqual([a]);
    expect(readDrawingState({ strokes: [{ ...a, points: [{ x: 9, y: 0 }] }] })).toBeUndefined();
    expect(readDrawingState('lixo')).toBeUndefined();
  });
});
