/** Validation and normalization helpers for saved-route push subscriptions. */

function recordLike(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampMinutes(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

/** Keep only well-formed named routes and their selected train numbers. */
export function sanitizePushRoutes(value, maxRoutes = 20) {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((route, index) => {
      if (!recordLike(route)) return [];
      if (typeof route.from !== 'string' || typeof route.to !== 'string' || route.from === route.to) return [];
      if (typeof route.departureTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(route.departureTime)) return [];
      const numbers = Array.isArray(route.numbers) ? [...new Set(route.numbers.filter((item) => Number.isInteger(item) && item > 0))].slice(0, 10) : [];
      return [
        {
          id: typeof route.id === 'string' && route.id.trim() ? route.id.trim().slice(0, 64) : `route-${index}`,
          name: typeof route.name === 'string' ? route.name.trim().slice(0, 80) : '',
          from: route.from.slice(0, 64),
          to: route.to.slice(0, 64),
          departureTime: route.departureTime,
          warnMinutes: clampMinutes(route.warnMinutes, 10, 1, 120),
          walkMinutes: clampMinutes(route.walkMinutes, 5, 0, 120),
          enabled: route.enabled !== false,
          numbers,
        },
      ];
    })
    .slice(0, maxRoutes);
}

/** Routes to use for a subscription, falling back to the legacy single-route shape. */
export function subscriptionRoutes(subscription) {
  if (!recordLike(subscription)) return [];
  if (Array.isArray(subscription.routes) && subscription.routes.length > 0) return subscription.routes;
  if (!recordLike(subscription.myRoute)) return [];
  return [
    {
      id: 'myroute',
      name: '',
      from: subscription.myRoute.from,
      to: subscription.myRoute.to,
      departureTime: subscription.myRoute.departureTime,
      warnMinutes: subscription.myRoute.warnMinutes,
      walkMinutes: subscription.myRoute.walkMinutes,
      enabled: subscription.myRoute.enabled !== false,
      numbers: Array.isArray(subscription.myRouteNumbers) ? subscription.myRouteNumbers : [],
    },
  ];
}

/** Unique train numbers across enabled routes. */
export function routeNumbers(routes) {
  if (!Array.isArray(routes)) return [];
  return [...new Set(routes.filter((route) => route?.enabled !== false).flatMap((route) => (Array.isArray(route.numbers) ? route.numbers : [])))];
}
