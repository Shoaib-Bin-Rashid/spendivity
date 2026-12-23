import {z} from 'zod';
import {deviceZone,instantInZone,validZone} from './calendar';
import {MAX_SAFE_MINOR} from './money';
import {shouldFireGoalThreshold} from './rev7';
import type {Wallet} from './types';

export const GoalReminderSchema=z.object({
  threshold:z.number().int().positive().max(MAX_SAFE_MINOR),
  state:z.enum(['armed','fired','acknowledged']),
});
export type GoalReminder=z.infer<typeof GoalReminderSchema>;
export function armGoalReminder(threshold:number,saved:number,target:number):GoalReminder {
  if(threshold<=saved||threshold>target)throw Error('Choose a reminder amount above saved and at most the goal target.');
  return GoalReminderSchema.parse({threshold,state:'armed'});
}
export function progressGoalReminder(reminder:GoalReminder|undefined,before:number,after:number,target:number){
  if(!reminder)return undefined;
  if(reminder.state==='armed'&&reminder.threshold>target)throw Error('Edit or cancel the reminder before lowering the goal target.');
  return shouldFireGoalThreshold({beforeMinor:before,afterMinor:after,thresholdMinor:reminder.threshold,alreadyFired:reminder.state!=='armed'})
    ? {...reminder,state:'fired' as const}:reminder;
}
export const CustomReminderSchema=z.object({
 id:z.string().uuid(),title:z.string().trim().min(1).max(80),
 wall:z.string(),zone:z.string().refine(validZone),instant:z.string(),
 state:z.enum(['armed','fired','acknowledged']),
}).refine(r=>validZone(r.zone)&&instantInZone(r.wall,r.zone)===r.instant);
export type CustomReminder=z.infer<typeof CustomReminderSchema>;
export const CustomRemindersSchema=z.array(CustomReminderSchema).refine(rows=>new Set(rows.map(r=>r.id)).size===rows.length);
export function reminderKey(w:Wallet){return ['reminders_v1',w.userId??'guest',w.id,w.currencyCode].join('_');}
export function makeCustomReminder(id:string,title:string,wall:string,zone=deviceZone(),now=Date.now()):CustomReminder {
 const instant=instantInZone(wall,zone);
 if(!instant||Date.parse(instant)<=now) throw Error('Enter a future date and time (YYYY-MM-DD HH:mm).');
 return CustomReminderSchema.parse({id,title,wall,zone,instant,state:'armed'});
}
export function fireDueReminders(rows:readonly CustomReminder[],now=Date.now()){
 return rows.map(r=>r.state==='armed'&&Date.parse(r.instant)<=now?{...r,state:'fired' as const}:r);
}
