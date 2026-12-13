import { randomUUID } from 'node:crypto';

import type { ListMessagesResponse, Message } from '@lj/shared';

import { Outbox, type OutboxItem, type OutboxStore } from '../outbox/outbox';
import { ChatController } from './chat-controller';
import { sendOverSocket, type RealtimeSocket } from './realtime';

const ME = 'user-ana';
const PARTNER = 'user-joao';
const T0 = '2026-12-12T12:00:00.000Z';
const M1 = randomUUID();
const M2 = randomUUID();
const M3 = randomUUID();
const M9 = randomUUID();

function message(
  id: string,
  senderId: string,
  text: string,
  readAt: string | null = null,
): Message {
  return { id, senderId, text, createdAt: T0, readAt, mediaId: null, mediaKind: null };
}

/** Mesma mensagem com outro horário de criação (a ordem do histórico depende dele). */
function at(base: Message, createdAt: string): Message {
  return { ...base, createdAt };
}

/** Socket falso: guarda os listeners e permite disparar eventos como se viessem do servidor. */
function fakeSocket() {
  const listeners = new Map<string, Array<(payload?: unknown) => void>>();
  const acks: Array<{ event: string; payload: unknown }> = [];
  const socket = {
    connected: false,
    on(event: string, listener: (payload?: unknown) => void) {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    },
    emitWithAck: jest.fn(async (event: string, payload: unknown): Promise<{ data: Message }> => {
      acks.push({ event, payload });
      const data = payload as { id: string; text: string };
      return { data: message(data.id, ME, data.text) };
    }),
    disconnect: jest.fn(),
    emit(event: string, payload?: unknown) {
      for (const listener of listeners.get(event) ?? []) {
        listener(payload);
      }
    },
  };
  return { socket, acks };
}

function memoryStore(): OutboxStore {
  let items: OutboxItem[] = [];
  return {
    async load() {
      return items;
    },
    async save(next) {
      items = next;
    },
  };
}

