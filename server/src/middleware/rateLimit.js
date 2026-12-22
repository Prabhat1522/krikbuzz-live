/**
 * Sliding-window in-memory rate limiter.
 * Supports per-user keys for chat (M5: 5 messages per 10 seconds) and per-IP fallback.
 */
export function createSlidingWindowLimiter({
  windowMs,
  max,
  keyFn = (req) => (req.user ? `user:${req.user._id}` : `ip:${req.ip}`),
  message = 'Too many requests. Please slow down.',
}) {
  const buckets = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const recent = timestamps.filter((t) => t > cutoff);
      if (recent.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, recent);
      }
    }
  }, Math.max(windowMs * 2, 15000));
  if (cleanup.unref) cleanup.unref();

  return (req, res, next) => {
    const key = keyFn(req);
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(key) || []).filter((t) => t > cutoff);

    if (recent.length >= max) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: message,
        retryAfterSec,
      });
    }

    recent.push(now);
    buckets.set(key, recent);
    res.set('X-RateLimit-Limit', String(max));
    res.set('X-RateLimit-Remaining', String(Math.max(0, max - recent.length)));
    next();
  };
}
