import { MESSAGE_TEXT_MAX_LENGTH } from '@lj/shared';

import { COMPOSER_MAX_LENGTH, draftAfterSend } from './draft';

describe('rascunho do chat depois de enviar', () => {
  it('limpa o rascunho quando a mensagem entrou na fila', () => {
    expect(draftAfterSend('oi, tudo bem?', 'oi, tudo bem?', true)).toBe('');
  });

  it('mantém o texto quando não foi enfileirado (controller ainda nulo)', () => {
    expect(draftAfterSend('oi, tudo bem?', 'oi, tudo bem?', false)).toBe('oi, tudo bem?');
  });

  it('não apaga o que foi digitado durante o envio', () => {
    expect(draftAfterSend('segunda parte', 'primeira parte', true)).toBe('segunda parte');
  });

  it('o campo de texto usa o limite do esquema compartilhado', () => {
    expect(COMPOSER_MAX_LENGTH).toBe(MESSAGE_TEXT_MAX_LENGTH);
  });
});
