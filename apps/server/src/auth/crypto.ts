import { createHash, randomBytes, randomInt } from 'node:crypto';

/** Token de acesso: 32 bytes aleatórios. Entregue ao aparelho uma vez e guardado só como hash. */
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Código de pareamento de 6 dígitos (uso único, validade curta). */
export function generatePairingCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/** Hash SHA-256 em hexadecimal, usado para tokens e códigos no banco. */
export function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}
