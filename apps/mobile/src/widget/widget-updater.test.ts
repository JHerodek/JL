import { randomUUID } from 'node:crypto';

import type { DrawingStroke } from '@lj/shared';

import { createWidgetUpdater, drawingKey } from './widget-updater';

const stroke = (): DrawingStroke => ({
  id: randomUUID(),
  color: '#7A1F35',
  width: 4,
  points: [{ x: 0.5, y: 0.5 }],
});

/** Relógio falso: os timers só disparam quando o teste manda. */
function fakeTimers() {
  let pending: { id: number; callback: () => void } | undefined;
  let next = 1;
  return {
    setTimer: (callback: () => void) => {
      pending = { id: next++, callback };
      return pending.id;
    },
    clearTimer: (handle: unknown) => {
      if (pending && pending.id === handle) {
        pending = undefined;
      }
    },
    fire: () => {
      const current = pending;
      pending = undefined;
      current?.callback();
    },
    hasPending: () => pending !== undefined,
  };
}

describe('atualização da imagem do widget', () => {
  it('publicação que falha é registrada sem conteúdo do desenho e não vira erro solto', async () => {
    const timers = fakeTimers();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const updater = createWidgetUpdater({
      render: () => new Uint8Array([1, 2, 3]),
      publish: () => Promise.reject(new Error('disco cheio')),
      debounceMs: 1000,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    updater.schedule([stroke()], 1);
    timers.fire();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(warn).toHaveBeenCalledWith('widget publish failed');
    expect(warn.mock.calls.flat().join(' ')).not.toMatch(/1,2,3|disco cheio/);
    warn.mockRestore();
  });

  it('depois de uma publicação que falhou, a próxima atualização com o mesmo desenho publica de novo', async () => {
    const timers = fakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const publish = jest
      .fn<Promise<void>, [Uint8Array]>()
      .mockRejectedValueOnce(new Error('falha'))
      .mockResolvedValue(undefined);
    const updater = createWidgetUpdater({
      render: () => new Uint8Array([1]),
      publish,
      debounceMs: 1000,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });
    const strokes = [stroke()];

    updater.schedule(strokes, 1);
    timers.fire();
    await new Promise((resolve) => setTimeout(resolve, 0));
    updater.schedule(strokes, 1);
    timers.fire();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(publish).toHaveBeenCalledTimes(2);
    jest.restoreAllMocks();
  });

  it('junta mudanças seguidas numa renderização só, com o último desenho', () => {
    const timers = fakeTimers();
    const rendered: number[] = [];
    const updater = createWidgetUpdater({
      render: (strokes) => {
        rendered.push(strokes.length);
        return new Uint8Array([1]);
      },
      publish: async () => undefined,
      debounceMs: 1000,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });
    const a = stroke();
    updater.schedule([a], 1.5);
    updater.schedule([a, stroke()], 1.5);
    updater.schedule([a, stroke(), stroke()], 1.5);

    timers.fire();

    expect(rendered).toEqual([3]);
  });

  it('não renderiza de novo se o desenho e a proporção são os mesmos', async () => {
    const timers = fakeTimers();
    let renders = 0;
    const published: number[] = [];
    const updater = createWidgetUpdater({
      render: () => {
        renders += 1;
        return new Uint8Array([7]);
      },
      publish: async (png) => {
        published.push(png.length);
      },
      debounceMs: 1000,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });
    const strokes = [stroke()];

    updater.schedule(strokes, 0.6);
    timers.fire();
    // Espera a publicação terminar: o desenho só conta como publicado depois dela dar certo.
    await new Promise((resolve) => setTimeout(resolve, 0));
    updater.schedule(strokes, 0.6);
    timers.fire();

    expect(renders).toBe(1);
    expect(published).toEqual([1]);
  });

  it('se o PNG não sair, não publica e tenta de novo na próxima mudança', () => {
    const timers = fakeTimers();
    let ok = false;
    let published = 0;
    const updater = createWidgetUpdater({
      render: () => (ok ? new Uint8Array([1]) : undefined),
      publish: async () => {
        published += 1;
      },
      debounceMs: 1000,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });
    const strokes = [stroke()];

    updater.schedule(strokes, 1);
    timers.fire();
    expect(published).toBe(0);

    ok = true;
    updater.schedule(strokes, 1);
    timers.fire();
    expect(published).toBe(1);
  });

  it('cancelar descarta a atualização agendada', () => {
    const timers = fakeTimers();
    let published = 0;
    const updater = createWidgetUpdater({
      render: () => new Uint8Array([1]),
      publish: async () => {
        published += 1;
      },
      debounceMs: 1000,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    updater.schedule([stroke()], 1);
    updater.cancel();

    expect(timers.hasPending()).toBe(false);
    expect(published).toBe(0);
  });

  it('a chave muda com a proporção e com os traços', () => {
    const a = stroke();
    expect(drawingKey([a], 1)).not.toBe(drawingKey([a], 2));
    expect(drawingKey([a], 1)).not.toBe(drawingKey([a, stroke()], 1));
  });
});
