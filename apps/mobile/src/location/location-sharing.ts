import * as Location from 'expo-location';

import { strings } from '../strings';
import { LOCATION_TASK_NAME } from './location-task';
import { isLocationPaused, setLocationPaused } from './location-store';

export type StartResult = 'started' | 'already' | 'paused' | 'denied';

/**
 * Liga o envio em segundo plano. Precisa da permissão "sempre": sem ela o compartilhamento não
 * segue com o app fechado, então não liga.
 */
export async function startSharing(): Promise<StartResult> {
  if (await isLocationPaused()) {
    return 'paused';
  }
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) {
    return 'denied';
  }
  const background = await Location.requestBackgroundPermissionsAsync();
  if (!background.granted) {
    return 'denied';
  }
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) {
    return 'already';
  }
  await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
    accuracy: Location.LocationAccuracy.Balanced,
    timeInterval: 60_000,
    distanceInterval: 25,
    foregroundService: {
      notificationTitle: strings.location.notificationTitle,
      notificationBody: strings.location.notificationBody,
    },
  });
  return 'started';
}

/** Pausa o compartilhamento a qualquer momento: para as leituras e guarda a pausa. */
export async function pauseSharing(): Promise<void> {
  await setLocationPaused(true);
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
  }
}

export async function resumeSharing(): Promise<StartResult> {
  await setLocationPaused(false);
  return startSharing();
}
