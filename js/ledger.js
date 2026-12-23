// Pure money rules. Money is integer paise; dates are 'YYYY-MM-DD' in Asia/Kolkata.
import { live, allocate, labelBalance } from './splits.js';

export function toPaise(text) {
  const m = /^(-?)(\d*)(?:\.(\d{0,2}))?$/.exec(String(text).replace(/[,₹\s]/g, ''));
  if (!m || !(m[2] || m[3])) throw new Error('Invalid amount: ' + text);
  const value = Number(m[2] || 0) * 100 + Number((m[3] || '').padEnd(2, '0'));
  // Above this, sums can no longer be trusted to the paisa.
  if (value > 999999999999) throw new Error('Amount is too large. The limit is ₹999,99,99,999.99');
  return m[1] ? -value : value;
}
export const formatINR = paise => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
export const today = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export function cycleFor(date, startDay = 1) {
  const [y, m, d] = date.split('-').map(Number);
  const first = m - 1 - (d < startDay ? 1 : 0);
  const iso = x => x.toISOString().slice(0, 10);
  // Start day is limited to 1-28 so every month has it.
  const day = Math.min(Math.max(startDay, 1), 28);
  return { from: iso(new Date(Date.UTC(y, first, day))), to: iso(new Date(Date.UTC(y, first + 1, day - 1))) };
}

export function validate(t) {
  const whole = Number.isSafeInteger(t.amount);
  if (!whole || (t.type === 'adjustment' ? t.amount === 0 : t.amount <= 0)) return 'Enter a valid amount';
  if (t.type === 'expense' && t.label_id && !(Number.isSafeInteger(t.my_share) && t.my_share >= 0 && t.my_share <= t.amount))
    return 'My share must be between 0 and the total';
  if (['transfer', 'card_payment'].includes(t.type) && (!t.to_account_id || t.to_account_id === t.account_id))
    return 'Choose two different accounts';
  if (['lent', 'borrowed', 'split_received', 'split_paid', 'write_off', 'net_off'].includes(t.type) && !t.label_id)
    return 'Choose a split label';
  return null;
}

// Money flowing into (+) or out of (-) each account.
function flows(t) {
  switch (t.type) {
    case 'income': case 'refund': case 'borrowed': case 'split_received': case 'adjustment':
      return [[t.account_id, t.amount]];
    case 'expense': case 'lent': case 'split_paid': case 'emi':
      return t.account_id ? [[t.account_id, -t.amount]] : [];
    case 'transfer': case 'card_payment':
      return [[t.account_id, -t.amount], [t.to_account_id, t.amount]];
    default: return [];   // write_off, net_off move no money
  }
}

// For cards the balance is the dues, so money in lowers it.
export function balances(accounts, txns) {
  const out = Object.fromEntries(accounts.map(a => [a.id, a.opening_balance]));
  const sign = Object.fromEntries(accounts.map(a => [a.id, a.type === 'card' ? -1 : 1]));
  for (const t of live(txns))
    for (const [id, flow] of flows(t)) {
      if (!(id in out)) throw new Error('Unknown account: ' + id);
      out[id] += sign[id] * flow;
    }
  return out;
}

export function totals(txns, manual = [], from = '0000-01-01', to = '9999-12-31') {
  const inRange = t => t.date >= from && t.date <= to;
  const all = live(txns);
  const out = { income: 0, expense: 0, loanOutgo: 0, byCategory: {} };
  const spend = (amount, category = 'other') => {
    out.expense += amount;
    out.byCategory[category] = (out.byCategory[category] || 0) + amount;
  };
  for (const t of all.filter(inRange)) {
    if (t.type === 'income') out.income += t.amount;
    else if (t.type === 'expense') spend(t.label_id ? t.my_share : t.amount, t.category_id);
    else if (t.type === 'refund') spend(-t.amount, t.category_id);
    else if (t.type === 'emi') out.loanOutgo += t.amount;
  }
  const { splits, allocations } = allocate(txns, manual);
  for (const a of allocations) {
    const p = all.find(t => t.id === a.payment_txn_id);
    if (p.type !== 'write_off' || !inRange(p)) continue;
    const s = splits.find(x => x.id === a.split_id);
    spend(s.direction === 'owed_to_me' ? a.amount : -a.amount, 'written_off');
  }
  out.saved = out.income - out.expense - out.loanOutgo;
  return out;
}

export function position(accounts, txns, manual = []) {
  const bal = balances(accounts, txns);
  const sum = isCard => accounts.filter(a => (a.type === 'card') === isCard).reduce((n, a) => n + bal[a.id], 0);
  const split = labelBalance(allocate(txns, manual));
  const available = sum(false), cardDues = sum(true);
  return { balances: bal, available, cardDues, ...split, netPosition: available - cardDues + split.net };
}

// Principal drops only when the interest part of an EMI is entered.
export const loanOutstanding = (loan, txns) => live(txns)
  .filter(t => t.type === 'emi' && t.loan_id === loan.id && Number.isSafeInteger(t.interest))
  .reduce((n, t) => n - (t.amount - t.interest), loan.outstanding);
