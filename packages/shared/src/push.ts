import { z } from 'zod';

/** Corpo de `PUT /api/v1/devices/push-token`: o token FCM do aparelho que faz a chamada. */
export const pushTokenRequestSchema = z.object({
  token: z.string().trim().min(10).max(4096),
});

export type PushTokenRequest = z.infer<typeof pushTokenRequestSchema>;
