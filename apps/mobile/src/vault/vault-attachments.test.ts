import sodium from 'libsodium-wrappers';

import { createVaultCipher, type SodiumCore } from '../crypto/cipher';
import { sealAttachment } from './vault-attachments';
import { openVaultMessage, openVaultMedia } from './vault-flow';
import { createPrivateFiles } from './private-files';
import { decodeVaultPayload, encodeVaultPayload } from './vault-payload';

let core: SodiumCore;

beforeAll(async () => {
  await sodium.ready;
  core = sodium as unknown as SodiumCore;
});

function fakeSource(removed: string[]) {
  return {
    readBytes: async () => new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
    remove: async (uri: string) => {
      removed.push(uri);
    },
  };
}

describe('envio de áudio e vídeo da área +18', () => {
  it('envia só bytes cifrados com o tipo certo e a mensagem abre com id e nonce', async () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const removed: string[] = [];
    const uploads: { size: number; kind: string }[] = [];
    const audio = new Uint8Array(4096).map((_, index) => index % 251);

    const envelope = await sealAttachment(
      {
        cipher,
        sodium: core,
        key,
        source: { ...fakeSource(removed), readBytes: async () => audio },
        upload: async (ciphertext, kind) => {
          uploads.push({ size: ciphertext.length, kind });
          return { id: 'media-1' };
        },
      },
      { uri: 'file:///cache/audio.m4a', mimeType: 'audio/mp4', name: 'audio.m4a' },
      'audio',
    );

    expect(uploads).toEqual([{ size: audio.length + 16, kind: 'audio' }]);
    expect(removed).toEqual(['file:///cache/audio.m4a']);
    expect(envelope).toBeDefined();
    const payload = openVaultMessage(cipher, key, envelope);
    expect(payload).toEqual({
      type: 'audio',
      mediaId: 'media-1',
      nonce: expect.any(String),
      mimeType: 'audio/mp4',
    });
  });

  it('o vídeo volta igual depois de baixado e aberto com o nonce da mensagem', async () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const video = new Uint8Array(10_000).map((_, index) => (index * 7) % 256);
    let stored: Uint8Array | undefined;

    const envelope = await sealAttachment(
      {
        cipher,
        sodium: core,
        key,
        source: { ...fakeSource([]), readBytes: async () => video },
        upload: async (ciphertext) => {
          stored = ciphertext;
          return { id: 'media-2' };
        },
      },
      { uri: 'file:///cache/video.mp4', mimeType: 'video/mp4', name: 'video.mp4' },
      'video',
    );

    const payload = openVaultMessage(cipher, key, envelope);
    if (!payload || payload.type !== 'video' || !stored) {
      throw new Error('mensagem de vídeo não abriu');
    }
    expect(Array.from(stored)).not.toEqual(Array.from(video));
    expect(Array.from(openVaultMedia(cipher, core, key, payload, stored))).toEqual(
      Array.from(video),
    );
  });

  it('MIME que não é do tipo é recusado sem enviar nada, e a cópia do cache é apagada', async () => {
    const cipher = createVaultCipher(core);
    const removed: string[] = [];
    let uploaded = false;

    const envelope = await sealAttachment(
      {
        cipher,
        sodium: core,
        key: cipher.generateKey(),
        source: fakeSource(removed),
        upload: async () => {
          uploaded = true;
          return { id: 'nao-deve-existir' };
        },
      },
      { uri: 'file:///cache/x.pdf', mimeType: 'application/pdf', name: 'x.pdf' },
      'audio',
    );

    expect(envelope).toBeUndefined();
    expect(uploaded).toBe(false);
    expect(removed).toEqual(['file:///cache/x.pdf']);
  });

  it('apaga a cópia do cache mesmo se o envio falhar', async () => {
    const cipher = createVaultCipher(core);
    const removed: string[] = [];

    await expect(
      sealAttachment(
        {
          cipher,
          sodium: core,
          key: cipher.generateKey(),
          source: fakeSource(removed),
          upload: async () => {
            throw new Error('sem conexão');
          },
        },
        { uri: 'file:///cache/v.mp4', mimeType: 'video/mp4', name: 'v.mp4' },
        'video',
      ),
    ).rejects.toThrow('sem conexão');
    expect(removed).toEqual(['file:///cache/v.mp4']);
  });
});

describe('payload de anexo', () => {
  it('áudio e vídeo voltam do formato decifrado', () => {
    const audio = { type: 'audio', mediaId: 'a', nonce: 'n'.repeat(24), mimeType: 'audio/ogg' };
    const video = { type: 'video', mediaId: 'v', nonce: 'n'.repeat(24), mimeType: 'video/webm' };
    expect(decodeVaultPayload(encodeVaultPayload(audio as never))).toEqual(audio);
    expect(decodeVaultPayload(encodeVaultPayload(video as never))).toEqual(video);
  });

  it('recusa MIME de outro tipo (vídeo como áudio) e tipo desconhecido', () => {
    const wrongMime = { type: 'audio', mediaId: 'a', nonce: 'n', mimeType: 'video/mp4' };
    const unknown = { type: 'documento', mediaId: 'a', nonce: 'n', mimeType: 'audio/mp4' };
    expect(decodeVaultPayload(JSON.stringify(wrongMime))).toBeUndefined();
    expect(decodeVaultPayload(JSON.stringify(unknown))).toBeUndefined();
  });
});

describe('arquivos temporários privados', () => {
  it('clear apaga todos os arquivos salvos, mesmo se um deles falhar ao apagar', async () => {
    const removed: string[] = [];
    const files = createPrivateFiles({
      write: async (name) => `file:///cache/${name}`,
      remove: async (uri) => {
        if (uri.endsWith('ruim.m4a')) {
          throw new Error('bloqueado');
        }
        removed.push(uri);
      },
      wipeAll: async () => undefined,
    });

    await files.save('ok.mp4', new Uint8Array([1]));
    await files.save('ruim.m4a', new Uint8Array([2]));
    expect(files.count()).toBe(2);

    await files.clear();

    expect(removed).toEqual(['file:///cache/ok.mp4']);
    expect(files.count()).toBe(0);
  });
});
