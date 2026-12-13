import { randomUUID } from 'node:crypto';

import type { DrawingStroke } from '@lj/shared';

import { renderDrawingPng, type SnapshotDeps, type SnapshotSurface } from './snapshot';

const stroke = (color: string): DrawingStroke => ({
  id: randomUUID(),
  color,
  width: 4,
  points: [
    { x: 0.1, y: 0.1 },
    { x: 0.9, y: 0.9 },
  ],
});

/** Skia falso: registra o que foi desenhado e devolve um PNG de mentira. */
function fakeDeps(options: { surface?: boolean; png?: Uint8Array | null } = {}) {
  const drawn: { path: unknown; paint: unknown }[] = [];
  const created: { width: number; height: number }[] = [];
  const surface: SnapshotSurface = {
    drawPath: (path, paint) => {
      drawn.push({ path, paint });
    },
    encodePng: () => (options.png === undefined ? new Uint8Array([137, 80, 78, 71]) : options.png),
  };
  const deps: SnapshotDeps = {
    makeSurface: (width, height) => {
      created.push({ width, height });
      return options.surface === false ? null : surface;
    },
    makePath: (item, width, height) => ({ item: item.id, width, height }),
    makePaint: (color, strokeWidth) => ({ color, strokeWidth }),
  };
  return { deps, drawn, created };
}

describe('imagem do desenho para o widget', () => {
  it('desenha cada traço com a cor e a espessura dele e devolve o PNG', () => {
    const { deps, drawn, created } = fakeDeps();
    const strokes = [stroke('#7A1F35'), stroke('#C98B95')];

    const png = renderDrawingPng(strokes, { width: 480, height: 320 }, deps);

    expect(created).toEqual([{ width: 480, height: 320 }]);
    expect(drawn).toHaveLength(2);
    expect(drawn[0]?.paint).toEqual({ color: '#7A1F35', strokeWidth: 4 });
    expect(drawn[1]?.paint).toEqual({ color: '#C98B95', strokeWidth: 4 });
    expect(png).toEqual(new Uint8Array([137, 80, 78, 71]));
  });

  it('sem traços, ainda devolve uma imagem (vazia)', () => {
    const { deps, drawn } = fakeDeps();
    expect(renderDrawingPng([], { width: 100, height: 100 }, deps)).toBeDefined();
    expect(drawn).toEqual([]);
  });

  it('tamanho zero, superfície indisponível ou falha de codificação devolvem undefined', () => {
    expect(renderDrawingPng([], { width: 0, height: 10 }, fakeDeps().deps)).toBeUndefined();
    expect(
      renderDrawingPng([], { width: 10, height: 10 }, fakeDeps({ surface: false }).deps),
    ).toBeUndefined();
    expect(
      renderDrawingPng([], { width: 10, height: 10 }, fakeDeps({ png: null }).deps),
    ).toBeUndefined();
  });
});
