import { screen, card, el, button, field, select, link, refresh, toast } from '../dom.js';
import { data, accounts, labels, save, CATEGORIES } from '../db.js';
import { moneyInput } from '../money-input.js';
import { toPaise, today, validate } from '../ledger.js';

let draft, last = { type: 'expense' };
export function open(entry) { draft = entry; location.hash = 'add'; }
export default () => {
  const editing = draft; draft = undefined;
  const start = editing ?? { ...last, date: last.date ?? today() };
  const list = accounts().filter(a => !a.archived || a.id === start.account_id || a.id === start.to_account_id);
  if (!list.length) return screen('Add', card('Add an account first', 'Entries need somewhere to go.', link('#accounts', 'Add account')));
  let type = start.type === 'card_payment' ? 'transfer' : (start.type === 'expense' && start.label_id ? 'split' : start.type);
  if (!['expense','income','transfer','refund','split','borrowed','lent'].includes(type)) type = 'expense';
  let category = start.category_id, direction = start.account_id ? 'owed_to_me' : 'i_owe';
  const amount = el('input', { className:'amount', inputMode:'none', placeholder:'0', value: editing?.amount ? editing.amount/100 : '' });
  amount.setAttribute('aria-label','Amount in rupees'); moneyInput(amount);
  const options = list.map(a=>[a.id,a.name]);
  const from = select(options,start.account_id ?? list[0].id), to = select(options,start.to_account_id ?? list[1]?.id ?? list[0].id);
  const date = el('input',{type:'date',required:true,value:start.date}), note=el('input',{maxLength:120,value:editing?.note??''});
  const fromField=field('Account',from), toField=field('To account',to);
  const labelSelect=select(labels().map(x=>[x.id,x.name]),start.label_id ?? labels()[0]?.id);
  const newLabel=el('input',{placeholder:'Or create a label (e.g. Roommate)',maxLength:40});
  const share=el('input',{inputMode:'decimal',placeholder:'My share (₹)',value:editing?.my_share != null ? editing.my_share/100 : ''}); moneyInput(share);
  const shareField=field('My share',share), labelField=field('Split label',labelSelect), newLabelField=field('New label (optional)',newLabel);
  shareField.append(button('50/50',()=>{try{share.value=(Math.round(toPaise(amount.value)/2)/100).toString();share.dispatchEvent(new Event('input'));}catch{toast('Enter the total first');}}));
  const splitMode=el('div',{className:'segment'});
  const chips=el('div',{className:'chips'}), tabs=el('div',{className:'segment'});
  const draw=()=>{
    tabs.replaceChildren(...[['expense','Expense'],['income','Income'],['transfer','Transfer'],['refund','Refund'],['split','Split'],['borrowed','Borrowed'],['lent','Lent']].map(([v,t])=>{const b=button(t,()=>{type=v;draw()});b.setAttribute('aria-pressed',String(v===type));return b;}));
    const names=type==='transfer'||type==='split'||type==='borrowed'||type==='lent'?[]:CATEGORIES[type==='income'?'income':'expense'];
    if(names.length&&!names.includes(category))category=names[0];
    chips.replaceChildren(...names.map(n=>{const b=button(n,()=>{category=n;draw()});b.setAttribute('aria-pressed',String(n===category));return b;}));
    toField.hidden=type!=='transfer';
    fromField.firstChild.textContent=type==='transfer'?'From account':type==='expense'||type==='lent'?'Paid from':'Received in';
    labelField.hidden=!['split','borrowed','lent'].includes(type); newLabelField.hidden=labelField.hidden;
    shareField.hidden=type!=='split';
    splitMode.hidden=type!=='split';
    if(type==='split') splitMode.replaceChildren(...[['owed_to_me','I paid'],['i_owe','They paid']].map(([v,t])=>{const b=button(t,()=>{direction=v;draw()});b.setAttribute('aria-pressed',String(v===direction));return b;}));
    if(type==='split'&&direction==='i_owe') fromField.hidden=true; else fromField.hidden=false;
  }; draw();
  const keys=el('div',{className:'keypad'},...'123456789.0⌫'.split('').map(k=>button(k,()=>{const raw=amount.value.replaceAll(',','');amount.value=k==='⌫'?raw.slice(0,-1):raw+k;amount.dispatchEvent(new Event('input'));},{ariaLabel:k==='⌫'?'Delete digit':k})));
  const submit=async another=>{
    try{
      const value=toPaise(amount.value), splitType=type==='split';
      let labelId=labelSelect.value;
      if(newLabel.value.trim()) { const existing=labels().find(x=>x.name.toLowerCase()===newLabel.value.trim().toLowerCase()); labelId=existing?.id ?? (await save('labels',{name:newLabel.value.trim(),archived:false})).id; }
      const entry={...editing,type:splitType?'expense':type,amount:value,date:date.value,
        account_id:splitType&&direction==='i_owe'?null:from.value,
        to_account_id:type==='transfer'?to.value:undefined,
        category_id:splitType||['borrowed','lent'].includes(type)?undefined:category,
        label_id:['split','borrowed','lent'].includes(type)?labelId:undefined,
        my_share:splitType?toPaise(share.value):undefined,
        note:note.value.trim()};
      const problem=!date.value?'Choose a date':validate(entry); if(problem)return toast(problem);
      if(['split','borrowed','lent'].includes(type)&&!labelId)return toast('Choose or create a split label');
      if(splitType&&(!share.value||!Number.isSafeInteger(entry.my_share)||entry.my_share<0||entry.my_share>value))return toast('Enter a valid my share between zero and the total');
      const saved=await save('transactions',entry); last={type,account_id:from.value,category_id:category,date:another?date.value:undefined};
      const undo=()=>save('transactions',{...saved,deleted:true}); if(another)refresh();else location.hash='history'; toast('Saved',undo);
    }catch(e){toast(e.message)}
  };
  const fields=el('div',{className:'fields'},fromField,toField,labelField,newLabelField,shareField,field('Date',date),field('Note (optional)',note));
  const actions=el('div',{className:'actions'},button('Save',()=>submit(false),{className:'btn primary'}),button('Save + new',()=>submit(true)));
  const box=el('form',{className:'glass card wide entry-form'},tabs,amount,chips,splitMode,fields,keys,actions);
  if(matchMedia('(hover:hover) and (pointer:fine)').matches)setTimeout(()=>amount.focus());
  box.onsubmit=e=>{e.preventDefault();submit(false)};
  return screen(editing?.id?'Edit entry':'Add',box);
};
