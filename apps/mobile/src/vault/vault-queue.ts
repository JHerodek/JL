import { cryptoEnvelopeSchema, type CryptoEnvelope, type VaultMessage } from '@lj/shared';

/**
 * Mensagem da área escrita sem conexão. Guarda só o envelope cifrado: o texto em claro nunca
 * entra na fila (privacy.md). O id é o mesmo enviado ao servidor, que é idempotente nele.
 */
export interface VaultQueueItem {
  id: string;
  envelope: CryptoEnvelope;
  createdAt: string;
}

export type VaultSendResult =
  /** Confirmada pelo servidor. */
  | { kind: 'sent'; message: VaultMessage }
  /** Sem conexão ou erro passageiro: fica na fila e tenta de novo depois. */
  | { kind: 'retry' }
  /** Recusada de forma definitiva (formato ou conflito de id): sai da fila. */
  | { kind: 'rejected' };

/** Armazenamento da fila no aparelho. Recebe e devolve só envelopes cifrados. */
export interface VaultQueueStore {
  load(): Promise<VaultQueueItem[]>;
  save(items: VaultQueueItem[]): Promise<void>;
}

export interface VaultQueueEvents {
  onSent?: (message: VaultMessage) => void;
  onRejected?: (item: VaultQueueItem) => void;
}

export interface VaultQueueOptions {
  store: VaultQueueStore;
  send: (item: VaultQueueItem) => Promise<VaultSendResult>;
}

/**
 * Fila offline da área +18. Envia na ordem em que foi escrita e para no primeiro erro de rede,
 * como a fila comum. Um envio por vez: chamadas simultâneas de `flush` esperam a primeira.
 */
export class VaultQueue {
  private items: VaultQueueItem[] = [];
  private loaded = false;
  private flushing: Promise<void> | null = null;

  constructor(private readonly options: VaultQueueOptions) {}

  async load(): Promise<void> {
    if (!this.loaded) {
      this.items = await this.options.store.load();
      this.loaded = true;
    }
  }

  pending(): readonly VaultQueueItem[] {
    return [...this.items];
  }

  /**
   * Guarda um envelope pronto para envio. Recusa o que não for envelope cifrado (um texto em
   * claro lança erro). Reenfileirar o mesmo id não duplica.
   */
  async enqueue(id: string, envelope: unknown, createdAt: string): Promise<VaultQueueItem> {
    const parsed = cryptoEnvelopeSchema.parse(envelope);
    await this.load();
    const existing = this.items.find((item) => item.id === id);
    if (existing) {
      return existing;
    }
    const item: VaultQueueItem = { id, envelope: parsed, createdAt };
    this.items.push(item);
    await this.options.store.save(this.items);
    return item;
  }

  flush(events: VaultQueueEvents = {}): Promise<void> {
    if (!this.flushing) {
      this.flushing = this.run(events).finally(() => {
        this.flushing = null;
      });
    }
    return this.flushing;
  }

  private async run(events: VaultQueueEvents): Promise<void> {
    await this.load();
    while (this.items.length > 0) {
      const item = this.items[0];
      if (!item) {
        return;
      }
      const result = await this.options.send(item);
      if (result.kind === 'retry') {
        return;
      }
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

/** Lê a fila guardada. Entradas que não são envelope cifrado são descartadas. */
export function parseVaultQueue(raw: string | null): VaultQueueItem[] {
  if (!raw) {
    return [];
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) {
      return [];
    }
    const items: VaultQueueItem[] = [];
    for (const entry of value) {
      if (typeof entry !== 'object' || entry === null) {
        continue;
      }
      const record = entry as Record<string, unknown>;
      const envelope = cryptoEnvelopeSchema.safeParse(record.envelope);
      if (
        typeof record.id === 'string' &&
        typeof record.createdAt === 'string' &&
        envelope.success
      ) {
        items.push({ id: record.id, envelope: envelope.data, createdAt: record.createdAt });
      }
    }
    return items;
  } catch {
    return [];
  }
}
