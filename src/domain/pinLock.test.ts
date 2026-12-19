import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  getRemainingLockoutSeconds,
  hashPinWithSalt,
  INITIAL_LOCKOUT_STATE,
  isValidPin,
  recordFailedPinAttempt,
} from './pinLock';

describe('local PIN lock domain logic', () => {
  it('validates strictly 4-digit numeric PINs', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('0000')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
  });

  it('produces salted deterministic hashes and constant-time equality', () => {
    const h1 = hashPinWithSalt('2580', 'salt-a');
    const h2 = hashPinWithSalt('2580', 'salt-a');
    const h3 = hashPinWithSalt('2580', 'salt-b');
    const h4 = hashPinWithSalt('2581', 'salt-a');

    expect(constantTimeEqual(h1, h2)).toBe(true);
    expect(constantTimeEqual(h1, h3)).toBe(false);
    expect(constantTimeEqual(h1, h4)).toBe(false);
  });

  it('enforces exponential brute-force lockout after 5 failed attempts', () => {
    const t0 = 1_700_000_000_000;
    let state = INITIAL_LOCKOUT_STATE;

    for (let i = 0; i < 4; i += 1) {
      state = recordFailedPinAttempt(state, t0);
      expect(getRemainingLockoutSeconds(state, t0)).toBe(0);
    }

    // 5th miss -> 30s lockout
    state = recordFailedPinAttempt(state, t0);
    expect(getRemainingLockoutSeconds(state, t0)).toBe(30);
    expect(getRemainingLockoutSeconds(state, t0 + 30_000)).toBe(0);

    // 6th miss -> 60s lockout
    state = recordFailedPinAttempt(state, t0 + 30_000);
    expect(getRemainingLockoutSeconds(state, t0 + 30_000)).toBe(60);
  });
});
