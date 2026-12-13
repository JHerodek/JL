import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  listMessagesQuerySchema,
  MESSAGE_TEXT_MAX_LENGTH,
  sendMessagePayloadSchema,
} from './messages.js';

describe('esquemas de mensagem', () => {
  it('aceita id UUID e texto dentro do limite', () => {
    const parsed = sendMessagePayloadSchema.safeParse({ id: randomUUID(), text: '  Oi  ' });

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.text).toBe('Oi');
  });

  it('aceita foto sem texto e foto com legenda', () => {
    const id = randomUUID();
    const mediaId = randomUUID();

    expect(sendMessagePayloadSchema.safeParse({ id, text: '', mediaId }).success).toBe(true);
    expect(sendMessagePayloadSchema.safeParse({ id, text: 'Olha', mediaId }).success).toBe(true);
  });

  it('recusa mensagem sem texto e sem mídia', () => {
    expect(sendMessagePayloadSchema.safeParse({ id: randomUUID(), text: '   ' }).success).toBe(
      false,
    );
    expect(sendMessagePayloadSchema.safeParse({ id: randomUUID() }).success).toBe(false);
  });

  it('recusa texto acima do limite', () => {
    const id = randomUUID();
    expect(
      sendMessagePayloadSchema.safeParse({ id, text: 'a'.repeat(MESSAGE_TEXT_MAX_LENGTH + 1) })
        .success,
    ).toBe(false);
  });

  it('recusa id que não é UUID', () => {
    expect(sendMessagePayloadSchema.safeParse({ id: 'abc', text: 'Oi' }).success).toBe(false);
  });

  it('query de listagem aceita um cursor por vez e recusa after e before juntos', () => {
    const id = randomUUID();
    expect(listMessagesQuerySchema.safeParse({ after: id }).success).toBe(true);
    expect(listMessagesQuerySchema.safeParse({ before: id }).success).toBe(true);
    expect(listMessagesQuerySchema.safeParse({ after: id, before: randomUUID() }).success).toBe(
      false,
    );
  });
});
