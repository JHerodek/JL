import { z } from 'zod';

/**
 * Posição enviada por `location:update` (F5). O servidor guarda só a última de cada pessoa
 * (privacy.md). Coordenadas em graus decimais; precisão em metros, quando o aparelho informa.
 */
export const locationUpdatePayloadSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    accuracyM: z.number().nonnegative().max(100_000).optional(),
    takenAt: z.iso.datetime(),
  })
  .strict();

export type LocationUpdatePayload = z.infer<typeof locationUpdatePayloadSchema>;

/** Última posição de uma pessoa do casal, como o servidor repassa e devolve. */
export const locationEntrySchema = z
  .object({
    userId: z.string().min(1),
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    accuracyM: z.number().nonnegative().max(100_000).optional(),
    takenAt: z.iso.datetime(),
  })
  .strict();

/** Estado enviado a quem conecta: a última posição de cada pessoa do casal. */
export const locationStateSchema = z.object({ locations: z.array(locationEntrySchema) });

export type LocationEntry = z.infer<typeof locationEntrySchema>;
export type LocationState = z.infer<typeof locationStateSchema>;

/** `location:pause` não leva dados: o servidor apaga a última posição de quem pausou. */
export const locationPausePayloadSchema = z.object({}).strict();

/** `location:paused` avisa o parceiro que a pessoa pausou. Leva só o id, sem coordenadas. */
export const locationPausedSchema = z.object({ userId: z.string().min(1) }).strict();

export type LocationPaused = z.infer<typeof locationPausedSchema>;
