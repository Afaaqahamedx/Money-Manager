const KEY = 'mf-theme';
const light = matchMedia('(prefers-color-scheme: light)');
const DEFAULTS = { accent:'#22c55e', background:'#050806' };
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
export function getTheme() {
  try { return localStorage.getItem(KEY) || 'black'; } catch { return 'black'; }
}
export function getCustomColor(name) {
  try { const v=localStorage.getItem(`mf-${name}`); return /^#[0-9a-f]{6}$/i.test(v||'') ? v : DEFAULTS[name]; } catch { return DEFAULTS[name]; }
}
export function setCustomColor(name, value) {
  if (!['accent','background'].includes(name) || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error('Choose a valid six-digit hex colour.');
  const color=value.toLowerCase();
  try { localStorage.setItem(`mf-${name}`,color); localStorage.setItem(`mf-setting-updated-${name}`,new Date().toISOString()); } catch { /* current visit only */ }
  document.documentElement.style.setProperty(name==='accent'?'--accent':'--bg',color);
  if (name==='accent') document.documentElement.style.setProperty('--on-accent',contrastText(color));
  else applyBackgroundContrast(color);
  changed();
}
export function contrastText(hex) {
  const rgb=hex.match(/[0-9a-f]{2}/gi).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return (.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2])>.42?'#07110a':'#ffffff';
}
export function hexToHsv(hex) {
  if(!/^#[0-9a-f]{6}$/i.test(hex)) return {h:0,s:0,v:0};
  const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
  let h=0;if(delta){if(max===r)h=60*(((g-b)/delta)%6);else if(max===g)h=60*((b-r)/delta+2);else h=60*((r-g)/delta+4);}
  return {h:Math.round((h+360)%360),s:Math.round(max===0?0:delta/max*100),v:Math.round(max*100)};
}
export function hsvToHex(h,s,v) {
  h=((Number(h)%360)+360)%360; s=clamp(Number(s)/100,0,1); v=clamp(Number(v)/100,0,1);
  const c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c;
  const rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return '#'+rgb.map(n=>Math.round((n+m)*255).toString(16).padStart(2,'0')).join('');
}
function applyBackgroundContrast(hex){ const text=contrastText(hex),dark=text==='#07110a'; document.documentElement.style.setProperty('--text',text); document.documentElement.style.setProperty('--muted',dark?'#43534a':'#c3cec7'); }
function changed(){ if(typeof window!=='undefined') window.dispatchEvent(new Event('mf:data-changed')); }
export function applyAppearance(){
  try {
    const radius=Math.max(8,Math.min(40,Number(localStorage.getItem('mf-radius')||26)));
    const size=Math.max(12,Math.min(22,Number(localStorage.getItem('mf-font-size')||16)));
    document.documentElement.style.setProperty('--radius',`${radius}px`);
    document.documentElement.style.setProperty('--app-font-size',`${size}px`);
    document.documentElement.dataset.motion=localStorage.getItem('mf-animations')==='off'?'off':'on';
  } catch { /* defaults */ }
}
export function applyTheme(choice = getTheme()) {
  const theme = choice === 'auto' ? (light.matches ? 'white' : 'black') : choice;
  document.documentElement.dataset.theme = theme;
  const accent=getCustomColor('accent');
  let background=getCustomColor('background');
  try { if(theme==='white' && !localStorage.getItem('mf-background')) background='#f2f6f3'; } catch { if(theme==='white') background='#f2f6f3'; }
  document.documentElement.style.setProperty('--accent',accent);
  document.documentElement.style.setProperty('--on-accent',contrastText(accent));
  document.documentElement.style.setProperty('--bg',background);
  applyBackgroundContrast(background);
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta) meta.content=background;
  applyAppearance();
}
export function setTheme(choice) {
  if(!['black','white','auto','custom'].includes(choice)) throw new Error('Unknown theme');
  try { localStorage.setItem(KEY,choice); localStorage.setItem('mf-setting-updated-theme',new Date().toISOString()); } catch { /* applies for this visit only */ }
  applyTheme(choice); changed();
}
light.addEventListener('change', () => applyTheme());
