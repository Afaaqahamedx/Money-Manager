// GitHub Contents API sync. The token is kept only in device-local storage and never enters the workbook.
import { data, replaceAll } from './db.js';
import { createWorkbook, parseWorkbook } from './excel.js';
import { budgetSettings, applyBudgetSettings } from './budgets.js';

const CONFIG_KEY = 'mf-github-sync-v1';
const API = 'https://api.github.com';
const STORE_NAMES = ['accounts', 'transactions', 'labels', 'allocations', 'loans', 'checkins'];
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export function loadSyncConfig() {
  try {
    const value = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
    return {
      owner: String(value.owner || ''), repo: String(value.repo || ''),
      branch: String(value.branch || 'main'), path: String(value.path || 'my-finance.xlsx'),
      token: String(value.token || '')
    };
  } catch {
    return { owner: '', repo: '', branch: 'main', path: 'my-finance.xlsx', token: '' };
  }
}

export function clearSyncConfig() {
  try { localStorage.removeItem(CONFIG_KEY); } catch { /* no-op */ }
}

export function saveSyncConfig(config) {
  const clean = {
    owner: String(config.owner || '').trim(), repo: String(config.repo || '').trim(),
    branch: String(config.branch || 'main').trim() || 'main',
    path: String(config.path || 'my-finance.xlsx').trim().replace(/^\/+/, ''),
    token: String(config.token || '').trim()
  };
  if (!/^[A-Za-z0-9-]+$/.test(clean.owner)) throw new Error('Enter a valid GitHub username or organisation.');
  if (!/^[A-Za-z0-9._-]+$/.test(clean.repo)) throw new Error('Enter a valid repository name.');
  if (!clean.path || clean.path.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Enter a valid workbook path.');
  if (!clean.token) throw new Error('Enter a fine-grained personal access token.');
  localStorage.setItem(CONFIG_KEY, JSON.stringify(clean));
  return clean;
}

export function mergeRecords(localRecords, remoteRecords) {
  const result = {};
  for (const name of STORE_NAMES) {
    const byId = new Map();
    for (const row of [...(remoteRecords?.[name] || []), ...(localRecords?.[name] || [])]) {
      if (!row || typeof row.id !== 'string' || !row.id) continue;
      const previous = byId.get(row.id);
      const stamp = Date.parse(row.updated_at || '') || 0;
      const previousStamp = Date.parse(previous?.updated_at || '') || 0;
      // Remote rows are visited first and win exact timestamp ties on every device.
      if (!previous || stamp > previousStamp) {
        byId.set(row.id, { ...row });
      }
    }
    result[name] = [...byId.values()].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }
  return result;
}

export function mergeSettings(localRows = [], remoteRows = []) {
  const byKey = new Map();
  for (const row of [...remoteRows, ...localRows]) {
    if (!row || typeof row.key !== 'string' || !row.key) continue;
    const old = byKey.get(row.key);
    const stamp = Date.parse(row.updated_at || '') || 0;
    const oldStamp = Date.parse(old?.updated_at || '') || 0;
    if (!old || stamp > oldStamp) byKey.set(row.key, { ...row });
  }
  return [...byKey.values()];
}

function repoPath(config) {
  return config.path.split('/').map(encodeURIComponent).join('/');
}
function apiUrl(config, suffix = '') {
  return `${API}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${repoPath(config)}${suffix}`;
}
async function request(url, config, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      cache: 'no-store',
      headers: {
        Accept: options.accept || 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });
  } catch {
    throw new Error('Network unavailable. Check your connection and try again.');
  }
  return response;
}
async function checkPrivateRepo(config) {
  const response = await request(`${API}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`, config);
  if (response.status === 401) throw new Error('GitHub rejected the token. Check it and its expiry.');
  if (response.status === 404) throw new Error('Repository not found, or the token cannot access it.');
  if (response.status === 403) throw new Error('GitHub denied access. Check Contents read/write permission and repository access.');
  if (!response.ok) throw new Error(`GitHub connection failed (${response.status}).`);
  const repo = await response.json();
  if (repo.private !== true) throw new Error('For safety, MY FINANCE sync requires a private repository.');
  return repo;
}

