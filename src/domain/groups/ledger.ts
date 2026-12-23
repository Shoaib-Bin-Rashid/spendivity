import {
  FUND_PAYER_ID,
  type Group,
  type GroupEntry,
  type GroupMember,
} from './types';

export interface MemberLedger {
  memberId: string;
  displayName: string;
  depositsMinor: number;       // D_i
  personalPaidMinor: number;   // P_i
  shareMinor: number;          // S_i
  settlementNetMinor: number;  // T_i (sent - received)
  reimbursedMinor: number;     // R_i (returned from fund)
  sponsorAppliedMinor: number; // A_i
  /** D_i + P_i + T_i - R_i - S_i + A_i. Positive = Gets back, Negative = Owes. */
  claimMinor: number;
}

export interface SettlementTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountMinor: number;
}

export interface GroupLedgerSummary {
  totalExpensesMinor: number;     // F + sum(P) === sum(S)
  totalDepositsMinor: number;     // sum(D)
  externalIncomeMinor: number;    // E
  fundSpentMinor: number;         // F
  fundReimbursedMinor: number;    // sum(R)
  fundCashMinor: number;          // sum(D) + E - F - sum(R)
  sponsorAllocatedMinor: number;  // sum(A)
  unallocatedSponsorMinor: number;// E - sum(A)
  averagePerParticipantMinor: number;
  participantCount: number;
  budgetRemainingMinor: number | null;
  openIssueCount: number;
  pendingRequestCount: number;
  members: MemberLedger[];
  suggestedTransfers: SettlementTransfer[];
  /** Conservation proof: sum(claims) + unallocatedSponsor === fundCash */
  conservationDeltaMinor: number;
  isBalanced: boolean;
}

export function computeGroupLedger(group: Group): GroupLedgerSummary {
  const memberMap = new Map<string, GroupMember>(group.members.map((m) => [m.id, m]));
  const ledgerMap = new Map<string, MemberLedger>();

  for (const m of group.members) {
    ledgerMap.set(m.id, {
      memberId: m.id,
      displayName: m.displayName,
      depositsMinor: 0,
      personalPaidMinor: 0,
      shareMinor: 0,
      settlementNetMinor: 0,
      reimbursedMinor: 0,
      sponsorAppliedMinor: 0,
      claimMinor: 0,
    });
  }

  const ensure = (id: string): MemberLedger => {
    let row = ledgerMap.get(id);
    if (!row) {
      row = {
        memberId: id,
        displayName: memberMap.get(id)?.displayName ?? 'Member',
        depositsMinor: 0,
        personalPaidMinor: 0,
        shareMinor: 0,
        settlementNetMinor: 0,
        reimbursedMinor: 0,
        sponsorAppliedMinor: 0,
        claimMinor: 0,
      };
      ledgerMap.set(id, row);
    }
    return row;
  };

  let totalDepositsMinor = 0;
  let externalIncomeMinor = 0;
  let fundSpentMinor = 0;
  let fundReimbursedMinor = 0;
  let sponsorAllocatedMinor = 0;
  let totalExpensesMinor = 0;

  const entryMap = new Map<string, GroupEntry>(group.entries.map((e) => [e.id, e]));
  const reversedTargetIds = new Set<string>();

  const applyEffect = (effective: GroupEntry, mult: 1 | -1) => {
    if (effective.type === 'deposit') {
      if (effective.fromMemberId) {
        ensure(effective.fromMemberId).depositsMinor += mult * effective.amountMinor;
        totalDepositsMinor += mult * effective.amountMinor;
      }
      return;
    }

    if (effective.type === 'reimbursement') {
      if (effective.toMemberId) {
        ensure(effective.toMemberId).reimbursedMinor += mult * effective.amountMinor;
        fundReimbursedMinor += mult * effective.amountMinor;
      }
      return;
    }

    if (effective.type === 'settlement') {
      if (effective.fromMemberId && effective.toMemberId) {
        ensure(effective.fromMemberId).settlementNetMinor += mult * effective.amountMinor;
        ensure(effective.toMemberId).settlementNetMinor -= mult * effective.amountMinor;
      }
      return;
    }

    if (effective.type === 'external_income') {
      externalIncomeMinor += mult * effective.amountMinor;
      for (const alloc of effective.sponsorAllocations) {
        ensure(alloc.memberId).sponsorAppliedMinor += mult * alloc.amountMinor;
        sponsorAllocatedMinor += mult * alloc.amountMinor;
      }
      return;
    }

    if (
      effective.type === 'personal_expense' ||
      effective.type === 'fund_expense' ||
      effective.type === 'mixed_expense' ||
      effective.type === 'refund'
    ) {
      const expenseSign = effective.type === 'refund' ? -mult : mult;
      totalExpensesMinor += expenseSign * effective.amountMinor;

      for (const payer of effective.payers) {
        if (payer.payerId === FUND_PAYER_ID) {
          fundSpentMinor += expenseSign * payer.amountMinor;
        } else {
          ensure(payer.payerId).personalPaidMinor += expenseSign * payer.amountMinor;
        }
      }

      for (const split of effective.splits) {
        ensure(split.memberId).shareMinor += expenseSign * split.amountMinor;
      }
    }
  };

  // Deduplicate reversals and resolve original entry type safely (zero double-reversal or wrong coercion!)
  const resolveEffective = (entry: GroupEntry, seen = new Set<string>()): GroupEntry | null => {
    if (seen.has(entry.id)) return null;
    seen.add(entry.id);
    if (entry.type === 'correction') {
      const orig = entry.reversesEntryId ? entryMap.get(entry.reversesEntryId) : undefined;
      const base = orig ? resolveEffective(orig, seen) : null;
      const preservedType = base?.type ?? (entry.payers.some((p) => p.payerId === FUND_PAYER_ID) ? 'mixed_expense' : 'personal_expense');
      return { ...entry, type: preservedType };
    }
    return entry;
  };

  for (const entry of group.entries) {
    if (entry.type === 'reversal') {
      const targetId = entry.reversesEntryId;
      if (!targetId || reversedTargetIds.has(targetId) || targetId === entry.id) continue;
      const original = entryMap.get(targetId);
      if (!original) continue;
      reversedTargetIds.add(targetId);
      if (original.type === 'reversal') {
        // Reversing a reversal re-applies the original entry once
        const restored = original.reversesEntryId ? entryMap.get(original.reversesEntryId) : undefined;
        const resolved = restored ? resolveEffective(restored) : null;
        if (resolved) applyEffect(resolved, 1);
      } else {
        const resolved = resolveEffective(original);
        if (resolved) applyEffect(resolved, -1);
      }
      continue;
    }

    if (entry.type === 'correction') {
      const targetId = entry.reversesEntryId;
      if (targetId && !reversedTargetIds.has(targetId)) {
        const original = entryMap.get(targetId);
        if (original) {
          const resolvedOrig = resolveEffective(original);
          if (resolvedOrig) {
            reversedTargetIds.add(targetId);
            applyEffect(resolvedOrig, -1);
          }
        }
      }
      const resolvedNew = resolveEffective(entry);
      if (resolvedNew) applyEffect(resolvedNew, 1);
      continue;
    }

    applyEffect(entry, 1);
  }

  let claimsSum = 0;
  const members: MemberLedger[] = [];
  for (const row of ledgerMap.values()) {
    row.claimMinor =
      row.depositsMinor +
      row.personalPaidMinor +
      row.settlementNetMinor -
      row.reimbursedMinor -
      row.shareMinor +
      row.sponsorAppliedMinor;
    claimsSum += row.claimMinor;
    members.push(row);
  }

  const fundCashMinor = totalDepositsMinor + externalIncomeMinor - fundSpentMinor - fundReimbursedMinor;
  const unallocatedSponsorMinor = externalIncomeMinor - sponsorAllocatedMinor;
  const conservationDeltaMinor = claimsSum + unallocatedSponsorMinor - fundCashMinor;

  const participatingMembers = group.members.filter((m) => m.active && m.includeInExpenses);
  const participantCount = participatingMembers.length;
  const averagePerParticipantMinor =
    participantCount > 0 ? Math.round(totalExpensesMinor / participantCount) : 0;

  const budgetRemainingMinor =
    group.budgetMinor !== null ? group.budgetMinor - totalExpensesMinor : null;

  const openIssueCount = group.issues.filter((i) => i.status !== 'resolved').length;
  const pendingRequestCount = group.requests.filter((r) => r.status === 'pending').length;

  const suggestedTransfers = suggestSettlements(members);

  return {
    totalExpensesMinor,
    totalDepositsMinor,
    externalIncomeMinor,
    fundSpentMinor,
    fundReimbursedMinor,
    fundCashMinor,
    sponsorAllocatedMinor,
    unallocatedSponsorMinor,
    averagePerParticipantMinor,
    participantCount,
    budgetRemainingMinor,
    openIssueCount,
    pendingRequestCount,
    members,
    suggestedTransfers,
    conservationDeltaMinor,
    isBalanced: conservationDeltaMinor === 0,
  };
}

