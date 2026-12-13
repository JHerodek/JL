import type { LocationUpdatePayload } from '@lj/shared';

import { shareLocations, type ShareDeps } from './share-flow';

const session = { baseUrl: 'https://servidor.exemplo', token: 'token-ficticio' };
const reading = (latitude: number, timestamp: number) => ({
  latitude,
  longitude: -46.6333,
  accuracy: 12,
  timestamp,
});

function deps(overrides: Partial<ShareDeps> = {}) {
  const sent: LocationUpdatePayload[] = [];
  let last: { latitude: number; longitude: number; takenAt: number } | undefined;
  const value: ShareDeps & { sent: LocationUpdatePayload[]; last: () => unknown } = {
    sent,
    last: () => last,
    isPaused: async () => false,
    lastSent: async () => last,
    saveLastSent: async (fix) => {
      last = fix;
    },
    session: async () => session,
    send: async (_session, payload) => {
      sent.push(payload);
      return true;
    },
    ...overrides,
  };
  return value;
}

describe('tratamento das leituras em segundo plano', () => {
  it('manda a leitura mais recente com a precisão e a hora em ISO', async () => {
    const d = deps();
    const outcome = await shareLocations([reading(-23.55, 1_000), reading(-23.5505, 2_000)], d);
    expect(outcome).toBe('sent');
    expect(d.sent).toEqual([
      {
        latitude: -23.5505,
        longitude: -46.6333,
        accuracyM: 12,
        takenAt: new Date(2_000).toISOString(),
      },
    ]);
  });

  it('pausado não envia nada, mesmo com leitura nova', async () => {
    const d = deps({ isPaused: async () => true });
    expect(await shareLocations([reading(-23.55, 1_000)], d)).toBe('paused');
    expect(d.sent).toEqual([]);
  });

  it('sem sessão (saiu da conta) não envia nada', async () => {
    const d = deps({ session: async () => null });
    expect(await shareLocations([reading(-23.55, 1_000)], d)).toBe('no-session');
    expect(d.sent).toEqual([]);
  });

  it('sem mudança suficiente, não envia e não grava nada', async () => {
    const d = deps({
      lastSent: async () => ({ latitude: -23.55, longitude: -46.6333, takenAt: 1_000 }),
    });
    expect(await shareLocations([reading(-23.55, 2_000)], d)).toBe('skipped');
    expect(d.sent).toEqual([]);
  });

  it('se o servidor não confirma, não grava como enviada (tenta de novo depois)', async () => {
    const d = deps({ send: async () => false });
    expect(await shareLocations([reading(-23.55, 1_000)], d)).toBe('failed');
    expect(d.last()).toBeUndefined();
  });

  it('lote vazio não faz nada', async () => {
    expect(await shareLocations([], deps())).toBe('skipped');
  });
});
