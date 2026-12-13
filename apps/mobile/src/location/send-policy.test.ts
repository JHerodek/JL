import { DEFAULT_SEND_POLICY, haversineMeters, shouldSend, type Fix } from './send-policy';

const base: Fix = { latitude: -23.5505, longitude: -46.6333, takenAt: 1_000_000 };

describe('quando mandar a localização', () => {
  it('a primeira posição sempre sai', () => {
    expect(shouldSend(undefined, base)).toBe(true);
  });

  it('mesma posição e pouco tempo: não manda', () => {
    expect(shouldSend(base, { ...base, takenAt: base.takenAt + 30_000 })).toBe(false);
  });

  it('andou além do limiar de distância: manda', () => {
    // ~0,0003 grau de latitude é cerca de 33 m.
    const moved = { ...base, latitude: base.latitude + 0.0003, takenAt: base.takenAt + 30_000 };
    expect(haversineMeters(base, moved)).toBeGreaterThan(DEFAULT_SEND_POLICY.minDistanceM);
    expect(shouldSend(base, moved)).toBe(true);
  });

  it('andou pouco abaixo do limiar: não manda', () => {
    // ~0,0001 grau de latitude é cerca de 11 m.
    const moved = { ...base, latitude: base.latitude + 0.0001, takenAt: base.takenAt + 30_000 };
    expect(shouldSend(base, moved)).toBe(false);
  });

  it('parado, mas passou o intervalo: manda (mantém o outro celular atualizado)', () => {
    const later = { ...base, takenAt: base.takenAt + DEFAULT_SEND_POLICY.maxIntervalMs };
    expect(shouldSend(base, later)).toBe(true);
  });

  it('distância de Haversine: um grau de latitude fica perto de 111 km', () => {
    const d = haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 });
    expect(d).toBeGreaterThan(110_500);
    expect(d).toBeLessThan(111_500);
  });
});
