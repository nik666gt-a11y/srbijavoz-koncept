import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { getServerUrl } from './api';
import type { QuietHours } from './live';
import type { SavedRoute } from './saved-routes';

const PUSH_TOKEN_KEY = 'srbijavoz-push-token';

export type PushRouteSubscription = SavedRoute & { numbers: number[] };

export type PushRegistration = {
  /** First enabled route, kept for older servers that only understand one route. */
  myRoute: SavedRoute | null;
  routes: PushRouteSubscription[];
  trackedNumbers: number[];
  watchedNumbers: number[];
  watchedTrips: Array<{ number: number; arriveMin: number; stationName: string }>;
  myRouteNumbers: number[];
  quietHours: QuietHours;
};

/** Register or disable the device token and its minimal train subscriptions. */
export async function registerPushDevice(subscription: PushRegistration, enabled = true): Promise<boolean> {
  const base = getServerUrl();
  if (!base) return false;
  try {
    const permission = await Notifications.getPermissionsAsync();
    const canNotify = enabled && permission.granted;
    let token = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (canNotify && !token) {
      const extra = (Constants.expoConfig?.extra ?? {}) as { eas?: { projectId?: string } };
      const projectId = extra.eas?.projectId ?? Constants.easConfig?.projectId;
      const response = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
      token = response.data;
      await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
    }
    // No token means this device has never registered; do not create one while opt-out is active.
    if (!token) return false;
    const apiKey = process.env.EXPO_PUBLIC_SERVER_API_KEY;
    const response = await fetch(`${base}/push-subscriptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'X-API-Key': apiKey } : {}) },
      body: JSON.stringify({ token, enabled: canNotify, ...subscription }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
