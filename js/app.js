import { startRouter } from './router.js';
import { applyTheme } from './theme.js';
import { initBackground } from './background.js';
import { load } from './db.js';
import home from './screens/home.js';
import history from './screens/history.js';
import add from './screens/add.js';
import splits from './screens/splits.js';
import more from './screens/more.js';
import accounts from './screens/accounts.js';
import reports from './screens/reports.js';
import checkin from './screens/checkin.js';
import settings from './screens/settings.js';
import { initPWA } from './pwa.js';

const routes = { home, history, add, splits, more, accounts, reports, checkin, settings };
// name, label, icon path, where it shows ('' = both)
const items = [
  ['home', 'Home', 'M3 11l9-8 9 8M5 10v10h14V10', ''],
  ['history', 'History', 'M4 6h16M4 12h16M4 18h10', ''],
  ['add', 'Add', 'M12 5v14M5 12h14', ''],
  ['splits', 'Splits', 'M6 3v6a6 6 0 006 6 6 6 0 006-6V3M12 15v6', ''],
  ['accounts', 'Accounts', 'M3 6h18v12H3zM3 10h18', 'side'],
  ['reports', 'Reports', 'M5 20V10M12 20V4M19 20v-7', 'side'],
  ['checkin', 'Check-in', 'M4 12l5 5L20 6', 'side'],
  ['settings', 'Settings', 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6', 'side'],
  ['more', 'More', 'M5 12h.01M12 12h.01M19 12h.01', 'phone']
];
const nav = document.getElementById('nav');
for (const [name, label, path, where] of items) {
  const a = document.createElement('a');
  a.href = '#' + name;
  a.dataset.name = name;
  a.className = [where, name === 'add' ? 'add' : ''].join(' ').trim();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', path);
  svg.append(p);
  a.append(svg, label);
  nav.append(a);
}
const underMore = ['accounts', 'reports', 'checkin', 'settings'];
applyTheme();
initBackground();
try { await load(); } catch {
  document.getElementById('view').textContent = 'Cannot open storage. Turn off private browsing and reload.';
  throw new Error('storage unavailable');
}
startRouter(routes, document.getElementById('view'), name => {
  const phone = !matchMedia('(min-width: 800px)').matches;
  const active = phone && underMore.includes(name) ? 'more' : name;
  for (const a of nav.children) {
    if (a.dataset.name === active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
});

// Local-first automatic sync: coalesce rapid saves, then sync on open, reconnect and resume.
let syncTimer;
let autoSyncBusy = false;
let syncAgain = false;
async function runAutomaticSync() {
  if (!navigator.onLine) return;
  const { loadSyncConfig, syncWithGitHub } = await import('./sync.js');
  if (!loadSyncConfig().token) return;
  if (autoSyncBusy) { syncAgain = true; return; }
  autoSyncBusy = true;
  try {
    await syncWithGitHub();
    if (location.hash !== '#add') window.dispatchEvent(new Event('hashchange'));
  } catch {
    // Keep the app fully usable offline; the Settings screen exposes the saved error and manual retry.
    if (location.hash !== '#add') window.dispatchEvent(new Event('hashchange'));
  } finally {
    autoSyncBusy = false;
    if (syncAgain) { syncAgain = false; scheduleAutomaticSync(900); }
  }
}
function scheduleAutomaticSync(delay = 1800) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(runAutomaticSync, delay);
}
window.addEventListener('mf:data-changed', () => scheduleAutomaticSync(1800));
window.addEventListener('online', () => scheduleAutomaticSync(500));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') scheduleAutomaticSync(500);
});
scheduleAutomaticSync(1000);

// Installable app shell and safe update handoff.
initPWA();
window.addEventListener('mf:update-ready', event => {
  document.querySelector('.pwa-update')?.remove();
  const banner = document.createElement('div');
  banner.className = 'pwa-update glass';
  banner.setAttribute('role', 'status');
  const message = document.createElement('span');
  message.textContent = 'A MY FINANCE update is ready.';
  const apply = document.createElement('button');
  apply.type = 'button'; apply.className = 'btn primary'; apply.textContent = 'Update & reload';
  apply.addEventListener('click', () => event.detail.worker?.postMessage({ type: 'SKIP_WAITING' }));
  banner.append(message, apply);
  document.body.append(banner);
});
