import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { readSession } from '../auth/session-store';
import { API_URL } from '../config';
import { readLastSent, isLocationPaused, writeLastSent } from './location-store';
import { shareLocations, type RawLocation, type ShareDeps } from './share-flow';
import { sendLocationOnce } from './location-send';

/** Nome da tarefa em segundo plano que recebe as leituras do GPS (F5-T01). */
export const LOCATION_TASK_NAME = 'lj-location-share';

const deviceShareDeps: ShareDeps = {
  isPaused: isLocationPaused,
  lastSent: readLastSent,
  saveLastSent: writeLastSent,
  session: async () => {
    const stored = await readSession();
    return stored ? { baseUrl: API_URL(), token: stored.token } : null;
  },
  send: sendLocationOnce,
};

/** Leituras do expo-location no formato de `share-flow`. */
export function toRawLocations(locations: readonly Location.LocationObject[]): RawLocation[] {
  return locations.map((item) => ({
    latitude: item.coords.latitude,
    longitude: item.coords.longitude,
    accuracy: item.coords.accuracy,
    timestamp: item.timestamp,
  }));
}

// Roda com o app fechado: o registro acontece no index.ts, antes da árvore do app.
TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(
  LOCATION_TASK_NAME,
  async ({ data, error }) => {
    if (error) {
      return;
    }
    await shareLocations(toRawLocations(data?.locations ?? []), deviceShareDeps);
  },
);
