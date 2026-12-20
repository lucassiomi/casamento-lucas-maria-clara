export const CHECKLIST_TONES={sage:'Verde',rose:'Rosé',sand:'Areia',slate:'Azul',olive:'Oliva'};
export const GODPARENT_STATUS={ideia:'Em escolha',escolhido:'Escolhido',convidado:'Convidado',confirmado:'Confirmado'};
export const DEFAULT_CHECKLIST_COLUMNS=[
 {id:'decoracao',title:'Decoração',tone:'rose',order:0},
 {id:'igreja',title:'Igreja',tone:'sage',order:1},
 {id:'festa',title:'Festa',tone:'sand',order:2},
 {id:'buffet',title:'Buffet',tone:'olive',order:3},
 {id:'musica',title:'Música',tone:'slate',order:4}
];
export const defaultPlanning=()=>({checklistColumns:structuredClone(DEFAULT_CHECKLIST_COLUMNS),checklistItems:[],godparents:[]});

const planningText=(value,max,required=false)=>{
 if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw new Error('Há um texto inválido no checklist ou nos padrinhos.');
 return required?value.trim():value;
};
const planningId=value=>{
 const id=planningText(value,200,true);
 if(['__proto__','prototype','constructor'].includes(id))throw new Error('Identificador inválido no planejamento.');
 return id;
};
const planningOrder=value=>{
 if(!Number.isInteger(value)||value<0||value>1e9)throw new Error('Ordem inválida no checklist.');
 return value;
};
const planningArray=(value,max,fallback)=>{
 if(value===undefined)return fallback;
 if(!Array.isArray(value)||value.length>max)throw new Error('Há registros inválidos no checklist ou nos padrinhos.');
 return value;
};
export const validChecklistDate=value=>{
 if(typeof value!=='string')return false;
 if(value==='')return true;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const [year,month,day]=value.split('-').map(Number),leap=year%4===0&&(year%100!==0||year%400===0);
 return year>=1&&month>=1&&month<=12&&day>=1&&day<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
};
const planningDate=value=>{
 const date=value===undefined?'':value;
 if(!validChecklistDate(date))throw new Error('Há uma data inválida no checklist. Use uma data existente no formato ano-mês-dia.');
 return date;
};
export const responsibleKey=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/\s+/g,' ').trim();
export function weddingToday(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const value=type=>parts.find(p=>p.type===type).value;
 return `${value('year')}-${value('month')}-${value('day')}`;
}
export function checklistTiming(task,today=weddingToday()){
 if(!task.dueDate)return {status:'undated',days:null};
 const days=Math.round((Date.parse(`${task.dueDate}T12:00:00Z`)-Date.parse(`${today}T12:00:00Z`))/86400000);
 return {status:days<0?'overdue':days===0?'today':days<=7?'soon':'later',days};
}
export function pendingChecklist(items,{responsible='all',from='',to=''}={}){
 return items.filter(t=>!t.done&&(responsible==='all'||(responsible==='unassigned'?!responsibleKey(t.responsible):responsible===`person:${responsibleKey(t.responsible)}`))&&(!from||t.dueDate&&t.dueDate>=from)&&(!to||t.dueDate&&t.dueDate<=to))
  .sort((a,b)=>(a.dueDate||'9999-99-99').localeCompare(b.dueDate||'9999-99-99')||a.order-b.order||a.title.localeCompare(b.title,'pt-BR')||a.id.localeCompare(b.id));
}

export function validatePlanning(value,guests){
 const clean=defaultPlanning(),columnIds=new Set(),itemIds=new Set(),roleIds=new Set(),assigned=new Set(),guestIds=new Set(guests.map(g=>g.id));
 clean.checklistColumns=planningArray(value.checklistColumns,40,clean.checklistColumns).map(c=>{
  const item={id:planningId(c?.id),title:planningText(c?.title,100,true),tone:planningText(c?.tone,30),order:planningOrder(c?.order)};
  if(columnIds.has(item.id)||!Object.hasOwn(CHECKLIST_TONES,item.tone))throw new Error('Grupo repetido ou cor inválida no checklist.');
  columnIds.add(item.id);return item;
 });
 clean.checklistItems=planningArray(value.checklistItems,5000,[]).map(t=>{
  const item={id:planningId(t?.id),columnId:planningId(t?.columnId),title:planningText(t?.title,300,true),notes:planningText(t?.notes,5000),done:t?.done,order:planningOrder(t?.order),dueDate:planningDate(t?.dueDate),responsible:planningText(t?.responsible===undefined?'':t.responsible,160).trim()};
  if(itemIds.has(item.id)||!columnIds.has(item.columnId)||typeof item.done!=='boolean')throw new Error('Item repetido, sem grupo ou com conclusão inválida no checklist.');
  itemIds.add(item.id);return item;
 });
 const legacy=guests.filter(g=>g.category==='compartilhados'&&g.subcategory==='padrinhos').map(g=>({id:g.id,guestId:g.id,partnerGuestId:'',side:g.side,status:'escolhido',notes:''}));
 clean.godparents=planningArray(value.godparents,1000,legacy).map(p=>{
  const item={id:planningId(p?.id),guestId:planningId(p?.guestId),partnerGuestId:planningText(p?.partnerGuestId,200),side:planningText(p?.side,20),status:planningText(p?.status,30),notes:planningText(p?.notes,5000)};
  if(roleIds.has(item.id)||!Object.hasOwn(GODPARENT_STATUS,item.status)||!['noivo','noiva','casal'].includes(item.side))throw new Error('Registro de padrinhos inválido ou repetido.');
  for(const id of [item.guestId,item.partnerGuestId].filter(Boolean)){
   if(!guestIds.has(id)||assigned.has(id))throw new Error('Cada padrinho deve estar na lista de convidados e aparecer uma única vez.');
   assigned.add(id);
  }
  roleIds.add(item.id);return item;
 });
 return clean;
}

