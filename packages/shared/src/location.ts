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
