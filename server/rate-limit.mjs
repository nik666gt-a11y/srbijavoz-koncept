/** Small fixed-window in-memory rate limiter for the Node server. */
export function createRateLimiter({ windowMs, max, now = () => Date.now(), pruneThreshold = 10_000 } = {}) {
  const window = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 60_000;
  const limit = Number.isFinite(max) && max > 0 ? Math.floor(max) : 120;
  const buckets = new Map();

  function prune(timestamp) {
    if (buckets.size <= pruneThreshold) return;
    for (const [key, bucket] of buckets) {
      if (timestamp >= bucket.resetAt) buckets.delete(key);
    }
  }

  return {
    check(key, customLimit = limit) {
      const timestamp = now();
      let bucket = buckets.get(key);
      if (!bucket || timestamp >= bucket.resetAt) {
        bucket = { count: 0, resetAt: timestamp + window };
        buckets.set(key, bucket);
      }
      bucket.count += 1;
      prune(timestamp);
      const allowed = bucket.count <= customLimit;
      return {
        allowed,
        limit: customLimit,
        remaining: Math.max(0, customLimit - bucket.count),
        retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - timestamp) / 1000)),
      };
    },
    reset() {
      buckets.clear();
    },
    size() {
      return buckets.size;
    },
  };
}

/** Resolve the client key, trusting X-Forwarded-For only when explicitly enabled. */
export function clientKey(req, trustProxy = false) {
  if (trustProxy) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress ?? req.connection?.remoteAddress ?? 'unknown';
}
