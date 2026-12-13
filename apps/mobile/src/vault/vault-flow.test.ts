import sodium from 'libsodium-wrappers';

import { createVaultCipher, type SodiumCore } from '../crypto/cipher';
import {
  openVaultMessage,
  openVaultPhoto,
  photoDataUri,
  sealVaultMedia,
  sealVaultPhotoMessage,
  sealVaultText,
} from './vault-flow';
import { decodeVaultPayload, encodeVaultPayload } from './vault-payload';

let core: SodiumCore;

beforeAll(async () => {
  await sodium.ready;
  core = sodium as unknown as SodiumCore;
});

describe('fluxo da área +18 no app', () => {
  it('texto vai e volta igual', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();

    const envelope = sealVaultText(cipher, key, 'mensagem secreta ção ✓');

    expect(openVaultMessage(cipher, key, envelope)).toEqual({
      type: 'text',
      text: 'mensagem secreta ção ✓',
    });
  });

  it('o envelope enviado ao servidor não contém o texto em claro', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();

    const envelope = sealVaultText(cipher, key, 'segredo-unico-123');

    expect(JSON.stringify(envelope)).not.toContain('segredo-unico-123');
    expect(JSON.stringify(envelope)).not.toContain('"type"');
  });

  it('foto vai e volta igual: bytes cifrados mais nonce dentro da mensagem', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const photo = core.randombytes_buf(64);

    const sealed = sealVaultMedia(cipher, core, key, photo);
    const message = sealVaultPhotoMessage(cipher, key, {
      mediaId: '00000000-0000-4000-8000-000000000000',
      nonce: sealed.nonce,
      mimeType: 'image/jpeg',
    });

    const payload = openVaultMessage(cipher, key, message);
    expect(payload).toMatchObject({ type: 'photo', mimeType: 'image/jpeg' });
    if (payload?.type !== 'photo') {
      throw new Error('payload de foto esperado');
    }
    expect(openVaultPhoto(cipher, core, key, payload, sealed.ciphertext)).toEqual(photo);
  });

  it('chave errada ou envelope adulterado não abrem a mensagem', () => {
    const cipher = createVaultCipher(core);
    const key = cipher.generateKey();
    const envelope = sealVaultText(cipher, key, 'oi');

    expect(openVaultMessage(cipher, cipher.generateKey(), envelope)).toBeUndefined();
    expect(openVaultMessage(cipher, key, { ...envelope, ciphertext: 'AAAA' })).toBeUndefined();
  });
});

describe('conteúdo decifrado da área', () => {
  it('aceita só os formatos conhecidos', () => {
    expect(decodeVaultPayload(encodeVaultPayload({ type: 'text', text: 'oi' }))).toEqual({
      type: 'text',
      text: 'oi',
    });
    expect(decodeVaultPayload('não é json')).toBeUndefined();
    expect(decodeVaultPayload('{"type":"text"}')).toBeUndefined();
    expect(
      decodeVaultPayload('{"type":"photo","mediaId":"x","nonce":"n","mimeType":"image/gif"}'),
    ).toBeUndefined();
  });
});

describe('exibição da foto', () => {
  it('monta data URI em base64 padrão, sem sufixo de URL', () => {
    expect(photoDataUri(core, 'image/png', new Uint8Array([255]))).toBe(
      'data:image/png;base64,/w==',
    );
  });
});
