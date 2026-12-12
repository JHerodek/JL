import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { MESSAGE_TEXT_MAX_LENGTH, sendMessagePayloadSchema } from './messages.js';

describe('esquemas de mensagem', () => {
  it('aceita id UUID e texto dentro do limite', () => {
    const parsed = sendMessagePayloadSchema.safeParse({ id: randomUUID(), text: '  Oi  ' });

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.text).toBe('Oi');
  });

  it('recusa texto vazio ou acima do limite', () => {
    const id = randomUUID();
    expect(sendMessagePayloadSchema.safeParse({ id, text: '   ' }).success).toBe(false);
    expect(
      sendMessagePayloadSchema.safeParse({ id, text: 'a'.repeat(MESSAGE_TEXT_MAX_LENGTH + 1) })
        .success,
    ).toBe(false);
  });

  it('recusa id que não é UUID', () => {
    expect(sendMessagePayloadSchema.safeParse({ id: 'abc', text: 'Oi' }).success).toBe(false);
  });
});
