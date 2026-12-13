import { Outbox, type OutboxItem, type OutboxStore, type SendResult } from './outbox';
import type { Message } from '@lj/shared';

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
    const outbox = new Outbox({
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
    const outbox = new Outbox({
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
    const outbox = new Outbox({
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
    const outbox = new Outbox({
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
    const first = new Outbox({
      store,
      newId: idSequence(),
      send: async () => ({ kind: 'retry' }),
    });
    await first.enqueue('ficou pendente');

    const afterRestart = new Outbox({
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
    const outbox = new Outbox({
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
    const outbox = new Outbox({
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
