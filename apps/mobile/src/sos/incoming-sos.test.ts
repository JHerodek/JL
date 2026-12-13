import {
  applyIncomingSos,
  alertScreenStateOf,
  NO_INCOMING,
  type IncomingSos,
} from './incoming-sos';

/** Quem usa este aparelho. O alerta de `joao` é do parceiro; o de `ana` seria o próprio. */
const ME = 'ana';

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
    const state = applyIncomingSos(NO_INCOMING, 'trigger', alert, ME);

    expect(state).toEqual({ status: 'ringing', alert, updates: 0 });
    expect(alertScreenStateOf(state)).toBe('active');
  });

  it('a posição nova do mesmo alerta conta como atualização (tela "atualizado")', () => {
    const start = applyIncomingSos(NO_INCOMING, 'trigger', alert, ME);
    const moved = { ...alert, latitude: -23.6, takenAt: '2026-12-13T10:15:00.000Z' };
    const state = applyIncomingSos(start, 'location', moved, ME);

    expect(state).toEqual({ status: 'ringing', alert: moved, updates: 1 });
    expect(alertScreenStateOf(state)).toBe('updated');
  });

  it('"Estou bem" do parceiro encerra o alerta que está na tela (tela "encerrado")', () => {
    const start = applyIncomingSos(NO_INCOMING, 'trigger', alert, ME);
    const resolved = { ...alert, status: 'resolved' as const };
    const state = applyIncomingSos(start, 'resolve', resolved, ME);

    expect(state).toEqual({ status: 'ended', alert: resolved });
    expect(alertScreenStateOf(state)).toBe('ended');
  });

  it('encerramento de outro alerta não mexe no que está na tela', () => {
    const start = applyIncomingSos(NO_INCOMING, 'trigger', alert, ME);
    const state = applyIncomingSos(
      start,
      'resolve',
      { ...alert, id: 'outro', status: 'resolved' },
      ME,
    );

    expect(state).toBe(start);
  });

  it('posição de um alerta que chegou sem o disparo passa a valer como ativo', () => {
    const state = applyIncomingSos(NO_INCOMING, 'location', alert, ME);

    expect(state).toEqual({ status: 'ringing', alert, updates: 0 });
  });

  it('posição depois do encerramento não reabre o alerta', () => {
    const ended: IncomingSos = {
      status: 'ended',
      alert: { ...alert, status: 'resolved' },
    };
    expect(applyIncomingSos(ended, 'location', alert, ME)).toBe(ended);
  });

  it('payload fora do formato é ignorado', () => {
    expect(applyIncomingSos(NO_INCOMING, 'trigger', { id: 'x' }, ME)).toBe(NO_INCOMING);
    expect(applyIncomingSos(NO_INCOMING, 'trigger', { ...alert, latitude: 999 }, ME)).toBe(
      NO_INCOMING,
    );
  });

  it('sem nenhum alerta, a tela fica em "nenhum"', () => {
    expect(alertScreenStateOf(NO_INCOMING)).toBe('none');
  });
});

describe('SOS do próprio usuário não toca no próprio aparelho', () => {
  const own = { ...alert, userId: ME };

  it('o disparo de quem usa o aparelho é ignorado', () => {
    expect(applyIncomingSos(NO_INCOMING, 'trigger', own, ME)).toBe(NO_INCOMING);
  });

  it('a posição do próprio alerta é ignorada mesmo sem disparo recebido', () => {
    expect(applyIncomingSos(NO_INCOMING, 'location', own, ME)).toBe(NO_INCOMING);
  });

  it('o encerramento do próprio alerta não encerra o alerta do parceiro na tela', () => {
    const start = applyIncomingSos(NO_INCOMING, 'trigger', alert, ME);
    const state = applyIncomingSos(start, 'resolve', { ...own, status: 'resolved' }, ME);

    expect(state).toBe(start);
  });
});
