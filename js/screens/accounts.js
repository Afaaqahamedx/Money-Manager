import { screen, card, el, button, field, select, refresh, toast, link } from '../dom.js';
import { data, accounts, save } from '../db.js';
import { moneyInput } from '../money-input.js';
import { balances, toPaise, formatINR, today, loanOutstanding } from '../ledger.js';

const TYPES = [['bank', 'Bank'], ['cash', 'Cash'], ['wallet', 'Wallet'], ['card', 'Credit card']];
const money = (value = 0) => value / 100;
const amountField = (label, value = 0, optional = false) => {
  const input = moneyInput(el('input', { inputMode: 'decimal', value: value ? String(money(value)) : '0', placeholder: '0.00' }));
  return [field(label + (optional ? ' (optional)' : ''), input), input];
};

function accountForm(account) {
  const name = el('input', { required: true, maxLength: 40, value: account?.name ?? '' });
  const type = select(TYPES, account?.type ?? 'bank'); type.disabled = Boolean(account);
  const opening = amountField(account?.type === 'card' ? 'Opening dues' : 'Opening balance', account?.opening_balance ?? 0)[1];
  const limit = amountField('Credit limit (optional)', account?.limit ?? 0)[1];
  const statement = el('input', { type: 'number', min: 1, max: 31, value: account?.statement_day ?? '', placeholder: '1–31' });
  const due = el('input', { type: 'number', min: 1, max: 31, value: account?.due_day ?? '', placeholder: '1–31' });
  const details = el('div', {}, field('Credit limit (optional)', limit), field('Statement day (optional)', statement), field('Payment due day (optional)', due));
  const toggle = () => { details.hidden = type.value !== 'card'; };
  toggle(); type.addEventListener('change', toggle);
  const f = el('form', {}, field('Name', name), field('Type', type), field(account?.type === 'card' ? 'Opening dues' : 'Opening balance', opening), details,
    el('button', { className: 'btn primary', textContent: account ? 'Save changes' : 'Add account' }));
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      if (!name.value.trim()) throw new Error('Enter a name');
      const day = v => v.value ? Number(v.value) : undefined;
      for (const [label, v] of [['Statement day', day(statement)], ['Due day', day(due)]]) if (v !== undefined && (!Number.isInteger(v) || v < 1 || v > 31)) throw new Error(label + ' must be 1–31');
      const record = { ...account, name: name.value.trim(), type: type.value, opening_balance: toPaise(opening.value || '0'), order: account?.order ?? Date.now(), archived: account?.archived ?? false };
      if (type.value === 'card') Object.assign(record, { limit: toPaise(limit.value || '0'), statement_day: day(statement), due_day: day(due) });
      await save('accounts', record); refresh();
    } catch (error) { toast(error.message); }
  };
  return f;
}

function payBill(cardAccount) {
  const sources = accounts().filter(a => !a.archived && a.type !== 'card');
  if (!sources.length) return toast('Add a bank, cash or wallet account first');
  const amount = el('input', { inputMode: 'decimal', placeholder: 'Amount paid (₹)' }); moneyInput(amount);
  const source = select(sources.map(a => [a.id, a.name]), sources[0].id);
  const panel = el('section', { className: 'glass card' }, el('h2', { textContent: 'Pay ' + cardAccount.name }),
    field('Payment amount', amount), field('Paid from', source));
  panel.append(button('Record bill payment', async () => {
    try {
      const value = toPaise(amount.value);
      if (value <= 0) throw new Error('Enter a positive payment amount');
      const current = balances(accounts(), data.transactions)[cardAccount.id];
      if (value > current) throw new Error('Payment cannot exceed the current card dues');
      await save('transactions', { type: 'card_payment', amount: value, account_id: source.value, to_account_id: cardAccount.id, date: today(), note: 'Card bill payment' });
      toast('Card payment recorded'); refresh();
    } catch (e) { toast(e.message); }
  }), button('Cancel', () => panel.remove()));
  document.querySelector('#view').append(panel); panel.scrollIntoView({ behavior: 'smooth' });
}

