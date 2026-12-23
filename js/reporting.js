// Pure report aggregations. All amounts remain integer paise; dates are local ISO days.
import { totals, position } from './ledger.js';
import { live } from './splits.js';

const parse = iso => { const [y,m,d] = iso.split('-').map(Number); return new Date(Date.UTC(y,m-1,d)); };
const iso = date => date.toISOString().slice(0,10);
const addDays = (date, days) => { const d=parse(date); d.setUTCDate(d.getUTCDate()+days); return iso(d); };
const monthStart = date => date.slice(0,7)+'-01';
const shiftMonth = (date, delta) => { const d=parse(monthStart(date)); d.setUTCMonth(d.getUTCMonth()+delta); return iso(d); };

export function rangeFor(mode, anchor, customFrom, customTo) {
  if (mode === 'custom') {
    const from = customFrom || anchor, to = customTo || anchor;
    return from <= to ? {from,to} : {from:to,to:from};
  }
  if (mode === 'week') {
    const day = (parse(anchor).getUTCDay()+6)%7;
    const from = addDays(anchor,-day);
    return {from,to:addDays(from,6)};
  }
  return {from:monthStart(anchor),to:addDays(shiftMonth(anchor,1),-1)};
}

export function reportSummary(txns, manual, from, to) {
  return totals(txns, manual, from, to);
}

export function categoryBreakdown(txns, manual, from, to) {
  const sums = reportSummary(txns,manual,from,to).byCategory;
  return Object.entries(sums).filter(([,v])=>v>0).map(([category,amount])=>({category,amount}))
    .sort((a,b)=>b.amount-a.amount);
}

export function dailyBreakdown(txns, manual, from, to) {
  const out=[];
  for(let d=from;d<=to;d=addDays(d,1)) {
    const t=reportSummary(txns,manual,d,d);
    out.push({date:d,income:t.income,expense:t.expense,loanOutgo:t.loanOutgo});
  }
  return out;
}

export function monthlyBreakdown(txns, manual, anchor) {
  const first=shiftMonth(anchor,-5), out=[];
  for(let i=0;i<6;i++) {
    const from=shiftMonth(first,i), to=addDays(shiftMonth(from,1),-1);
    const t=reportSummary(txns,manual,from,to);
    out.push({month:from.slice(0,7),income:t.income,expense:t.expense,saved:t.saved});
  }
  return out;
}

export function topExpenses(txns, from, to, limit=5) {
  return live(txns).filter(t=>t.date>=from&&t.date<=to&&t.type==='expense')
    .map(t=>({id:t.id,date:t.date,amount:t.label_id?(t.my_share||0):t.amount,note:t.note||'',category:t.category_id||'Other'}))
    .filter(t=>t.amount>0).sort((a,b)=>b.amount-a.amount).slice(0,limit);
}

export function recentTransactions(txns, limit=5) {
  return live(txns).slice().sort((a,b)=>b.date.localeCompare(a.date)||String(b.created_at||'').localeCompare(String(a.created_at||''))).slice(0,limit);
}

export function previousRange(mode, range) {
  if (mode === 'week') return {from:addDays(range.from,-7),to:addDays(range.to,-7)};
  if (mode === 'month') return {from:shiftMonth(range.from,-1),to:addDays(range.from,-1)};
  const days=Math.round((parse(range.to)-parse(range.from))/86400000)+1;
  return {from:addDays(range.from,-days),to:addDays(range.from,-1)};
}

export function monthlyPosition(accounts, txns, manual, anchor) {
  const first=shiftMonth(anchor,-5), out=[];
  for(let i=0;i<6;i++){
    const from=shiftMonth(first,i), to=addDays(shiftMonth(from,1),-1);
    const snapshot=txns.filter(t=>!t.date||t.date<=to);
    const p=position(accounts,snapshot,manual);
    out.push({month:from.slice(0,7),available:p.available,cardDues:p.cardDues,netPosition:p.netPosition});
  }
  return out;
}
