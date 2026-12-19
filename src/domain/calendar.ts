import {isoTimestampToLocalDate,isValidCalendarIsoDate} from './money';

export function deviceZone():string {
  try{return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka'}
  catch{return 'Asia/Dhaka'}
}
const formats=new Map<string,Intl.DateTimeFormat>();
function formatter(zone:string){
  const cached=formats.get(zone);
  if(cached)return cached;
  const fmt=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  formats.set(zone,fmt);
  return fmt;
}
export function validZone(zone:string){
  try{formatter(zone);return true}catch{return false}
}
export function wallTime(iso:string,zone=deviceZone()){
  const parts=Object.fromEntries(formatter(zone).formatToParts(new Date(iso)).map(p=>[p.type,p.value]));
  return parts.year+'-'+parts.month+'-'+parts.day+' '+parts.hour+':'+parts.minute;
}
export function dayInZone(iso:string,zone?:string){
  return zone?wallTime(iso,zone).slice(0,10):isoTimestampToLocalDate(iso);
}
export function localDay(row:{occurredAt:string;effectiveDate?:string}){
  return row.effectiveDate??isoTimestampToLocalDate(row.occurredAt);
}
export function instantInZone(local:string,zone=deviceZone()){
  if(!isValidCalendarIsoDate(local.slice(0,10))||!/^.{10} ([01]\d|2[0-3]):[0-5]\d$/.test(local))return null;
  const utc=(value:string)=>Date.parse(value.replace(' ','T')+':00Z');
  const target=utc(local);
  let ms=target;
  for(let i=0;i<4;i++){
    const instant=new Date(ms).toISOString();
    const actual=wallTime(instant,zone);
    if(actual===local)return instant;
    ms+=target-utc(actual);
  }
  return null;
}
