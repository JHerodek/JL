import { z } from 'zod';

import { cryptoEnvelopeSchema } from './crypto-envelope.js';

/**
 * Mensagem da área +18 como o servidor devolve. O servidor não sabe o conteúdo:
 * o envelope cifrado é tudo que ele guarda e repassa (privacy.md).
 */
export const vaultMessageSchema = z.object({
  id: z.uuid(),
  senderId: z.string().min(1),
  envelope: cryptoEnvelopeSchema,
  createdAt: z.iso.datetime(),
});

/**
 * Payload de `vault:new`. `strict()` recusa qualquer campo fora do envelope, por exemplo
 * um `text` em claro: o servidor só aceita o formato cifrado.
 */
export const sendVaultMessagePayloadSchema = z
  .object({
    id: z.uuid(),
    envelope: cryptoEnvelopeSchema,
  })
  .strict();

/** Query de GET /api/v1/vault/messages, com os mesmos cursores de GET /api/v1/messages. */
export const listVaultMessagesQuerySchema = z
  .object({
    after: z.uuid().optional(),
    before: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((query) => query.after === undefined || query.before === undefined, {
    message: 'Use after ou before, não os dois.',
  });

export const listVaultMessagesResponseSchema = z.object({
  messages: z.array(vaultMessageSchema),
});

export type VaultMessage = z.infer<typeof vaultMessageSchema>;
export type SendVaultMessagePayload = z.infer<typeof sendVaultMessagePayloadSchema>;
export type ListVaultMessagesResponse = z.infer<typeof listVaultMessagesResponseSchema>;
