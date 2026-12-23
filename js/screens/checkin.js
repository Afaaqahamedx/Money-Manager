import { screen, card, el, button } from '../dom.js';
import { data, save } from '../db.js';
import { istDate, istParts, dueNow, windowTransactions, streakStats, monthGrid, reminderICS } from '../checkin.js';

const fmt=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format((Number(n)||0)/100);
function downloadReminder(time){
  const blob=new Blob([reminderICS(time)],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a',{href:url,download:'my-finance-daily-checkin.ics'});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function makeCheckinCard(today,windowData,stats,completed,time){
  const list=el('div',{className:'checkin-entries'});
  if(!windowData.items.length) list.append(el('p',{className:'muted',textContent:'No transactions in this review window.'}));
  else for(const t of windowData.items){
    const cat=String(t.category_id||t.type||'Entry');
    const amount=fmt(t.my_share??t.amount);
    list.append(el('div',{className:'entry'},el('span',{textContent:`${t.date} · ${cat}`}),el('strong',{textContent:amount}),el('span',{className:'muted',textContent:t.note||t.type||''})));
  }
  const status=el('p',{role:'status',className:'muted',textContent:completed?'Today’s check-in is complete.':'Review the entries below, add anything missed, or confirm there is nothing to add.'});
  const add=button('Add missed entry',()=>{location.hash='#add';},{className:'btn'});
  const nothing=button('Nothing to add',async()=>{
    await save('checkins',{id:`checkin:${today}`,date:today,time:istParts().hour+':'+istParts().minute,result:'nothing'});location.hash='#checkin';
  },{className:'btn'});
  const done=button('Done',async()=>{
    await save('checkins',{id:`checkin:${today}`,date:today,time:istParts().hour+':'+istParts().minute,result:'reviewed'});location.hash='#checkin';
  },{className:'btn primary'});
  nothing.disabled=done.disabled=!!completed;
  return card(`Daily check-in · ${time}`,`Review window: ${windowData.range.from} to ${windowData.range.to}. ${windowData.items.length} entr${windowData.items.length===1?'y':'ies'} · ${fmt(windowData.items.filter(t=>t.type==='expense').reduce((s,t)=>s+(t.my_share??t.amount??0),0))} spent.`,list,el('div',{className:'row'},add,nothing,done),status,el('p',{className:'muted',textContent:dueNow(time)?'Your daily reminder time has passed. Check in before the day ends.':'Your daily check-in reminder is scheduled for later today.'}),el('p',{className:'muted',textContent:`Current streak: ${stats.current} days · Best streak: ${stats.best} days`}));
}
function calendarCard(today,stats){
  const [yy,mm]=today.split('-').map(Number);let year=yy,month=mm;
  const wrap=el('section',{className:'glass card'}),title=el('h2'),grid=el('div',{className:'checkin-calendar'}),detail=el('div',{className:'muted',role:'status'},el('p',{textContent:'Tap a date to inspect its check-in and entries.'}));
  const draw=()=>{
    title.textContent=new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date(Date.UTC(year,month-1,15)));
    grid.replaceChildren();
    for(const d of ['M','T','W','T','F','S','S'])grid.append(el('span',{className:'calendar-weekday',textContent:d}));
    for(const day of monthGrid(year,month,data.checkins,today)){
      const b=button(String(day.day),()=>{
        const entries=data.transactions.filter(t=>!t.deleted&&t.date===day.date);
        const check=data.checkins.find(x=>x.date===day.date&&!x.deleted);
        detail.replaceChildren(el('p',{textContent:`${day.date}: ${check?'Checked in ('+check.result+')':day.status==='missed'?'Missed':'No check-in yet'}. ${entries.length} transaction(s).`}));
        for(const t of entries) detail.append(el('div',{className:'account-mini'},el('span',{textContent:`${t.note||t.category_id||t.type} · ${t.type}`}),el('strong',{textContent:fmt(t.my_share??t.amount)})));
      },{className:`calendar-day ${day.status}${day.inMonth?'':' outside'}`});
      b.setAttribute('aria-label',`${day.date}, ${day.status}`);grid.append(b);
    }
  };
  const prev=button('‹',()=>{month--;if(month<1){month=12;year--;}draw();},{className:'btn'}),next=button('›',()=>{month++;if(month>12){month=1;year++;}draw();},{className:'btn'});
  wrap.append(el('div',{className:'calendar-head'},prev,title,next),grid,el('p',{className:'muted',textContent:`Current streak ${stats.current} · Best ${stats.best}. Missed days remain missed; a later check-in does not rewrite them.`}),detail);
  draw();return wrap;
}
export default () => {
  const today=istDate(),time=(()=>{try{return localStorage.getItem('mf-checkin-time')||'14:00';}catch{return '14:00';}})();
  const records=data.checkins.filter(x=>!x.deleted),completed=records.find(x=>x.date===today),stats=streakStats(records,today),windowData=windowTransactions(data.transactions,records,today);
  const reminder=button(`Add daily ${time} reminder (.ics)`,()=>downloadReminder(time));
  const due=dueNow(time);
  const summary=card('Reminder',`Daily reminder: ${time} India time. ${due?'Check-in is due.':'The check-in card will be marked due after this time when you open the app.'}`,reminder,el('p',{className:'muted',textContent:'A browser cannot reliably notify while it is closed. Add this calendar file to your phone or computer calendar for a recurring notification.'}));
  return screen('Check-in',makeCheckinCard(today,windowData,stats,completed,time),calendarCard(today,stats),summary);
};
