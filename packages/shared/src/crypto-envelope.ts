import { z } from 'zod';

/**
 * Envelope cifrado da área +18: o servidor guarda e repassa só isto, nunca o texto puro
 * (privacy.md). `nonce` e `ciphertext` são base64url, sem preenchimento.
 */
export const CRYPTO_ENVELOPE_VERSION = 1;
export const CRYPTO_ALGORITHM = 'xchacha20poly1305-ietf';

export const cryptoEnvelopeSchema = z
  .object({
    v: z.literal(CRYPTO_ENVELOPE_VERSION),
    alg: z.literal(CRYPTO_ALGORITHM),
    nonce: z.string().min(16).max(64),
    ciphertext: z.string().min(1),
  })
  .strict();

export type CryptoEnvelope = z.infer<typeof cryptoEnvelopeSchema>;
