import {describe,expect,it} from 'vitest';
import {PlanningSchema} from './planning';
import {armGoalReminder,progressGoalReminder,makeCustomReminder,fireDueReminders,CustomRemindersSchema} from './reminders';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
describe('local reminders',()=>{
 it('persists threshold state, fires at crossing only once, and supports explicit re-arm',()=>{
   const armed=armGoalReminder(50000,30000,100000);
   expect(progressGoalReminder(armed,30000,40000,100000)).toEqual(armed);
   const fired=progressGoalReminder(armed,40000,50000,100000);
   expect(fired?.state).toBe('fired');
   expect(progressGoalReminder(fired,50000,10000,100000)).toEqual(fired);
   expect(progressGoalReminder(fired,10000,80000,100000)).toEqual(fired);
   expect(armGoalReminder(50000,10000,100000)).toEqual(armed);
   expect(()=>armGoalReminder(50000,50000,100000)).toThrow();
   expect(()=>progressGoalReminder(armed,10000,20000,40000)).toThrow();
   const goal={id,name:'Phone',kind:'goal',amount:100000,saved:50000,due:'2027-01-01'};
   expect(PlanningSchema.parse([goal])).toEqual([goal]);
   expect(PlanningSchema.parse(JSON.parse(JSON.stringify([{...goal,reminder:fired}])))).toEqual([{...goal,reminder:fired}]);
 });
 it('resolves exact local time, rejects past dates and does not fire twice on reopen',()=>{
   const before=Date.parse('2027-01-01T00:00:00Z');
   const row=makeCustomReminder(id,'Buy phone','2027-01-01 10:00','Asia/Dhaka',before);
   expect(row.instant).toBe('2027-01-01T04:00:00.000Z');
   expect(fireDueReminders([row],before)).toEqual([row]);
   const fired=fireDueReminders([row],Date.parse(row.instant));
   expect(fired[0]?.state).toBe('fired');
   const persisted=CustomRemindersSchema.parse(JSON.parse(JSON.stringify(fired)));
   expect(fireDueReminders(persisted,Date.parse(row.instant)+1000)).toEqual(fired);
   const acknowledged={...row,state:'acknowledged' as const};
   expect(fireDueReminders([acknowledged],Date.parse(row.instant)+1000)).toEqual([acknowledged]);
   expect(()=>makeCustomReminder(id,'Past','2027-01-01 10:00','Asia/Dhaka',Date.parse(row.instant))).toThrow();
   expect(()=>makeCustomReminder(id,'DST gap','2027-03-14 02:30','America/New_York',before)).toThrow();
 });
});