function loanForm(loan) {
  const name = el('input', { required: true, maxLength: 50, value: loan?.name ?? '' });
  const lender = el('input', { maxLength: 60, value: loan?.lender ?? '', placeholder: 'Bank or lender' });
  const emi = amountField('EMI', loan?.emi ?? 0)[1];
  const day = el('input', { type: 'number', min: 1, max: 31, value: loan?.emi_day ?? '', placeholder: '1–31' });
  const outstanding = amountField('Outstanding principal (optional)', loan?.outstanding ?? 0)[1];
  const rate = el('input', { inputMode: 'decimal', value: loan?.rate ?? '', placeholder: 'Annual rate %' });
  const accountOptions = accounts().filter(a => !a.archived && a.type !== 'card').map(a => [a.id, a.name]);
  const account = select([['', 'Choose account (optional)'], ...accountOptions], loan?.account_id ?? '');
  const f = el('form', {}, field('Loan name', name), field('Lender (optional)', lender), field('EMI', emi),
    field('EMI day (optional)', day), field('Outstanding principal (optional)', outstanding), field('Interest rate % (optional)', rate), field('EMI account (optional)', account),
    el('button', { className: 'btn primary', textContent: loan ? 'Save loan' : 'Add loan' }));
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      if (!name.value.trim()) throw new Error('Enter a loan name');
      const emiValue = toPaise(emi.value || '0'); if (emiValue <= 0) throw new Error('Enter a positive EMI');
      const emiDay = day.value ? Number(day.value) : undefined;
      if (emiDay !== undefined && (!Number.isInteger(emiDay) || emiDay < 1 || emiDay > 31)) throw new Error('EMI day must be 1–31');
      if (rate.value && (!Number.isFinite(Number(rate.value)) || Number(rate.value) < 0)) throw new Error('Enter a valid interest rate');
      await save('loans', { ...loan, name: name.value.trim(), lender: lender.value.trim() || undefined, emi: emiValue,
        emi_day: emiDay, outstanding: outstanding.value ? toPaise(outstanding.value) : (loan?.outstanding ?? 0),
        rate: rate.value ? Number(rate.value) : undefined, account_id: account.value || undefined, deleted: false });
      refresh();
    } catch (error) { toast(error.message); }
  };
  return f;
}

function recordEMI(loan) {
  const payers = accounts().filter(a => !a.archived && a.type !== 'card');
  if (!payers.length) return toast('Add a bank, cash or wallet account first');
  const amount = el('input', { inputMode: 'decimal', value: money(loan.emi).toString() }); moneyInput(amount);
  const interest = el('input', { inputMode: 'decimal', value: '0' }); moneyInput(interest);
  const account = select(payers.map(a => [a.id, a.name]), loan.account_id && payers.some(a => a.id === loan.account_id) ? loan.account_id : payers[0].id);
  const panel = el('section', { className: 'glass card' }, el('h2', { textContent: 'Record EMI · ' + loan.name }),
    field('Amount paid', amount), field('Interest part (optional; defaults to ₹0)', interest), field('Paid from', account));
  panel.append(button('Save EMI', async () => {
    try {
      const value = toPaise(amount.value), interestValue = interest.value ? toPaise(interest.value) : 0;
      if (value <= 0) throw new Error('Enter a positive EMI');
      if (interestValue < 0 || interestValue > value) throw new Error('Interest must be between zero and the EMI');
      await save('transactions', { type: 'emi', amount: value, interest: interestValue, loan_id: loan.id, account_id: account.value, date: today(), note: loan.name + ' EMI' });
      toast('EMI recorded'); refresh();
    } catch (e) { toast(e.message); }
  }), button('Cancel', () => panel.remove()));
  document.querySelector('#view').append(panel); panel.scrollIntoView({ behavior: 'smooth' });
}

