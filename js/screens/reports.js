import { screen, card, el, button, field } from '../dom.js';
import { data, accounts, allocations, CATEGORIES } from '../db.js';
import { formatINR, today, position, toPaise, cycleFor } from '../ledger.js';
import { getBudget, setBudget } from '../budgets.js';
import { rangeFor, previousRange, reportSummary, categoryBreakdown, dailyBreakdown, monthlyBreakdown, monthlyPosition, topExpenses } from '../reporting.js';

function svgNode(tag,attrs={}){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
function barChart(rows,keys,labels){
  if(!rows.length)return el('p',{className:'muted',textContent:'No data in this period.'});
  const svg=svgNode('svg',{viewBox:`0 0 340 180`,role:'img','aria-label':labels.join(' and ')+' chart'}),max=Math.max(1,...rows.flatMap(r=>keys.map(k=>r[k]||0)));
  const group=300/rows.length, colors=['var(--accent)','#F59E0B','#60A5FA'];
  rows.forEach((r,i)=>{keys.forEach((k,j)=>{const h=(r[k]||0)/max*125,w=Math.min(14,group/(keys.length+1));const x=20+i*group+j*(w+3);svg.append(svgNode('rect',{x,y:145-h,width:w,height:h,rx:3,fill:colors[j]}));});const label=svgNode('text',{x:20+i*group+group/2,y:164,'text-anchor':'middle',fill:'var(--muted)','font-size':rows.length>12?7:9});label.textContent=rows[i].date?.slice(8)||rows[i].month?.slice(5)||'';svg.append(label);});
  const legend=el('div',{className:'row'});labels.forEach((label,i)=>{const swatch=el('i',{className:'swatch'});swatch.style.background=colors[i];legend.append(el('span',{className:'muted'},swatch,` ${label}`));});
  return el('div',{className:'chart'},svg,legend);
}
function lineChart(rows,keys,labels){
  if(!rows.length)return el('p',{className:'muted',textContent:'No balance history yet.'});
  const values=rows.flatMap(r=>keys.map(k=>r[k]||0)),min=Math.min(0,...values),max=Math.max(1,...values),span=max-min||1;
  const svg=svgNode('svg',{viewBox:'0 0 340 170',role:'img','aria-label':'Six month balance trend'}),colors=['var(--accent)','#F59E0B','#60A5FA'];
  keys.forEach((key,j)=>{const points=rows.map((r,i)=>`${24+i*292/Math.max(1,rows.length-1)},${140-((r[key]||0)-min)/span*116}`).join(' ');svg.append(svgNode('polyline',{points,fill:'none',stroke:colors[j], 'stroke-width':2.5,'stroke-linecap':'round','stroke-linejoin':'round'}));});
  rows.forEach((r,i)=>{const t=svgNode('text',{x:24+i*292/Math.max(1,rows.length-1),y:160,'text-anchor':'middle',fill:'var(--muted)','font-size':9});t.textContent=r.month.slice(5);svg.append(t);});
  const legend=el('div',{className:'row'});labels.forEach((label,i)=>{const swatch=el('i',{className:'swatch'});swatch.style.background=colors[i];legend.append(el('span',{className:'muted'},swatch,` ${label}`));});
  return el('div',{className:'chart'},svg,legend);
}
function categoryList(rows){if(!rows.length)return el('p',{className:'muted',textContent:'No expenses recorded in this period.'});const total=rows.reduce((n,x)=>n+x.amount,0);const box=el('div',{className:'report-list'});for(const r of rows.slice(0,10)){const pct=total?Math.round(r.amount/total*100):0;const fill=el('span');fill.style.width=`${pct}%`;box.append(el('div',{className:'report-row'},el('div',{className:'split-head'},el('span',{textContent:r.category}),el('strong',{textContent:formatINR(r.amount)})),el('div',{className:'progress'},fill),el('small',{className:'muted',textContent:`${pct}% of spending`})));}return box;}
export default () => {
  let mode='month',anchor=today(),customFrom=anchor,customTo=anchor;
  const content=el('div',{className:'grid'}),rangeText=el('p',{className:'muted'}),fromInput=el('input',{type:'date',value:customFrom}),toInput=el('input',{type:'date',value:customTo});
  const modes=el('div',{className:'segment'});const prev=button('← Previous',()=>move(-1)),next=button('Next →',()=>move(1));
  const render=()=>{
    const range=rangeFor(mode,anchor,fromInput.value,toInput.value),manual=allocations(),summary=reportSummary(data.transactions,manual,range.from,range.to);
    const categories=categoryBreakdown(data.transactions,manual,range.from,range.to),daily=dailyBreakdown(data.transactions,manual,range.from,range.to),monthly=monthlyBreakdown(data.transactions,manual,anchor),balanceTrend=monthlyPosition(accounts(),data.transactions,manual,anchor),top=topExpenses(data.transactions,range.from,range.to),prior=previousRange(mode,range),previous=reportSummary(data.transactions,manual,prior.from,prior.to);
    rangeText.textContent=`${range.from} to ${range.to}`;
    content.replaceChildren();
    content.append(metric('Income',summary.income,'in'),metric('Expenses',summary.expense,'out'),metric('Loan outgo',summary.loanOutgo,''),metric('Saved',summary.saved,summary.saved>=0?'in':'out'),metric('Savings rate',summary.income?`${(summary.saved/summary.income*100).toFixed(1)}%`:'—',''));
    content.append(card('Compared with previous period',`Income ${delta(summary.income,previous.income)} · Expenses ${delta(summary.expense,previous.expense)} · Saved ${delta(summary.saved,previous.saved)}.`));
    content.append(card('Spending by category','Largest expense categories.',categoryList(categories)));
    content.append(budgetCard());
    content.append(card('Daily activity','Income and expenses by day.',barChart(daily.slice(-31),['income','expense'],['Income','Expense'])));
    content.append(card('Last 6 months','Monthly income and expense trend.',barChart(monthly,['income','expense'],['Income','Expense'])));
    content.append(card('Balance trend','Available money, card dues and net position at each month end.',lineChart(balanceTrend,['available','cardDues','netPosition'],['Available','Card dues','Net position'])));
    const biggest=card('Top expenses','Largest individual expense entries in this period.');
    if(!top.length)biggest.append(el('p',{className:'muted',textContent:'No expense entries in this period.'}));
    else for(const t of top)biggest.append(el('div',{className:'entry'},el('span',{textContent:t.note||t.category}),el('small',{className:'muted',textContent:`${t.date} · ${t.category}`}),el('strong',{className:'out',textContent:formatINR(t.amount)})));
    content.append(biggest);
    const pos=position(accounts(),data.transactions,manual);content.append(card('Current position',`Available ${formatINR(pos.available)} · Card dues ${formatINR(pos.cardDues)} · Net position ${formatINR(pos.netPosition)}.`,el('p',{className:'muted',textContent:`Owed to you ${formatINR(pos.owedToMe)} · You owe ${formatINR(pos.iOwe)}.`})));
    prev.disabled=mode==='custom';next.disabled=mode==='custom';
  };
  function budgetCard(){
    const {from:monthFrom,to:monthTo}=cycleFor(today());const spent=reportSummary(data.transactions,allocations(),monthFrom,monthTo).byCategory;
    const box=card('Monthly budgets','Set a target for each expense category. Budgets are saved with your workbook and sync across devices.');
    for(const category of CATEGORIES.expense){
      const current=getBudget(category),amount=spent[category]||0,input=el('input',{type:'number',inputMode:'decimal',min:'0',step:'0.01',placeholder:'No budget',value:current?String((current/100).toFixed(2)):''});
      input.setAttribute('aria-label',`${category} monthly budget in rupees`);
      input.onchange=()=>{try{const value=input.value.trim()?toPaise(input.value):0;setBudget(category,value);const replacement=budgetCard();box.replaceWith(replacement);}catch(e){input.setCustomValidity(e.message);input.reportValidity();}};
      const row=el('div',{className:'budget-row'},el('div',{className:'split-head'},el('strong',{textContent:category}),el('span',{className:'muted',textContent:current?`${formatINR(amount)} / ${formatINR(current)}`:`Spent ${formatINR(amount)}`})),field('Monthly limit (₹)',input));
      if(current){const pct=Math.min(100,Math.round(amount/current*100)),ring=document.createElementNS('http://www.w3.org/2000/svg','svg');ring.setAttribute('viewBox','0 0 44 44');ring.setAttribute('class','budget-ring');ring.setAttribute('role','img');ring.setAttribute('aria-label',`${pct}% of ${category} budget used`);const track=document.createElementNS(ring.namespaceURI,'circle');track.setAttribute('cx','22');track.setAttribute('cy','22');track.setAttribute('r','17');track.setAttribute('fill','none');track.setAttribute('stroke','var(--edge)');track.setAttribute('stroke-width','5');const arc=document.createElementNS(ring.namespaceURI,'circle');arc.setAttribute('cx','22');arc.setAttribute('cy','22');arc.setAttribute('r','17');arc.setAttribute('fill','none');arc.setAttribute('stroke',amount>current?'var(--expense)':'var(--accent)');arc.setAttribute('stroke-width','5');arc.setAttribute('stroke-linecap','round');arc.setAttribute('stroke-dasharray',`${pct*1.068} 106.8`);arc.setAttribute('transform','rotate(-90 22 22)');ring.append(track,arc);const fill=el('span');fill.style.width=`${pct}%`;const progress=el('div',{className:'progress'},fill);if(amount>current)progress.classList.add('over-budget');row.append(el('div',{className:'budget-visual'},ring,el('div',{},progress,el('small',{className:'muted',textContent:amount>current?`Over budget by ${formatINR(amount-current)}`:`${pct}% used · ${formatINR(current-amount)} remaining`}))));}
      box.append(row);
    }
    return box;
  }
  function delta(current,prior){if(!prior)return current?`${formatINR(current)} (new)`:'no change';const change=current-prior;return `${change>0?'+':''}${formatINR(change)}`;}
  function metric(label,value,cls){return card(label,'',el('strong',{className:`money ${cls}`,textContent:typeof value==='number'?formatINR(value):value}));}
  function move(delta){if(mode==='week'){const d=new Date(anchor+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+delta*7);anchor=d.toISOString().slice(0,10);}else{const d=new Date(anchor+'T00:00:00Z');d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+delta);anchor=d.toISOString().slice(0,10);}render();}
  for(const [value,label] of [['week','Week'],['month','Month'],['custom','Custom']]){const b=button(label,()=>{mode=value;modes.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));customFields.hidden=value!=='custom';render();});b.setAttribute('aria-pressed',String(value===mode));modes.append(b);}
  const customFields=el('div',{className:'fields',hidden:true},field('From',fromInput),field('To',toInput));fromInput.onchange=render;toInput.onchange=render;
  const nav=el('div',{className:'row'},prev,next);
  const root=screen('Reports',card('Reporting period','Choose a week, calendar month, or custom date range.',modes,customFields,rangeText,nav));root.push(content);render();return root;
};
