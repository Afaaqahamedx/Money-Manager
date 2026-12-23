import { screen, card, el, button, field, toast } from '../dom.js';
import { getTheme, setTheme, getCustomColor, setCustomColor, hsvToHex, hexToHsv } from '../theme.js';
import { getSetting, setSetting, setWallpaper, removeWallpaper } from '../background.js';
import { data, replaceAll } from '../db.js';
import { exportWorkbook, parseWorkbook } from '../excel.js';
import { applyBudgetSettings } from '../budgets.js';
import { loadSyncConfig, saveSyncConfig, clearSyncConfig, testGitHubConnection, syncWithGitHub, getGitHubSyncStatus } from '../sync.js';
import { getInstallState, promptInstall } from '../pwa.js';

function savePreference(key,value){
  try { localStorage.setItem(`mf-${key}`,String(value)); localStorage.setItem(`mf-setting-updated-${key}`,new Date().toISOString()); } catch { /* current visit only */ }
  window.dispatchEvent(new Event('mf:data-changed'));
}
function colorControl(name,label,initial){
  const current=getCustomColor(name), color=el('input',{type:'color',value:current}), hex=el('input',{type:'text',value:current,maxLength:7,placeholder:'#22c55e'});
  const hsv=hexToHsv(current);
  const hue=el('input',{type:'range',min:0,max:360,value:hsv.h??initial[0]}), sat=el('input',{type:'range',min:0,max:100,value:hsv.s??initial[1]}), bright=el('input',{type:'range',min:0,max:100,value:hsv.v??initial[2]});
  const apply=value=>{try{setCustomColor(name,value);color.value=value;hex.value=value;hex.setCustomValidity('');const next=hexToHsv(value);hue.value=next.h;sat.value=next.s;bright.value=next.v;}catch{hex.setCustomValidity('Enter a hex colour such as #22c55e');hex.reportValidity();}};
  const fromHSV=()=>apply(hsvToHex(hue.value,sat.value,bright.value));
  color.oninput=()=>apply(color.value); hex.onchange=()=>apply(hex.value.trim());
  hue.oninput=fromHSV;sat.oninput=fromHSV;bright.oninput=fromHSV;
  return card(label,'Use the colour picker, H/S/B sliders, or enter a hex value.',el('div',{className:'color-line'},color,hex),
    el('label',{className:'slider'},'Hue',hue),el('label',{className:'slider'},'Saturation',sat),el('label',{className:'slider'},'Brightness',bright));
}
function themeCard() {
  const choices=['black','white','auto','custom'];
  const buttons=choices.map(value=>{const b=el('button',{type:'button',className:'btn',textContent:value[0].toUpperCase()+value.slice(1)});b.setAttribute('aria-pressed',String(getTheme()===value));b.onclick=()=>{setTheme(value);buttons.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));};return b;});
  const radius=el('input',{type:'range',min:8,max:40,value:localStorage.getItem('mf-radius')||26});
  radius.oninput=()=>{document.documentElement.style.setProperty('--radius',`${radius.value}px`);savePreference('radius',radius.value);};
  const font=el('input',{type:'range',min:12,max:22,value:localStorage.getItem('mf-font-size')||16});
  font.oninput=()=>{document.documentElement.style.setProperty('--app-font-size',`${font.value}px`);savePreference('font-size',font.value);};
  const motion=el('select',{},el('option',{value:'on',textContent:'On'}),el('option',{value:'off',textContent:'Reduced / off'}));motion.value=localStorage.getItem('mf-animations')||'on';
  motion.onchange=()=>{document.documentElement.dataset.motion=motion.value;savePreference('animations',motion.value);};
  const appearance=card('Fine appearance','Tune shape, text size and motion. Reduced motion is available.',el('label',{className:'slider'},'Corner radius',radius),el('label',{className:'slider'},'Font size',font),field('Animations',motion));
  return [card('Theme','Choose black, white, automatic system theme, or your custom palette.',el('div',{className:'segment'},...buttons)),
    colorControl('accent','Accent colour · hue / saturation / brightness',[130,82,77]),
    colorControl('background','Background colour · hue / saturation / brightness',[145,35,4]),appearance];
}
function backgroundCard() {
  const status = el('p', { role:'status' });
  const run = async (task, done) => { try { await task(); status.textContent = done; } catch { status.textContent = 'That did not work. Try a JPG or PNG, and check that private browsing is off.'; } };
  const input = el('input', { type:'file', accept:'image/*', hidden:true });
  input.onchange = () => { const file=input.files[0]; if(file) run(()=>setWallpaper(file),'Background saved on this device.'); input.value=''; };
  const choose = button('Choose image',()=>input.click()), remove = button('Remove image',()=>run(removeWallpaper,'Default background restored.'));
  const slider = (name,label,max) => { const range=el('input',{type:'range',min:0,max,value:getSetting(name)}); range.oninput=()=>setSetting(name,range.value); return el('label',{className:'slider'},label,range); };
  return card('Background and glass','Use your own photo behind the frosted tiles.',el('div',{className:'row'},choose,remove),input,status,
    slider('blur','Frost blur',40),slider('tint','Tile tint',40),slider('dim','Dim background',80));
}

