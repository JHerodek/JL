/** Tempos do SOS (DESIGN.md seção 5 e F5-T05). Valores em milissegundos. */

/** Tempo de toque para disparar. Soltar antes cancela. */
export const SOS_HOLD_MS = 2_000;

/** Intervalo entre envios de posição depois do disparo. */
export const SOS_RESEND_MS = 15_000;

/** Por quanto tempo a posição é enviada. Depois disso, o alerta fica ativo sem atualização. */
export const SOS_MAX_SHARE_MS = 30 * 60_000;

/** Fração do toque concluída, de 0 a 1 (para o anel de progresso). */
export function holdProgress(elapsedMs: number): number {
  return Math.min(1, Math.max(0, elapsedMs / SOS_HOLD_MS));
}
