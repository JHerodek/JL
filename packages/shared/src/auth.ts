import { z } from 'zod';

/** Nome de exibição de quem pareia (ex.: "Ana"). */
export const displayNameSchema = z.string().trim().min(1).max(40);

/** Código de pareamento: 6 dígitos, digitado no segundo aparelho. */
export const pairingCodeSchema = z.string().regex(/^\d{6}$/, 'pairing code must be 6 digits');

/** POST /api/v1/pairing/start: o primeiro aparelho cria o casal. */
export const startPairingRequestSchema = z.object({
  name: displayNameSchema,
});

/** POST /api/v1/pairing/join: o segundo aparelho entra com o código. */
export const joinPairingRequestSchema = z.object({
  code: pairingCodeSchema,
  name: displayNameSchema,
});

/** Resposta de POST /api/v1/pairing/start. */
export const startPairingResponseSchema = z.object({
  token: z.string().min(1),
  pairingCode: pairingCodeSchema,
  expiresAt: z.iso.datetime(),
});

/** Resposta de POST /api/v1/pairing/join. */
export const joinPairingResponseSchema = z.object({
  token: z.string().min(1),
});

/** Resposta de GET /api/v1/me. */
export const meResponseSchema = z.object({
  userId: z.string().min(1),
  coupleId: z.string().min(1),
  name: displayNameSchema,
});

export type StartPairingRequest = z.infer<typeof startPairingRequestSchema>;
export type JoinPairingRequest = z.infer<typeof joinPairingRequestSchema>;
export type StartPairingResponse = z.infer<typeof startPairingResponseSchema>;
export type JoinPairingResponse = z.infer<typeof joinPairingResponseSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