function installCard(){
  const state=()=>getInstallState();
  const status=el('p',{role:'status',className:'muted'});
  const install=button('Install MY FINANCE',async()=>{
    const result=await promptInstall();
    status.textContent=result.outcome==='accepted'?'Installation accepted. Open MY FINANCE from your home screen.':result.outcome==='dismissed'?'Installation was dismissed. You can install later from the browser menu.':'Use the browser menu instructions below to install this app.';
  },{className:'btn primary',disabled:!state().available});
  const refresh=()=>{install.disabled=!state().available; if(state().installed)status.textContent='MY FINANCE is running as an installed app.';};
  window.addEventListener('mf:install-state-changed',refresh);
  refresh();
  return card('Install MY FINANCE','Install the app for a full-screen experience. The app shell and saved records remain available offline; GitHub sync and fresh online resources need an internet connection.',install,
    el('ul',{},
      el('li',{},'Android · Open this site in Chrome, then choose Install app or Add to Home screen from the browser menu.'),
      el('li',{},'iPhone / iPad · Open in Safari, tap Share, then Add to Home Screen.'),
      el('li',{},'Desktop · In a supported browser, use the install icon in the address bar or the browser menu.'),
    ),status,
    el('p',{className:'muted',textContent:'Use the same HTTPS GitHub Pages address on every device. Do not clear site data or browser storage unless you have a recent Excel backup and have confirmed GitHub sync.'}));
}

function checkinSettingsCard(){
  const time=el('input',{type:'time',value:localStorage.getItem('mf-checkin-time')||'14:00'});
  time.onchange=()=>savePreference('checkin-time',time.value||'14:00');
  return card('Daily check-in','Choose the daily reminder time in India time (Asia/Kolkata). A calendar reminder can be downloaded from the Check-in screen.',field('Reminder time',time));
}

function githubCard() {
  let saved = loadSyncConfig();
  const owner = el('input', { type:'text', autocomplete:'username', placeholder:'your-github-username', value:saved.owner });
  const repo = el('input', { type:'text', autocomplete:'off', placeholder:'private-data-repository', value:saved.repo });
  const branch = el('input', { type:'text', autocomplete:'off', value:saved.branch || 'main' });
  const path = el('input', { type:'text', autocomplete:'off', value:saved.path || 'my-finance.xlsx' });
  const token = el('input', { type:'password', autocomplete:'new-password', placeholder:saved.token ? 'Saved on this device — leave blank to keep it' : 'Fine-grained personal access token' });
  const syncState = getGitHubSyncStatus();
  const lastSyncText = syncState.lastSuccess ? ` Last successful sync: ${new Date(syncState.lastSuccess).toLocaleString('en-IN')}.` : '';
  const initialStatus = saved.token ? `A token is saved on this device. Automatic sync is enabled.${lastSyncText}${syncState.lastError ? ` Last error: ${syncState.lastError}` : ''}` : 'Not connected.';
  const status = el('p', { role:'status', className:'muted', textContent:initialStatus });
  const connect = button('Connect & test', async () => {
    connect.disabled = true; sync.disabled = true; status.textContent = 'Checking private repository access…';
    try {
      const candidate = {
        owner:owner.value, repo:repo.value, branch:branch.value, path:path.value,
        token:token.value.trim() || saved.token
      };
      const result = await testGitHubConnection(candidate);
      saveSyncConfig(candidate);
      saved = loadSyncConfig();
      token.value = '';
      status.textContent = `Connected to private repository ${result.fullName}. Token saved on this device only.`;
    } catch (error) { status.textContent = error.message; }
    finally { connect.disabled = false; sync.disabled = !loadSyncConfig().token; }
  }, { className:'btn primary' });
  const sync = button('Sync now', async () => {
    sync.disabled = true; connect.disabled = true; status.textContent = 'Syncing safely…';
    try {
      const result = await syncWithGitHub();
      const total = Object.values(result.counts).reduce((a,b)=>a+b,0);
      const stamp = new Date().toLocaleString('en-IN');
      status.textContent = `Sync complete at ${stamp}. ${total} records merged in ${result.attempt} attempt(s).${result.pendingLocalChanges ? ' New entries made during sync remain on this device; sync again.' : ''}`;
    } catch (error) { status.textContent = error.message; }
    finally { sync.disabled = false; connect.disabled = false; }
  }, { className:'btn primary', disabled:!saved.token });
  const disconnect = button('Disconnect this device', () => {
    if (!confirm('Remove the saved GitHub token and repository details from this device? The private GitHub workbook will not be deleted.')) return;
    clearSyncConfig(); saved = { owner:'', repo:'', branch:'main', path:'my-finance.xlsx', token:'' }; owner.value=''; repo.value=''; branch.value='main'; path.value='my-finance.xlsx'; token.value='';
    sync.disabled = true; status.textContent = 'Disconnected on this device. The GitHub workbook is unchanged.';
  });
  return card('GitHub sync', 'Keep one shared Excel workbook in a private GitHub repository. Each device keeps its own local copy and merges changes by record ID and latest updated time.',
    field('GitHub owner', owner), field('Private data repository', repo),
    field('Branch', branch), field('Workbook path', path), field('Fine-grained token', token),
    el('div', { className:'row' }, connect, sync, disconnect), status,
    el('p', { className:'muted', textContent:'Create a fine-grained personal access token restricted to this private repository, with Contents: Read and write. Set an expiry. The token is stored only on this device; it is never added to the Excel workbook or sent anywhere except api.github.com. Wallpaper remains device-only.' }),
    el('p', { className:'muted', textContent:'Automatic sync runs after saved changes (debounced), when the app opens, reconnects to the internet, or becomes active. Sync now is available for a manual retry. First sync creates my-finance.xlsx if it does not exist. Later syncs download, validate, merge and upload using GitHub’s file SHA. If another device uploads first, MY FINANCE retries against the newer file. Keep a monthly Excel copy outside GitHub.' }));
}

