import { randomUUID } from 'node:crypto';

import type { DrawingStroke } from '@lj/shared';

import { applyServerState, mergeStrokes, readDrawingState } from './drawing-state';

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

  it('o estado do servidor substitui o da tela: traço apagado pelo parceiro offline some', () => {
    const a = stroke();
    const b = stroke();

    expect(applyServerState([a, b], { strokes: [] })).toEqual([]);
    expect(applyServerState([a], { strokes: [b] })).toEqual([b]);
  });

  it('estado fora do formato mantém o que já está na tela', () => {
    const current = [stroke()];

    expect(applyServerState(current, 'lixo')).toBe(current);
  });
});
