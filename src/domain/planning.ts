import {dayInZone,instantInZone} from './calendar';
import { z } from 'zod';
import { evaluatePost } from './calculator';
import { category } from './categories';
import { GoalReminderSchema } from './reminders';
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
        reminder: GoalReminderSchema.optional(),
      }),
      z
        .object({ ...common, amount: minor.or(z.literal(0)), kind: z.literal('template'),
          expression: z.string().max(120),
          category: category.optional(), direction: z.enum(['expense','income']).optional(),
          amountMode: z.enum(['variable','fixed']).optional(),
        })
        .refine((row) => {
          if (row.amountMode === 'variable') return row.expression === '' && row.amount === 0 && Boolean(row.category);
          if (row.amountMode === 'fixed' && !row.category) return false;
          const result = evaluatePost(row.expression);
          return result.ok && result.minor === row.amount;
        }),
    ]),
  )
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length);
export type Plan = z.infer<typeof PlanningSchema>[number];

export type Template = Extract<Plan,{kind:'template'}>;
export type TemplateDraft = {expression:string;walletId:string;category:string;direction?:'expense'|'income';note?:string};
export function templateDraft(row:Template,walletId:string):TemplateDraft {
  return {expression:row.amountMode==='variable'?'':row.expression,walletId,category:row.category??'',direction:row.direction};
}
export function makeTemplate(input:{id:string;name:string;fixed:boolean;expression:string;category:string;direction:'expense'|'income'}):Template {
  const result = input.fixed ? evaluatePost(input.expression) : null;
  if (input.fixed && !result?.ok) throw Error('Enter a valid positive calculation.');
  if (!input.category.trim()) throw Error('Choose a category.');
  const [row]=PlanningSchema.parse([{
    id:input.id,name:input.name,kind:'template',category:input.category,direction:input.direction,
    amountMode:input.fixed?'fixed':'variable',expression:result?.ok?result.cleanedExpression:'',
    amount:result?.ok?result.minor:0,
  }]);
  if (row?.kind!=='template') throw Error('Invalid template.');
  return row;
}

/** Prepare the existing debt plan and its matching cash movement as one atomic write. */
export function quickDebtDraft(input: {
  id: string; walletId: string; direction: Debt['direction']; name: string; amount: number; due: string;
}, raw: string | null) {
  const name = input.name.trim();
  if (!name) throw new Error('Enter a person name.');
  const row = debtSchema.parse({id:input.id,kind:'debt',name,amount:input.amount,due:input.due,direction:input.direction,payments:[]});
  const rows = PlanningSchema.parse(JSON.parse(raw ?? '[]'));
  if (rows.some(plan => plan.kind !== 'debt')) throw Error('Could not read local loans.');
  const previous = rows.find(plan => plan.id === row.id);
  if (previous && (previous.kind !== 'debt' || previous.name !== row.name ||
      previous.amount !== row.amount || previous.direction !== row.direction)) {
    throw Error('This loan already changed. Check Lend & Borrow.');
  }
  const value = JSON.stringify(PlanningSchema.parse(previous ? rows : [row,...rows]));
  return {
    value,
    principal: {
      draftId:row.id, walletId:input.walletId,
      type: row.direction === 'borrowed' ? 'income' as const : 'expense' as const,
      amountMinor:row.amount, category:row.direction === 'borrowed' ? 'Principal · Borrow' : 'Principal · Lend',
      note:row.name,
    },
  };
}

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
