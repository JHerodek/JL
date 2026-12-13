import {
  Outbox,
  type OutboxItem,
  type OutboxOptions,
  type OutboxStore,
  type SendResult,
} from './outbox';
import type { Message } from '@lj/shared';

/** Sem temporizador real: as novas tentativas dos testes não ficam vivas depois do teste. */
const noSchedule = () => () => undefined;

function makeOutbox(options: OutboxOptions): Outbox {
  return new Outbox({ schedule: noSchedule, ...options });
}

function memoryStore(initial: OutboxItem[] = []): OutboxStore & { items: OutboxItem[] } {
  const holder = { items: [...initial] };
  return {
    items: holder.items,
    async load() {
      return [...holder.items];
    },
    async save(items) {
      holder.items = [...items];
      this.items = holder.items;
    },
  };
}

function fakeMessage(id: string, text: string): Message {
  return {
    id,
    senderId: 'ana',
    text,
    createdAt: '2026-12-12T12:00:00.000Z',
    readAt: null,
    mediaId: null,
    mediaKind: null,
  };
}

function idSequence(): () => string {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
}

describe('Outbox (fila offline)', () => {
  it('guarda as mensagens na ordem em que foram escritas', async () => {
    const outbox = makeOutbox({
      store: memoryStore(),
      send: async () => ({ kind: 'retry' }),
      newId: idSequence(),
      now: () => '2026-12-12T12:00:00.000Z',
    });

    await outbox.enqueue('primeira');
    await outbox.enqueue('segunda');

    expect(outbox.pending().map((item) => item.text)).toEqual(['primeira', 'segunda']);
  });

  it('envia na ordem e tira da fila as confirmadas', async () => {
    const sent: string[] = [];
    const confirmed: string[] = [];
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      send: async (item): Promise<SendResult> => {
        sent.push(item.text);
        return { kind: 'sent', message: fakeMessage(item.id, item.text) };
      },
    });
    await outbox.enqueue('um');
    await outbox.enqueue('dois');

    await outbox.flush({ onSent: (message) => confirmed.push(message.text) });

    expect(sent).toEqual(['um', 'dois']);
    expect(confirmed).toEqual(['um', 'dois']);
    expect(outbox.pending()).toEqual([]);
  });

  it('para no primeiro erro de rede e mantém a ordem dos que faltam', async () => {
    const attempts: string[] = [];
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      send: async (item): Promise<SendResult> => {
        attempts.push(item.text);
        if (item.text === 'dois') {
          return { kind: 'retry' };
        }
        return { kind: 'sent', message: fakeMessage(item.id, item.text) };
      },
    });
    await outbox.enqueue('um');
    await outbox.enqueue('dois');
    await outbox.enqueue('tres');

    await outbox.flush();

    expect(attempts).toEqual(['um', 'dois']);
    expect(outbox.pending().map((item) => item.text)).toEqual(['dois', 'tres']);
  });

  it('descarta mensagem recusada em definitivo e segue com as próximas', async () => {
    const rejected: string[] = [];
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      send: async (item): Promise<SendResult> =>
        item.text === 'ruim'
          ? { kind: 'rejected' }
          : { kind: 'sent', message: fakeMessage(item.id, item.text) },
    });
    await outbox.enqueue('ruim');
    await outbox.enqueue('boa');

    await outbox.flush({ onRejected: (item) => rejected.push(item.text) });

    expect(rejected).toEqual(['ruim']);
    expect(outbox.pending()).toEqual([]);
  });

  it('persiste a fila e a recupera depois de reiniciar o app', async () => {
    const store = memoryStore();
    const first = makeOutbox({
      store,
      newId: idSequence(),
      send: async () => ({ kind: 'retry' }),
    });
    await first.enqueue('ficou pendente');

    const afterRestart = makeOutbox({
      store,
      newId: idSequence(),
      send: async (item) => ({ kind: 'sent', message: fakeMessage(item.id, item.text) }),
    });
    await afterRestart.load();

    expect(afterRestart.pending().map((item) => item.text)).toEqual(['ficou pendente']);
    await afterRestart.flush();
    expect(store.items).toEqual([]);
  });

  it('não envia em paralelo: um flush enquanto outro roda espera o mesmo envio', async () => {
    let calls = 0;
    let release: (() => void) | undefined;
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      send: (item) => {
        calls += 1;
        return new Promise<SendResult>((resolve) => {
          release = () => resolve({ kind: 'sent', message: fakeMessage(item.id, item.text) });
        });
      },
    });
    await outbox.enqueue('uma');

    const first = outbox.flush();
    const second = outbox.flush();
    await new Promise((resolve) => setTimeout(resolve, 0));
    release?.();
    await Promise.all([first, second]);

    expect(calls).toBe(1);
    expect(outbox.pending()).toEqual([]);
  });

  it('guarda o patch do retry (ex.: id da foto já enviada) antes de tentar de novo', async () => {
    const store = memoryStore();
    const outbox = makeOutbox({
      store,
      send: async () => ({ kind: 'retry', patch: { mediaId: 'media-1' } }),
      newId: idSequence(),
      now: () => '2026-12-12T12:00:00.000Z',
    });
    await outbox.enqueue('legenda', {
      uri: 'file:///f.jpg',
      mimeType: 'image/jpeg',
      name: 'f.jpg',
    });

    await outbox.flush();

    expect(outbox.pending()[0]?.mediaId).toBe('media-1');
    expect(store.items[0]?.mediaId).toBe('media-1');
    expect(outbox.pending()[0]?.media?.uri).toBe('file:///f.jpg');
  });
});

