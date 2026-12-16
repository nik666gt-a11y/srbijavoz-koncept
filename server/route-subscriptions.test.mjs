import assert from 'node:assert/strict';
import test from 'node:test';
import { routeNumbers, sanitizePushRoutes, subscriptionRoutes } from './route-subscriptions.mjs';

test('sanitizePushRoutes keeps valid named routes and clamps values', () => {
  const routes = sanitizePushRoutes([
    {
      id: ' work ',
      name: '  Posao  ',
      from: 'beograd',
      to: 'batajnica',
      departureTime: '07:45',
      warnMinutes: 999,
      walkMinutes: -5,
      enabled: true,
      numbers: [7100, 7100, -1, 'x', 7200],
    },
    { from: 'beograd', to: 'beograd', departureTime: '08:00', numbers: [1] },
    { from: 'beograd', to: 'ovca', departureTime: '8:00', numbers: [2] },
    null,
  ]);
  assert.equal(routes.length, 1);
  assert.deepEqual(routes[0], {
    id: 'work',
    name: 'Posao',
    from: 'beograd',
    to: 'batajnica',
    departureTime: '07:45',
    warnMinutes: 120,
    walkMinutes: 0,
    enabled: true,
    numbers: [7100, 7200],
  });
});

test('routeNumbers only includes enabled routes and subscriptionRoutes falls back to legacy myRoute', () => {
  const routes = sanitizePushRoutes([
    { id: 'a', from: 'beograd', to: 'ovca', departureTime: '08:00', enabled: true, numbers: [7100] },
    { id: 'b', from: 'beograd', to: 'batajnica', departureTime: '09:00', enabled: false, numbers: [7200] },
  ]);
  assert.deepEqual(routeNumbers(routes), [7100]);

  const legacy = subscriptionRoutes({
    myRoute: { from: 'knezevac', to: 'vukovspomenik', departureTime: '08:00', warnMinutes: 10, walkMinutes: 5, enabled: true },
    myRouteNumbers: [8001],
  });
  assert.equal(legacy.length, 1);
  assert.deepEqual(legacy[0].numbers, [8001]);
  assert.equal(legacy[0].from, 'knezevac');
});

test('subscriptionRoutes prefers the routes array over the legacy single route', () => {
  const routes = sanitizePushRoutes([{ id: 'r1', from: 'beograd', to: 'ovca', departureTime: '08:00', numbers: [7100] }]);
  const resolved = subscriptionRoutes({
    myRoute: { from: 'knezevac', to: 'vukovspomenik', departureTime: '08:00', enabled: true },
    myRouteNumbers: [8001],
    routes,
  });
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].id, 'r1');
  assert.deepEqual(routeNumbers(resolved), [7100]);
});
