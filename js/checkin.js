const TZ='Asia/Kolkata';
const pad=n=>String(n).padStart(2,'0');
export function istParts(date=new Date()) {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
  return Object.fromEntries(parts.filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
}
export function istDate(date=new Date()) { const p=istParts(date); return `${p.year}-${p.month}-${p.day}`; }
export function addDays(date,delta) { const [y,m,d]=date.split('-').map(Number); return new Date(Date.UTC(y,m-1,d+delta)).toISOString().slice(0,10); }
export function dueNow(time='14:00',date=new Date()) { const p=istParts(date); return `${p.hour}:${p.minute}`>=time; }
export function dateRangeSinceLastCheckin(records,today=istDate()) {
  const completed=(records||[]).filter(x=>!x.deleted&&x.date<today).map(x=>x.date).sort();
  const previous=completed.at(-1);
  return {from:previous||addDays(today,-1),to:today};
}
export function windowTransactions(transactions,records,today=istDate()) {
  const range=dateRangeSinceLastCheckin(records,today);
  const previous=(records||[]).filter(x=>!x.deleted&&x.date<today).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
  const items=(transactions||[]).filter(t=>{if(t.deleted||t.date>today)return false;if(previous?.created_at&&t.created_at)return Date.parse(t.created_at)>Date.parse(previous.created_at);return t.date>=range.from;});
  return {range,items:items.sort((a,b)=>`${a.date}${a.created_at||''}`.localeCompare(`${b.date}${b.created_at||''}`))};
}
export function streakStats(records,today=istDate()) {
  const dates=new Set((records||[]).filter(x=>!x.deleted).map(x=>x.date));
  let best=0,run=0,prev='';
  for(const d of [...dates].sort()) { run=prev&&addDays(prev,1)===d?run+1:1; best=Math.max(best,run); prev=d; }
  let current=0, cursor=dates.has(today)?today:addDays(today,-1);
  while(dates.has(cursor)){current++;cursor=addDays(cursor,-1);}
  return {current,best};
}
export function monthGrid(year,month,records,today=istDate()) {
  const first=new Date(Date.UTC(year,month-1,1));
  const offset=(first.getUTCDay()+6)%7;
  const start=new Date(Date.UTC(year,month-1,1-offset));
  const done=new Set((records||[]).filter(x=>!x.deleted).map(x=>x.date));
  return Array.from({length:42},(_,i)=>{
    const d=new Date(start);d.setUTCDate(start.getUTCDate()+i);
    const date=`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`;
    return {date,day:d.getUTCDate(),inMonth:d.getUTCMonth()===month-1,status:done.has(date)?'done':date<today?'missed':'upcoming'};
  });
}
export function reminderICS(time='14:00') {
  const [hour,minute]=time.split(':').map(Number);
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const start=`${pad(hour)}${pad(minute)}00`, date=istDate().replace(/-/g,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MY FINANCE//Daily Check-in//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:my-finance-checkin-${TZ}@my-finance`,`DTSTAMP:${stamp}`,`DTSTART;TZID=${TZ}:${date}T${start}`,`RRULE:FREQ=DAILY`,`SUMMARY:MY FINANCE daily check-in`,`DESCRIPTION:Review entries since your previous check-in.`,`BEGIN:VALARM`,`TRIGGER:PT0M`,`ACTION:DISPLAY`,`DESCRIPTION:MY FINANCE check-in`,`END:VALARM`,'END:VEVENT','END:VCALENDAR'].join('\r\n');
}