export function reconcilePlanning(state){
 const ids=new Set(state.guests.map(g=>g.id));
 state.godparents=(state.godparents||[]).flatMap(p=>{
  const members=[p.guestId,p.partnerGuestId].filter(id=>id&&ids.has(id));
  return members.length?[{...p,guestId:members[0],partnerGuestId:members[1]||''}]:[];
 });
 const columns=state.checklistColumns||[],columnIds=new Set(columns.map(c=>c.id));
 const fallback=columns.slice().sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id))[0]?.id;
 if(fallback)for(const item of state.checklistItems||[])if(!columnIds.has(item.columnId))item.columnId=fallback;
 return state;
}

export const godparentForGuest=(state,guestId)=>(state.godparents||[]).find(p=>p.guestId===guestId||p.partnerGuestId===guestId);
export const godparentMembers=(state,entry)=>[entry.guestId,entry.partnerGuestId].filter(Boolean).map(id=>state.guests.find(g=>g.id===id)).filter(Boolean);

export function planGodparentPairs(state,selection,spareId){
 const members=p=>[p.guestId,p.partnerGuestId].filter(Boolean),old=state.godparents.find(p=>p.id===selection.id),item=structuredClone(selection),chosen=new Set(members(item));
 if(!item.guestId||members(item).length!==chosen.size)throw new Error('Escolha pessoas diferentes para a dupla.');
 if([...chosen].some(id=>!state.guests.some(g=>g.id===id)))throw new Error('Selecione convidados que continuem na lista.');
 const displaced=old?members(old).filter(id=>!chosen.has(id)):[],replacements=new Map();
 for(const slot of ['guestId','partnerGuestId']){
  const incoming=item[slot],source=godparentForGuest(state,incoming);
  if(!incoming||!source||source.id===item.id)continue;
  const matching=displaced.indexOf(old?.[slot]),index=matching>=0?matching:0;
  if(displaced.length)replacements.set(incoming,displaced.splice(index,1)[0]);
 }
 const entries=[],merged=[];
 for(const p of state.godparents){
  if(p.id===item.id){entries.push(item);continue;}
  const ids=members(p).map(id=>chosen.has(id)?replacements.get(id)||'':id).filter(Boolean);
  if(ids.length)entries.push({...p,guestId:ids[0],partnerGuestId:ids[1]||''});else merged.push(p);
 }
 if(!old)entries.push(item);
 if(displaced.length){
  if(!spareId||state.godparents.some(p=>p.id===spareId)||spareId===item.id)throw new Error('Não foi possível preservar o registro anterior. Reabra a edição.');
  entries.push({...old,id:spareId,guestId:displaced[0],partnerGuestId:displaced[1]||''});
 }
 const transferredNotes=merged.filter(p=>p.notes.trim()).map(p=>`Observações de ${godparentMembers(state,p).map(g=>g.name).join(' e ')}: ${p.notes}`);
 if(transferredNotes.length)item.notes=[item.notes,...transferredNotes].filter(Boolean).join('\n\n');
 if(item.notes.length>5000)throw new Error('As observações dos registros unidos ultrapassam 5.000 caracteres. Reduza os textos antes de unir.');
 if(entries.length>1000)throw new Error('A reorganização ultrapassaria 1.000 registros de padrinhos.');
 const validated=validatePlanning({...state,godparents:entries},state.guests).godparents;
 const changes=validated.filter(p=>{const before=state.godparents.find(x=>x.id===p.id);return !before||before.guestId!==p.guestId||before.partnerGuestId!==p.partnerGuestId;});
 return {entries:validated,changes,merged};
}

export function restoreGodparentLinks(state,removed,afterRemoval){
 for(const entry of removed){
  const current=state.godparents.find(p=>p.id===entry.id),after=afterRemoval.find(p=>p.id===entry.id);
  if(JSON.stringify(current??null)!==JSON.stringify(after??null))continue;
  const members=[entry.guestId,entry.partnerGuestId].filter(Boolean);
  if(members.some(id=>!state.guests.some(g=>g.id===id)||state.godparents.some(p=>p.id!==entry.id&&(p.guestId===id||p.partnerGuestId===id))))continue;
  const index=state.godparents.findIndex(p=>p.id===entry.id);
  if(index>=0)state.godparents[index]=structuredClone(entry);else state.godparents.push(structuredClone(entry));
 }
 return state;
}
