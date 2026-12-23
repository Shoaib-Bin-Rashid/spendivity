import { describe, expect, it } from 'vitest';
import { canCloseGroupCleanly, computeGroupLedger } from './ledger';
import { splitEqual, splitExact, splitPercentage, splitWeighted } from './splits';
import { FUND_PAYER_ID, GroupSchema, generateGroupJoinCode, parseGroupsWithRecovery, type Group, type GroupEntry, type GroupMember } from './types';

function makeMembers(names: string[], groupId = 'g1'): GroupMember[] {
  return names.map((name, idx) => ({
    id: `m_${name.toLowerCase()}`,
    groupId,
    userId: idx === 1 ? 'u_shoaib' : null,
    displayName: name,
    role: idx === 1 ? 'manager' : 'guest',
    includeInExpenses: true,
    active: true,
    joinedAt: '2026-12-01T00:00:00.000Z',
    leftAt: null,
  }));
}

function makeGroup(members: GroupMember[], entries: GroupEntry[], overrides: Partial<Group> = {}): Group {
  return {
    id: 'g1',
    name: 'Saint Martin Tour',
    icon: 'airplane-outline',
    template: 'trip',
    mode: 'local',
    status: 'active',
    joinCodeEnabled: true,
    joinCodeExpiresAt: null,
    recentPayerIds: [],
    currencyCode: 'BDT',
    currencyLocked: entries.length > 0,
    budgetMinor: null,
    startDate: '2026-12-20',
    endDate: '2026-12-22',
    pinned: false,
    muted: false,
    managerMemberId: members[0]!.id,
    managerEpoch: 1,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    members,
    entries,
    requests: [],
    issues: [],
    ...overrides,
  };
}

function makeEntry(overrides: Partial<GroupEntry> & Pick<GroupEntry, 'id' | 'type' | 'title' | 'amountMinor'>): GroupEntry {
  return {
    groupId: 'g1',
    operationId: `op_${overrides.id}`,
    category: 'General',
    note: '',
    currencyCode: 'BDT',
    splitMethod: 'equal',
    payers: [],
    splits: [],
    fromMemberId: null,
    toMemberId: null,
    reversesEntryId: null,
    sponsorAllocations: [],
    occurredAt: '2026-12-20T06:00:00.000Z',
    effectiveDate: '2026-12-20',
    createdBy: 'm_shoaib',
    createdAt: '2026-12-20T06:00:00.000Z',
    revision: 1,
    disputed: false,
    reversed: false,
    ...overrides,
  };
}

