import {it,expect} from 'vitest';
import {setupDays,closePeriods,endOfMonth,validatePeriods} from './periods';
const period={budgetStartDate:'2028-02-10',budgetEndDate:'2028-02-29'};
it('ends a shortened period before renewal, preserves finished dates and rejects overlaps',()=>{
 expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
 expect(endOfMonth('2027-02-10')).toBe('2027-02-28');
 expect(endOfMonth('2026-12-20')).toBe('2026-12-31');
 expect(closePeriods(period,'2028-02-13')).toEqual([{start:'2028-02-10',end:'2028-02-12'}]);
 expect(closePeriods(period,'2028-03-05')).toEqual([{start:'2028-02-10',end:'2028-02-29'}]);
 expect(closePeriods(period,'2028-02-10')).toEqual([]);
 expect(()=>validatePeriods([{start:'2028-02-10',end:'2028-02-15'}],'2028-02-15')).toThrow();
 expect(()=>validatePeriods([{start:'2028-02-11',end:'2028-02-10'}],'2028-02-16')).toThrow();
});

it('keeps setup dates inclusive and rejects invalid or out of range durations',()=>{
 for(const [value,expected] of [['2028-02-28',1],['2028-02-29',2],['2028-03-01',3],['365',365],['366',0],['2028-02-27',0],['2028-02-30',0],['1e2',0],['2029-02-28',0]] as const)
  expect(setupDays('2028-02-28',value)).toBe(expected);
});
