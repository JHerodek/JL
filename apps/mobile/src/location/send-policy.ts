/**
 * Quando mandar a posição (F5-T01): quando ela saiu do ponto anterior além de um limiar, ou
 * quando passou um intervalo desde o último envio. Assim o celular não manda um ponto a cada
 * leitura do GPS.
 */
export interface Fix {
  latitude: number;
  longitude: number;
  /** Momento da leitura, em milissegundos desde a época. */
  takenAt: number;
}

export interface SendPolicy {
  minDistanceM: number;
  maxIntervalMs: number;
}

export const DEFAULT_SEND_POLICY: SendPolicy = { minDistanceM: 25, maxIntervalMs: 5 * 60_000 };

const EARTH_RADIUS_M = 6_371_000;

/** Distância em metros entre dois pontos (fórmula de Haversine). */
export function haversineMeters(
  a: Pick<Fix, 'latitude' | 'longitude'>,
  b: Pick<Fix, 'latitude' | 'longitude'>,
): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function shouldSend(
  last: Fix | undefined,
  next: Fix,
  policy: SendPolicy = DEFAULT_SEND_POLICY,
): boolean {
  if (!last) {
    return true;
  }
  if (next.takenAt - last.takenAt >= policy.maxIntervalMs) {
    return true;
  }
  return haversineMeters(last, next) >= policy.minDistanceM;
}