/** Agendador manual: a espera fica registrada e só roda quando o teste disparar. */
function manualScheduler() {
  const timers: Array<{
    run: () => void;
    delayMs: number;
    state: 'waiting' | 'fired' | 'cancelled';
  }> = [];
  return {
    schedule: (run: () => void, delayMs: number) => {
      const timer = { run, delayMs, state: 'waiting' as 'waiting' | 'fired' | 'cancelled' };
      timers.push(timer);
      return () => {
        if (timer.state === 'waiting') {
          timer.state = 'cancelled';
        }
      };
    },
    delays: () =>
      timers.filter((timer) => timer.state !== 'cancelled').map((timer) => timer.delayMs),
    waiting: () => timers.filter((timer) => timer.state === 'waiting').length,
    fireNext: async () => {
      const timer = timers.find((item) => item.state === 'waiting');
      if (!timer) {
        throw new Error('nenhuma tentativa agendada');
      }
      timer.state = 'fired';
      timer.run();
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

describe('Outbox: tentativa que falha não trava a fila', () => {
  it('um retry agenda nova tentativa com espera crescente e envia quando o servidor responde', async () => {
    const scheduler = manualScheduler();
    const sent: string[] = [];
    let attempts = 0;
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      schedule: scheduler.schedule,
      send: async (item): Promise<SendResult> => {
        attempts += 1;
        if (attempts < 3) {
          return { kind: 'retry' };
        }
        return { kind: 'sent', message: fakeMessage(item.id, item.text) };
      },
    });
    await outbox.enqueue('oi');

    await outbox.flush({ onSent: (message) => sent.push(message.text) });
    expect(attempts).toBe(1);
    expect(scheduler.delays()).toEqual([2_000]);

    await scheduler.fireNext();
    expect(attempts).toBe(2);
    expect(scheduler.delays()).toEqual([2_000, 4_000]);

    await scheduler.fireNext();
    expect(attempts).toBe(3);
    expect(sent).toEqual(['oi']);
    expect(outbox.pending()).toEqual([]);
    expect(scheduler.waiting()).toBe(0);
  });

  it('a espera para de crescer no teto de 60 s', async () => {
    const scheduler = manualScheduler();
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      schedule: scheduler.schedule,
      send: async (): Promise<SendResult> => ({ kind: 'retry' }),
    });
    await outbox.enqueue('oi');

    await outbox.flush();
    for (let index = 0; index < 8; index += 1) {
      await scheduler.fireNext();
    }

    expect(scheduler.delays().at(-1)).toBe(60_000);
    expect(Math.max(...scheduler.delays())).toBe(60_000);
  });

  it('cancelRetries tira a tentativa agendada (ao sair da tela)', async () => {
    const scheduler = manualScheduler();
    let attempts = 0;
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      schedule: scheduler.schedule,
      send: async (): Promise<SendResult> => {
        attempts += 1;
        return { kind: 'retry' };
      },
    });
    await outbox.enqueue('oi');
    await outbox.flush();

    outbox.cancelRetries();

    expect(scheduler.waiting()).toBe(0);
    expect(attempts).toBe(1);
  });

  it('ao reconectar, um flush envia já e cancela a tentativa agendada', async () => {
    const scheduler = manualScheduler();
    const sent: string[] = [];
    let attempts = 0;
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      schedule: scheduler.schedule,
      send: async (item): Promise<SendResult> => {
        attempts += 1;
        if (attempts === 1) {
          return { kind: 'retry' };
        }
        return { kind: 'sent', message: fakeMessage(item.id, item.text) };
      },
    });
    await outbox.enqueue('oi');
    await outbox.flush();
    expect(scheduler.waiting()).toBe(1);

    await outbox.flush({ onSent: (message) => sent.push(message.text) });

    expect(sent).toEqual(['oi']);
    expect(scheduler.waiting()).toBe(0);
  });

  it('uma recusa definitiva sai da fila e a próxima mensagem é enviada', async () => {
    const sent: string[] = [];
    const rejected: string[] = [];
    const outbox = makeOutbox({
      store: memoryStore(),
      newId: idSequence(),
      send: async (item): Promise<SendResult> => {
        if (item.text === 'arquivo sumiu') {
          return { kind: 'rejected' };
        }
        return { kind: 'sent', message: fakeMessage(item.id, item.text) };
      },
    });
    await outbox.enqueue('arquivo sumiu');
    await outbox.enqueue('depois');

    await outbox.flush({
      onSent: (message) => sent.push(message.text),
      onRejected: (item) => rejected.push(item.text),
    });

    expect(rejected).toEqual(['arquivo sumiu']);
    expect(sent).toEqual(['depois']);
    expect(outbox.pending()).toEqual([]);
  });
});
