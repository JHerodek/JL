import { MEDIA_MIME_TYPES, MEDIA_SIZE_LIMITS_BYTES } from '@lj/shared';

/** Duração máxima de um vídeo gravado, em milissegundos (decisão do plano, F2-T04). */
export const VIDEO_MAX_DURATION_MS = 60_000;

export type VideoCheck =
  { kind: 'ok' } | { kind: 'unsupported' } | { kind: 'too_long' } | { kind: 'too_large' };

export interface VideoFacts {
  mimeType: string;
  /** Duração em ms; null ou ausente quando o seletor não informa. */
  durationMs?: number | null;
  /** Tamanho em bytes; null ou ausente quando o seletor não informa. */
  sizeBytes?: number | null;
}

/**
 * Confere um vídeo antes de enviar: tipo aceito pelo servidor, duração e tamanho.
 * Quando o seletor não informa duração ou tamanho, a conferência fica com o servidor.
 */
export function checkVideo(facts: VideoFacts): VideoCheck {
  if (MEDIA_MIME_TYPES[facts.mimeType] !== 'video') {
    return { kind: 'unsupported' };
  }
  if (facts.durationMs !== undefined && facts.durationMs !== null) {
    if (facts.durationMs > VIDEO_MAX_DURATION_MS) {
      return { kind: 'too_long' };
    }
  }
  if (facts.sizeBytes !== undefined && facts.sizeBytes !== null) {
    if (facts.sizeBytes > MEDIA_SIZE_LIMITS_BYTES.video) {
      return { kind: 'too_large' };
    }
  }
  return { kind: 'ok' };
}
