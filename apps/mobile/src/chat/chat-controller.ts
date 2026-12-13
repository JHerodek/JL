import { SOCKET_EVENTS, type ListMessagesResponse, type Message } from '@lj/shared';

import type { LocalMedia, Outbox, OutboxItem } from '../outbox/outbox';
import { readIncomingMessage, type RealtimeSocket } from './realtime';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

export interface ChatState {
  messages: readonly Message[];
  pending: readonly OutboxItem[];
  status: ConnectionStatus;
  /** Ainda há mensagens anteriores no servidor para carregar ao subir a lista. */
  hasOlder: boolean;
  /** Uma página anterior está sendo carregada agora. */
  loadingOlder: boolean;
  /** Aviso curto para a tela (ex.: mensagem recusada pelo servidor). */
  notice?: string;
}

export interface ChatDeps {
  userId: string;
  socket: RealtimeSocket;
  outbox: Outbox;
  listMessages: (query: {
    after?: string;
    before?: string;
    limit?: number;
  }) => Promise<ListMessagesResponse>;
}

const PAGE_SIZE = 50;

/** Ordem cronológica: por horário de criação e, em empate, pelo id (o mesmo critério do servidor). */
function sortChronologically(messages: readonly Message[]): Message[] {
  return [...messages].sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return a.createdAt < b.createdAt ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Estado do chat fora da tela: histórico, mensagens na fila, conexão e reconexão.
 * Ao conectar (ou reconectar), envia a fila e busca o que chegou enquanto estava fora.
 */
export class ChatController {
  private state: ChatState = {
    messages: [],
    pending: [],
    status: 'connecting',
    hasOlder: true,
    loadingOlder: false,
  };
  private listeners = new Set<() => void>();
  private started = false;
  /** Ids de mensagens do parceiro já marcadas como lidas pelas buscas. */
  private readonly markedAsRead = new Set<string>();

  constructor(private readonly deps: ChatDeps) {}

  /** Usado por useSyncExternalStore. Devolve sempre o mesmo objeto até haver mudança. */
  getState = (): ChatState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Liga os eventos do socket e carrega o histórico. Chamar uma vez por sessão. */
  async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;

    await this.deps.outbox.load();
    this.setState({ pending: this.deps.outbox.pending() });

    const { socket } = this.deps;
    socket.on('connect', () => this.onConnect());
    socket.on('disconnect', () => this.setState({ status: 'offline' }));
    socket.on('connect_error', () => this.setState({ status: 'offline' }));
    socket.on(SOCKET_EVENTS.messageNew, (payload) => this.onIncoming(payload));
    socket.on(SOCKET_EVENTS.messageRead, (payload) => this.onRead(payload));

    // A conexão pode ter aberto enquanto a fila carregava; nesse caso não há evento 'connect' a esperar.
    if (socket.connected) {
      this.onConnect();
    }

    await this.loadLatest();
  }

  /** Desliga o socket ao sair da tela. Não é reutilizável: abra outro controlador. */
  stop(): void {
    this.started = false;
    this.deps.outbox.cancelRetries();
    this.deps.socket.disconnect();
  }

  private onConnect(): void {
    this.setState({ status: 'online' });
    void this.resume();
  }

  /** Escreve uma mensagem: entra na fila e é enviada na ordem. */
  async send(text: string): Promise<void> {
    const trimmed = text.trim();
    if (trimmed === '') {
      return;
    }
    await this.deps.outbox.enqueue(trimmed);
    this.setState({ pending: this.deps.outbox.pending() });
    await this.flush();
  }

  /** Envia uma foto ou um áudio, com legenda opcional. Vai para a fila como qualquer mensagem. */
  async sendMedia(media: LocalMedia, caption = ''): Promise<void> {
    await this.deps.outbox.enqueue(caption.trim(), media);
    this.setState({ pending: this.deps.outbox.pending() });
    await this.flush();
  }

  /** Recupera o histórico recente (primeira carga). */
  private async loadLatest(): Promise<void> {
    try {
      const page = await this.deps.listMessages({ limit: PAGE_SIZE });
      this.mergeServerMessages(page.messages);
      this.markUnreadAsRead(page.messages);
      if (page.messages.length < PAGE_SIZE) {
        this.setState({ hasOlder: false });
      }
    } catch {
      this.setState({ notice: 'Não foi possível carregar as mensagens.' });
    }
  }

  /**
   * Carrega a página anterior à mensagem mais antiga (quando o usuário sobe a lista). Não roda
   * de novo enquanto uma página estiver em andamento, nem depois de chegar ao início.
   */
  async loadOlder(): Promise<void> {
    const oldest = this.state.messages[0];
    if (!this.state.hasOlder || this.state.loadingOlder || !oldest) {
      return;
    }
    this.setState({ loadingOlder: true });
    try {
      const page = await this.deps.listMessages({ before: oldest.id, limit: PAGE_SIZE });
      this.prependServerMessages(page.messages);
      this.markUnreadAsRead(page.messages);
      if (page.messages.length < PAGE_SIZE) {
        this.setState({ hasOlder: false });
      }
    } catch {
      this.setState({ notice: 'Não foi possível carregar as mensagens anteriores.' });
    } finally {
      this.setState({ loadingOlder: false });
    }
  }

  /** Depois de reconectar: envia a fila e busca o que chegou desde a última mensagem conhecida. */
  private async resume(): Promise<void> {
    // Primeiro busca o que chegou, depois envia: se a fila fosse enviada antes, a própria
    // mensagem viraria o último ponto e as mensagens do parceiro anteriores a ela se perderiam.
    await this.syncAfterLast();
    await this.flush();
    await this.refreshLatestPage();
  }

  /**
   * Busca de novo a última página para pegar o `readAt` das mensagens já na tela: o aviso
   * message:read pode ter se perdido na queda, e o sincronismo só traz as mais novas.
   * Falha aqui não mostra aviso; a próxima reconexão tenta de novo.
   */
  private async refreshLatestPage(): Promise<void> {
    try {
      const page = await this.deps.listMessages({ limit: PAGE_SIZE });
      this.mergeServerMessages(page.messages);
    } catch {
      // Sem aviso: é só o estado de "lido", e a próxima reconexão busca de novo.
    }
  }

  private async syncAfterLast(): Promise<void> {
    const last = this.state.messages[this.state.messages.length - 1];
    if (!last) {
      await this.loadLatest();
      return;
    }
    try {
      let after = last.id;
      // Páginas em sequência até não haver mais nada novo.
      for (;;) {
        const page = await this.deps.listMessages({ after, limit: PAGE_SIZE });
        this.mergeServerMessages(page.messages);
        this.markUnreadAsRead(page.messages);
        const next = page.messages[page.messages.length - 1];
        if (page.messages.length < PAGE_SIZE || !next) {
          return;
        }
        after = next.id;
      }
    } catch {
      this.setState({ notice: 'Não foi possível atualizar as mensagens.' });
    }
  }

  private async flush(): Promise<void> {
    await this.deps.outbox.flush({
      onSent: (message) => {
        this.mergeServerMessages([message]);
      },
      onRejected: () => {
        this.setState({ notice: 'Uma mensagem foi recusada pelo servidor e não foi enviada.' });
      },
    });
    this.setState({ pending: this.deps.outbox.pending() });
  }

  /**
   * Mensagens do parceiro que chegaram pelas buscas (não pelo tempo real) e ainda não foram lidas
   * são marcadas como lidas, com a mesma regra de `onIncoming`.
   */
  private markUnreadAsRead(messages: readonly Message[]): void {
    for (const message of messages) {
      // Uma mesma mensagem pode vir em mais de uma busca (início e reconexão): avisa uma vez.
      if (
        message.senderId === this.deps.userId ||
        message.readAt !== null ||
        this.markedAsRead.has(message.id)
      ) {
        continue;
      }
      this.markedAsRead.add(message.id);
      void this.deps.socket
        .emitWithAck(SOCKET_EVENTS.messageRead, { messageId: message.id })
        .catch(() => undefined);
    }
  }

  private onIncoming(payload: unknown): void {
    const message = readIncomingMessage(payload);
    if (!message) {
      return;
    }
    this.mergeServerMessages([message]);
    if (message.senderId !== this.deps.userId) {
      void this.deps.socket
        .emitWithAck(SOCKET_EVENTS.messageRead, { messageId: message.id })
        .catch(() => undefined);
    }
  }

  private onRead(payload: unknown): void {
    const message = readIncomingMessage(payload);
    if (!message) {
      return;
    }
    this.setState({
      messages: this.state.messages.map((existing) =>
        existing.id === message.id ? { ...existing, readAt: message.readAt } : existing,
      ),
    });
  }

  /**
   * Junta mensagens do servidor sem duplicar e mantém a ordem cronológica. Uma mensagem que chega
   * por socket durante uma busca entra na posição certa, e o cursor da próxima busca é a mais nova.
   */
  private mergeServerMessages(incoming: readonly Message[]): void {
    const known = new Set(this.state.messages.map((m) => m.id));
    const fresh = incoming.filter((m) => !known.has(m.id));
    const updated = incoming.filter((m) => known.has(m.id));
    if (fresh.length === 0 && updated.length === 0) {
      return;
    }
    const byId = new Map(updated.map((m) => [m.id, m]));
    const merged = this.state.messages.map((m) => byId.get(m.id) ?? m);
    this.setState({ messages: sortChronologically([...merged, ...fresh]) });
  }

  /** Acrescenta mensagens anteriores no início da lista, sem duplicar e mantendo a ordem delas. */
  private prependServerMessages(incoming: readonly Message[]): void {
    const known = new Set(this.state.messages.map((m) => m.id));
    const older = incoming.filter((m) => !known.has(m.id));
    if (older.length === 0) {
      return;
    }
    this.setState({ messages: sortChronologically([...older, ...this.state.messages]) });
  }

  private setState(patch: Partial<ChatState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }
}
