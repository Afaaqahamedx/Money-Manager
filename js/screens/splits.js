import { screen, card, el, button, field, select, link, refresh, toast } from '../dom.js';
import { data, accounts, labels, save, allocations } from '../db.js';
import { allocate, labelBalance, previewSettlement } from '../splits.js';
import { position, formatINR, toPaise, today } from '../ledger.js';

export default () => {
  const tx=data.transactions.filter(t=>!t.deleted), manual=allocations(), calc=allocate(tx,manual), labs=labels();
  const pos=position(accounts(),tx,manual), owed=pos.owedToMe, iowe=pos.iOwe;
  const cards=[card('Owed to me',formatINR(owed)),card('I owe',formatINR(iowe))];
  const accountOptions=accounts().filter(a=>a.type!=='card').map(a=>[a.id,a.name]);
  const date=today();
  const addPayment=(labelId,side,splitId=null)=>{
    const current=splitId?calc.splits.find(x=>x.id===splitId)?.pending:labelBalance(calc,labelId)[side==='owed_to_me'?'owedToMe':'iOwe'];
    const amount=el('input',{inputMode:'decimal',placeholder:'Amount (₹)',value:current?String(current/100):''}); const acc=select(accountOptions,accountOptions[0]?.[0]);
    const panel=el('section',{className:'glass card'},el('h2',{textContent:splitId?'Add payment':'Settle up'}),field('Amount',amount),field('Account',acc));
    const saveBtn=button('Save payment',async()=>{
      try{const value=toPaise(amount.value);if(value<=0)throw Error('Enter a positive amount');if(!acc.value)throw Error('Add a bank, cash or wallet account first');
        const type=side==='owed_to_me'?'split_received':'split_paid';
        const p=await save('transactions',{type,amount:value,date,account_id:acc.value,label_id:labelId,note:splitId?'Split repayment':'Label settlement'});
        let chosen=[];
        if(splitId)chosen=[{payment_txn_id:p.id,split_id:splitId,amount:value,manual:true}];
        else { const preview=previewSettlement(tx,manual,{label_id:labelId,amount:value,date,type}); chosen=preview.map(a=>({...a,payment_txn_id:p.id,manual:true})); }
        for(const a of chosen)await save('allocations',a);
        toast('Payment recorded');refresh();
      }catch(e){toast(e.message)}
    }); panel.append(saveBtn,button('Cancel',()=>panel.remove())); document.querySelector('#view').append(panel); panel.scrollIntoView({behavior:'smooth'});
  };
  const labelCards=labs.map(l=>{
    const b=labelBalance(calc,l.id), items=calc.splits.filter(s=>s.label_id===l.id);
    const box=card(l.name,`Owed to you ${formatINR(b.owedToMe)} · You owe ${formatINR(b.iOwe)} · Net ${formatINR(b.net)}`);
    const list=el('div');
    for(const s of items){
      const pct=s.amount_due?Math.round((s.amount_due-s.pending)/s.amount_due*100):100;
      const line=el('div',{className:'split-line'},el('div',{className:'split-head'},el('strong',{textContent:tx.find(t=>t.id===s.id)?.note||'Split'}),el('span',{className:'muted',textContent:s.status.toUpperCase()})),
        el('p',{textContent:`Due ${formatINR(s.amount_due)} · Received ${formatINR(s.received)} · Pending ${formatINR(s.pending)}`}));
      const track=el('div',{className:'progress'},el('span',{style:{width:pct+'%'}})); line.append(track);
      if(s.pending>0){line.append(button('Add payment',()=>addPayment(l.id,s.direction,s.id)),button('Mark cleared',()=>addPayment(l.id,s.direction,s.id)));
        if(s.direction==='owed_to_me')line.append(button('Write off',async()=>{const w=await save('transactions',{type:'write_off',amount:s.pending,label_id:l.id,date,note:'Split written off'});await save('allocations',{payment_txn_id:w.id,split_id:s.id,amount:s.pending,manual:true});toast('Remaining amount written off as expense');refresh()}));}
      list.append(line);
    }
    if(!items.length)list.append(el('p',{className:'muted',textContent:'No split entries yet.'}));
    box.append(list);
    if(b.owedToMe>0)box.append(button('Settle up · receive',()=>addPayment(l.id,'owed_to_me')));
    if(b.iOwe>0)box.append(button('Settle up · pay',()=>addPayment(l.id,'i_owe')));
    if(b.netOffPossible>0)box.append(button('Net off',async()=>{await save('transactions',{type:'net_off',amount:b.netOffPossible,label_id:l.id,date, note:'Net off'});toast('Dues netted off');refresh()}));
    if(items.some(s=>s.pending>0&&s.direction==='owed_to_me'))box.append(button('Copy reminder',()=>{const pending=b.owedToMe;const msg=`Hi! Just a reminder that ${formatINR(pending)} is still pending for ${l.name}. Please send it when convenient.`;if(navigator.clipboard?.writeText)navigator.clipboard.writeText(msg).then(()=>toast('Reminder copied')).catch(()=>toast(msg));else toast(msg);}));
    box.append(button('Archive label',async()=>{await save('labels',{...l,archived:true});refresh();}));
    return box;
  });
  const recent=calc.splits.slice().reverse().map(s=>`${labs.find(l=>l.id===s.label_id)?.name??'Archived label'} · ${s.status} · ${formatINR(s.pending)} pending`);
  const intro=card('Your split balances','Each label is independent. Partial payments remain pending until cleared.',link('#add','Add a split'));
  const settlement=card('Settlement tools','Settle a label with one payment; oldest dues are allocated first.');
  if(!labs.length)labelCards.push(card('No labels yet','Create a label when adding a split.',link('#add','Add your first split')));
  return screen('Splits',...cards,intro,...labelCards,settlement,card('Split activity',recent.length?recent.join(' · '):'No split activity yet.'));
};
