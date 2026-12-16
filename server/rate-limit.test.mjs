import test from 'node:test';
import assert from 'node:assert/strict';
import { clientKey, createRateLimiter } from './rate-limit.mjs';

test('rate limiter blocks requests over the limit and resets after the window', () => {
  let now = 1_000;
  const limiter = createRateLimiter({ windowMs: 10_000, max: 2, now: () => now });
  assert.equal(limiter.check('client').allowed, true);
  assert.equal(limiter.check('client').allowed, true);
  const blocked = limiter.check('client');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterSec, 10);
  now = 11_000;
  assert.equal(limiter.check('client').allowed, true);
});

test('rate limiter keeps separate buckets per client and supports stricter limits', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 10 });
  assert.equal(limiter.check('a', 1).allowed, true);
  assert.equal(limiter.check('a', 1).allowed, false);
  assert.equal(limiter.check('b', 1).allowed, true);
  limiter.reset();
  assert.equal(limiter.size(), 0);
});

test('clientKey ignores X-Forwarded-For unless a proxy is trusted', () => {
  const req = { headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } };
  assert.equal(clientKey(req), '127.0.0.1');
  assert.equal(clientKey(req, true), '203.0.113.10');
});
