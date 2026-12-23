import { CATEGORIES } from './db.js';
const key = name => `mf-budget-expense-${name}`;
export function getBudget(name) { try { const n=Number(localStorage.getItem(key(name))); return Number.isSafeInteger(n)&&n>0?n:0; } catch { return 0; } }
export function setBudget(name, paise) {
  if (!CATEGORIES.expense.includes(name)) throw new Error('Unknown expense category');
  if (!Number.isSafeInteger(paise)||paise<0||paise>999999999999) throw new Error('Enter a valid monthly budget');
  const stamp=new Date().toISOString();
  try {
    if(paise) localStorage.setItem(key(name),String(paise)); else localStorage.removeItem(key(name));
    localStorage.setItem(`mf-setting-updated-budget-expense-${name}`,stamp);
  } catch { throw new Error('Could not save this budget in browser storage'); }
  window.dispatchEvent(new Event('mf:budget-changed'));
}
export function budgetSettings() {
  const rows=[];
  for(const name of CATEGORIES.expense){const value=getBudget(name);let updated='',stored='';try{updated=localStorage.getItem(`mf-setting-updated-budget-expense-${name}`)||'';stored=localStorage.getItem(key(name))||'';}catch{}if(!updated&&!stored)continue;rows.push({key:`budget:expense:${name}`,value:String(value),updated_at:updated||new Date().toISOString()});}
  return rows;
}
export function applyBudgetSettings(rows=[]) {
  for(const row of rows){if(!String(row.key||'').startsWith('budget:expense:'))continue;const name=String(row.key).slice('budget:expense:'.length);if(!CATEGORIES.expense.includes(name))continue;const value=Number(row.value);if(!Number.isSafeInteger(value)||value<0||value>999999999999)continue;try{if(value)localStorage.setItem(key(name),String(value));else localStorage.removeItem(key(name));if(row.updated_at)localStorage.setItem(`mf-setting-updated-budget-expense-${name}`,row.updated_at);}catch{}}
}
