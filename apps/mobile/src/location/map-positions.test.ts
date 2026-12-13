import {
  applyLocationPaused,
  applyLocationState,
  applyLocationUpdate,
  markersFor,
  regionFor,
} from './map-positions';

const ana = {
  userId: 'ana',
  latitude: -23.55,
  longitude: -46.63,
  accuracyM: 8,
  takenAt: '2026-12-13T10:00:00.000Z',
};
const joao = {
  userId: 'joao',
  latitude: -23.56,
  longitude: -46.64,
  takenAt: '2026-12-13T10:05:00.000Z',
};

describe('posições do casal no mapa', () => {
  it('o estado inicial vem do location:state e substitui o anterior', () => {
    const state = applyLocationState({ locations: [ana, joao] });
    expect(Object.keys(state).sort()).toEqual(['ana', 'joao']);
    expect(state.ana?.latitude).toBe(-23.55);
  });

  it('um estado malformado não altera nada', () => {
    expect(applyLocationState({ locations: [{ userId: 'x' }] })).toEqual({});
  });

  it('um update substitui só a posição da pessoa que enviou', () => {
    const start = applyLocationState({ locations: [ana, joao] });
    const next = applyLocationUpdate(start, { ...ana, latitude: -23.6 });

    expect(next.ana?.latitude).toBe(-23.6);
    expect(next.joao).toEqual(start.joao);
  });

  it('update malformado é ignorado', () => {
    const start = applyLocationState({ locations: [ana] });
    expect(applyLocationUpdate(start, { userId: 'ana', latitude: 500 })).toBe(start);
  });

  it('marcadores: o próprio aparelho vem primeiro e é marcado como "mine"', () => {
    const markers = markersFor(applyLocationState({ locations: [joao, ana] }), 'ana');
    expect(markers.map((marker) => [marker.userId, marker.mine])).toEqual([
      ['ana', true],
      ['joao', false],
    ]);
  });

  it('região: sem marcadores não enquadra ninguém', () => {
    expect(regionFor([])).toBeUndefined();
  });

  it('região: centro entre os pontos e folga que os mantém dentro da tela', () => {
    const region = regionFor(markersFor(applyLocationState({ locations: [ana, joao] }), 'ana'));
    expect(region?.latitude).toBeCloseTo(-23.555, 5);
    expect(region?.longitude).toBeCloseTo(-46.635, 5);
    expect(region?.latitudeDelta).toBeGreaterThan(0.01);
    expect(region?.longitudeDelta).toBeGreaterThan(0.01);
  });

  it('região: dois pontos no mesmo lugar não geram zoom infinito', () => {
    const same = applyLocationState({ locations: [ana, { ...joao, ...ana, userId: 'joao' }] });
    const region = regionFor(markersFor(same, 'ana'));
    expect(region?.latitudeDelta).toBe(0.01);
    expect(region?.longitudeDelta).toBe(0.01);
  });
});

describe('pausa do parceiro (location:paused)', () => {
  it('tira a posição do parceiro do mapa e mantém a própria', () => {
    const state = applyLocationUpdate(applyLocationUpdate({}, ana), joao);

    const next = applyLocationPaused(state, { userId: 'joao' });

    expect(next).toEqual({ ana });
  });

  it('pausa de quem não está no mapa não muda nada', () => {
    const state = applyLocationUpdate({}, ana);

    expect(applyLocationPaused(state, { userId: 'joao' })).toBe(state);
  });

  it('payload fora do formato é ignorado', () => {
    const state = applyLocationUpdate({}, ana);

    expect(applyLocationPaused(state, { latitude: -23.55 })).toBe(state);
    expect(applyLocationPaused(state, { userId: 'joao', latitude: -23.55 })).toBe(state);
  });
});
