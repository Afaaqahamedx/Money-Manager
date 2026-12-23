// The wallpaper stays on this device (IndexedDB). It is never synced or exported.
const SLIDERS = { blur: ['--blur', 'px', 24], tint: ['--tint', '%', 10], dim: ['--dim', '%', 30] };
let url;

export function getSetting(name) {
  try { return Number(localStorage.getItem('mf-' + name) ?? SLIDERS[name][2]); } catch { return SLIDERS[name][2]; }
}
export function setSetting(name, value, touch = true) {
  const [variable, unit] = SLIDERS[name];
  document.documentElement.style.setProperty(variable, value + unit);
  try { localStorage.setItem('mf-' + name, value); if (touch) localStorage.setItem('mf-setting-updated-' + name, new Date().toISOString()); } catch { /* this visit only */ }
}
function store(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('mf-wallpaper', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('files', mode);
      const request = action(tx.objectStore('files'));
      tx.oncomplete = () => { open.result.close(); resolve(request.result); };
      tx.onabort = () => { open.result.close(); reject(tx.error); };
    };
  });
}
function show(blob) {
  if (url) URL.revokeObjectURL(url);
  url = blob ? URL.createObjectURL(blob) : undefined;
  const root = document.documentElement.style;
  if (url) root.setProperty('--wall', `url("${url}")`);
  else root.removeProperty('--wall');
}
export async function initBackground() {
  for (const name of Object.keys(SLIDERS)) setSetting(name, getSetting(name), false);
  try { show(await store('readonly', s => s.get('wall'))); } catch { /* default background */ }
}
export async function setWallpaper(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 2048 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Could not process image');
  show(blob);
  await store('readwrite', s => s.put(blob, 'wall'));
}
export async function removeWallpaper() {
  await store('readwrite', s => s.delete('wall'));
  show();
}
