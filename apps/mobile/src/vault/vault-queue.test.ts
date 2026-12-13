import sodium from 'libsodium-wrappers';

import { createVaultCipher, type SodiumCore } from '../crypto/cipher';
import {
  VaultQueue,
  parseVaultQueue,
  type VaultQueueItem,
  type VaultQueueStore,
} from './vault-queue';
import { sealVaultText } from './vault-flow';

let core: SodiumCore;

beforeAll(async () => {
  await sodium.ready;
  core = sodium as unknown as SodiumCore;
});

function memoryStore(initial: VaultQueueItem[] = []) {
  let saved: VaultQueueItem[] = initial;
  const store: VaultQueueStore = {
    load: async () => saved,
    save: async (items) => {
      saved = JSON.parse(JSON.stringify(items)) as VaultQueueItem[];
    },
  };
  return { store, current: () => saved };
}

const message = (id: string) => ({
  id,
  senderId: 'ana',
  envelope: {
    v: 1 as const,
    alg: 'xchacha20poly1305-ietf' as const,
    nonce: 'n'.repeat(24),
    ciphertext: 'c',
  },
  createdAt: '2026-12-13T10:00:00.000Z',
});

describe('fila offline da área +18', () => {
  it('guarda só envelopes cifrados: texto em claro é recusado e não aparece no armazenamento', async () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const { store, current } = memoryStore();
    const queue = new VaultQueue({ store, send: async () => ({ kind: 'retry' }) });

    await expect(
      queue.enqueue('id-1', { type: 'text', text: 'segredo em claro' }, '2026-12-13T10:00:00.000Z'),
    ).rejects.toThrow();

    const envelope = sealVaultText(cipher, key, 'segredo em claro');
    await queue.enqueue('id-2', envelope, '2026-12-13T10:00:00.000Z');

    expect(current()).toHaveLength(1);
    expect(JSON.stringify(current())).not.toContain('segredo em claro');
  });

  it('envia na ordem, para no primeiro erro de rede e continua depois sem duplicar', async () => {
    const { store, current } = memoryStore();
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const envelope = () => sealVaultText(cipher, key, 'oi');
    let online = false;
    const sent: string[] = [];
    const queue = new VaultQueue({
      store,
      send: async (item) => {
        if (!online) {
          return { kind: 'retry' };
        }
        sent.push(item.id);
        return { kind: 'sent', message: message(item.id) };
      },
    });

    await queue.enqueue('a', envelope(), 't1');
    await queue.enqueue('b', envelope(), 't2');
    await queue.flush();
    expect(sent).toEqual([]);
    expect(current().map((item) => item.id)).toEqual(['a', 'b']);

    online = true;
    await Promise.all([queue.flush(), queue.flush()]);
    expect(sent).toEqual(['a', 'b']);
    expect(current()).toEqual([]);
  });

  it('reenfileirar o mesmo id não duplica e rejeição sai da fila', async () => {
    const { store, current } = memoryStore();
    const cipher = createVaultCipher(core);
    const envelope = sealVaultText(cipher, cipher.generateKey(), 'x');
    const rejected: string[] = [];
    const queue = new VaultQueue({
      store,
      send: async () => ({ kind: 'rejected' }),
    });

    await queue.enqueue('dup', envelope, 't');
    await queue.enqueue('dup', envelope, 't');
    expect(current()).toHaveLength(1);

    await queue.flush({ onRejected: (item) => rejected.push(item.id) });
    expect(rejected).toEqual(['dup']);
    expect(current()).toEqual([]);
  });

  it('a leitura do armazenamento descarta entradas que não são envelope cifrado', () => {
    const cipher = createVaultCipher(core);
    const good = {
      id: 'ok',
      envelope: sealVaultText(cipher, cipher.generateKey(), 'x'),
      createdAt: 't',
    };
    const bad = { id: 'texto', envelope: { type: 'text', text: 'claro' }, createdAt: 't' };

    const items = parseVaultQueue(JSON.stringify([good, bad, 'lixo']));

    expect(items.map((item) => item.id)).toEqual(['ok']);
    expect(parseVaultQueue('não é json')).toEqual([]);
  });
});
