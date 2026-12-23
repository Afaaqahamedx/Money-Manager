// Pure split logic. Money is integer paise. A split's id is its transaction's id.
export const live = list => list.filter(x => !x.deleted);
export const byAge = (a, b) =>
  a.date.localeCompare(b.date) || String(a.created_at || '').localeCompare(String(b.created_at || '')) || a.id.localeCompare(b.id);

export function buildSplits(txns) {
  const out = [];
  for (const t of live(txns)) {
    let direction, due;
    if (t.type === 'expense' && t.label_id) {
      direction = t.account_id ? 'owed_to_me' : 'i_owe';
      due = t.account_id ? t.amount - t.my_share : t.my_share;
    } else if (t.type === 'lent') { direction = 'owed_to_me'; due = t.amount; }
    else if (t.type === 'borrowed') { direction = 'i_owe'; due = t.amount; }
    if (due > 0) out.push({ id: t.id, label_id: t.label_id, direction, amount_due: due, date: t.date, created_at: t.created_at });
  }
  return out.sort(byAge);
}

const SIDES = { split_received: ['owed_to_me'], split_paid: ['i_owe'], write_off: [], net_off: ['owed_to_me', 'i_owe'] };

// Manual allocations are kept where still valid. All others are recalculated oldest-first.
export function allocate(txns, manual = []) {
  const splits = buildSplits(txns);
  const pays = live(txns).filter(t => t.type in SIDES).sort(byAge);
  const pending = new Map(splits.map(s => [s.id, s.amount_due]));
  const free = new Map();            // "paymentId|direction" -> unused paise
  const allocations = [];
  const sidesOf = (p, s) => p.type === 'write_off' ? [s.direction] : SIDES[p.type];
  const apply = (p, s, want, isManual) => {
    const key = `${p.id}|${s.direction}`;
    const left = free.has(key) ? free.get(key) : p.amount;
    const amount = Math.min(want, left, pending.get(s.id));
    if (amount <= 0) return;
    free.set(key, left - amount);
    pending.set(s.id, pending.get(s.id) - amount);
    allocations.push({ payment_txn_id: p.id, split_id: s.id, amount, manual: isManual });
  };
  for (const m of live(manual).filter(x => x.manual)) {
    const p = pays.find(x => x.id === m.payment_txn_id);
    const s = splits.find(x => x.id === m.split_id);
    if (p && s && p.label_id === s.label_id && sidesOf(p, s).includes(s.direction)) apply(p, s, m.amount, true);
  }
  for (const p of pays)
    for (const s of splits)
      if (s.label_id === p.label_id && SIDES[p.type].includes(s.direction)) apply(p, s, p.amount, false);

  const typeOf = new Map(pays.map(p => [p.id, p.type]));
  const result = splits.map(s => {
    const mine = allocations.filter(a => a.split_id === s.id);
    const writtenOff = mine.filter(a => typeOf.get(a.payment_txn_id) === 'write_off').reduce((n, a) => n + a.amount, 0);
    const left = pending.get(s.id);
    const status = left === 0 ? (writtenOff ? 'written_off' : 'cleared') : left === s.amount_due ? 'pending' : 'partial';
    return { ...s, pending: left, received: s.amount_due - left - writtenOff, written_off: writtenOff, status };
  });

  // Credit: repayment money not yet matched to any split.
  const credit = pays.filter(p => p.type === 'split_received' || p.type === 'split_paid').map(p => {
    const direction = SIDES[p.type][0];
    const key = `${p.id}|${direction}`;
    return { label_id: p.label_id, direction, amount: free.has(key) ? free.get(key) : p.amount };
  }).filter(c => c.amount > 0);

  return { splits: result, allocations, credit };
}

export function labelBalance({ splits, credit }, labelId) {
  const sum = (list, dir, field) => list
    .filter(x => x.direction === dir && (labelId === undefined || x.label_id === labelId))
    .reduce((n, x) => n + x[field], 0);
  const owedToMe = sum(splits, 'owed_to_me', 'pending'), iOwe = sum(splits, 'i_owe', 'pending');
  const theirCredit = sum(credit, 'owed_to_me', 'amount'), myCredit = sum(credit, 'i_owe', 'amount');
  return { owedToMe, iOwe, theirCredit, myCredit, net: owedToMe - iOwe - theirCredit + myCredit,
    netOffPossible: Math.min(owedToMe, iOwe) };
}

// What a lump sum would clear, without saving anything.
export function previewSettlement(txns, manual, { label_id, amount, date, type = 'split_received' }) {
  const temp = { id: '~preview', type, label_id, amount, date, created_at: '~' };
  const r = allocate([...txns, temp], manual);
  return r.allocations.filter(a => a.payment_txn_id === temp.id);
}
