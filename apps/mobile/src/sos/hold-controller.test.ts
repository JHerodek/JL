import { createHoldController } from './hold-controller';
import { createFakeClock } from './fake-clock';

function setup() {
  const clock = createFakeClock();
  const onFire = jest.fn();
  const onProgress = jest.fn();
  const vibrate = jest.fn();
  const hold = createHoldController({
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    onProgress,
    onFire,
    vibrate,
  });
  return { clock, onFire, onProgress, vibrate, hold };
}

describe('gesto de segurar o SOS', () => {
  it('soltar antes de 2 s não dispara', () => {
    const { clock, onFire, onProgress, hold } = setup();
    hold.press();
    clock.advance(1_500);
    hold.release();
    clock.advance(5_000);

    expect(onFire).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenLastCalledWith(0);
    expect(clock.pending()).toBe(0);
  });

  it('segurar 2 s dispara uma vez, mesmo que continue segurando', () => {
    const { clock, onFire, hold } = setup();
    hold.press();
    clock.advance(2_000);
    clock.advance(10_000);
    hold.release();

    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it('soltar depois dos 2 s, antes do próximo tique, também dispara uma vez', () => {
    const { clock, onFire, hold } = setup();
    hold.press();
    clock.advance(2_010);
    hold.release();
    clock.advance(1_000);

    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it('o progresso sobe de 0 a 1 durante o toque', () => {
    const { clock, onProgress, hold } = setup();
    hold.press();
    clock.advance(1_000);

    const values = onProgress.mock.calls.map((call) => call[0] as number);
    expect(values[0]).toBe(0);
    expect(values.at(-2)).toBeCloseTo(0.5, 1);
  });

  it('vibra ao começar e ao disparar', () => {
    const { clock, vibrate, hold } = setup();
    hold.press();
    expect(vibrate).toHaveBeenCalledTimes(1);
    clock.advance(2_000);
    expect(vibrate).toHaveBeenCalledTimes(2);
  });
});