async function getRemote(config, branch) {
  const url = `${apiUrl(config)}?ref=${encodeURIComponent(branch)}`;
  const metaResponse = await request(url, config);
  if (metaResponse.status === 404) return null;
  if (metaResponse.status === 401) throw new Error('GitHub token is invalid or expired.');
  if (metaResponse.status === 403) throw new Error('GitHub denied file access. Check Contents: read and write permission.');
  if (!metaResponse.ok) throw new Error(`Could not check the workbook (${metaResponse.status}).`);
  const meta = await metaResponse.json();
  if (meta.type !== 'file' || !meta.sha) throw new Error('The configured path is not a normal GitHub file.');
  const rawResponse = await request(url, config, { accept: 'application/vnd.github.raw+json' });
  if (!rawResponse.ok) throw new Error(`Could not download the workbook (${rawResponse.status}).`);
  const bytes = await rawResponse.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_FILE_BYTES) throw new Error('The GitHub workbook is empty or larger than 25 MB.');
  let parsed;
  try { parsed = parseWorkbook(bytes); }
  catch (error) { throw new Error(`The GitHub workbook was not changed because its contents could not be validated: ${error.message}`); }
  return { sha: meta.sha, records: parsed.records, settings: parsed.settings };
}

function toBase64(arrayBuffer) {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}
function workbookBytes(records) {
  if (!globalThis.XLSX?.write) throw new Error('SheetJS is missing. Add js/vendor/xlsx.full.min.js and reload.');
  const wb = createWorkbook(records);
  const bytes = globalThis.XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true });
  if (bytes.byteLength > MAX_FILE_BYTES) throw new Error('The workbook is larger than the 25 MB sync limit.');
  return bytes;
}
async function putRemote(config, branch, sha, records) {
  const bytes = workbookBytes(records);
  const body = {
    message: 'MY FINANCE sync', branch,
    content: toBase64(bytes),
    ...(sha ? { sha } : {})
  };
  const response = await request(apiUrl(config), config, { method: 'PUT', body: JSON.stringify(body) });
  if (response.status === 409) return { conflict: true };
  if (response.status === 422) {
    let detail = '';
    try { detail = String((await response.clone().json()).message || ''); } catch { /* no body */ }
    if (/sha|already exists|does not match/i.test(detail)) return { conflict: true };
    throw new Error(`GitHub rejected the workbook (${detail || 'validation error'}).`);
  }
  if (response.status === 401) throw new Error('GitHub token is invalid or expired.');
  if (response.status === 403) throw new Error('GitHub denied upload. Check Contents: read and write permission.');
  if (!response.ok) throw new Error(`GitHub could not save the workbook (${response.status}).`);
  const result = await response.json();
  return { conflict: false, sha: result.content?.sha || null };
}

function applySettings(rows) {
  const allowed = new Set(['theme', 'blur', 'tint', 'dim', 'accent', 'background', 'radius', 'font-size', 'animations', 'checkin-time']);
  const values = Object.fromEntries(rows.filter(row => allowed.has(row.key)).map(row => [row.key, row]));
  applyBudgetSettings(rows);
  for (const [key, row] of Object.entries(values)) {
    try {
      localStorage.setItem(`mf-${key}`, String(row.value));
      if (row.updated_at) localStorage.setItem(`mf-setting-updated-${key}`, String(row.updated_at));
    } catch { /* Storage may be restricted. */ }
  }
  if (values.theme && ['black', 'white', 'auto', 'custom'].includes(values.theme.value) && typeof document !== 'undefined') {
    const choice = values.theme.value;
    const theme = choice === 'auto' && typeof matchMedia === 'function' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'white' : 'black') : choice;
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = values.background?.value || (theme === 'white' ? '#f2f6f3' : '#050806');
  }
  if (typeof document !== 'undefined') {
    if (values.accent) {
      const hex=String(values.accent.value), rgb=/^#[0-9a-f]{6}$/i.test(hex)?hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255):[0,0,0];
      const lum=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      document.documentElement.style.setProperty('--accent',hex); document.documentElement.style.setProperty('--on-accent',.2126*lum[0]+.7152*lum[1]+.0722*lum[2]>.42?'#07110a':'#fff');
    }
    if (values.background) {
      const hex=String(values.background.value),rgb=/^#[0-9a-f]{6}$/i.test(hex)?hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255):[0,0,0];
      const lum=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4),dark=.2126*lum[0]+.7152*lum[1]+.0722*lum[2]>.42;
      document.documentElement.style.setProperty('--bg',hex);document.documentElement.style.setProperty('--text',dark?'#07110a':'#ffffff');document.documentElement.style.setProperty('--muted',dark?'#43534a':'#c3cec7');
    }
    if (values.radius) document.documentElement.style.setProperty('--radius', `${Math.max(8,Math.min(40,Number(values.radius.value)||26))}px`);
    if (values['font-size']) document.documentElement.style.setProperty('--app-font-size', `${Math.max(12,Math.min(22,Number(values['font-size'].value)||16))}px`);
    if (values.animations && values.animations.value === 'off') document.documentElement.dataset.motion = 'off';
    else document.documentElement.dataset.motion = 'on';
    for (const [key, unit, max] of [['blur','px',40],['tint','%',40],['dim','%',80]]) {
      if (!values[key]) continue;
      const value = Number(values[key].value);
      if (Number.isFinite(value)) document.documentElement.style.setProperty(key === 'blur' ? '--blur' : key === 'tint' ? '--tint' : '--dim', `${Math.max(0, Math.min(max, value))}${unit}`);
    }
  }
}

