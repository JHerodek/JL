import { createFakeClock } from './fake-clock';
import { SOS_MAX_SHARE_MS, SOS_RESEND_MS } from './sos-timing';
import { createSosSession, type SosDeps, type SosPosition } from './sos-session';

/** Deixa as promessas pendentes andarem (o SOS espera a posição antes de enviar). */
const flush = () => new Promise((resolve) => setImmediate(resolve));

const POSITION: SosPosition = {
  latitude: -23.55,
  longitude: -46.63,
  takenAt: '2026-12-13T10:00:00.000Z',
};

function setup(overrides: Partial<SosDeps> = {}) {
  const clock = createFakeClock(1_000_000);
  const deps: SosDeps = {
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    position: jest.fn(async () => POSITION),
    trigger: jest.fn(async () => 'alert-1'),
    location: jest.fn(async () => true),
    resolve: jest.fn(async () => true),
    ...overrides,
  };
  return { clock, deps, session: createSosSession(deps) };
}

describe('sessão do SOS', () => {
  it('o disparo envia a posição uma vez e fica ativo', async () => {
    const { deps, session } = setup();
    expect(await session.trigger()).toBe('started');

    expect(deps.trigger).toHaveBeenCalledWith(POSITION);
    expect(session.getState()).toMatchObject({ status: 'active', alertId: 'alert-1' });
  });

  it('disparo repetido enquanto ativo não cria outro alerta', async () => {
    const { deps, session } = setup();
    await session.trigger();

    expect(await session.trigger()).toBe('already');
    expect(deps.trigger).toHaveBeenCalledTimes(1);
  });

  it('sem posição, não dispara e mostra o erro', async () => {
    const { deps, session } = setup({ position: jest.fn(async () => undefined) });

    expect(await session.trigger()).toBe('no-position');
    expect(deps.trigger).not.toHaveBeenCalled();
    expect(session.getState()).toEqual({ status: 'idle', error: 'no-position' });
  });

  it('se o servidor não aceitar, fica parado com erro', async () => {
    const { session } = setup({ trigger: jest.fn(async () => undefined) });

    expect(await session.trigger()).toBe('failed');
    expect(session.getState()).toEqual({ status: 'idle', error: 'failed' });
  });

  it('reenvia a posição a cada 15 s enquanto ativo', async () => {
    const { clock, deps, session } = setup();
    await session.trigger();

    clock.advance(SOS_RESEND_MS);
    await flush();
    expect(deps.location).toHaveBeenCalledTimes(1);
    clock.advance(SOS_RESEND_MS);
    await flush();
    expect(deps.location).toHaveBeenCalledTimes(2);
    expect(deps.location).toHaveBeenCalledWith('alert-1', POSITION);
  });

  it('para de reenviar depois de 30 min, mas o alerta segue ativo até "Estou bem"', async () => {
    const { clock, deps, session } = setup();
    await session.trigger();

    clock.advance(SOS_MAX_SHARE_MS + SOS_RESEND_MS);
    await Promise.resolve();
    const sentBefore = (deps.location as ReturnType<typeof jest.fn>).mock.calls.length;
    clock.advance(SOS_RESEND_MS * 4);
    await Promise.resolve();

    expect((deps.location as ReturnType<typeof jest.fn>).mock.calls.length).toBe(sentBefore);
    expect(session.getState().status).toBe('active');
  });

  it('"Estou bem" encerra o alerta e para os reenvios', async () => {
    const { clock, deps, session } = setup();
    await session.trigger();

    expect(await session.resolve()).toBe(true);
    expect(deps.resolve).toHaveBeenCalledWith('alert-1');
    expect(session.getState()).toEqual({ status: 'idle' });
    expect(clock.pending()).toBe(0);
  });

  it('se o servidor não confirmar o encerramento, o alerta segue ativo e marca a falha', async () => {
    const { session } = setup({ resolve: jest.fn(async () => false) });
    await session.trigger();

    expect(await session.resolve()).toBe(false);
    expect(session.getState()).toMatchObject({ status: 'active', resolveFailed: true });
  });

  it('avisa quem está inscrito a cada mudança de estado', async () => {
    const { session } = setup();
    const listener = jest.fn();
    session.subscribe(listener);

    await session.trigger();
    await session.resolve();

    expect(listener).toHaveBeenCalledTimes(2);
  });
});
