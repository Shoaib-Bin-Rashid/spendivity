import type { GroupEntrySplit } from './types';

/**
 * Deterministic equal split across memberIds.
 * Extra remainder minor units are distributed +1 to the first N members in sorted order
 * so every device always produces the exact same allocation (e.g., 10000 / 3 = 3334, 3333, 3333).
 */
export function splitEqual(totalMinor: number, memberIds: readonly string[]): GroupEntrySplit[] {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Total amount must be a positive integer in minor units.');
  }
  if (memberIds.length === 0) {
    throw new Error('At least one participant is required for a split.');
  }
  const ordered = [...new Set(memberIds)].sort();
  const base = Math.floor(totalMinor / ordered.length);
  const rem = totalMinor - base * ordered.length;
  return ordered.map((memberId, idx) => ({
    memberId,
    amountMinor: base + (idx < rem ? 1 : 0),
    weight: 1,
  }));
}

/**
 * Exact-amount split with strict conservation validation.
 */
export function splitExact(
  totalMinor: number,
  allocations: readonly { memberId: string; amountMinor: number }[]
): GroupEntrySplit[] {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Total amount must be a positive integer in minor units.');
  }
  let sum = 0;
  const seen = new Set<string>();
  const out: GroupEntrySplit[] = [];
  for (const row of allocations) {
    if (seen.has(row.memberId)) {
      throw new Error(`Duplicate member in split: ${row.memberId}`);
    }
    if (!Number.isInteger(row.amountMinor) || row.amountMinor < 0) {
      throw new Error('Each split amount must be a non-negative integer.');
    }
    seen.add(row.memberId);
    sum += row.amountMinor;
    out.push({ memberId: row.memberId, amountMinor: row.amountMinor });
  }
  if (sum !== totalMinor) {
    throw new Error(`Split total (${sum}) does not match expense total (${totalMinor}).`);
  }
  return out;
}

/**
 * Weighted split (supports shares, meal counts, duration days, or percentages).
 * Uses Largest Remainder Method with deterministic memberId tie-break so sum === totalMinor.
 */
export function splitWeighted(
  totalMinor: number,
  weights: readonly { memberId: string; weight: number }[]
): GroupEntrySplit[] {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Total amount must be a positive integer in minor units.');
  }
  const seen = new Set<string>();
  for (const w of weights) {
    if (seen.has(w.memberId)) {
      throw new Error(`Duplicate member in weighted split: ${w.memberId}`);
    }
    if (!Number.isFinite(w.weight) || w.weight < 0) {
      throw new Error(`Invalid weight for member ${w.memberId}: must be non-negative and finite.`);
    }
    seen.add(w.memberId);
  }
  const valid = weights.filter((w) => w.weight > 0).sort((a, b) => a.memberId.localeCompare(b.memberId));
  if (valid.length === 0) {
    throw new Error('At least one participant with positive weight is required.');
  }
  const weightSum = valid.reduce((acc, w) => acc + w.weight, 0);
  if (!Number.isFinite(weightSum) || weightSum <= 0) {
    throw new Error('Total weight must be positive.');
  }

  const parts = valid.map((w) => {
    const exact = (totalMinor * w.weight) / weightSum;
    const floor = Math.floor(exact);
    return {
      memberId: w.memberId,
      weight: w.weight,
      floor,
      remainder: exact - floor,
    };
  });

  const allocated = parts.reduce((acc, p) => acc + p.floor, 0);
  const leftover = totalMinor - allocated;

  const ranked = parts
    .map((p, idx) => ({ idx, remainder: p.remainder, memberId: p.memberId }))
    .sort((a, b) => b.remainder - a.remainder || a.memberId.localeCompare(b.memberId));

  for (let i = 0; i < leftover; i++) {
    const hit = ranked[i];
    if (hit) parts[hit.idx]!.floor += 1;
  }

  return parts.map((p) => ({
    memberId: p.memberId,
    amountMinor: p.floor,
    weight: p.weight,
  }));
}

export function splitPercentage(
  totalMinor: number,
  percentages: readonly { memberId: string; percent: number }[]
): GroupEntrySplit[] {
  const sum = percentages.reduce((acc, p) => acc + p.percent, 0);
  if (Math.abs(sum - 100) > 0.001) {
    throw new Error(`Percentages must add up to 100% (currently ${sum.toFixed(2)}%).`);
  }
  return splitWeighted(
    totalMinor,
    percentages.map((p) => ({ memberId: p.memberId, weight: p.percent }))
  );
}
