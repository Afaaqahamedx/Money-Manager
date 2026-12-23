import { screen, card, el, button, field, select, link, refresh, toast } from '../dom.js';
import { data, accounts, save, CATEGORIES } from '../db.js';
import { totals, formatINR } from '../ledger.js';
import { open } from './add.js';

const TYPES = { expense: 'Expense', income: 'Income', transfer: 'Transfer', card_payment: 'Card payment', refund: 'Refund', adjustment: 'Adjustment' };
const filters = { text: '', type: '', account: '', category: '', label: '', from: '', to: '' };

export default () => {
  const live = data.transactions.filter(t => !t.deleted);
  if (!live.length) return screen('History', card('No entries yet', 'Your entries will be listed here by date.', link('#add', 'Add an entry')));
  const names = Object.fromEntries(accounts().map(a => [a.id, a.name]));
  const results = el('div', { className: 'wide' });

  const row = t => {
    const sign = ['income','refund','borrowed','split_received'].includes(t.type) || (t.type === 'adjustment' && t.amount > 0) ? '+' : ['expense','lent','split_paid','emi','adjustment'].includes(t.type) ? '−' : '';
    const change = async entry => { await save('transactions', entry); refresh(); };
    return el('div', { className: 'entry' },
      el('span', { textContent: t.category_id ?? TYPES[t.type] }),
      el('span', { className: 'muted', textContent: [names[t.account_id], names[t.to_account_id]].filter(Boolean).join(' to ') }),
      el('span', { className: 'muted', textContent: [t.note ?? '', t.label_id && t.my_share != null ? `My share ${formatINR(t.my_share)}` : ''].filter(Boolean).join(' · ') }),
      el('strong', { className: sign === '+' ? 'in' : sign ? 'out' : '', textContent: sign + formatINR(Math.abs(t.amount)) }),
      el('div', { className: 'row' },
        t.type === 'adjustment' ? '' : button('Edit', () => open(t)),
        t.type === 'adjustment' ? '' : button('Duplicate', () => open({ ...t, id: undefined, created_at: undefined })),
        button('Delete', async () => { await change({ ...t, deleted: true }); toast('Deleted', () => save('transactions', t)); })));
  };

  const draw = () => {
    const q = filters.text.toLowerCase();
    const found = live.filter(t =>
      (!q || [t.note, t.category_id, names[t.account_id], names[t.to_account_id]].join(' ').toLowerCase().includes(q)) &&
      (!filters.type || t.type === filters.type) &&
      (!filters.account || [t.account_id, t.to_account_id].includes(filters.account)) &&
      (!filters.category || t.category_id === filters.category) &&
      (!filters.label || t.label_id === filters.label) &&
      (!filters.from || t.date >= filters.from) && (!filters.to || t.date <= filters.to))
      .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
    const days = [...new Set(found.map(t => t.date))];
    results.replaceChildren(...(days.length ? days.map(day => {
      const list = found.filter(t => t.date === day), sum = totals(list);
      return el('section', { className: 'glass card day' },
        el('h2', { textContent: new Date(day + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) }),
        el('p', { textContent: `Spent ${formatINR(sum.expense)}, received ${formatINR(sum.income)}` }), ...list.map(row));
    }) : [card('No matches', 'Change the search or filters.')]));
  };

  const bind = (key, control) => { control.value = filters[key]; control.oninput = () => { filters[key] = control.value; draw(); }; return control; };
  const all = label => [['', label]];
  const bar = el('div', { className: 'glass card wide' },
    field('Search', bind('text', el('input', { type: 'search' }))),
    el('details', {}, el('summary', { textContent: 'Filters' }),
      field('Type', bind('type', select([...all('All types'), ...Object.entries(TYPES)]))),
      field('Account', bind('account', select([...all('All accounts'), ...Object.entries(names)]))),
      field('Category', bind('category', select([...all('All categories'), ...[...CATEGORIES.expense, ...CATEGORIES.income].map(c => [c, c])]))),
      field('Split label', bind('label', select([...all('All labels'), ...data.labels.filter(l=>!l.deleted).map(l=>[l.id,l.name])]))),
      field('From', bind('from', el('input', { type: 'date' }))), field('To', bind('to', el('input', { type: 'date' })))));
  draw();
  return screen('History', bar, results);
};
