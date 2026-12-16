import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

function minuteOf(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** Shared "now" that changes once per minute and resyncs when the app returns to foreground. */
export function useNow(intervalMs = 30_000): { clock: number; now: Date; nowMin: number } {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = (): void => {
      setNow((prev) => {
        const next = new Date();
        return minuteOf(prev) === minuteOf(next) && prev.toDateString() === next.toDateString() ? prev : next;
      });
    };
    const timer = setInterval(tick, intervalMs);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [intervalMs]);
  return { clock: now.getTime(), now, nowMin: minuteOf(now) };
}

/** Convenience hook returning only the current minute-of-day (0-1439). */
export function useNowMinute(): number {
  return useNow().nowMin;
}
