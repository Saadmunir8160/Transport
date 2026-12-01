import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { translate, type Language } from '@azadmove/i18n';
import { palette } from '@azadmove/ui/tokens';
import { driverService } from '@/driver/services';

/**
 * Background location during an active trip (ARCHITECTURE.md §10).
 *
 * - Only runs between "accepted" and the end of the trip; stopped as soon as
 *   the trip ends, the driver goes offline or signs out.
 * - Android shows a permanent notification while it runs (foreground
 *   service), so the driver always knows their location is being shared.
 * - Needs "Allow all the time"; if the driver refuses, the app keeps the
 *   foreground watch and shows a warning instead of failing.
 * - Not available in Expo Go - needs a development build (`eas build`).
 *
 * The task is defined at module level (required by expo-task-manager), so
 * this file is imported from the root layout.
 */
export const TRIP_LOCATION_TASK = 'azadmove-trip-location';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
  TRIP_LOCATION_TASK,
  async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const last = data.locations[data.locations.length - 1]!;
    driverService.reportLocation({
      lat: last.coords.latitude,
      lng: last.coords.longitude,
      heading: last.coords.heading ?? 0,
    });
  }
);

export type BackgroundResult = 'started' | 'denied' | 'unavailable';

export async function startTripTracking(lang: Language): Promise<BackgroundResult> {
  try {
    if (!(await TaskManager.isAvailableAsync())) return 'unavailable';
    const fg = await Location.getForegroundPermissionsAsync();
    if (!fg.granted) return 'denied';
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (!bg.granted) return 'denied';
    if (await Location.hasStartedLocationUpdatesAsync(TRIP_LOCATION_TASK)) return 'started';
    await Location.startLocationUpdatesAsync(TRIP_LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: 3000,
      distanceInterval: 15,
      pausesUpdatesAutomatically: false,
      foregroundService: {
        notificationTitle: translate(lang, 'driver.bgNotifTitle'),
        notificationBody: translate(lang, 'driver.bgNotifBody'),
        notificationColor: palette.emerald500,
      },
    });
    return 'started';
  } catch {
    return 'unavailable';
  }
}

export async function stopTripTracking() {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TRIP_LOCATION_TASK))
      await Location.stopLocationUpdatesAsync(TRIP_LOCATION_TASK);
  } catch {
    // nothing running
  }
}
