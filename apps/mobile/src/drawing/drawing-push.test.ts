import type { DrawingStroke } from '@lj/shared';

import {
  DEFAULT_ASPECT,
  isDrawingPush,
  normalizeAspect,
  refreshDrawingFromPush,
  type DrawingPushDeps,
} from './drawing-push';

const STROKE: DrawingStroke = {
  id: '11111111-1111-4111-8111-111111111111',
  color: '#7A1F35',
  width: 4,
  points: [{ x: 0.1, y: 0.2 }],
};

function fakeDeps(overrides: Partial<DrawingPushDeps> = {}) {
  const published: Uint8Array[] = [];
  const renders: Array<{ count: number; aspect: number }> = [];
  const deps: DrawingPushDeps = {
    fetchStrokes: jest.fn(async () => [STROKE]),
    readAspect: jest.fn(async () => 0.5),
    render: jest.fn((strokes: readonly DrawingStroke[], aspect: number) => {
      renders.push({ count: strokes.length, aspect });
      return new Uint8Array([1, 2, 3]);
    }),
    publish: jest.fn(async (png: Uint8Array) => {
      published.push(png);
    }),
    ...overrides,
  };
  return { deps, published, renders };
}

describe('isDrawingPush', () => {
  it('reconhece o aviso quando os dados vêm em dataString (JSON), como no Android', () => {
    expect(isDrawingPush({ data: { dataString: '{"kind":"drawing"}' } })).toBe(true);
  });

  it('reconhece o aviso com kind direto nos dados', () => {
    expect(isDrawingPush({ data: { kind: 'drawing' } })).toBe(true);
  });

  it('ignora outros tipos, JSON inválido e payloads sem dados', () => {
    expect(isDrawingPush({ data: { dataString: '{"kind":"sos"}' } })).toBe(false);
    expect(isDrawingPush({ data: { dataString: '{não é json' } })).toBe(false);
    expect(isDrawingPush({ data: { kind: 'message' } })).toBe(false);
    expect(isDrawingPush({})).toBe(false);
    expect(isDrawingPush(undefined)).toBe(false);
    expect(isDrawingPush({ data: 'texto' })).toBe(false);
  });
});

describe('normalizeAspect', () => {
  it('aceita proporção positiva e finita; o resto vira o padrão', () => {
    expect(normalizeAspect(0.5)).toBe(0.5);
    expect(normalizeAspect(0)).toBe(DEFAULT_ASPECT);
    expect(normalizeAspect(-1)).toBe(DEFAULT_ASPECT);
    expect(normalizeAspect(Number.NaN)).toBe(DEFAULT_ASPECT);
    expect(normalizeAspect(undefined)).toBe(DEFAULT_ASPECT);
  });
});

describe('refreshDrawingFromPush', () => {
  it('busca o desenho, renderiza com a proporção salva e publica no widget', async () => {
    const { deps, published, renders } = fakeDeps();

    await expect(refreshDrawingFromPush(deps)).resolves.toBe(true);

    expect(renders).toEqual([{ count: 1, aspect: 0.5 }]);
    expect(published).toEqual([new Uint8Array([1, 2, 3])]);
  });

  it('usa a proporção padrão quando a tela de desenho nunca foi aberta', async () => {
    const { deps, renders } = fakeDeps({ readAspect: async () => undefined });

    await refreshDrawingFromPush(deps);

    expect(renders[0]?.aspect).toBe(DEFAULT_ASPECT);
  });

  it('não publica nada se o servidor não respondeu ou o desenho veio inválido', async () => {
    const { deps, published } = fakeDeps({ fetchStrokes: async () => undefined });

    await expect(refreshDrawingFromPush(deps)).resolves.toBe(false);
    expect(published).toHaveLength(0);
  });

  it('não publica se a renderização falhou, mantendo a imagem anterior do widget', async () => {
    const { deps, published } = fakeDeps({ render: () => undefined });

    await expect(refreshDrawingFromPush(deps)).resolves.toBe(false);
    expect(published).toHaveLength(0);
  });
});
