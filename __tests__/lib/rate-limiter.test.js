import { describe, it, expect, beforeEach } from 'vitest';
import {
  rateLimit,
  resetRateLimit,
  clearAllRateLimits,
} from '@/lib/rate-limiter';

describe('rateLimit', () => {
  beforeEach(() => {
    clearAllRateLimits();
  });

  it('allows requests within the limit', () => {
    const result = rateLimit('user-1', 5, 60000);
    expect(result.success).toBe(true);
    expect(result.remaining).toBe(4);
  });

  it('tracks remaining requests correctly', () => {
    rateLimit('user-2', 3, 60000);
    rateLimit('user-2', 3, 60000);
    const result = rateLimit('user-2', 3, 60000);
    expect(result.success).toBe(true);
    expect(result.remaining).toBe(0);
  });

  it('blocks requests that exceed the limit', () => {
    // Exhaust the limit
    for (let i = 0; i < 5; i++) {
      rateLimit('user-3', 5, 60000);
    }

    const blocked = rateLimit('user-3', 5, 60000);
    expect(blocked.success).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.resetIn).toBeGreaterThan(0);
  });

  it('isolates limits between different identifiers', () => {
    // Exhaust limit for user-a
    for (let i = 0; i < 3; i++) {
      rateLimit('user-a', 3, 60000);
    }
    const blockedA = rateLimit('user-a', 3, 60000);
    expect(blockedA.success).toBe(false);

    // user-b should still be allowed
    const allowedB = rateLimit('user-b', 3, 60000);
    expect(allowedB.success).toBe(true);
  });

  it('allows requests after the window expires', () => {
    // Use a very short window
    for (let i = 0; i < 2; i++) {
      rateLimit('user-4', 2, 1); // 1ms window
    }

    // Wait a tick for the window to pass
    return new Promise((resolve) => {
      setTimeout(() => {
        const result = rateLimit('user-4', 2, 1);
        expect(result.success).toBe(true);
        resolve();
      }, 10);
    });
  });

  it('resetRateLimit clears entries for a specific user', () => {
    for (let i = 0; i < 5; i++) {
      rateLimit('user-5', 5, 60000);
    }
    const blocked = rateLimit('user-5', 5, 60000);
    expect(blocked.success).toBe(false);

    resetRateLimit('user-5');

    const afterReset = rateLimit('user-5', 5, 60000);
    expect(afterReset.success).toBe(true);
    expect(afterReset.remaining).toBe(4);
  });

  it('clearAllRateLimits resets everything', () => {
    for (let i = 0; i < 5; i++) {
      rateLimit('user-x', 5, 60000);
      rateLimit('user-y', 5, 60000);
    }

    clearAllRateLimits();

    expect(rateLimit('user-x', 5, 60000).success).toBe(true);
    expect(rateLimit('user-y', 5, 60000).success).toBe(true);
  });
});
