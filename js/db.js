// Local data: kept in memory, written through to IndexedDB.
export const data = { accounts: [], transactions: [], labels: [], allocations: [], loans: [], checkins: [] };
export const CATEGORIES = {
  expense: ['Food', 'Groceries', 'Rent', 'Travel', 'Fuel', 'Bills', 'Shopping', 'Health', 'Fun', 'Other'],
  income: ['Salary', 'Gift', 'Interest', 'Cashback', 'Other income']
};
let base;
const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export const uuid = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

// Upgrade safely: create only missing stores; never recreate or clear existing data.
export async function load() {
  const open = indexedDB.open('my-finance', 4);
  open.onupgradeneeded = () => {
    const db = open.result;
    for (const name of Object.keys(data)) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
  };
  base = await done(open);
  for (const name of Object.keys(data)) {
    if (base.objectStoreNames.contains(name)) data[name] = await done(base.transaction(name).objectStore(name).getAll());
  }
  navigator.storage?.persist?.();
}
export async function save(name, record) {
  if (!data[name] || !base.objectStoreNames.contains(name)) throw new Error('Unknown data store: ' + name);
  const now = new Date().toISOString();
  const next = { id: uuid(), created_at: now, ...record, updated_at: now };
  await new Promise((ok, no) => {
    const tx = base.transaction(name, 'readwrite'); tx.objectStore(name).put(next);
    tx.oncomplete = ok; tx.onabort = () => no(tx.error); tx.onerror = () => no(tx.error);
  });
  const i = data[name].findIndex(x => x.id === next.id);
  if (i < 0) data[name].push(next); else data[name][i] = next;
  // IndexedDB is committed first; the app schedules a debounced cloud sync from this event.
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('mf:data-changed'));
  return next;
}
export const accounts = () => [...data.accounts].filter(a => !a.deleted).sort((a, b) => a.order - b.order);
export const labels = () => [...data.labels].filter(x => !x.deleted && !x.archived).sort((a,b) => a.name.localeCompare(b.name));
export const allocations = () => data.allocations.filter(x => !x.deleted);


// Atomically replace every app data store after a fully validated workbook import.
export async function replaceAll(records, options = {}) {
  const names = Object.keys(data);
  for (const name of names) {
    if (!Array.isArray(records[name])) throw new Error(`Missing ${name} data`);
    const seen = new Set();
    for (const row of records[name]) {
      if (!row || typeof row.id !== 'string' || !row.id || seen.has(row.id)) throw new Error(`Invalid or duplicate ID in ${name}`);
      seen.add(row.id);
    }
  }
  await new Promise((resolve, reject) => {
    const tx = base.transaction(names, 'readwrite');
    for (const name of names) {
      const store = tx.objectStore(name);
      store.clear();
      for (const row of records[name]) store.put(row);
    }
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('Import transaction aborted'));
    tx.onerror = () => reject(tx.error || new Error('Import transaction failed'));
  });
  for (const name of names) data[name] = records[name].map(row => ({ ...row }));
  if (options.source !== 'sync' && typeof window !== 'undefined') window.dispatchEvent(new Event('mf:data-changed'));
}
