import { describe, expect, it } from 'vitest';
import { evaluatePost } from './calculator';
import { computeGroupLedger } from './groups/ledger';
import {
  GROUP_TEMPLATES,
  normalizeJoinCode,
  type Group,
  type GroupEntry,
  type GroupMember,
} from './groups/types';

const NOW = '2026-12-23T06:00:00.000Z';

function makeMembers(names: string[], groupId = 'g-prac'): GroupMember[] {
  return names.map((displayName, idx) => ({
    id: `m-${idx}`,
    groupId,
    userId: idx === 0 ? 'owner-1' : null,
    displayName,
    role: idx === 0 ? 'manager' : 'guest',
    includeInExpenses: true,
    active: true,
    joinedAt: NOW,
    leftAt: null,
  }));
}

function makeGroup(members: GroupMember[], entries: GroupEntry[]): Group {
  return {
    id: 'g-prac',
    name: 'Practice Group',
    icon: 'airplane-outline',
    template: 'trip',
    mode: 'local',
    status: 'active',
    joinCodeEnabled: false,
    joinCodeExpiresAt: null,
    recentPayerIds: [],
    currencyCode: 'BDT',
    currencyLocked: entries.length > 0,
    budgetMinor: null,
    startDate: '2026-12-20',
    endDate: '2026-12-25',
    pinned: false,
    muted: false,
    managerMemberId: members[0]!.id,
    managerEpoch: 1,
    createdAt: NOW,
    updatedAt: NOW,
    members,
    entries,
    requests: [],
    issues: [],
  };
}

function makeEntry(overrides: Partial<GroupEntry> & Pick<GroupEntry, 'id' | 'type' | 'title' | 'amountMinor'>): GroupEntry {
  return {
    groupId: 'g-prac',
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
    occurredAt: NOW,
    effectiveDate: '2026-12-23',
    createdBy: 'm-0',
    createdAt: NOW,
    revision: 1,
    disputed: false,
    reversed: false,
    ...overrides,
  };
}

describe('CALCULATOR exact acceptance matrix (Rev 7)', () => {
  const cases: Array<[string, number | null]> = [
    ['500', 50000],
    ['30+50', 8000],
    ['12\u00D7120', 144000],
    ['350+300+300+40', 99000],
    ['2000', 200000],
    ['0.1+0.2', 30],
    ['1\u00F73\u00D73', 100],
    ['100\u00F73', 3333],
    ['2+3\u00D74', 1400],
    ['8\u00F74\u00D72', 400],
    ['10\u22123\u22122', 500],
    ['.5\u00D73', 150],
    ['1.005', 101],
    ['\u09E6.\u09EB+\u09E6.\u09EB', 100],
    ['\u09E7\u09E8\u00D7\u09E7\u09E8\u09E6', 144000],
    ['0.005', 1],
    ['0.004', null],
    ['0', null],
    ['1\u22122', null],
    ['5\u00F70', null],
    ['30+', null],
    ['', null],
    ['90000000000001', null],
  ];

  it.each(cases)('evaluates %s -> %s', (input, expected) => {
    const res = evaluatePost(input);
    if (expected === null) {
      expect(res.ok).toBe(false);
    } else {
      expect(res.ok).toBe(true);
      if (res.ok) expect(res.minor).toBe(expected);
    }
  });
});

describe('PRACTICE-* Group Ledger & Template Matrix', () => {
  it('PRACTICE-12: Tk 1,200 among four, debtor pays 200 -> payer claim 900 -> 700, total stays 1,200', () => {
    const members = makeMembers(['Rakib', 'Shoaib', 'Rifa', 'Rafi']);
    const bill = makeEntry({
      id: 'e-1',
      type: 'personal_expense',
      title: 'Hotel',
      amountMinor: 120000,
      payers: [{ payerId: 'm-0', amountMinor: 120000 }],
      splits: members.map((m) => ({ memberId: m.id, amountMinor: 30000 })),
    });
    const l1 = computeGroupLedger(makeGroup(members, [bill]));
    expect(l1.totalExpensesMinor).toBe(120000);
    expect(l1.members.find((m) => m.memberId === 'm-0')?.claimMinor).toBe(90000);
    expect(l1.members.find((m) => m.memberId === 'm-1')?.claimMinor).toBe(-30000);

    const payment = makeEntry({
      id: 'e-2',
      type: 'settlement',
      title: 'Settle',
      amountMinor: 20000,
      fromMemberId: 'm-1',
      toMemberId: 'm-0',
    });
    const l2 = computeGroupLedger(makeGroup(members, [bill, payment]));
    expect(l2.totalExpensesMinor).toBe(120000);
    expect(l2.members.find((m) => m.memberId === 'm-0')?.claimMinor).toBe(70000);
    expect(l2.members.find((m) => m.memberId === 'm-1')?.claimMinor).toBe(-10000);
  });

  it('PRACTICE-17: handles 100-member group ledger accurately without drift', () => {
    const names = Array.from({ length: 100 }, (_, i) => `Member ${i + 1}`);
    const members = makeMembers(names);
    const bill = makeEntry({
      id: 'e-100',
      type: 'personal_expense',
      title: 'Event Hall',
      amountMinor: 100000,
      payers: [{ payerId: 'm-0', amountMinor: 100000 }],
      splits: members.map((m) => ({ memberId: m.id, amountMinor: 1000 })),
    });
    const ledger = computeGroupLedger(makeGroup(members, [bill]));
    expect(ledger.totalExpensesMinor).toBe(100000);
    expect(ledger.members.find((m) => m.memberId === 'm-0')?.claimMinor).toBe(99000);
    const sumClaims = ledger.members.reduce((acc, m) => acc + m.claimMinor, 0);
    expect(sumClaims).toBe(0);
  });

  it('PRACTICE-18: all 8 distinct group templates exist', () => {
    expect(GROUP_TEMPLATES.length).toBeGreaterThanOrEqual(8);
  });

  it('QA21-05: normalizeJoinCode strictly enforces 6 unambiguous chars', () => {
    expect(normalizeJoinCode('ab23cd')).toBe('AB23CD');
    expect(normalizeJoinCode('AB23')).toBeNull();
    expect(normalizeJoinCode('AB23CD7')).toBeNull();
    expect(normalizeJoinCode('AB01IO')).toBeNull();
    expect(normalizeJoinCode('AB-23C')).toBeNull();
  });
});
