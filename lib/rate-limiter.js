/**
 * In-memory sliding window rate limiter.
 * Tracks request timestamps per identifier (user ID or IP)
 * and enforces a maximum number of requests within a time window.
 */

const rateLimitMap = new Map();

/**
 * Check if a request is within the rate limit.
 * @param {string} identifier - Unique key (user ID, IP, etc.)
 * @param {number} limit - Maximum requests allowed in the window (default: 20)
 * @param {number} windowMs - Time window in milliseconds (default: 60s)
 * @returns {{ success: boolean, remaining: number, resetIn: number }}
 */
export function rateLimit(identifier, limit = 20, windowMs = 60000) {
  const now = Date.now();
  const windowStart = now - windowMs;

  if (!rateLimitMap.has(identifier)) {
    rateLimitMap.set(identifier, []);
  }

  const timestamps = rateLimitMap.get(identifier);

  // Remove timestamps outside the current window
  const validTimestamps = timestamps.filter((ts) => ts > windowStart);
  rateLimitMap.set(identifier, validTimestamps);

  if (validTimestamps.length >= limit) {
    const oldestInWindow = validTimestamps[0];
    const resetIn = Math.ceil((oldestInWindow + windowMs - now) / 1000);
    return { success: false, remaining: 0, resetIn };
  }

  validTimestamps.push(now);
  return {
    success: true,
    remaining: limit - validTimestamps.length,
    resetIn: 0,
  };
}

/**
 * Reset rate limit entries for a specific identifier.
 * Useful for testing.
 * @param {string} identifier
 */
export function resetRateLimit(identifier) {
  rateLimitMap.delete(identifier);
}

/**
 * Clear all rate limit data.
 * Useful for testing.
 */
export function clearAllRateLimits() {
  rateLimitMap.clear();
}

// Periodically clean up stale entries to prevent memory leaks in long-running processes.
// Only run cleanup in non-test environments.
if (typeof process !== 'undefined' && process.env.NODE_ENV !== 'test') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of rateLimitMap.entries()) {
      const valid = timestamps.filter((ts) => ts > now - 300000);
      if (valid.length === 0) {
        rateLimitMap.delete(key);
      } else {
        rateLimitMap.set(key, valid);
      }
    }
  }, 60000).unref?.();
}