function accountCard(a, index, list, balance) {
  const actual = el('input', { inputMode: 'decimal', placeholder: a.type === 'card' ? 'Actual amount due' : 'Actual balance' }); moneyInput(actual);
  const reconcile = button('Reconcile', async () => {
    try {
      if (!actual.value) return toast('Enter the actual amount');
      const difference = (toPaise(actual.value) - balance) * (a.type === 'card' ? -1 : 1);
      if (!difference) return toast('Already matches');
      await save('transactions', { type: 'adjustment', amount: difference, account_id: a.id, date: today(), note: 'Reconcile' }); refresh();
    } catch (error) { toast(error.message); }
  });
  const up = button('Move up', async () => { const other = list[index - 1]; await save('accounts', { ...a, order: other.order }); await save('accounts', { ...other, order: a.order }); refresh(); }, { disabled: index === 0 });
  const archive = button(a.archived ? 'Restore' : 'Archive', async () => { await save('accounts', { ...a, archived: !a.archived }); refresh(); });
  const box = card(a.name + (a.archived ? ' (archived)' : ''), a.type === 'card' ? `Used / dues · Limit ${a.limit ? formatINR(a.limit) : 'Not set'} · Available ${a.limit ? formatINR(a.limit - balance) : 'Not set'} · Statement day ${a.statement_day ?? '—'} · Due day ${a.due_day ?? '—'}` : 'Balance',
    el('strong', { className: 'money', textContent: formatINR(balance) }),
    el('details', {}, el('summary', { textContent: 'Manage account' }), accountForm(a), field('Check against your bank', actual), el('div', { className: 'row' }, reconcile, up, archive)));
  if (a.type === 'card' && !a.archived) box.append(button('Pay bill', () => payBill(a), { className: 'btn primary' }));
  return box;
}

function loanCard(loan, txns) {
  const current = loanOutstanding(loan, txns);
  const entries = txns.filter(t => !t.deleted && t.type === 'emi' && t.loan_id === loan.id);
  const paid = entries.reduce((n, t) => n + t.amount, 0);
  const principalPaid = loan.outstanding ? Math.max(0, loan.outstanding - current) : 0;
  const progress = loan.outstanding ? Math.max(0, Math.min(100, Math.round(principalPaid / loan.outstanding * 100))) : 0;
  const progressView = loan.outstanding ? el('div', {}, el('div', { className: 'progress' }, el('span', { style: { width: progress + '%' } })), el('p', { className: 'muted', textContent: `${progress}% principal repaid · ${formatINR(principalPaid)} of ${formatINR(loan.outstanding)}` })) : el('p', { className: 'muted', textContent: 'Add an opening outstanding amount to track repayment progress.' });
  const box = card(loan.name, `${loan.lender || 'Lender not set'} · EMI ${formatINR(loan.emi)} · Day ${loan.emi_day ?? '—'} · ${loan.account_id ? accounts().find(a => a.id === loan.account_id)?.name ?? 'Account unavailable' : 'Account not set'}`,
    el('strong', { className: 'money', textContent: loan.outstanding ? formatINR(current) : 'Outstanding not set' }), progressView,
    el('p', { className: 'muted', textContent: `${entries.length} EMI payment(s) · ${formatINR(paid)} total paid${loan.rate != null ? ` · ${loan.rate}% p.a.` : ''}` }),
    el('details', {}, el('summary', { textContent: 'Manage loan' }), loanForm(loan),
      button('Record EMI', () => recordEMI(loan), { className: 'btn primary' }),
      button('Archive loan', async () => { await save('loans', { ...loan, deleted: true }); refresh(); })));
  return box;
}

export default () => {
  const list = accounts(), bal = balances(list, data.transactions), activeLoans = data.loans.filter(l => !l.deleted);
  return screen('Accounts', ...list.map((a, i) => accountCard(a, i, list, bal[a.id])),
    card('New account', 'Add a bank account, cash, wallet or credit card.', accountForm()),
    ...activeLoans.map(l => loanCard(l, data.transactions)),
    card('Loans', 'Track EMI payments and outstanding principal.', loanForm()));
};
