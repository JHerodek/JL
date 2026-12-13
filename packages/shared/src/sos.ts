import { z } from 'zod';

/** Posição enviada com o SOS (`sos:trigger` e `sos:location`). Mesmo formato da localização comum. */
export const sosPositionPayloadSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    accuracyM: z.number().nonnegative().max(100_000).optional(),
    takenAt: z.iso.datetime(),
  })
  .strict();

/** `sos:resolve` ("Estou bem") não leva dados. */
export const sosResolvePayloadSchema = z.object({}).strict();

/** Alerta como o servidor repassa ao parceiro. `userId` é de quem disparou. */
export const sosAlertSchema = z
  .object({
    id: z.string().min(1),
    userId: z.string().min(1),
    status: z.enum(['active', 'resolved']),
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    accuracyM: z.number().nonnegative().max(100_000).optional(),
    takenAt: z.iso.datetime(),
  })
  .strict();

/** `sos:state`: alertas ativos do parceiro no momento da conexão. Lista vazia também é informação. */
export const sosStatePayloadSchema = z
  .object({
    alerts: z.array(sosAlertSchema),
  })
  .strict();

export type SosPositionPayload = z.infer<typeof sosPositionPayloadSchema>;
export type SosStatePayload = z.infer<typeof sosStatePayloadSchema>;
export type SosAlert = z.infer<typeof sosAlertSchema>;
