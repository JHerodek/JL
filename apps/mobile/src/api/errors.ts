import { strings } from '../strings';
import { ApiError } from './client';

/** Texto em português para o usuário, a partir do código de erro do servidor. */
export function userMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return strings.errors.generic;
  }
  switch (error.code) {
    case 'NETWORK_ERROR':
      return strings.errors.network;
    case 'UNAUTHORIZED':
      return strings.errors.unauthorized;
    case 'INVALID_PAIRING_CODE':
      return strings.errors.invalidPairingCode;
    case 'PAIRING_CODE_EXPIRED':
      return strings.errors.pairingCodeExpired;
    case 'COUPLE_FULL':
      return strings.errors.coupleFull;
    case 'COUPLE_ALREADY_EXISTS':
      return strings.errors.coupleAlreadyExists;
    case 'VALIDATION_ERROR':
      return strings.errors.validation;
    default:
      return strings.errors.generic;
  }
}