/**
 * Minimum-transfer greedy settlement optimizer.
 * Matches largest debtor with largest creditor deterministically until claims reach zero.
 */
export function suggestSettlements(members: readonly MemberLedger[]): SettlementTransfer[] {
  const debtors = members
    .filter((m) => m.claimMinor < 0)
    .map((m) => ({ id: m.memberId, name: m.displayName, amount: -m.claimMinor }))
    .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

  const creditors = members
    .filter((m) => m.claimMinor > 0)
    .map((m) => ({ id: m.memberId, name: m.displayName, amount: m.claimMinor }))
    .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

  const transfers: SettlementTransfer[] = [];
  let di = 0;
  let ci = 0;

  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di]!;
    const c = creditors[ci]!;
    const pay = Math.min(d.amount, c.amount);
    if (pay > 0) {
      transfers.push({
        fromMemberId: d.id,
        fromName: d.name,
        toMemberId: c.id,
        toName: c.name,
        amountMinor: pay,
      });
      d.amount -= pay;
      c.amount -= pay;
    }
    if (d.amount === 0) di += 1;
    if (c.amount === 0) ci += 1;
  }

  return transfers;
}

export function canCloseGroupCleanly(group: Group): { ok: boolean; reasons: string[] } {
  const ledger = computeGroupLedger(group);
  const reasons: string[] = [];
  if (!ledger.isBalanced) {
    reasons.push(`Ledger imbalance detected (${ledger.conservationDeltaMinor} minor).`);
  }
  if (ledger.openIssueCount > 0) {
    reasons.push(`${ledger.openIssueCount} unresolved issue(s) remain open.`);
  }
  if (ledger.pendingRequestCount > 0) {
    reasons.push(`${ledger.pendingRequestCount} pending request(s) need review.`);
  }
  if (ledger.fundCashMinor !== 0) {
    reasons.push(`Shared fund still holds ${ledger.fundCashMinor} minor units.`);
  }
  const unsettled = ledger.members.filter((m) => m.claimMinor !== 0).length;
  if (unsettled > 0) {
    reasons.push(`${unsettled} member(s) still have non-zero balances.`);
  }
  return { ok: reasons.length === 0, reasons };
}
