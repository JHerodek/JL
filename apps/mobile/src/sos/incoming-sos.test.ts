import {
  applyIncomingSos,
  alertScreenStateOf,
  NO_INCOMING,
  type IncomingSos,
} from './incoming-sos';

const alert = {
  id: 'alert-1',
  userId: 'joao',
  status: 'active' as const,
  latitude: -23.55,
  longitude: -46.63,
  takenAt: '2026-12-13T10:00:00.000Z',
};

describe('SOS recebido do parceiro', () => {
  it('o disparo vira alerta ativo, sem atualização ainda (tela "ativo")', () => {
    const state = applyIncomingSos(NO_INCOMING, 'trigger', alert);

    expect(state).toEqual({ status: 'ringing', alert, updates: 0 });
    expect(alertScreenStateOf(state)).toBe('active');
  });

  it('a posição nova do mesmo alerta conta como atualização (tela "atualizado")', () => {
    const start = applyIncomingSos(NO_INCOMING, 'trigger', alert);
    const moved = { ...alert, latitude: -23.6, takenAt: '2026-12-13T10:15:00.000Z' };
    const state = applyIncomingSos(start, 'location', moved);

    expect(state).toEqual({ status: 'ringing', alert: moved, updates: 1 });
    expect(alertScreenStateOf(state)).toBe('updated');
  });

  it('"Estou bem" do parceiro encerra o alerta que está na tela (tela "encerrado")', () => {
    const start = applyIncomingSos(NO_INCOMING, 'trigger', alert);
    const resolved = { ...alert, status: 'resolved' as const };
    const state = applyIncomingSos(start, 'resolve', resolved);

    expect(state).toEqual({ status: 'ended', alert: resolved });
    expect(alertScreenStateOf(state)).toBe('ended');
  });

  it('encerramento de outro alerta não mexe no que está na tela', () => {
    const start = applyIncomingSos(NO_INCOMING, 'trigger', alert);
    const state = applyIncomingSos(start, 'resolve', { ...alert, id: 'outro', status: 'resolved' });

    expect(state).toBe(start);
  });

  it('posição de um alerta que chegou sem o disparo passa a valer como ativo', () => {
    const state = applyIncomingSos(NO_INCOMING, 'location', alert);

    expect(state).toEqual({ status: 'ringing', alert, updates: 0 });
  });

  it('posição depois do encerramento não reabre o alerta', () => {
    const ended: IncomingSos = {
      status: 'ended',
      alert: { ...alert, status: 'resolved' },
    };
    expect(applyIncomingSos(ended, 'location', alert)).toBe(ended);
  });

  it('payload fora do formato é ignorado', () => {
    expect(applyIncomingSos(NO_INCOMING, 'trigger', { id: 'x' })).toBe(NO_INCOMING);
    expect(applyIncomingSos(NO_INCOMING, 'trigger', { ...alert, latitude: 999 })).toBe(NO_INCOMING);
  });

  it('sem nenhum alerta, a tela fica em "nenhum"', () => {
    expect(alertScreenStateOf(NO_INCOMING)).toBe('none');
  });
});
