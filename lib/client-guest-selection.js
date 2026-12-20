const selectedGuestIds=new Set();
function pruneGuestSelection(){
 const ids=new Set(state.guests.map(g=>g.id));for(const id of selectedGuestIds)if(!ids.has(id))selectedGuestIds.delete(id);
}
function renderGuestSelection(visible){
 pruneGuestSelection();const count=selectedGuestIds.size,visibleSelected=visible.filter(g=>selectedGuestIds.has(g.id)).length;
 $('guest-selection-tools').hidden=!count;
 $('guest-selection-count').textContent=`${number(count)} ${count===1?'pessoa selecionada':'pessoas selecionadas'}${count>visibleSelected?` · ${count-visibleSelected} fora do filtro`:''}`;
 const all=$('guest-select-all');if(all){all.checked=!!visible.length&&visibleSelected===visible.length;all.indeterminate=visibleSelected>0&&visibleSelected<visible.length;}
}
function clearGuestSelection(){selectedGuestIds.clear();renderGuestTable();}
function openGuestGroup(){
 pruneGuestSelection();const selected=state.guests.filter(g=>selectedGuestIds.has(g.id));if(!selected.length){toast('Selecione pessoas na lista de convidados.',true);return;}
 const f=$('guest-group-form');f.reset();f.dataset.baseline=JSON.stringify(selected);
 const groups=[...new Set(selected.map(g=>g.group))];f.elements.group.value=groups.length===1?groups[0]:'';
 $('guest-group-summary').textContent=`${selected.length} ${selected.length===1?'pessoa selecionada':'pessoas selecionadas'}`;
 $('guest-group-members').innerHTML=selected.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(g=>`<li>${esc(g.name)}<span>${esc(g.group||'Sem grupo')}</span></li>`).join('');
 modal('guest-group-dialog');f.elements.group.focus();
}
function submitGuestGroup(event){
 event.preventDefault();const f=$('guest-group-form'),group=f.elements.group.value.trim(),baseline=JSON.parse(f.dataset.baseline||'[]');
 if(!group||group.length>160){toast('Digite um nome de família/grupo com até 160 caracteres.',true);return;}
 const originals=baseline.filter(old=>state.guests.some(g=>g.id===old.id));if(!originals.length){toast('As pessoas selecionadas já foram removidas.',true);return;}
 for(const old of originals){
  const index=state.guests.findIndex(g=>g.id===old.id);state.guests[index]=mergeEditedRecord(state.guests[index],old,{id:old.id,group,inheritGroup:false});
 }
 $('guest-group-dialog').close();selectedGuestIds.clear();changed();
 toast(`${originals.length} ${originals.length===1?'pessoa adicionada':'pessoas adicionadas'} a “${group}”.`,false,()=>{
  let restored=0;
  for(const old of originals){const current=state.guests.find(g=>g.id===old.id);if(!current||current.group!==group||current.inheritGroup!==false)continue;current.group=old.group;current.inheritGroup=old.inheritGroup!==false;restored++;}
  if(restored)changed('Agrupamento desfeito.');else toast('Os grupos já foram alterados em outra edição.',true);
 });
}
document.addEventListener('change',event=>{
 const target=event.target;
 if(target.dataset.guestSelect){if(target.checked)selectedGuestIds.add(target.dataset.guestSelect);else selectedGuestIds.delete(target.dataset.guestSelect);renderGuestTable();$(target.id)?.focus({preventScroll:true});}
 else if(target.dataset.selectVisible){for(const g of state.guests.filter(guestMatches)){if(target.checked)selectedGuestIds.add(g.id);else selectedGuestIds.delete(g.id);}renderGuestTable();$('guest-select-all')?.focus({preventScroll:true});}
});
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-action="group-selected"],[data-action="clear-guest-selection"]');if(!b||b.disabled)return;
 if(b.dataset.action==='group-selected')openGuestGroup();else clearGuestSelection();
});
$('guest-group-form').addEventListener('submit',submitGuestGroup);