function backupCard() {
  const status = el('p',{role:'status',className:'muted'});
  const exportButton = button('Export my-finance.xlsx',()=>{
    try { exportWorkbook(data); status.textContent='Excel backup created. Check your Downloads folder.'; }
    catch(e) { status.textContent=e.message; }
  },{className:'btn primary'});
  const input = el('input',{type:'file',accept:'.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',hidden:true});
  const importButton = button('Choose Excel backup',()=>input.click());
  input.onchange = async () => {
    const file=input.files?.[0]; input.value=''; if(!file)return;
    try {
      if(file.size>25*1024*1024) throw new Error('This backup is larger than 25 MB.');
      const parsed=parseWorkbook(await file.arrayBuffer());
      const r=parsed.records;
      const counts=`${r.transactions.length} transactions, ${r.accounts.length} accounts, ${r.loans.length} loans and ${r.labels.length} labels`;
      if(!confirm(`Restore this workbook? This replaces the data currently stored on this device with ${counts}. Export your current data first if you may need it. The wallpaper stays on this device.`)) return;
      await replaceAll(r);
      const settings=Object.fromEntries(parsed.settings.map(x=>[x.key,x.value]));
      applyBudgetSettings(parsed.settings);
      if(['black','white','auto','custom'].includes(settings.theme)) setTheme(settings.theme);
      for(const key of ['accent','background']) if(settings[key]) setCustomColor(key,String(settings[key]));
      for(const [key,min,max] of [['radius',8,40],['font-size',12,22]]) if(settings[key]!=null){const value=Math.max(min,Math.min(max,Number(settings[key])));localStorage.setItem(`mf-${key}`,String(value));document.documentElement.style.setProperty(key==='radius'?'--radius':'--app-font-size',`${value}px`);}
      if(settings.animations){localStorage.setItem('mf-animations',String(settings.animations));document.documentElement.dataset.motion=String(settings.animations)==='off'?'off':'on';}
      if(settings['checkin-time']) localStorage.setItem('mf-checkin-time',String(settings['checkin-time']));
      const limits={blur:40,tint:40,dim:80};
      for(const [key,max] of Object.entries(limits)) if(settings[key]!=null && Number.isFinite(Number(settings[key]))) setSetting(key,Math.max(0,Math.min(max,Number(settings[key]))));
      status.textContent=`Restored successfully: ${counts}. Reloading…`;
      setTimeout(()=>location.reload(),350);
    } catch(e) { status.textContent=`Import failed: ${e.message}. Your existing data was not changed.`; }
  };
  return card('Excel backup','Export a complete .xlsx backup or restore one. Import replaces the current records on this device; it does not sync to another device.',
    el('div',{className:'row'},exportButton,importButton),input,status,
    el('p',{className:'muted',textContent:'Keep a monthly copy outside GitHub. Your wallpaper and GitHub token are never included. Only import a workbook exported by MY FINANCE.'}));
}
export default () => screen('Settings',...themeCard(),backgroundCard(),installCard(),checkinSettingsCard(),githubCard(),backupCard());
