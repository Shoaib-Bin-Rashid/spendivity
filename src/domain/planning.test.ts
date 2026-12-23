import { describe, expect, it } from 'vitest';
import {
  advance,
  recurringDraft,
  occurrenceId,
  outstanding,
  PlanningSchema,
  settle,
  makeTemplate, templateDraft,
  type Debt,
  type Rule,
} from './planning';

const common = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'Alex', amount: 100000 };
const debt: Debt = {
  ...common,
  kind: 'debt',
  direction: 'borrowed',
  due: '2027-01-31',
  payments: [],
};
const rule: Rule = {
  ...common,
  kind: 'rule',
  direction: 'income',
  start: '2027-01-31',
  frequency: 'monthly',
  index: 0,
  end: '2027-03-31',
  paused: false,
};

describe('local planning', () => {
  it('clamps months, preserves anchor, stops after inclusive end', () => {
    expect(advance(rule)).toBe('2027-01-31');
    expect(advance({ ...rule, index: 1 })).toBe('2027-02-28');
    expect(advance({ ...rule, index: 2 })).toBe('2027-03-31');
    expect(advance({ ...rule, index: 3 })).toBeNull();
    expect(advance({ ...rule, start: '2028-01-31', end: '', index: 1 })).toBe('2028-02-29');
  });
  it('recreates the same intent after a restart and separates successive payments', () => {
    const weekly: Rule = { ...rule, frequency: 'weekly', index: 1 };
    expect(advance(weekly)).toBe('2027-02-07');
    expect(occurrenceId(weekly)).toBe(occurrenceId({ ...weekly }));
    expect(occurrenceId(weekly)).not.toBe(occurrenceId(rule));
    expect(occurrenceId(weekly)).toMatch(/^.{8}-.{4}-4.{3}-8.{3}-.{12}$/);
  });
  it.each(['borrowed', 'lent'] as const)('blocks excessive settlement for %s', (direction) => {
    const partial = settle({ ...debt, direction }, 40000, '2026-12-20');
    expect(outstanding(partial)).toBe(60000);
    expect(() => settle(partial, 60100, '2026-12-20')).toThrow();
    expect(() => settle(partial, 0, '2026-12-20')).toThrow();
    const closed = settle(partial, 60000, '2026-12-20');
    expect(outstanding(closed)).toBe(0);
    expect(closed.payments).toHaveLength(2);
    expect(debt.payments).toHaveLength(0);
  });
  it('rejects malformed persisted data', () => {
    expect(PlanningSchema.safeParse([{ ...rule, end: '2026-02-31' }]).success).toBe(false);
    expect(
      PlanningSchema.safeParse([{ ...debt, payments: [{ amount: 100001, date: '2026-12-20' }] }])
        .success,
    ).toBe(false);
    expect(PlanningSchema.parse([rule])).toEqual([rule]);
  });
  it('validates the saved calculation against its displayed value', () => {
    const template = { ...common, kind: 'template', expression: '2*500' };
    expect(PlanningSchema.parse([template])).toEqual([template]);
    expect(PlanningSchema.safeParse([{ ...template, expression: '500+' }]).success).toBe(false);
    expect(PlanningSchema.safeParse([{ ...template, expression: '500' }]).success).toBe(false);
    expect(PlanningSchema.safeParse([template, template]).success).toBe(false);
  });
  it('preserves legacy fixed drafts and leaves variable drafts blank with wallet/category/type',()=>{
    const legacy={...common,kind:'template' as const,expression:'2*500'};
    expect(PlanningSchema.parse([legacy])).toEqual([legacy]);
    expect(templateDraft(legacy,'wallet')).toMatchObject({expression:'2*500',walletId:'wallet',category:''});
    const input={id:common.id,name:'Rickshaw',fixed:false,expression:'300',category:'Transport',direction:'expense' as const};
    const variable=makeTemplate(input);
    expect(variable).toMatchObject({amount:0,expression:'',amountMode:'variable'});
    expect(templateDraft(variable,'cash')).toEqual({expression:'',walletId:'cash',category:'Transport',direction:'expense'});
    const fixed=makeTemplate({...input,fixed:true,expression:'20+30',direction:'income',category:'Salary'});
    expect(templateDraft(fixed,'bank')).toEqual({expression:'20+30',walletId:'bank',category:'Salary',direction:'income'});
    expect(fixed.amount).toBe(5000);
    expect(()=>makeTemplate({...input,category:''})).toThrow();
    expect(()=>makeTemplate({...input,category:'Principal · Lend'})).toThrow();
    expect(()=>makeTemplate({...input,fixed:true,expression:''})).toThrow();
    expect(PlanningSchema.safeParse([{...variable,amount:30000,expression:'300'}]).success).toBe(false);
  });
  it('requires due dates, honors pause, and preserves the original date during catch-up', () => {
    const now = new Date(2027, 2, 31, 8);
    expect(() => recurringDraft({ ...rule, paused: true }, 'cash', now)).toThrow();
    expect(() => recurringDraft(rule, 'cash', new Date(2026, 1, 1))).toThrow();
    const jan = recurringDraft(rule, 'cash', now);
    const feb = recurringDraft({ ...rule, index: 1 }, 'cash', now);
    const mar = recurringDraft({ ...rule, index: 2 }, 'cash', now);
    expect(new Date(jan.occurredAt).getDate()).toBe(31);
    expect(new Date(feb.occurredAt).getDate()).toBe(28);
    expect(mar.occurredAt).toBe(now.toISOString());
    expect(mar.type).toBe('income');
    expect(new Set([jan.draftId, feb.draftId, mar.draftId]).size).toBe(3);
    expect(() => recurringDraft({ ...rule, index: 3 }, 'cash', now)).toThrow();
  });
});
