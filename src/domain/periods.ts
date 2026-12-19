import {z} from 'zod';
import {daysBetweenIsoDates,addDaysToIsoDate,isValidCalendarIsoDate} from './money';
const day=z.string().refine(isValidCalendarIsoDate);
export const Periods=z.array(z.object({start:day,end:day}));
export type Period=z.infer<typeof Periods>[number];
export function endOfMonth(start:string){
 if(!isValidCalendarIsoDate(start))throw Error('Choose a real date.');
 const date=new Date(start+'T00:00:00Z');
 return new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).toISOString().slice(0,10);
}
export function validatePeriods(prior:Period[],start:string){
 let last='';
 for(const period of Periods.parse(prior)){
   if(period.start<=last||period.end<period.start||period.end>=start)throw Error('Budget dates overlap an earlier period.');
   last=period.end;
 }
}
export function closePeriods(wallet:{budgetStartDate:string;budgetEndDate:string;periods?:Period[]},start:string){
 const prior=[...(wallet.periods??[])];
 if(start>wallet.budgetStartDate)prior.push({start:wallet.budgetStartDate,end:start>wallet.budgetEndDate?wallet.budgetEndDate:addDaysToIsoDate(start,-1)});
 validatePeriods(prior,start);
 return prior;
}

export function setupDays(today:string,input:string){
 const value=input.trim();
 const days=isValidCalendarIsoDate(value)?daysBetweenIsoDates(today,value)+1:/^[0-9]+$/.test(value)?Number(value):0;
 return days>=1&&days<=365?days:0;
}
