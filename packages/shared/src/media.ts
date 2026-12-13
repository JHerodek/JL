import { z } from 'zod';

/** Tipos de mídia que o app envia. O tipo vem do MIME aceito, nunca do nome do arquivo. */
export const MEDIA_KINDS = ['image', 'audio', 'video'] as const;
export const mediaKindSchema = z.enum(MEDIA_KINDS);
export type MediaKind = z.infer<typeof mediaKindSchema>;

/** MIME aceitos e o tipo de mídia correspondente. Qualquer outro MIME é recusado com 415. */
export const MEDIA_MIME_TYPES: Readonly<Record<string, MediaKind>> = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'audio/mp4': 'audio',
  'audio/aac': 'audio',
  'audio/ogg': 'audio',
  'video/mp4': 'video',
  'video/webm': 'video',
};

const MEGABYTE = 1024 * 1024;

/** Limite de tamanho por tipo de mídia, em bytes. */
export const MEDIA_SIZE_LIMITS_BYTES: Readonly<Record<MediaKind, number>> = {
  image: 10 * MEGABYTE,
  audio: 10 * MEGABYTE,
  video: 50 * MEGABYTE,
};

/** Maior limite entre os tipos: teto do próprio parser de upload. */
export const MEDIA_MAX_UPLOAD_BYTES = Math.max(...Object.values(MEDIA_SIZE_LIMITS_BYTES));

/** Metadados de uma mídia, como o servidor devolve. Nunca inclui URL pública. */
export const mediaSchema = z.object({
  id: z.uuid(),
  kind: mediaKindSchema,
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
});

/** Resposta de `POST /api/v1/media`. */
export const uploadMediaResponseSchema = z.object({
  media: mediaSchema,
});

export type Media = z.infer<typeof mediaSchema>;
export type UploadMediaResponse = z.infer<typeof uploadMediaResponseSchema>;
