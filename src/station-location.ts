import * as Location from 'expo-location';
import { nearestStation, type Station } from './data';

export type NearestStationOutcome =
  | { status: 'found'; station: Station; accuracyMeters: number | null; precise: boolean }
  | { status: 'denied' }
  | { status: 'error' };

/**
 * Find the closest known station using the best location fix available.
 *
 * `Balanced` accuracy is often resolved from Wi-Fi/cell towers and can be off by
 * hundreds of metres in dense urban areas. Using `Highest` asks Android/iOS for a
 * GPS fix, with the last known position only as a fallback when the device cannot
 * produce a current fix.
 */
export async function locateNearestStation(): Promise<NearestStationOutcome> {
  let permission: Location.LocationPermissionResponse;
  try {
    permission = await Location.requestForegroundPermissionsAsync();
  } catch {
    return { status: 'error' };
  }
  if (!permission.granted) return { status: 'denied' };

  const precise = permission.android
    ? permission.android.accuracy === 'fine'
    : permission.ios
      ? permission.ios.accuracy === 'full'
      : true;

  let position: Location.LocationObject | null = null;
  try {
    position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Highest,
      mayShowUserSettingsDialog: true,
    });
  } catch {
    position = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 500 }).catch(() => null);
  }
  if (!position) return { status: 'error' };

  return {
    status: 'found',
    station: nearestStation(position.coords.latitude, position.coords.longitude),
    accuracyMeters: position.coords.accuracy ?? null,
    precise,
  };
}
