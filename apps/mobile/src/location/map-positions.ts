import {
  locationEntrySchema,
  locationPausedSchema,
  locationStateSchema,
  type LocationEntry,
} from '@lj/shared';

/** Última posição de cada pessoa do casal, pela id de quem enviou. */
export type PositionsState = Readonly<Record<string, LocationEntry>>;

export interface MapMarker {
  userId: string;
  latitude: number;
  longitude: number;
  /** Verdadeiro para a posição do próprio aparelho. */
  mine: boolean;
  takenAt: string;
}

export interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

/** Zoom mínimo, em graus: evita um mapa colado quando os dois estão no mesmo ponto. */
const MIN_DELTA = 0.01;
/** Folga em volta dos pontos, para os marcadores não ficarem na borda. */
const PADDING = 1.6;

/** Estado inicial do casal, a partir do `location:state` recebido ao conectar. Valida cada item. */
export function applyLocationState(payload: unknown): PositionsState {
  const parsed = locationStateSchema.safeParse(payload);
  if (!parsed.success) {
    return {};
  }
  return Object.fromEntries(parsed.data.locations.map((entry) => [entry.userId, entry]));
}

/** Uma posição nova (`location:update`), que substitui a anterior da mesma pessoa. */
export function applyLocationUpdate(state: PositionsState, payload: unknown): PositionsState {
  const parsed = locationEntrySchema.safeParse(payload);
  if (!parsed.success) {
    return state;
  }
  return { ...state, [parsed.data.userId]: parsed.data };
}

/** `location:paused`: a pessoa pausou e o servidor apagou a posição dela. Tira o marcador. */
export function applyLocationPaused(state: PositionsState, payload: unknown): PositionsState {
  const parsed = locationPausedSchema.safeParse(payload);
  if (!parsed.success || !(parsed.data.userId in state)) {
    return state;
  }
  const { userId } = parsed.data;
  return Object.fromEntries(Object.entries(state).filter(([id]) => id !== userId));
}

/** Marcadores do casal: o próprio aparelho primeiro, depois o parceiro. */
export function markersFor(state: PositionsState, myUserId: string): MapMarker[] {
  return Object.values(state)
    .map((entry) => ({
      userId: entry.userId,
      latitude: entry.latitude,
      longitude: entry.longitude,
      mine: entry.userId === myUserId,
      takenAt: entry.takenAt,
    }))
    .sort((a, b) => Number(b.mine) - Number(a.mine));
}

/**
 * Região que mostra todos os marcadores com folga. Sem marcadores, devolve undefined (o mapa
 * fica na posição padrão, sem enquadrar ninguém).
 */
export function regionFor(markers: readonly MapMarker[]): MapRegion | undefined {
  if (markers.length === 0) {
    return undefined;
  }
  const lats = markers.map((marker) => marker.latitude);
  const lons = markers.map((marker) => marker.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLon + maxLon) / 2,
    latitudeDelta: Math.max(MIN_DELTA, (maxLat - minLat) * PADDING),
    longitudeDelta: Math.max(MIN_DELTA, (maxLon - minLon) * PADDING),
  };
}
