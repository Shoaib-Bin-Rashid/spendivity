import {dayInZone,instantInZone} from './calendar';
import { z } from 'zod';
import { evaluatePost } from './calculator';
import { addDaysToIsoDate, isValidCalendarIsoDate, MAX_SAFE_MINOR, toLocalIsoDate } from './money';

const minor = z.number().int().positive().max(MAX_SAFE_MINOR);
const date = z.string().refine(isValidCalendarIsoDate);
const common = {
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(60),
  amount: minor,
};
const debtSchema = z
  .object({
    ...common,
    kind: z.literal('debt'),
    direction: z.enum(['borrowed', 'lent']),
    due: date,
    payments: z.array(z.object({ amount: minor, date })),
  })
  .refine((row) => outstanding(row) >= 0);
export type Debt = z.infer<typeof debtSchema>;

const ruleSchema = z
  .object({
    ...common,
    kind: z.literal('rule'),
    direction: z.enum(['income', 'expense']),
    start: date,
    end: z.union([date, z.literal('')]),
    frequency: z.enum(['monthly', 'weekly']),
    paused: z.boolean(),
    index: z.number().int().min(0).max(1_000_000),
  })
  .refine((row) => !row.end || row.end >= row.start);
export type Rule = z.infer<typeof ruleSchema>;

export const PlanningSchema = z
  .array(
    z.discriminatedUnion('kind', [
      debtSchema,
      ruleSchema,
      z.object({
        ...common,
        kind: z.literal('goal'),
        due: date,
        saved: z.number().int().nonnegative().max(MAX_SAFE_MINOR),
      }),
      z
        .object({ ...common, kind: z.literal('template'), expression: z.string().min(1).max(120) })
        .refine((row) => {
          const result = evaluatePost(row.expression);
          return result.ok && result.minor === row.amount;
        }),
    ]),
  )
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length);
export type Plan = z.infer<typeof PlanningSchema>[number];

export function outstanding(row: {
  amount: number;
  payments: readonly { amount: number }[];
}): number {
  return row.payments.reduce((amount, payment) => amount - payment.amount, row.amount);
}

export function settle(row: Debt, amount: number, paidOn: string): Debt {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > outstanding(row)) {
    throw new Error('Payment must be positive and within the outstanding balance.');
  }
  return debtSchema.parse({ ...row, payments: [...row.payments, { amount, date: paidOn }] });
}

// Always compute from the original anchor so a short February never shifts March.
export function advance(rule: Rule): string | null {
  let next: string;
  if (rule.frequency === 'weekly') {
    next = addDaysToIsoDate(rule.start, 7 * rule.index);
  } else {
    const month = Number(rule.start.slice(5, 7)) - 1 + rule.index;
    const year = Number(rule.start.slice(0, 4));
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    next = new Date(Date.UTC(year, month, Math.min(last, Number(rule.start.slice(-2)))))
      .toISOString()
      .slice(0, 10);
  }
  return !isValidCalendarIsoDate(next) || (rule.end && next > rule.end) ? null : next;
}

// Keep the random UUID prefix plus calendar date to deduplicate retries after a crash.
export function occurrenceId(rule: Rule): string {
  const due = advance(rule);
  if (!due) throw new Error('Schedule ended.');
  return rule.id.slice(0, -8) + due.replace(/-/g, '');
}

export function recurringDraft(rule: Rule, walletId: string, now: Date, zone?:string) {
  const due = advance(rule);
  const today=dayInZone(now.toISOString(),zone);
  if (!due || rule.paused || due > today) throw new Error('No payment due.');
  const occurredAt=due===today?now.toISOString():instantInZone(due+' 12:00',zone);
  if(!occurredAt)throw new Error('Invalid scheduled day.');
  return {
    draftId: occurrenceId(rule),
    walletId,
    type: rule.direction,
    amountMinor: rule.amount,
    note: rule.name,
    occurredAt,
  };
}
