import { z } from 'zod';

import { mediaKindSchema } from './media.js';

/** Limite de texto por mensagem. */
export const MESSAGE_TEXT_MAX_LENGTH = 2000;

/** Mensagem como o servidor devolve (REST e eventos). */
export const messageSchema = z.object({
  id: z.uuid(),
  senderId: z.string().min(1),
  text: z.string(),
  createdAt: z.iso.datetime(),
  readAt: z.iso.datetime().nullable(),
  /** Mídia anexada à mensagem (foto, áudio); null quando é só texto. */
  mediaId: z.uuid().nullable(),
  /** Tipo da mídia anexada, para o app saber se mostra foto ou toca áudio. */
  mediaKind: mediaKindSchema.nullable(),
});

/**
 * Payload de `message:new`. O id é gerado no aparelho, o que torna o reenvio seguro.
 * Texto e mídia são opcionais, mas a mensagem precisa de pelo menos um dos dois.
 */
export const sendMessagePayloadSchema = z
  .object({
    id: z.uuid(),
    text: z.string().trim().max(MESSAGE_TEXT_MAX_LENGTH).default(''),
    mediaId: z.uuid().optional(),
  })
  .refine((payload) => payload.text.length > 0 || payload.mediaId !== undefined, {
    message: 'Mensagem precisa de texto ou de mídia.',
  });

/** Payload de `message:read`. */
export const markMessageReadPayloadSchema = z.object({
  messageId: z.uuid(),
});

/**
 * Query de GET /api/v1/messages. `after` é o id da última mensagem já recebida; `before` é a
 * mais antiga já mostrada, para carregar a página anterior. Os dois juntos são recusados.
 */
export const listMessagesQuerySchema = z
  .object({
    after: z.uuid().optional(),
    before: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((query) => query.after === undefined || query.before === undefined, {
    message: 'Use after ou before, não os dois.',
  });

/** Resposta de GET /api/v1/messages. */
export const listMessagesResponseSchema = z.object({
  messages: z.array(messageSchema),
});

/** Resposta (ack) dos eventos que gravam dados: `data` no sucesso, `error` na recusa. */
export const socketAckSchema = z.union([
  z.object({ data: z.unknown() }),
  z.object({ error: z.object({ code: z.string(), message: z.string() }) }),
]);

export type Message = z.infer<typeof messageSchema>;
export type SendMessagePayload = z.infer<typeof sendMessagePayloadSchema>;
export type MarkMessageReadPayload = z.infer<typeof markMessageReadPayloadSchema>;
export type ListMessagesResponse = z.infer<typeof listMessagesResponseSchema>;
