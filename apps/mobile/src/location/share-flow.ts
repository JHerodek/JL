import type { LocationUpdatePayload } from '@lj/shared';

import { shouldSend, type Fix, type SendPolicy, DEFAULT_SEND_POLICY } from './send-policy';

/** Uma leitura do GPS, como o expo-location a entrega (tempo em ms). */
export interface RawLocation {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  timestamp: number;
}

export interface ShareDeps {
  isPaused(): Promise<boolean>;
  lastSent(): Promise<Fix | undefined>;
  saveLastSent(fix: Fix): Promise<void>;
  /** Sessão atual, ou null se o app saiu da conta. */
  session(): Promise<{ baseUrl: string; token: string } | null>;
  /** Envia a posição pelo socket e devolve se o servidor confirmou. */
  send(
    session: { baseUrl: string; token: string },
    payload: LocationUpdatePayload,
  ): Promise<boolean>;
}

export type ShareOutcome = 'paused' | 'no-session' | 'skipped' | 'sent' | 'failed';

/**
 * Trata um lote de leituras da tarefa em segundo plano. Só a leitura mais recente conta: se
 * ela não passar no critério de envio, nada sai. Pausa e falta de sessão não enviam nada.
 */
export async function shareLocations(
  locations: readonly RawLocation[],
  deps: ShareDeps,
  policy: SendPolicy = DEFAULT_SEND_POLICY,
): Promise<ShareOutcome> {
  const latest = locations.reduce<RawLocation | undefined>(
    (best, item) => (!best || item.timestamp > best.timestamp ? item : best),
    undefined,
  );
  if (!latest) {
    return 'skipped';
  }
  if (await deps.isPaused()) {
    return 'paused';
  }
  const session = await deps.session();
  if (!session) {
    return 'no-session';
  }
  const next: Fix = {
    latitude: latest.latitude,
    longitude: latest.longitude,
    takenAt: latest.timestamp,
  };
  if (!shouldSend(await deps.lastSent(), next, policy)) {
    return 'skipped';
  }
  const payload: LocationUpdatePayload = {
    latitude: next.latitude,
    longitude: next.longitude,
    takenAt: new Date(next.takenAt).toISOString(),
    ...(latest.accuracy !== undefined && latest.accuracy !== null && latest.accuracy >= 0
      ? { accuracyM: latest.accuracy }
      : {}),
  };
  const confirmed = await deps.send(session, payload);
  if (!confirmed) {
    return 'failed';
  }
  await deps.saveLastSent(next);
  return 'sent';
}
