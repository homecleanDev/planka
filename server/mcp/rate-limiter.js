/**
 * Fixed-window, in-memory rate limiter for MCP requests (per token, per server instance).
 */

const WINDOW_MS = 60 * 1000;
const buckets = new Map();
let lastSweepAt = Date.now();

const hit = (key) => {
  const limit = sails.config.custom.mcpRateLimitPerMinute;
  const now = Date.now();

  if (now - lastSweepAt > WINDOW_MS) {
    buckets.forEach((bucket, bucketKey) => {
      if (now - bucket.startedAt > WINDOW_MS) {
        buckets.delete(bucketKey);
      }
    });

    lastSweepAt = now;
  }

  let bucket = buckets.get(key);

  if (!bucket || now - bucket.startedAt > WINDOW_MS) {
    bucket = { startedAt: now, count: 0 };
    buckets.set(key, bucket);
  }

  bucket.count += 1;

  return {
    limit,
    allowed: bucket.count <= limit,
    remaining: Math.max(limit - bucket.count, 0),
    retryAfterSeconds: Math.ceil((bucket.startedAt + WINDOW_MS - now) / 1000),
  };
};

module.exports = {
  hit,
};
