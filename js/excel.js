// Workbook boundary. App money remains integer paise; Excel stores rupees to 2 decimals.
import { CATEGORIES } from './db.js';
import { allocate } from './splits.js';
import { totals } from './ledger.js';
import { budgetSettings, getBudget } from './budgets.js';

export const SHEET_COLUMNS = {
  Transactions: ['id','date','type','amount','my_share','account_id','to_account_id','category_id','label_id','loan_id','interest','note','created_at','updated_at','deleted'],
  Splits: ['id','txn_id','label_id','direction','amount_due','status','updated_at','deleted'],
  Allocations: ['id','payment_txn_id','split_id','amount','manual','updated_at','deleted'],
  Accounts: ['id','name','type','opening_balance','limit','statement_day','due_day','archived','updated_at'],
  Loans: ['id','name','lender','emi','emi_day','account_id','outstanding','rate','updated_at','deleted'],
  Categories: ['id','name','kind','icon','colour','budget','updated_at','deleted'],
  Labels: ['id','name','archived','updated_at','deleted'],
  CheckIns: ['id','date','time','result','created_at','updated_at'],
  Settings: ['key','value','updated_at'],
  Summary: ['month','income','expense','loan_outgo','saved']
};
const MONEY_FIELDS = {
  Transactions: ['amount','my_share','interest'], Splits: ['amount_due'], Allocations: ['amount'],
  Accounts: ['opening_balance','limit'], Loans: ['emi','outstanding'], Categories: ['budget'], Summary: ['income','expense','loan_outgo','saved']
};
const now = () => new Date().toISOString();
const XLSX = () => {
  if (!globalThis.XLSX?.utils) throw new Error('SheetJS is missing. Add js/vendor/xlsx.full.min.js and reload.');
  return globalThis.XLSX;
};
export const toExcelRupees = paise => paise == null || paise === '' ? null : Number((Number(paise) / 100).toFixed(2));
export const fromExcelRupees = (value, field = 'amount') => {
  if (value == null || value === '') return undefined;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[₹,\s]/g, ''));
  if (!Number.isFinite(n) || Math.abs(n) > 9999999999.99) throw new Error(`Invalid rupee amount in ${field}`);
  const result = Math.round((n + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(result)) throw new Error(`Amount is too large in ${field}`);
  return result;
};
function rowsWithMoney(sheet, rows) {
  return rows.map(row => {
    const copy = { ...row };
    for (const field of MONEY_FIELDS[sheet] || []) if (field in copy) copy[field] = toExcelRupees(copy[field]);
    return copy;
  });
}
function categoryRows() {
  const stamp = now();
  return Object.entries(CATEGORIES).flatMap(([kind, names]) => names.map(name => ({
    id: `${kind}:${name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}`, name, kind,
    icon: null, colour: null, budget: getBudget(name) ? toExcelRupees(getBudget(name)) : null, updated_at: stamp, deleted: false
  })));
}
function settingRows() {
  const stamp = now();
  const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
  const theme=read('mf-theme','black');
  const values = { theme, blur: read('mf-blur','24'), tint: read('mf-tint','10'), dim: read('mf-dim','30'), accent: read('mf-accent','#22c55e'), background: read('mf-background',theme==='white'?'#f2f6f3':'#050806'), radius: read('mf-radius','26'), 'font-size': read('mf-font-size','16'), animations: read('mf-animations','on'), 'checkin-time': read('mf-checkin-time','14:00') };
  return [...Object.entries(values).map(([key, value]) => ({ key, value, updated_at: read('setting-updated-' + key, stamp) })), ...budgetSettings()];
}
function summaryRows(txns, manual) {
  const months = [...new Set(txns.filter(t => !t.deleted && /^\d{4}-\d{2}-\d{2}$/.test(t.date)).map(t => t.date.slice(0,7)))].sort();
  return months.map(month => {
    const sum = totals(txns, manual, `${month}-01`, `${month}-31`);
    return { month, income: toExcelRupees(sum.income), expense: toExcelRupees(sum.expense), loan_outgo: toExcelRupees(sum.loanOutgo), saved: toExcelRupees(sum.saved) };
  });
}
function workbookRows(data) {
  const allocation = allocate(data.transactions, data.allocations);
  const splits = allocation.splits.map(s => ({ id:s.id, txn_id:s.id, label_id:s.label_id, direction:s.direction, amount_due:s.amount_due, status:s.status, updated_at:data.transactions.find(t=>t.id===s.id)?.updated_at || now(), deleted:false }));
  return {
    Transactions: rowsWithMoney('Transactions', data.transactions), Splits: rowsWithMoney('Splits', splits),
    // Only persisted manual overrides are stored; automatic allocations are recalculated from transactions.
    Allocations: rowsWithMoney('Allocations', data.allocations), Accounts: rowsWithMoney('Accounts', data.accounts),
    Loans: rowsWithMoney('Loans', data.loans), Categories: categoryRows(), Labels: data.labels,
    CheckIns: (data.checkins || []), Settings: settingRows(), Summary: summaryRows(data.transactions, data.allocations)
  };
}
export function createWorkbook(data) {
  const lib = XLSX(), wb = lib.utils.book_new();
  wb.Props = { Title:'MY FINANCE', Subject:'Personal finance backup', Author:'MY FINANCE', CreatedDate:new Date() };
  const rows = workbookRows(data);
  for (const [name, columns] of Object.entries(SHEET_COLUMNS)) {
    const ws = lib.utils.aoa_to_sheet([columns]);
    if ((rows[name] || []).length) lib.utils.sheet_add_json(ws, rows[name], { origin:'A2', skipHeader:true, header:columns });
    ws['!cols'] = columns.map(c => ({ wch: Math.max(12, c.length + 2) }));
    if (MONEY_FIELDS[name]) for (let r=2; r <= (rows[name] || []).length + 1; r++) for (const col of MONEY_FIELDS[name]) {
      const index = columns.indexOf(col); if (index < 0) continue;
      const address = lib.utils.encode_cell({ r:r-1, c:index });
      if (ws[address]) ws[address].z = '₹#,##0.00;[Red]-₹#,##0.00';
    }
    lib.utils.book_append_sheet(wb, ws, name);
  }
  return wb;
}
export function exportWorkbook(data, filename = 'my-finance.xlsx') {
  const lib = XLSX();
  lib.writeFile(createWorkbook(data), filename, { compression:true, bookType:'xlsx' });
}
function sheetRows(wb, name, required = false) {
  const lib = XLSX();
  const ws = wb.Sheets[name];
  if (!ws) { if (required) throw new Error(`Workbook is missing the ${name} sheet`); return []; }
  const header = lib.utils.sheet_to_json(ws, { header:1, range:0 })[0] || [];
  const missing = (SHEET_COLUMNS[name] || []).filter(column => !header.includes(column));
  if (missing.length) throw new Error(`${name} sheet is missing columns: ${missing.join(', ')}`);
  return lib.utils.sheet_to_json(ws, { defval:null, raw:true, dateNF:'yyyy-mm-dd' });
}
function cleanMoneyRows(name, rows) {
  return rows.map(row => {
    const copy = { ...row };
    for (const field of MONEY_FIELDS[name] || []) if (field in copy) copy[field] = fromExcelRupees(copy[field], `${name}.${field}`);
    return copy;
  });
}
function dateString(value) {
  if (value == null || value === '') return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0,10);
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0,10);
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0,10);
  const code = XLSX().SSF?.parse_date_code?.(Number(value));
  if (code) return `${code.y}-${String(code.m).padStart(2,'0')}-${String(code.d).padStart(2,'0')}`;
  throw new Error(`Invalid date: ${text}`);
}
function validateIds(name, rows, requiredFields = []) {
  const ids = new Set();
  for (const row of rows) {
    if (typeof row.id !== 'string' || !row.id.trim()) throw new Error(`${name} contains a row without an ID`);
    if (ids.has(row.id)) throw new Error(`${name} contains duplicate ID ${row.id}`);
    ids.add(row.id);
    for (const key of requiredFields) if (row[key] == null || row[key] === '') throw new Error(`${name} row ${row.id} is missing ${key}`);
    if (row.updated_at == null) row.updated_at = now();
  }
}
export function parseWorkbook(arrayBuffer) {
  const lib = XLSX();
  let wb;
  try { wb = lib.read(arrayBuffer, { type:'array', cellDates:true, dense:false }); }
  catch { throw new Error('This Excel file could not be read. Your existing data has not been changed.'); }
  for (const name of Object.keys(SHEET_COLUMNS)) if (!wb.Sheets[name]) throw new Error(`Workbook is missing the ${name} sheet`);
  const settingsRows = sheetRows(wb,'Settings');
  const checkinSheet = wb.Sheets.CheckIns;
  const checkinHeader = lib.utils.sheet_to_json(checkinSheet, { header:1, range:0 })[0] || [];
  const checkinRows = checkinHeader.includes('id') ? sheetRows(wb,'CheckIns',true) : lib.utils.sheet_to_json(checkinSheet,{defval:null,raw:true});
  const records = {
    accounts: cleanMoneyRows('Accounts', sheetRows(wb,'Accounts',true)),
    transactions: cleanMoneyRows('Transactions', sheetRows(wb,'Transactions',true)),
    labels: sheetRows(wb,'Labels',true),
    allocations: cleanMoneyRows('Allocations', sheetRows(wb,'Allocations',true)),
    loans: cleanMoneyRows('Loans', sheetRows(wb,'Loans',true)),
    checkins: checkinRows.map(row => ({ ...row, id: row.id || `checkin:${row.date}`, updated_at: row.updated_at || now() }))
  };
  // Splits are a derived view of Transactions; the sheet is checked for presence, then rebuilt on export.
  sheetRows(wb,'Splits',true);
  const categoryRecords = cleanMoneyRows('Categories', sheetRows(wb,'Categories',true));
  sheetRows(wb,'Summary',true);
  const settingKeys = new Set(settingsRows.map(row=>row.key));
  for (const row of categoryRecords) if (row.kind === 'expense' && row.name && row.budget != null && !settingKeys.has(`budget:expense:${row.name}`)) {
    if (!Number.isSafeInteger(row.budget) || row.budget < 0) throw new Error(`Invalid budget for category ${row.name}`);
    settingsRows.push({ key:`budget:expense:${row.name}`, value:String(row.budget), updated_at:row.updated_at || now() });
  }
  records.transactions = records.transactions.map(t => ({ ...t, date:dateString(t.date), amount:Number(t.amount), deleted:Boolean(t.deleted) }));
  records.accounts = records.accounts.map(a => ({ ...a, opening_balance:Number(a.opening_balance ?? 0), deleted:Boolean(a.deleted), archived:Boolean(a.archived) }));
  records.labels = records.labels.map(l => ({ ...l, archived:Boolean(l.archived), deleted:Boolean(l.deleted) }));
  records.allocations = records.allocations.map(a => ({ ...a, amount:Number(a.amount), manual:Boolean(a.manual), deleted:Boolean(a.deleted) }));
  records.loans = records.loans.map(l => ({ ...l, emi:Number(l.emi), deleted:Boolean(l.deleted) }));
  validateIds('Accounts', records.accounts, ['name','type']);
  validateIds('Transactions', records.transactions, ['date','type','amount']);
  validateIds('Labels', records.labels, ['name']);
  validateIds('Allocations', records.allocations, ['payment_txn_id','split_id','amount']);
  validateIds('Loans', records.loans, ['name','emi']);
  validateIds('CheckIns', records.checkins, ['date','time','result']);
  const accountIds = new Set(records.accounts.map(a=>a.id));
  const labelIds = new Set(records.labels.map(l=>l.id));
  const transactionIds = new Set(records.transactions.map(t=>t.id));
  const loanIds = new Set(records.loans.map(l=>l.id));
  for (const t of records.transactions) {
    if (!Number.isSafeInteger(t.amount) || t.amount === 0) throw new Error(`Invalid amount in transaction ${t.id}`);
    if (t.account_id && !accountIds.has(t.account_id)) throw new Error(`Transaction ${t.id} refers to an unknown account`);
    if (t.to_account_id && !accountIds.has(t.to_account_id)) throw new Error(`Transaction ${t.id} refers to an unknown destination account`);
    if (t.label_id && !labelIds.has(t.label_id)) throw new Error(`Transaction ${t.id} refers to an unknown label`);
    if (t.loan_id && !loanIds.has(t.loan_id)) throw new Error(`Transaction ${t.id} refers to an unknown loan`);
    if (t.my_share != null && (!Number.isSafeInteger(t.my_share) || t.my_share < 0 || t.my_share > t.amount)) throw new Error(`Invalid my_share in transaction ${t.id}`);
  }
  for (const a of records.allocations) if (!transactionIds.has(a.payment_txn_id) || !transactionIds.has(a.split_id)) throw new Error(`Allocation ${a.id} refers to a missing transaction or split`);
  for (const loan of records.loans) if (loan.account_id && !accountIds.has(loan.account_id)) throw new Error(`Loan ${loan.id} refers to an unknown account`);
  return { records, settings:settingsRows };
}