describe('Spendly Groups V2 Financial Engine', () => {
  it('TRIP-01: Saint Martin 5-person direct payment example balances exactly to zero', () => {
    const members = makeMembers(['Rakib', 'Shoaib', 'Rifa', 'Rafi', 'Ziad']);
    const ids = members.map((m) => m.id);

    const group = makeGroup(members, [
      makeEntry({
        id: 'e1',
        type: 'personal_expense',
        title: 'Hotel booking',
        amountMinor: 200000,
        payers: [{ payerId: 'm_ziad', amountMinor: 200000 }],
        splits: splitEqual(200000, ids),
      }),
      makeEntry({
        id: 'e2',
        type: 'personal_expense',
        title: 'Transport',
        amountMinor: 100000,
        payers: [{ payerId: 'm_shoaib', amountMinor: 100000 }],
        splits: splitEqual(100000, ids),
      }),
      makeEntry({
        id: 'e3',
        type: 'personal_expense',
        title: 'Lunch',
        amountMinor: 50000,
        payers: [{ payerId: 'm_rakib', amountMinor: 50000 }],
        splits: splitEqual(50000, ids),
      }),
      makeEntry({
        id: 'e4',
        type: 'personal_expense',
        title: 'Snacks',
        amountMinor: 20000,
        payers: [{ payerId: 'm_rifa', amountMinor: 20000 }],
        splits: splitEqual(20000, ids),
      }),
    ]);

    const summary = computeGroupLedger(group);
    expect(summary.totalExpensesMinor).toBe(370000);
    expect(summary.fundCashMinor).toBe(0);
    expect(summary.averagePerParticipantMinor).toBe(74000);
    expect(summary.isBalanced).toBe(true);

    const claim = (name: string) =>
      summary.members.find((m) => m.displayName === name)!.claimMinor;
    expect(claim('Rakib')).toBe(-24000);  // owes Tk 240
    expect(claim('Shoaib')).toBe(26000);  // gets Tk 260
    expect(claim('Rifa')).toBe(-54000);   // owes Tk 540
    expect(claim('Rafi')).toBe(-74000);   // owes Tk 740
    expect(claim('Ziad')).toBe(126000);   // gets Tk 1,260

    // Optimal settlement transfers sum to total debt (Tk 1,520)
    expect(summary.suggestedTransfers.reduce((s, t) => s + t.amountMinor, 0)).toBe(152000);
    expect(summary.suggestedTransfers.length).toBeLessThanOrEqual(4);
  });

  it('FUND-01: Shared fund deposits are NEVER counted as expenses', () => {
    const members = makeMembers(['Rakib', 'Shoaib', 'Rifa', 'Rafi', 'Ziad']);
    const ids = members.map((m) => m.id);

    const group = makeGroup(members, [
      ...ids.map((id, i) =>
        makeEntry({
          id: `dep_${i}`,
          type: 'deposit',
          title: 'Tour Fund Deposit',
          amountMinor: 100000,
          fromMemberId: id,
        })
      ),
      makeEntry({
        id: 'f1',
        type: 'fund_expense',
        title: 'Hotel + Food + Bus',
        amountMinor: 350000,
        payers: [{ payerId: FUND_PAYER_ID, amountMinor: 350000 }],
        splits: splitEqual(350000, ids),
      }),
    ]);

    const summary = computeGroupLedger(group);
    expect(summary.totalDepositsMinor).toBe(500000);
    expect(summary.totalExpensesMinor).toBe(350000);
    expect(summary.fundCashMinor).toBe(150000);
    expect(summary.averagePerParticipantMinor).toBe(70000);
    expect(summary.isBalanced).toBe(true);
    for (const m of summary.members) {
      expect(m.claimMinor).toBe(30000); // each gets back Tk 300 from fund
    }
  });

  it('MIX-01: Combines shared fund + member personal payment seamlessly', () => {
    const members = makeMembers(['Rakib', 'Shoaib', 'Rifa', 'Rafi', 'Ziad']);
    const ids = members.map((m) => m.id);

    const group = makeGroup(members, [
      ...ids.map((id, i) =>
        makeEntry({
          id: `dep_${i}`,
          type: 'deposit',
          title: 'Fund Deposit',
          amountMinor: 100000,
          fromMemberId: id,
        })
      ),
      makeEntry({
        id: 'f1',
        type: 'fund_expense',
        title: 'Fund Expenses',
        amountMinor: 350000,
        payers: [{ payerId: FUND_PAYER_ID, amountMinor: 350000 }],
        splits: splitEqual(350000, ids),
      }),
      makeEntry({
        id: 'p1',
        type: 'personal_expense',
        title: 'Extra Dinner',
        amountMinor: 50000,
        payers: [{ payerId: 'm_shoaib', amountMinor: 50000 }],
        splits: splitEqual(50000, ids),
      }),
    ]);

    const summary = computeGroupLedger(group);
    expect(summary.totalExpensesMinor).toBe(400000);
    expect(summary.averagePerParticipantMinor).toBe(80000);
    expect(summary.fundCashMinor).toBe(150000);
    expect(summary.isBalanced).toBe(true);
    expect(summary.members.find((m) => m.displayName === 'Shoaib')!.claimMinor).toBe(70000);
    expect(summary.members.find((m) => m.displayName === 'Rakib')!.claimMinor).toBe(20000);
  });

  it('guarantees deterministic minor-unit rounding (Tk 100 / 3 = 33.34 + 33.33 + 33.33)', () => {
    const eq = splitEqual(10000, ['c', 'a', 'b']);
    expect(eq.map((s) => [s.memberId, s.amountMinor])).toEqual([
      ['a', 3334],
      ['b', 3333],
      ['c', 3333],
    ]);
    expect(eq.reduce((sum, s) => sum + s.amountMinor, 0)).toBe(10000);

    const exact = splitExact(10000, [
      { memberId: 'a', amountMinor: 6000 },
      { memberId: 'b', amountMinor: 4000 },
    ]);
    expect(exact).toHaveLength(2);
    expect(() => splitExact(10000, [{ memberId: 'a', amountMinor: 5000 }])).toThrow();

    const pct = splitPercentage(10000, [
      { memberId: 'a', percent: 50 },
      { memberId: 'b', percent: 30 },
      { memberId: 'c', percent: 20 },
    ]);
    expect(pct.reduce((s, x) => s + x.amountMinor, 0)).toBe(10000);
    expect(() => splitPercentage(10000, [{ memberId: 'a', percent: 90 }])).toThrow();

    const meals = splitWeighted(30000, [
      { memberId: 'a', weight: 2 },
      { memberId: 'b', weight: 1 },
    ]);
    expect(meals.map((m) => m.amountMinor)).toEqual([20000, 10000]);
  });

  it('supports reversals, partial settlements, sponsorship, and clean-close guards', () => {
    const members = makeMembers(['Rakib', 'Shoaib']);
    const group = makeGroup(members, [
      makeEntry({
        id: 'e1',
        type: 'personal_expense',
        title: 'Dinner',
        amountMinor: 10000,
        payers: [{ payerId: 'm_shoaib', amountMinor: 10000 }],
        splits: splitEqual(10000, ['m_rakib', 'm_shoaib']),
      }),
      makeEntry({
        id: 's1',
        type: 'settlement',
        title: 'Partial Payment',
        amountMinor: 3000,
        fromMemberId: 'm_rakib',
        toMemberId: 'm_shoaib',
      }),
    ]);

    const partial = computeGroupLedger(group);
    expect(partial.members.find((m) => m.displayName === 'Rakib')!.claimMinor).toBe(-2000);
    expect(canCloseGroupCleanly(group).ok).toBe(false);

    // Finish remaining Tk 20 settlement -> cleanly closeable!
    const settledGroup = makeGroup(members, [
      ...group.entries,
      makeEntry({
        id: 's2',
        type: 'settlement',
        title: 'Final Payment',
        amountMinor: 2000,
        fromMemberId: 'm_rakib',
        toMemberId: 'm_shoaib',
      }),
    ]);
    expect(canCloseGroupCleanly(settledGroup).ok).toBe(true);

    // Reversing e1 removes it from totals completely while keeping audit history
    const reversed = makeGroup(members, [
      group.entries[0]!,
      makeEntry({
        id: 'rev1',
        type: 'reversal',
        title: 'Reverse Dinner',
        amountMinor: 10000,
        reversesEntryId: 'e1',
      }),
    ]);
    expect(computeGroupLedger(reversed).totalExpensesMinor).toBe(0);
    expect(computeGroupLedger(reversed).isBalanced).toBe(true);

    // Open issue blocks clean close even when balances are 0
    const disputed = makeGroup(members, [], {
      issues: [
        {
          id: 'i1',
          groupId: 'g1',
          entryId: null,
          caseNumber: 1,
          type: 'incorrect_amount',
          title: 'Check bill',
          description: '',
          expectedAmountMinor: null,
          createdByMemberId: 'm_rakib',
          createdByUserId: null,
          status: 'open',
          resolvedAt: null,
          comments: [],
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-20T00:00:00.000Z',
        },
      ],
    });
    expect(canCloseGroupCleanly(disputed).ok).toBe(false);
  });

  it('scales accurately to 100 members with zero rounding drift', () => {
    const names = Array.from({ length: 100 }, (_, i) => `P${i + 1}`);
    const members = makeMembers(names);
    const ids = members.map((m) => m.id);
    const group = makeGroup(members, [
      makeEntry({
        id: 'big1',
        type: 'personal_expense',
        title: 'Event Hall',
        amountMinor: 1000007,
        payers: [{ payerId: ids[0]!, amountMinor: 1000007 }],
        splits: splitEqual(1000007, ids),
      }),
    ]);
    const summary = computeGroupLedger(group);
    expect(summary.totalExpensesMinor).toBe(1000007);
    expect(summary.isBalanced).toBe(true);
    expect(summary.conservationDeltaMinor).toBe(0);
  });

  it('validates GroupSchema roundtrip with Ionicons names and generates clean 6-char join codes', () => {
    const code = generateGroupJoinCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    const members = makeMembers(['Shoaib', 'Rakib']);
    const sample = makeGroup(members, [], { icon: 'airplane-outline', joinCode: code, quickCategories: ['Food', 'Hotel', 'Boat', 'Shop'] });
    const parsed = GroupSchema.safeParse(sample);
    expect(parsed.success).toBe(true);
  });

  it('recovers valid groups and quarantines corrupted records without silently returning empty', () => {
    const valid = makeGroup(makeMembers(['Shoaib', 'Rakib']), []);
    const mixed = JSON.stringify([valid, { id: 'bad', name: '' }, null]);
    const recovered = parseGroupsWithRecovery(mixed);
    expect(recovered.groups).toHaveLength(1);
    expect(recovered.groups[0]?.id).toBe('g1');
    expect(recovered.corrupted).toHaveLength(2);
  });

  it('EGM regressions: deduplicates double reversals, reverses reversals, preserves deposit correction type, and rejects bad splits', () => {
    const members = makeMembers(['Shoaib', 'Rakib']);
    const dinner = makeEntry({
      id: 'd1',
      type: 'personal_expense',
      title: 'Dinner',
      amountMinor: 10000,
      payers: [{ payerId: 'm_shoaib', amountMinor: 10000 }],
      splits: splitEqual(10000, ['m_shoaib', 'm_rakib']),
    });
    const revA = makeEntry({ id: 'r1', type: 'reversal', title: 'Rev 1', amountMinor: 10000, reversesEntryId: 'd1' });
    const revB = makeEntry({ id: 'r2', type: 'reversal', title: 'Rev 2 dup', amountMinor: 10000, reversesEntryId: 'd1' });

    // Double reversal must yield 0, NEVER -10000!
    expect(computeGroupLedger(makeGroup(members, [dinner, revA, revB])).totalExpensesMinor).toBe(0);

    // Reversing a reversal restores Dinner once
    const revOfRev = makeEntry({ id: 'r3', type: 'reversal', title: 'Restore', amountMinor: 10000, reversesEntryId: 'r1' });
    expect(computeGroupLedger(makeGroup(members, [dinner, revA, revOfRev])).totalExpensesMinor).toBe(10000);

    // Correcting a deposit preserves deposit type (does NOT turn it into an expense!)
    const dep = makeEntry({ id: 'dep1', type: 'deposit', title: 'Init Deposit', amountMinor: 50000, fromMemberId: 'm_shoaib' });
    const corr = makeEntry({ id: 'corr1', type: 'correction', title: 'Fix Deposit', amountMinor: 80000, fromMemberId: 'm_shoaib', reversesEntryId: 'dep1' });
    const corrSummary = computeGroupLedger(makeGroup(members, [dep, corr]));
    expect(corrSummary.totalExpensesMinor).toBe(0);
    expect(corrSummary.totalDepositsMinor).toBe(80000);
    expect(corrSummary.fundCashMinor).toBe(80000);
    expect(corrSummary.isBalanced).toBe(true);

    // Negative / duplicate weights and negative percentages throw
    expect(() => splitWeighted(1000, [{ memberId: 'a', weight: 1 }, { memberId: 'a', weight: 1 }])).toThrow();
    expect(() => splitWeighted(1000, [{ memberId: 'a', weight: -1 }])).toThrow();
    expect(() => splitPercentage(1000, [{ memberId: 'a', percent: 120 }, { memberId: 'b', percent: -20 }])).toThrow();
  });
});