export async function testGitHubConnection(config = loadSyncConfig()) {
  if (!config.owner || !config.repo || !config.token) throw new Error('Enter the owner, private repository and token first.');
  const repo = await checkPrivateRepo(config);
  return { fullName: repo.full_name, branch: config.branch || repo.default_branch || 'main' };
}

async function performSync(config = loadSyncConfig()) {
  if (!config.owner || !config.repo || !config.token) throw new Error('Connect a private GitHub repository first.');
  if (!globalThis.XLSX?.utils) throw new Error('SheetJS is missing. Add js/vendor/xlsx.full.min.js and reload.');
  await checkPrivateRepo(config);
  let local = Object.fromEntries(STORE_NAMES.map(name => [name, data[name].map(row => ({ ...row }))]));
  let localSettings = [];
  const readLocalSettings = () => {
    const rows = [];
    for (const key of ['theme', 'blur', 'tint', 'dim', 'accent', 'background', 'radius', 'font-size', 'animations', 'checkin-time']) {
      let value = '', updated = '';
      try { value = localStorage.getItem(`mf-${key}`) ?? ''; updated = localStorage.getItem(`mf-setting-updated-${key}`) || ''; } catch { /* no-op */ }
      if (value !== '') {
        const stamp = updated || new Date().toISOString();
        try { if (!updated) localStorage.setItem(`mf-setting-updated-${key}`, stamp); } catch { /* no-op */ }
        rows.push({ key, value, updated_at: stamp });
      }
    }
    return [...rows, ...budgetSettings()];
  };
  localSettings = readLocalSettings();

  for (let attempt = 1; attempt <= 4; attempt++) {
    const live = Object.fromEntries(STORE_NAMES.map(name => [name, data[name].map(row => ({ ...row }))]));
    local = mergeRecords(local, live);
    localSettings = mergeSettings(localSettings, readLocalSettings());
    const remote = await getRemote(config, config.branch || 'main');
    const merged = mergeRecords(local, remote?.records || {});
    const settings = mergeSettings(localSettings, remote?.settings || []);
    applySettings(settings);
    const result = await putRemote(config, config.branch || 'main', remote?.sha || null, merged);
    if (result.conflict) {
      if (attempt === 4) throw new Error('The workbook changed repeatedly on GitHub. Nothing was overwritten; wait a moment and sync again.');
      continue;
    }
    // Merge edits made locally while the network request was in flight. They remain local for the next sync.
    const latestLocal = Object.fromEntries(STORE_NAMES.map(name => [name, data[name].map(row => ({ ...row }))]));
    const finalLocal = mergeRecords(merged, latestLocal);
    await replaceAll(finalLocal, { source: 'sync' });
    return {
      sha: result.sha, attempt,
      counts: Object.fromEntries(STORE_NAMES.map(name => [name, finalLocal[name].length])),
      pendingLocalChanges: JSON.stringify(finalLocal) !== JSON.stringify(merged)
    };
  }
  throw new Error('Sync could not complete.');
}


let syncInFlight = null;
export function syncWithGitHub(config = loadSyncConfig()) {
  if (syncInFlight) return syncInFlight;
  syncInFlight = performSync(config).then(result => {
    try {
      localStorage.setItem('mf-github-sync-last-success', new Date().toISOString());
      localStorage.removeItem('mf-github-sync-last-error');
    } catch { /* status is best-effort only */ }
    return result;
  }).catch(error => {
    try { localStorage.setItem('mf-github-sync-last-error', String(error?.message || 'Sync failed')); } catch { /* no-op */ }
    throw error;
  }).finally(() => { syncInFlight = null; });
  return syncInFlight;
}

export function getGitHubSyncStatus() {
  try {
    return {
      lastSuccess: localStorage.getItem('mf-github-sync-last-success') || '',
      lastError: localStorage.getItem('mf-github-sync-last-error') || ''
    };
  } catch { return { lastSuccess: '', lastError: '' }; }
}
