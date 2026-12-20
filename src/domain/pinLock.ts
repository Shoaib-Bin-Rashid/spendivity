export const PIN_LENGTH = 4;

let pinLockActiveFlag = false;
export function setPinLockActive(active: boolean): void {
  pinLockActiveFlag = active;
}
export function isPinLockActive(): boolean {
  return pinLockActiveFlag;
}
export const MAX_FREE_ATTEMPTS = 5;

const PIN_RE = /^\d{4}$/;

export function isValidPin(pin: string): boolean {
  return PIN_RE.test(pin);
}

/**
 * Constant-time string comparison to avoid timing side-channels.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Pure iterated salted digest (10,000 rounds of 64-bit FNV/xorshift mixing)
 * compatible across Hermes, Web, and Node with zero native polyfills.
 */
export function hashPinWithSalt(pin: string, salt: string): string {
  let h1 = 0x811c9dc5n;
  let h2 = 0x9e3779b9n;
  const input = `${salt}:${pin}:spendly_pin_v1`;

  for (let round = 0; round < 10_000; round += 1) {
    for (let i = 0; i < input.length; i += 1) {
      const code = BigInt(input.charCodeAt(i) ^ (round & 0xff));
      h1 = ((h1 ^ code) * 0x01000193n) & 0xffffffffn;
      h2 = ((h2 + code + (h1 >> 3n)) * 0x85ebca6bn) & 0xffffffffn;
    }
    h1 ^= h2 >> 11n;
    h2 ^= h1 << 7n;
    h1 &= 0xffffffffn;
    h2 &= 0xffffffffn;
  }

  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export interface PinLockoutState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

export const INITIAL_LOCKOUT_STATE: PinLockoutState = {
  failedAttempts: 0,
  lockedUntilMs: null,
};

/**
 * Records a failed PIN attempt and applies exponential cooldown after 5 misses:
 * 5th -> 30s, 6th -> 60s, 7th -> 120s, 8th+ -> 300s cap.
 */
export function recordFailedPinAttempt(
  state: PinLockoutState,
  nowMs: number
): PinLockoutState {
  const nextAttempts = state.failedAttempts + 1;
  if (nextAttempts < MAX_FREE_ATTEMPTS) {
    return { failedAttempts: nextAttempts, lockedUntilMs: null };
  }
  const exponent = nextAttempts - MAX_FREE_ATTEMPTS;
  const cooldownSec = Math.min(300, 30 * 2 ** exponent);
  return {
    failedAttempts: nextAttempts,
    lockedUntilMs: nowMs + cooldownSec * 1000,
  };
}

export function getRemainingLockoutSeconds(
  state: PinLockoutState,
  nowMs: number
): number {
  if (state.lockedUntilMs === null || nowMs >= state.lockedUntilMs) {
    return 0;
  }
  return Math.ceil((state.lockedUntilMs - nowMs) / 1000);
}
