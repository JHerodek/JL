import type { Message } from '@lj/shared';

/** Foto escolhida no aparelho, ainda não enviada. O arquivo fica no próprio aparelho. */
export interface LocalMedia {
  uri: string;
  mimeType: string;
  name: string;
}

/** Mensagem escrita no aparelho e ainda não confirmada pelo servidor. */
export interface OutboxItem {
  id: string;
  text: string;
  createdAt: string;
  /** Foto a enviar. Some da fila quando a mensagem for confirmada. */
  media?: LocalMedia;
  /** Id da mídia já enviada. Guardado para não reenviar a foto se só a mensagem falhar. */
  mediaId?: string;
}

/** Resultado de uma tentativa de envio. */
export type SendResult =
  /** Confirmada: o servidor devolveu a mensagem gravada. */
  | { kind: 'sent'; message: Message }
  /**
   * Sem conexão ou erro do servidor: tenta de novo depois, mantendo a ordem. `patch` guarda
   * o progresso (ex.: foto já enviada) antes da próxima tentativa.
   */
  | { kind: 'retry'; patch?: Pick<OutboxItem, 'mediaId'> }
  /** Recusada de forma definitiva (ex.: validação): sai da fila. */
  | { kind: 'rejected' };

/** Armazenamento persistente da fila (AsyncStorage no app, memória nos testes). */
export interface OutboxStore {
  load(): Promise<OutboxItem[]>;
  save(items: OutboxItem[]): Promise<void>;
}

export interface OutboxEvents {
  onSent?: (message: Message) => void;
  onRejected?: (item: OutboxItem) => void;
}

export interface OutboxOptions {
  store: OutboxStore;
  send: (item: OutboxItem) => Promise<SendResult>;
  newId: () => string;
  now?: () => string;
  /**
   * Agenda `run` para depois de `delayMs` e devolve como cancelar. Padrão: setTimeout.
   * Injetável para os testes.
   */
  schedule?: (run: () => void, delayMs: number) => () => void;
}

/** Espera da nova tentativa depois de um erro: 2 s, 4 s, 8 s... até 60 s. */
const RETRY_BASE_MS = 2_000;
const RETRY_MAX_MS = 60_000;

const defaultSchedule = (run: () => void, delayMs: number): (() => void) => {
  const timer = setTimeout(run, delayMs);
  return () => clearTimeout(timer);
};

/**
 * Fila de envio offline. Guarda as mensagens até o servidor confirmar, envia na ordem em
 * que foram escritas e para no primeiro erro de rede, para não trocar a ordem do casal.
 * Mensagens com o mesmo id são idempotentes no servidor, então reenviar é seguro.
 */
export class Outbox {
  private items: OutboxItem[] = [];
  private loaded = false;
  private flushing: Promise<void> | null = null;
  private cancelRetry: (() => void) | null = null;
  /** Erros seguidos desde o último envio ou recusa: define a espera da próxima tentativa. */
  private failures = 0;

  constructor(private readonly options: OutboxOptions) {}

  /** Carrega o que ficou pendente da última vez que o app foi fechado. */
  async load(): Promise<void> {
    if (!this.loaded) {
      this.items = await this.options.store.load();
      this.loaded = true;
    }
  }

  pending(): readonly OutboxItem[] {
    return [...this.items];
  }

  async enqueue(text: string, media?: LocalMedia): Promise<OutboxItem> {
    await this.load();
    const item: OutboxItem = {
      id: this.options.newId(),
      text,
      createdAt: (this.options.now ?? (() => new Date().toISOString()))(),
      ...(media ? { media } : {}),
    };
    this.items.push(item);
    await this.options.store.save(this.items);
    return item;
  }

  /**
   * Envia os pendentes em ordem. Se já houver um envio em andamento, espera por ele
   * em vez de enviar em paralelo.
   */
  flush(events: OutboxEvents = {}): Promise<void> {
    // Um envio agora (ex.: ao reconectar) dispensa a tentativa agendada.
    this.cancelRetries();
    if (!this.flushing) {
      this.flushing = this.run(events).finally(() => {
        this.flushing = null;
      });
    }
    return this.flushing;
  }

  /** Cancela a tentativa agendada. Chamar ao sair da tela. */
  cancelRetries(): void {
    this.cancelRetry?.();
    this.cancelRetry = null;
  }

  private scheduleRetry(events: OutboxEvents): void {
    const delayMs = Math.min(RETRY_BASE_MS * 2 ** this.failures, RETRY_MAX_MS);
    this.failures += 1;
    const schedule = this.options.schedule ?? defaultSchedule;
    this.cancelRetry = schedule(() => {
      this.cancelRetry = null;
      void this.flush(events);
    }, delayMs);
  }

  private async run(events: OutboxEvents): Promise<void> {
    await this.load();
    while (this.items.length > 0) {
      const item = this.items[0];
      if (!item) {
        return;
      }

      const result = await this.options.send(item);
      if (result.kind === 'retry') {
        if (result.patch) {
          Object.assign(item, result.patch);
          await this.options.store.save(this.items);
        }
        this.scheduleRetry(events);
        return;
      }

      this.failures = 0;
      this.items.shift();
      await this.options.store.save(this.items);
      if (result.kind === 'sent') {
        events.onSent?.(result.message);
      } else {
        events.onRejected?.(item);
      }
    }
  }
}