function setup(options: { history?: Message[]; connected?: boolean } = {}) {
  const { socket, acks } = fakeSocket();
  socket.connected = options.connected ?? false;
  const history = options.history ?? [];
  // O servidor fake grava o que o aparelho envia, como o servidor real faz.
  socket.emitWithAck.mockImplementation(
    async (event: string, payload: unknown): Promise<{ data: Message }> => {
      acks.push({ event, payload });
      if (event !== 'message:new') {
        return { data: message(randomUUID(), ME, 'confirmação') };
      }
      const data = payload as { id: string; text: string };
      const stored = message(data.id, ME, data.text);
      if (!history.some((m) => m.id === stored.id)) {
        history.push(stored);
      }
      return { data: stored };
    },
  );
  const listMessages = jest.fn(
    async (query: {
      after?: string;
      before?: string;
      limit?: number;
    }): Promise<ListMessagesResponse> => {
      if (query.before) {
        const index = history.findIndex((m) => m.id === query.before);
        const limit = query.limit ?? 50;
        return { messages: history.slice(Math.max(0, index - limit), index) };
      }
      if (query.after) {
        const index = history.findIndex((m) => m.id === query.after);
        return { messages: history.slice(index + 1) };
      }
      return { messages: history.slice(-(query.limit ?? 50)) };
    },
  );

  const realtime: RealtimeSocket = {
    get connected() {
      return socket.connected;
    },
    on: socket.on.bind(socket),
    emitWithAck: socket.emitWithAck,
    disconnect: socket.disconnect,
  };

  const outbox = new Outbox({
    store: memoryStore(),
    newId: () => randomUUID(),
    now: () => T0,
    send: (item) => sendOverSocket(realtime, item),
    // Sem temporizador real: as novas tentativas dos testes não ficam vivas depois do teste.
    schedule: () => () => undefined,
  });

  const controller = new ChatController({ userId: ME, socket: realtime, outbox, listMessages });
  return { controller, socket, acks, listMessages };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('ChatController', () => {
  it('carrega o histórico e fica online quando o socket já está conectado', async () => {
    const history = [message(M1, PARTNER, 'oi')];
    const { controller } = setup({ history, connected: true });

    await controller.start();
    await flush();

    expect(controller.getState().messages.map((m) => m.text)).toEqual(['oi']);
    expect(controller.getState().status).toBe('online');
  });

  it('carrega páginas anteriores ao topo, na ordem, sem duplicar, e para no início', async () => {
    const history = Array.from({ length: 120 }, (_, i) =>
      at(
        message(randomUUID(), PARTNER, `m${i}`),
        new Date(Date.parse(T0) + i * 1000).toISOString(),
      ),
    );
    const { controller, listMessages } = setup({ history, connected: true });
    await controller.start();
    expect(controller.getState().messages[0]?.text).toBe('m70');
    expect(controller.getState().hasOlder).toBe(true);

    await controller.loadOlder();
    const texts = controller.getState().messages.map((m) => m.text);
    expect(texts).toHaveLength(100);
    expect(texts[0]).toBe('m20');
    expect(texts[99]).toBe('m119');
    expect(new Set(texts).size).toBe(100);

    await controller.loadOlder();
    expect(controller.getState().messages).toHaveLength(120);
    expect(controller.getState().messages[0]?.text).toBe('m0');
    expect(controller.getState().hasOlder).toBe(false);

    const calls = listMessages.mock.calls.length;
    await controller.loadOlder();
    expect(listMessages.mock.calls.length).toBe(calls);
  });

  it('falha ao carregar anteriores mostra aviso, sem travar a próxima tentativa', async () => {
    const history = Array.from({ length: 60 }, (_, i) =>
      at(
        message(randomUUID(), PARTNER, `m${i}`),
        new Date(Date.parse(T0) + i * 1000).toISOString(),
      ),
    );
    const { controller, listMessages } = setup({ history, connected: true });
    await controller.start();

    listMessages.mockRejectedValueOnce(new Error('sem rede'));
    await controller.loadOlder();
    expect(controller.getState().notice).toBeDefined();
    expect(controller.getState().loadingOlder).toBe(false);
    expect(controller.getState().hasOlder).toBe(true);

    await controller.loadOlder();
    expect(controller.getState().messages).toHaveLength(60);
  });

  it('mantém a ordem cronológica quando uma mensagem chega por socket durante a busca inicial', async () => {
    const older = { ...message(M1, PARTNER, 'antiga'), createdAt: '2026-12-12T11:00:00.000Z' };
    const newer = { ...message(M2, PARTNER, 'nova'), createdAt: '2026-12-12T13:00:00.000Z' };
    const { controller, socket, listMessages } = setup({ connected: false });

    let resolvePage: (value: ListMessagesResponse) => void = () => undefined;
    listMessages.mockImplementationOnce(
      () =>
        new Promise<ListMessagesResponse>((resolve) => {
          resolvePage = resolve;
        }),
    );

    const started = controller.start();
    await flush();
    socket.emit('message:new', newer);
    resolvePage({ messages: [older] });
    await started;

    expect(controller.getState().messages.map((m) => m.text)).toEqual(['antiga', 'nova']);
  });

  it('ao reconectar, atualiza "lido" das mensagens já na tela (message:read perdido na queda)', async () => {
    const history = [at(message(M1, ME, 'oi'), '2026-12-12T11:00:00.000Z')];
    const { controller, socket } = setup({ history, connected: true });
    await controller.start();
    await flush();
    expect(controller.getState().messages[0]?.readAt).toBeNull();

    // Enquanto estávamos fora, o parceiro leu; o aviso message:read se perdeu.
    const [first] = history;
    if (!first) {
      throw new Error('histórico vazio no teste');
    }
    history[0] = { ...first, readAt: '2026-12-12T11:05:00.000Z' };
    socket.emit('connect');
    await flush();
    await flush();

    expect(controller.getState().messages[0]?.readAt).toBe('2026-12-12T11:05:00.000Z');
  });

  it('envia a mensagem pelo socket e a mostra como confirmada', async () => {
    const { controller, socket } = setup({ connected: true });
    await controller.start();

    await controller.send('  bom dia  ');

    expect(socket.emitWithAck).toHaveBeenCalledWith(
      'message:new',
      expect.objectContaining({ text: 'bom dia' }),
    );
    expect(controller.getState().pending).toEqual([]);
    expect(controller.getState().messages.map((m) => m.text)).toEqual(['bom dia']);
  });

  it('sem conexão guarda a mensagem na fila e envia ao reconectar, na ordem', async () => {
    const history = [at(message(M1, PARTNER, 'oi'), '2026-12-12T11:00:00.000Z')];
    const { controller, socket, listMessages } = setup({ history, connected: false });
    await controller.start();

    await controller.send('enquanto estava fora');
    expect(controller.getState().pending.map((i) => i.text)).toEqual(['enquanto estava fora']);
    // Nenhuma mensagem vai ao socket enquanto está fora (a leitura pode ir: o socket guarda e envia).
    expect(socket.emitWithAck.mock.calls.filter(([event]) => event === 'message:new')).toEqual([]);

    // Reconecta: o servidor recebeu uma mensagem do parceiro nesse meio tempo.
    socket.connected = true;
    history.push(at(message(M2, PARTNER, 'voltei'), '2026-12-12T11:30:00.000Z'));
    socket.emit('connect');
    await flush();
    await flush();

    expect(controller.getState().status).toBe('online');
    expect(controller.getState().pending).toEqual([]);
    // O sincronismo busca o que chegou depois de M1; depois, a última página atualiza o "lido".
    expect(listMessages).toHaveBeenCalledWith({ after: M1, limit: 50 });
    expect(controller.getState().messages.map((m) => m.text)).toEqual([
      'oi',
      'voltei',
      'enquanto estava fora',
    ]);
  });

  it('desconexão marca offline e a mensagem recebida depois entra sem duplicar', async () => {
    const { controller, socket } = setup({ connected: true });
    await controller.start();

    socket.emit('disconnect');
    expect(controller.getState().status).toBe('offline');

    const incoming = message(M9, PARTNER, 'chegou');
    socket.emit('message:new', incoming);
    socket.emit('message:new', incoming);

    expect(controller.getState().messages.filter((m) => m.id === M9)).toHaveLength(1);
  });

  it('marca como lida a mensagem do parceiro, mas não a própria', async () => {
    const { controller, socket } = setup({ connected: true });
    await controller.start();

    socket.emit('message:new', message(M1, PARTNER, 'oi'));
    socket.emit('message:new', message(M2, ME, 'minha'));
    await flush();

    const readCalls = socket.emitWithAck.mock.calls.filter(([event]) => event === 'message:read');
    expect(readCalls).toEqual([['message:read', { messageId: M1 }]]);
  });

  it('mensagem do parceiro carregada no histórico e ainda não lida é marcada como lida', async () => {
    const history = [
      message(M1, PARTNER, 'não lida'),
      message(M2, ME, 'minha'),
      message(M3, PARTNER, 'já lida', T0),
    ];
    const { controller, socket } = setup({ history, connected: true });

    await controller.start();
    await flush();

    const readCalls = socket.emitWithAck.mock.calls.filter(([event]) => event === 'message:read');
    expect(readCalls).toEqual([['message:read', { messageId: M1 }]]);
  });

  it('mensagens do parceiro que chegam na sincronização depois da queda são marcadas como lidas', async () => {
    const history = [message(M1, ME, 'minha')];
    const { controller, socket } = setup({ history, connected: true });
    await controller.start();
    await flush();

    // Durante a queda: uma do parceiro sem leitura e uma já lida.
    history.push(message(M2, PARTNER, 'voltei'), message(M3, PARTNER, 'já lida', T0));
    socket.emit('connect');
    await flush();
    await flush();

    const readCalls = socket.emitWithAck.mock.calls.filter(([event]) => event === 'message:read');
    expect(readCalls).toEqual([['message:read', { messageId: M2 }]]);
  });

  it('atualiza o horário de leitura quando o parceiro lê', async () => {
    const { controller, socket } = setup({ connected: true, history: [message(M1, ME, 'minha')] });
    await controller.start();

    socket.emit('message:read', message(M1, ME, 'minha', T0));

    expect(controller.getState().messages[0]?.readAt).toBe(T0);
  });

  it('stop desliga o socket', async () => {
    const { controller, socket } = setup({ connected: true });
    await controller.start();

    controller.stop();

    expect(socket.disconnect).toHaveBeenCalled();
  });
});
