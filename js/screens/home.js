import { screen, card, el, link } from '../dom.js';
import { data, accounts, allocations } from '../db.js';
import { position, totals, cycleFor, today, formatINR } from '../ledger.js';
import { categoryBreakdown, dailyBreakdown, recentTransactions } from '../reporting.js';
import { istDate, dueNow, streakStats } from '../checkin.js';

function eyeIcon(crossed) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path'); path.setAttribute('d','M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z'+(crossed?'M4 4l16 16':'')); svg.append(path); return svg;
}
function secret(value) {
  const figure=el('strong',{className:'money'}),eye=el('button',{type:'button',className:'eye'}); let shown=false;
  const draw=()=>{figure.textContent=shown?value:'₹ ••••••';eye.replaceChildren(eyeIcon(shown));eye.setAttribute('aria-label',shown?'Hide total':'Show total');};
  eye.onclick=()=>{shown=!shown;draw();};draw();return el('div',{className:'secret'},figure,eye);
}
function svgNode(tag,attrs={}) { const n=document.createElementNS('http://www.w3.org/2000/svg',tag); for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,String(v)); return n; }
function bars(rows) {
  const svg=svgNode('svg',{viewBox:'0 0 320 132',role:'img','aria-label':'Daily spending for the last seven days'});
  const max=Math.max(1,...rows.map(x=>x.expense));
  rows.forEach((r,i)=>{const h=r.expense/max*88,x=10+i*44;svg.append(svgNode('rect',{x,y:98-h,width:25,height:h,rx:5,fill:'var(--accent)',opacity:.88}));const t=svgNode('text',{x:x+12,y:116,'text-anchor':'middle',fill:'var(--muted)','font-size':9});t.textContent=r.date.slice(8);svg.append(t);});
  return el('div',{className:'chart'},svg);
}
function donut(rows) {
  const positive=rows.filter(x=>x.amount>0).slice(0,6),total=positive.reduce((n,x)=>n+x.amount,0);
  if(!total)return el('p',{className:'muted',textContent:'No spending in this cycle yet.'});
  const svg=svgNode('svg',{viewBox:'0 0 120 120',role:'img','aria-label':'Spending by category'}), colors=['var(--accent)','#60A5FA','#F59E0B','#F472B6','#A78BFA','#2DD4BF'];
  let offset=0;const c=2*Math.PI*42;
  positive.forEach((r,i)=>{const len=r.amount/total*c;svg.append(svgNode('circle',{cx:60,cy:60,r:42,fill:'none',stroke:colors[i], 'stroke-width':15,'stroke-dasharray':`${len} ${c-len}`,'stroke-dashoffset':-offset,transform:'rotate(-90 60 60)'}));offset+=len;});
  const legend=el('div',{className:'legend'});positive.forEach((r,i)=>{const swatch=el('span',{className:'swatch'});swatch.style.background=colors[i];legend.append(el('div',{className:'legend-line'},swatch,el('span',{textContent:r.category}),el('strong',{textContent:formatINR(r.amount)})));});
  return el('div',{className:'donut-wrap'},svg,legend);
}
const typeLabel=t=>({income:'Income',expense:'Expense',transfer:'Transfer',card_payment:'Card payment',refund:'Refund',split_received:'Split received',split_paid:'Split paid',borrowed:'Borrowed',lent:'Lent',emi:'Loan EMI',adjustment:'Adjustment',write_off:'Write-off',net_off:'Net-off'}[t]||t);
export default () => {
  const list=accounts(),manual=allocations(),now=position(list,data.transactions,manual),{from,to}=cycleFor(today());
  const month=totals(data.transactions,manual,from,to),nameById=new Map(list.map(a=>[a.id,a.name]));
  const main=card('Available money',`This cycle · Income ${formatINR(month.income)} · Spent ${formatINR(month.expense)}`,secret(formatINR(now.available)),link(list.length?'#add':'#accounts',list.length?'Add an entry':'Add your first account'));
  main.classList.add('wide');
  const accountCard=card('Your accounts',list.length?'Current balances, including card dues.':'Add an account to start tracking.');
  for(const a of list){const amount=now.balances[a.id]??a.opening_balance;accountCard.append(el('div',{className:'account-mini'},el('span',{textContent:a.name}),el('strong',{textContent:formatINR(amount),className:a.type==='card'?'out':''})));}
  accountCard.append(link('#accounts','Manage accounts'));
  const last7=dailyBreakdown(data.transactions,manual,addLocalDays(today(),-6),today());
  const spendCard=card('Last 7 days','Daily expense trend.',bars(last7));
  const categoryCard=card('Where your money went','This cycle · expense categories.',donut(categoryBreakdown(data.transactions,manual,from,to)));
  const splitCard=card('Split balances',`Owed to you ${formatINR(now.owedToMe)} · You owe ${formatINR(now.iOwe)}.`,link('#splits','Manage splits'));
  const recent=card('Recent activity','Your latest saved entries.');
  for(const t of recentTransactions(data.transactions,5)){
    const label=t.note||t.category_id||typeLabel(t.type),account=nameById.get(t.account_id)||'';
    const amount=t.type==='expense'&&t.label_id?(t.my_share||0):t.amount;
    recent.append(el('div',{className:'entry'},el('span',{textContent:label}),el('small',{className:'muted',textContent:`${t.date} · ${typeLabel(t.type)}${account?' · '+account:''}`}),el('strong',{className:t.type==='income'?'in':t.type==='expense'?'out':'',textContent:formatINR(amount)})));
  }
  if(!data.transactions.some(t=>!t.deleted))recent.append(el('p',{className:'muted',textContent:'No entries yet. Add your first transaction to see activity here.'}));
  recent.append(link('#history','View all history'));
  const due=card('Card dues',`Across your credit cards · ${list.filter(a=>a.type==='card').length} card(s).`,el('strong',{className:'money',textContent:formatINR(now.cardDues)}),link('#accounts','View accounts'));
  const upcoming=card('Upcoming payments','Credit-card due dates and loan EMIs.');
  const dueItems=[...list.filter(a=>a.type==='card'&&Number(a.due_day)>0).map(a=>({name:`${a.name} · card bill`,day:Number(a.due_day)})),...data.loans.filter(l=>!l.deleted&&Number(l.emi_day)>0).map(l=>({name:`${l.name} · EMI`,day:Number(l.emi_day)}))].map(x=>({...x,date:nextDayDate(x.day,today())})).sort((a,b)=>a.date.localeCompare(b.date));
  if(!dueItems.length)upcoming.append(el('p',{className:'muted',textContent:'Add due dates to your cards or EMI days to loans to see upcoming payments.'}));
  else for(const item of dueItems.slice(0,4))upcoming.append(el('div',{className:'account-mini'},el('span',{textContent:item.name}),el('strong',{textContent:item.date})));
  upcoming.append(link('#accounts','Manage payments'));
  const todayIST=istDate(),checkDone=data.checkins.some(x=>!x.deleted&&x.date===todayIST),checkTime=localStorage.getItem('mf-checkin-time')||'14:00',streak=streakStats(data.checkins,todayIST);
  const check=card(checkDone?'Check-in complete':dueNow(checkTime)?'Check-in due':'Daily check-in',`${checkDone?'Today has been reviewed.':dueNow(checkTime)?'Your daily review is waiting.':'Next review reminder at '+checkTime+' India time.'} Current streak ${streak.current} · Best ${streak.best}.`,link('#checkin','Open check-in'));
  return screen('Home',main,card('This cycle',`Income ${formatINR(month.income)} · Expenses ${formatINR(month.expense)} · Loan outgo ${formatINR(month.loanOutgo)} · Saved ${formatINR(month.saved)}`,link('#reports','Open reports')),accountCard,due,upcoming,spendCard,categoryCard,splitCard,check,recent);
};
function addLocalDays(date,days){const [y,m,d]=date.split('-').map(Number);const x=new Date(Date.UTC(y,m-1,d+days));return x.toISOString().slice(0,10);}

function nextDayDate(day,from){const [y,m,d]=from.split('-').map(Number);let date=new Date(Date.UTC(y,m-1,1));if(day<d)date.setUTCMonth(date.getUTCMonth()+1);const year=date.getUTCFullYear(),month=date.getUTCMonth();const actual=Math.min(Math.max(day,1),new Date(Date.UTC(year,month+1,0)).getUTCDate());return `${year}-${String(month+1).padStart(2,'0')}-${String(actual).padStart(2,'0')}`;}
