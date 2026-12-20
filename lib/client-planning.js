const planningView={godparentSide:'all'};
let draggedTaskId='',planningGuestReturn=null;
const sortedChecklistColumns=()=>state.checklistColumns.slice().sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
const nextChecklistOrder=columnId=>Math.max(-1,...state.checklistItems.filter(t=>t.columnId===columnId).map(t=>t.order))+1;
const godparentBadge=g=>{
 const p=godparentForGuest(state,g.id);
 return p?`<button class="guest-godparent-badge" data-plan-action="edit-godparent" data-id="${esc(p.id)}" title="Abrir o registro de padrinhos">Padrinhos · ${esc(GODPARENT_STATUS[p.status])}</button>`:'';
};
function renderPlanningChrome(){
 const pending=number(state.checklistItems.filter(t=>!t.done).length);
 $('nav-checklist-count').textContent=pending;$('nav-home-count').textContent=pending;
 $('nav-godparents-count').textContent=number(state.godparents.reduce((n,p)=>n+godparentMembers(state,p).length,0));
}
function checklistResponsibles(includeCouple=false){
 const names=new Map();
 for(const value of [...(includeCouple?[state.settings.groom,state.settings.bride]:[]),...state.checklistItems.map(t=>t.responsible)]){
  const name=String(value||'').trim(),key=responsibleKey(name);if(key&&!names.has(key))names.set(key,name);
 }
 return [...names].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
}
function checklistDeadline(task,today=weddingToday()){
 if(task.done)return '';
 const timing=checklistTiming(task,today);
 if(timing.status==='overdue')return `<span class="pill red">Atrasado · há ${-timing.days} ${timing.days===-1?'dia':'dias'}</span>`;
 if(timing.status==='today')return '<span class="pill rose">Hoje</span>';
 if(timing.status==='soon')return `<span class="pill green">Em ${timing.days} ${timing.days===1?'dia':'dias'}</span>`;
 return '';
}
function renderHome(){
 const today=weddingToday(),pending=pendingChecklist(state.checklistItems),timings=pending.map(t=>checklistTiming(t,today));
 $('home-summary').innerHTML=metric('Pendentes',number(pending.length),'Todos os itens do Checklist','checklist',true)+metric('Atrasadas',number(timings.filter(t=>t.status==='overdue').length),'Precisam de atenção','clock')+metric('Para hoje',number(timings.filter(t=>t.status==='today').length),'Prazos do dia','calendar')+metric('Próximos 7 dias',number(timings.filter(t=>t.status==='soon').length),'Depois de hoje','calendar');
 const select=$('home-responsible'),previous=select.value||'all',names=checklistResponsibles();
 if(previous.startsWith('person:')&&!names.some(([key])=>`person:${key}`===previous))names.push([previous.slice(7),select.selectedOptions?.[0]?.textContent||previous.slice(7)]);
 select.innerHTML='<option value="all">Todos os responsáveis</option><option value="unassigned">Sem responsável</option>'+names.map(([key,name])=>`<option value="${esc('person:'+key)}">${esc(name)}</option>`).join('');select.value=previous;
 const from=$('home-date-from').value,to=$('home-date-to').value,invalid=!validChecklistDate(from)||!validChecklistDate(to)||from&&to&&from>to;
 $('home-date-from').setAttribute('aria-invalid',String(!!invalid));$('home-date-to').setAttribute('aria-invalid',String(!!invalid));
 const filtered=invalid?[]:pendingChecklist(state.checklistItems,{responsible:select.value,from,to});
 $('home-results-count').textContent=`${number(filtered.length)} de ${number(pending.length)} ${pending.length===1?'pendência':'pendências'}`;
 const active=select.value!=='all'||from||to;
 $('home-pending-list').innerHTML=invalid?'<div class="home-date-error" role="alert">Escolha datas válidas e uma data final igual ou posterior à data inicial.</div>':filtered.length?`<ul class="home-task-list">${filtered.map(t=>homePendingRow(t,today)).join('')}</ul>`:`<div class="empty"><div class="empty-art">${icon(active?'search':state.checklistItems.length?'check':'checklist')}</div><h2>${active?'Nenhuma pendência neste filtro':state.checklistItems.length?'Tudo em dia por aqui':'Vamos dar o primeiro passo?'}</h2><p>${active?'Altere o responsável ou o período para encontrar outras pendências.':state.checklistItems.length?'Todas as tarefas do Checklist foram concluídas. As novas pendências aparecerão aqui automaticamente.':'Adicionem itens ao Checklist, com data e responsável, para acompanhar os próximos passos nesta página.'}</p><button class="btn${active||state.checklistItems.length?' secondary':''}" ${active?'data-plan-action="clear-home-filters"':state.checklistItems.length?'data-page="checklist"':'data-plan-action="add-task"'}>${active?'Limpar filtros':state.checklistItems.length?'Ver Checklist':'Adicionar primeira pendência'}</button></div>`;
}
function homePendingRow(task,today){
 const column=state.checklistColumns.find(c=>c.id===task.columnId),timing=checklistTiming(task,today);
 return `<li class="home-task-row${timing.status==='overdue'?' is-overdue':''}"><input class="planning-check" type="checkbox" id="home-task-check-${esc(task.id)}" data-task-check="${esc(task.id)}"><div class="home-task-main"><label for="home-task-check-${esc(task.id)}">${esc(task.title)}</label><span class="home-task-group">${icon('columns')}${esc(column?.title||'Checklist')}</span>${task.notes?`<p class="home-task-notes">${esc(task.notes)}</p>`:''}</div><div class="home-task-date"><span class="home-detail-label">Data limite</span>${task.dueDate?`<time datetime="${esc(task.dueDate)}">${esc(dateLabel(task.dueDate))}</time>`:'<span class="home-unset">Sem data</span>'}${checklistDeadline(task,today)}</div><div class="home-task-responsible"><span class="home-detail-label">Responsável</span><span${task.responsible?'':' class="home-unset"'}>${esc(task.responsible||'A definir')}</span></div><button class="btn secondary small" data-plan-action="edit-task" data-id="${esc(task.id)}" aria-label="Editar ${esc(task.title)}">${icon('edit')}Editar</button></li>`;
}
function clearHomeFilters(){
 $('home-responsible').value='all';$('home-date-from').value='';$('home-date-to').value='';renderHome();
}
function renderChecklist(){
 const items=state.checklistItems,done=items.filter(t=>t.done).length,progress=items.length?done/items.length*100:0,q=normalize($('checklist-search').value),filter=$('checklist-filter').value;
 $('checklist-summary').innerHTML=`<div class="planning-stat"><strong>${number(items.length)}</strong> itens</div><div class="planning-stat"><strong>${number(items.length-done)}</strong> pendentes</div><div class="planning-stat"><strong>${number(done)}</strong> concluídos</div><div class="progress-group"><div class="progress" role="progressbar" aria-label="Progresso do checklist" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress)}"><div class="progress-fill" style="width:${progress}%"></div></div><span class="capacity-text">${Math.round(progress)}% pronto</span></div>`;
 $('checklist-add-task').disabled=!state.checklistColumns.length;
 const board=$('checklist-board'),scroll=board.scrollLeft;
 if(!state.checklistColumns.length){board.innerHTML=`<div class="panel" style="width:100%"><div class="empty"><div class="empty-art">${icon('columns')}</div><h2>Comecem por um grupo</h2><p>Crie uma coluna para decoração, cerimônia, lua de mel ou qualquer parte do planejamento.</p><button class="btn" data-plan-action="add-column">${icon('plus')}Criar grupo</button></div></div>`;return;}
 const examples={decoracao:'Flores, mesa do bolo, iluminação…',igreja:'Documentos, cerimônia, celebrante…',festa:'Local, horários, lembrancinhas…',buffet:'Cardápio, bebidas, equipe…',musica:'Cerimônia, banda, DJ…'};
 board.innerHTML=sortedChecklistColumns().map(c=>{
  const all=items.filter(t=>t.columnId===c.id),completed=all.filter(t=>t.done).length;
  const visible=all.filter(t=>(filter==='all'||(filter==='done'?t.done:!t.done))&&(!q||normalize(`${c.title} ${t.title} ${t.notes} ${t.responsible||''} ${t.dueDate||''}`).includes(q))).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
  return `<section class="kanban-column" data-column-id="${esc(c.id)}" data-tone="${esc(c.tone)}" aria-label="${esc(c.title)}"><div class="kanban-column-head"><div class="kanban-column-heading"><h2>${esc(c.title)}</h2><div class="kanban-column-actions"><button class="icon-btn" data-plan-action="edit-column" data-id="${esc(c.id)}" title="Editar grupo" aria-label="Editar ${esc(c.title)}">${icon('edit')}</button><button class="icon-btn remove" data-plan-action="delete-column" data-id="${esc(c.id)}" title="Remover grupo" aria-label="Remover ${esc(c.title)}">${icon('trash')}</button></div></div><div class="kanban-column-meta"><span>${completed} de ${all.length} concluídos</span><span>${all.length-completed} pendentes</span></div><div class="mini-track"><div style="width:${all.length?completed/all.length*100:0}%"></div></div></div><div class="kanban-cards">${visible.length?visible.map(taskCard).join(''):all.length?`<div class="kanban-empty">Nenhum item neste filtro.<span>Altere a busca ou a conclusão para ver os outros itens.</span></div>`:`<button class="kanban-empty" data-plan-action="add-task" data-column="${esc(c.id)}">O que não pode faltar?<span>${esc(examples[c.id]||'Ideias, decisões e detalhes deste grupo.')}</span></button>`}</div><button class="kanban-add" data-plan-action="add-task" data-column="${esc(c.id)}">${icon('plus')}Adicionar item</button></section>`;
 }).join('');
 board.scrollLeft=scroll;
}
function taskCard(t){
 return `<article class="task-card${t.done?' is-done':''}" draggable="true" data-task-id="${esc(t.id)}"><div class="task-main"><input class="planning-check" type="checkbox" id="task-check-${esc(t.id)}" data-task-check="${esc(t.id)}" ${t.done?'checked':''}><label for="task-check-${esc(t.id)}">${esc(t.title)}</label></div><div class="task-meta"><span>${icon('calendar')}${t.dueDate?`<time datetime="${esc(t.dueDate)}">${esc(dateLabel(t.dueDate))}</time>`:'Sem data'}</span><span>${icon('users')}${esc(t.responsible||'Responsável a definir')}</span>${checklistDeadline(t)}</div>${t.notes?`<p class="task-note">${esc(t.notes)}</p>`:''}<div class="task-card-footer"><span>${t.done?'Concluído':'Pendente'}</span><div class="task-actions"><button class="icon-btn" data-plan-action="edit-task" data-id="${esc(t.id)}" title="Editar ou mover item" aria-label="Editar ${esc(t.title)}">${icon('edit')}</button><button class="icon-btn remove" data-plan-action="delete-task" data-id="${esc(t.id)}" title="Remover item" aria-label="Remover ${esc(t.title)}">${icon('trash')}</button></div></div></article>`;
}
function openChecklistColumn(id=''){
 const old=state.checklistColumns.find(c=>c.id===id),f=$('checklist-column-form');
 if(id&&!old){toast('Este grupo já foi removido.',true);return;}
 if(!id&&state.checklistColumns.length>=40){toast('Vocês podem ter até 40 grupos.',true);return;}
 f.reset();f.dataset.baseline=JSON.stringify(old||null);f.elements.id.value=id;f.elements.title.value=old?.title||'';f.elements.tone.value=old?.tone||'sage';
 $('checklist-column-title').textContent=old?'Editar grupo':'Novo grupo';modal('checklist-column-dialog');f.elements.title.focus();
}
function submitChecklistColumn(event){
 event.preventDefault();const f=$('checklist-column-form'),id=f.elements.id.value,title=f.elements.title.value.trim(),index=state.checklistColumns.findIndex(c=>c.id===id);
 if(!title){toast('Dê um nome ao grupo.',true);return;}
 if(id&&index<0){toast('Este grupo foi removido. Crie um novo grupo.',true);return;}
 if(!id&&state.checklistColumns.length>=40){toast('Vocês podem ter até 40 grupos.',true);return;}
 const edited={id:id||uid(),title,tone:f.elements.tone.value,order:index>=0?state.checklistColumns[index].order:Math.max(-1,...state.checklistColumns.map(c=>c.order))+1};
 if(index>=0)state.checklistColumns[index]=mergeEditedRecord(state.checklistColumns[index],JSON.parse(f.dataset.baseline),edited);else state.checklistColumns.push(edited);
 $('checklist-column-dialog').close();changed(index>=0?'Grupo atualizado.':'Grupo criado.');
}
function deleteChecklistColumn(id){
 const c=state.checklistColumns.find(c=>c.id===id);if(!c)return;
 const items=state.checklistItems.filter(t=>t.columnId===id),others=sortedChecklistColumns().filter(c=>c.id!==id);
 if(items.length&&!others.length){toast('Crie outro grupo para receber os itens antes de remover este.',true);return;}
 const move=items.length?`<div class="field" style="margin-top:17px"><label for="checklist-delete-target">Mover os ${items.length} itens para</label><select id="checklist-delete-target">${others.map(c=>`<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('')}</select></div>`:'';
 askConfirm('Remover grupo?',`<p>Remover o grupo <strong>${esc(c.title)}</strong>?${items.length?' Seus itens continuarão no checklist.':''}</p>${move}`,'Remover grupo',()=>{
  const target=$('checklist-delete-target')?.value||state.checklistColumns.find(c=>c.id!==id)?.id;
  if(state.checklistItems.some(t=>t.columnId===id)&&!state.checklistColumns.some(c=>c.id===target)){toast('Escolha outro grupo para receber os itens.',true);return;}
  let order=target?nextChecklistOrder(target):0;
  state.checklistItems.forEach(t=>{if(t.columnId===id){t.columnId=target;t.order=order++;}});
  state.checklistColumns=state.checklistColumns.filter(c=>c.id!==id);changed('Grupo removido.');
 },true);
}
function openChecklistTask(id='',columnId=''){
 const old=state.checklistItems.find(t=>t.id===id),f=$('checklist-task-form');
 if(id&&!old){toast('Este item já foi removido.',true);return;}
 if(!state.checklistColumns.length){openChecklistColumn();return;}
 if(!id&&state.checklistItems.length>=5000){toast('O checklist chegou a 5.000 itens.',true);return;}
 f.reset();f.dataset.baseline=JSON.stringify(old||null);f.elements.id.value=id;f.elements.title.value=old?.title||'';f.elements.notes.value=old?.notes||'';f.elements.done.checked=old?.done||false;f.elements.dueDate.value=old?.dueDate||'';f.elements.responsible.value=old?.responsible||'';
 $('checklist-responsible-options').innerHTML=checklistResponsibles(true).map(([,name])=>`<option value="${esc(name)}"></option>`).join('');
 f.elements.columnId.innerHTML=sortedChecklistColumns().map(c=>`<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('');
 f.elements.columnId.value=old?.columnId||columnId||sortedChecklistColumns()[0].id;
 $('checklist-task-title').textContent=old?'Editar item':'Adicionar item';modal('checklist-task-dialog');f.elements.title.focus();
}
function submitChecklistTask(event){
 event.preventDefault();const f=$('checklist-task-form'),id=f.elements.id.value,title=f.elements.title.value.trim(),columnId=f.elements.columnId.value,index=state.checklistItems.findIndex(t=>t.id===id);
 if(!title||!state.checklistColumns.some(c=>c.id===columnId)){toast('Preencha o item e escolha um grupo existente.',true);return;}
 if(id&&index<0){toast('Este item foi removido. Crie outro item.',true);return;}
 if(!id&&state.checklistItems.length>=5000){toast('O checklist chegou a 5.000 itens.',true);return;}
 if(!validChecklistDate(f.elements.dueDate.value)){toast('Escolha uma data válida para o item.',true);return;}
 const old=index>=0?state.checklistItems[index]:null,baseline=JSON.parse(f.dataset.baseline||'null'),edited={id:id||uid(),title,columnId,notes:f.elements.notes.value.trim(),done:f.elements.done.checked,order:old?(baseline?.order??old.order):nextChecklistOrder(columnId),dueDate:f.elements.dueDate.value,responsible:f.elements.responsible.value.trim()};
 if(old){const merged=mergeEditedRecord(old,baseline,edited);if(columnId!==baseline?.columnId)merged.order=nextChecklistOrder(merged.columnId);state.checklistItems[index]=merged;}else state.checklistItems.push(edited);
 $('checklist-task-dialog').close();changed(old?'Item atualizado.':'Item adicionado.');
}
function deleteChecklistTask(id){
 const task=state.checklistItems.find(t=>t.id===id);if(!task)return;
 askConfirm('Remover item?',`<p>Remover <strong>${esc(task.title)}</strong> do checklist?</p>`,'Remover',()=>{
  const removed=structuredClone(task);state.checklistItems=state.checklistItems.filter(t=>t.id!==id);changed();
  toast('Item removido.',false,()=>{if(state.checklistItems.some(t=>t.id===id))return;if(!state.checklistColumns.some(c=>c.id===removed.columnId)){removed.columnId=sortedChecklistColumns()[0]?.id;if(!removed.columnId){toast('Crie um grupo para restaurar este item.',true);return;}}state.checklistItems.push(removed);changed('Item restaurado.');});
 },true);
}
function moveChecklistTask(id,columnId){
 const item=state.checklistItems.find(t=>t.id===id);
 if(!item||item.columnId===columnId||!state.checklistColumns.some(c=>c.id===columnId))return;
 item.order=nextChecklistOrder(columnId);item.columnId=columnId;changed('Item movido para outro grupo.');
}
const godparentStatusPill=status=>`<span class="pill ${status==='confirmado'?'green':status==='convidado'?'rose':status==='escolhido'?'':'gray'}">${esc(GODPARENT_STATUS[status])}</span>`;
function renderGodparents(){
 const entries=state.godparents,people=entries.reduce((n,p)=>n+godparentMembers(state,p).length,0),invited=entries.filter(p=>['convidado','confirmado'].includes(p.status)).reduce((n,p)=>n+godparentMembers(state,p).length,0),confirmed=entries.filter(p=>p.status==='confirmado').reduce((n,p)=>n+godparentMembers(state,p).length,0);
 $('godparents-summary').innerHTML=metric('Pessoas',number(people),'Sem duplicar convidados','heart')+metric('Duplas',number(entries.filter(p=>p.partnerGuestId).length),'Também podem ser individuais','users')+metric('Convites enviados',number(invited),'Inclui quem já confirmou','mail')+metric('Confirmados',number(confirmed),'Como padrinhos / madrinhas','check',true);
 document.querySelectorAll('#godparents-side-filter button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.side===planningView.godparentSide)));
 const q=normalize($('godparents-search').value),status=$('godparents-status').value;
 const filtered=entries.filter(p=>(planningView.godparentSide==='all'||planningView.godparentSide===p.side)&&(status==='all'||status===p.status)&&(!q||normalize([...godparentMembers(state,p).flatMap(g=>[g.name,g.group]),p.notes,SIDES[p.side]].join(' ')).includes(q))).sort((a,b)=>(godparentMembers(state,a)[0]?.name||'').localeCompare(godparentMembers(state,b)[0]?.name||'','pt-BR'));
 $('godparents-list').innerHTML=filtered.length?`<div class="godparents-grid">${filtered.map(godparentCard).join('')}</div>`:`<div class="panel"><div class="empty"><div class="empty-art">${icon(entries.length?'search':'heart')}</div><h2>${entries.length?'Nenhum padrinho neste filtro':'Quem vocês querem ao lado?'}</h2><p>${entries.length?'Altere a busca, o lado ou a etapa para ver os outros registros.':'Escolham os padrinhos entre os convidados. Vocês podem registrar uma pessoa ou uma dupla e acompanhar o convite.'}</p><button class="btn${entries.length?' secondary':''}" data-plan-action="${entries.length?'clear-godparents-filters':'add-godparent'}">${entries.length?'Limpar filtros':'Escolher os primeiros padrinhos'}</button></div></div>`;
}
function godparentCard(p){
 const guests=godparentMembers(state,p);
 const avatar=g=>`<span class="avatar ${g.side==='noiva'?'bride':g.side==='casal'?'couple':''}">${esc(g.name.split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0]).join('').toUpperCase())}</span>`;
 return `<article class="godparent-card"><div class="godparent-card-main"><div class="godparent-card-head"><div class="godparent-avatars">${guests.map(avatar).join('')}</div>${godparentStatusPill(p.status)}</div><div class="godparent-names">${guests.map((g,i)=>`${i?'<span class="godparent-amp">&amp;</span>':''}<button class="godparent-name" data-plan-action="edit-godparent-guest" data-id="${esc(g.id)}" title="Editar dados de ${esc(g.name)}">${esc(g.name)}</button>`).join('')}</div><span class="pill gray">${SIDES[p.side]} · ${guests.length===2?'dupla':'individual'}</span>${guests.map(g=>`<div class="godparent-presence"><span>${esc(g.name)} na lista:</span>${statusPill(g.status)}</div>`).join('')}${p.notes?`<p class="godparent-notes">${esc(p.notes)}</p>`:''}</div><div class="godparent-card-footer"><button class="btn secondary small" data-plan-action="edit-godparent" data-id="${esc(p.id)}">${icon('edit')}${p.partnerGuestId?'Editar dupla':'Editar padrinho/madrinha'}</button><button class="icon-btn remove" data-plan-action="delete-godparent" data-id="${esc(p.id)}" aria-label="Remover ${esc(guests.map(g=>g.name).join(' e '))} dos padrinhos" title="Remover dos padrinhos">${icon('trash')}</button></div></article>`;
}
function fillGodparentChoices(){
 const f=$('godparent-form'),q=normalize($('godparent-guest-search').value),currentId=f.elements.id.value;
 const picks={guestId:f.elements.guestId.value,partnerGuestId:f.elements.partnerGuestId.value};
 for(const slot of ['guestId','partnerGuestId']){
  const other=slot==='guestId'?picks.partnerGuestId:picks.guestId,select=f.elements[slot];
  select.innerHTML=`<option value="">${slot==='guestId'?'Selecione uma pessoa':'Sem dupla · registro individual'}</option>`+state.guests.filter(g=>g.id===picks[slot]||!q||normalize(`${g.name} ${g.group} ${SIDES[g.side]}`).includes(q)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(g=>{
   const role=godparentForGuest(state,g.id),used=role&&role.id!==currentId;
   const partner=used?godparentMembers(state,role).find(member=>member.id!==g.id):null;
   return `<option value="${esc(g.id)}" ${g.id===other?'disabled':''}>${esc(g.name)} · ${SIDES[g.side]}${g.group?` · ${esc(g.group)}`:''}${used?partner?` · dupla com ${esc(partner.name)}`:' · padrinho/madrinha individual':''}</option>`;
  }).join('');
  select.value=picks[slot];
 }
 renderGodparentPairing();
}
function godparentFormItem(){
 const f=$('godparent-form'),edited={id:f.elements.id.value||f.dataset.entryId,guestId:f.elements.guestId.value,partnerGuestId:f.elements.partnerGuestId.value,side:f.elements.side.value,status:f.elements.status.value,notes:f.elements.notes.value.trim()},old=state.godparents.find(p=>p.id===edited.id);
 return old?mergeEditedRecord(old,JSON.parse(f.dataset.baseline||'null'),edited):edited;
}
function renderGodparentPairing(){
 const preview=$('godparent-pairing-preview'),f=$('godparent-form');preview.hidden=true;preview.innerHTML='';f.dataset.pairingError='';
 if(!f.elements.guestId.value)return;
 try{
  const plan=planGodparentPairs(state,godparentFormItem(),f.dataset.spareId);
  if(!plan.changes.length&&!plan.merged.length)return;
  preview.innerHTML=`<h3>As duplas ficarão assim</h3><ul>${plan.changes.map(p=>{const before=state.godparents.find(x=>x.id===p.id),names=godparentMembers(state,p).map(g=>g.name).join(' + ');return `<li><strong>${esc(names)}</strong><span>${p.partnerGuestId?'Dupla':'Individual'}${before?` · antes: ${esc(godparentMembers(state,before).map(g=>g.name).join(' + '))}`:''}</span></li>`;}).join('')}</ul><p>${plan.merged.length?'As seleções unidas passam a usar a etapa de convite escolhida acima. As observações são reunidas no novo registro.':'Os registros reorganizados mantêm suas etapas de convite e observações.'}</p>`;preview.hidden=false;
 }catch(error){preview.innerHTML=`<p class="pairing-error">${esc(error.message)}</p>`;preview.hidden=false;f.dataset.pairingError=error.message;}
}
function openGodparent(id='',draft={}){
 const existing=state.godparents.find(p=>p.id===id),f=$('godparent-form');
 if(id&&!existing){toast('Este registro foi removido. Escolha os padrinhos novamente.',true);return;}
 const guest=state.guests.find(g=>g.id===draft.guestId),value={id:'',guestId:'',partnerGuestId:'',side:guest?.side||'casal',status:'escolhido',notes:'',...existing,...draft};
 f.reset();f.dataset.baseline=JSON.stringify(draft._baseline??existing??null);f.dataset.sideTouched='false';
 f.dataset.entryId=draft._entryId||existing?.id||uid();f.dataset.spareId=draft._spareId||uid();f.dataset.pairsBaseline=JSON.stringify(draft._pairsBaseline??state.godparents.map(p=>({id:p.id,guestId:p.guestId,partnerGuestId:p.partnerGuestId})));
 ['id','side','status','notes'].forEach(key=>f.elements[key].value=value[key]);
 $('godparent-guest-search').value='';
 for(const slot of ['guestId','partnerGuestId']){const g=state.guests.find(g=>g.id===value[slot]);f.elements[slot].innerHTML=`<option value=""></option>${g?`<option value="${esc(g.id)}">${esc(g.name)}</option>`:''}`;f.elements[slot].value=g?.id||'';}
 fillGodparentChoices();$('godparent-dialog-title').textContent=existing?'Editar dupla de padrinhos':'Escolher padrinhos';modal('godparent-dialog');(value.guestId?f.elements.partnerGuestId:$('godparent-guest-search')).focus();
}
function godparentDraft(){
 const f=$('godparent-form'),draft={_baseline:JSON.parse(f.dataset.baseline||'null'),_pairsBaseline:JSON.parse(f.dataset.pairsBaseline),_entryId:f.dataset.entryId,_spareId:f.dataset.spareId};
 for(const key of ['id','guestId','partnerGuestId','side','status','notes'])draft[key]=f.elements[key].value;
 return draft;
}
function submitGodparent(event){
 event.preventDefault();const f=$('godparent-form'),id=f.elements.id.value,index=state.godparents.findIndex(p=>p.id===id);
 if(id&&index<0){toast('Este registro foi removido. Reabra o cadastro.',true);return;}
 try{
  const item=godparentFormItem(),plan=planGodparentPairs(state,item,f.dataset.spareId),baseline=JSON.parse(f.dataset.pairsBaseline),chosen=[item.guestId,item.partnerGuestId].filter(Boolean),affected=new Set([id||f.dataset.entryId,...plan.changes.map(p=>p.id),...plan.merged.map(p=>p.id),...baseline.filter(p=>chosen.includes(p.guestId)||chosen.includes(p.partnerGuestId)).map(p=>p.id)]);
  for(const recordId of affected){const before=baseline.find(p=>p.id===recordId),current=state.godparents.find(p=>p.id===recordId);if((before?.guestId||'')!==(current?.guestId||'')||(before?.partnerGuestId||'')!==(current?.partnerGuestId||'')){toast('Uma das duplas mudou enquanto você editava. Reabra a edição para conferir a troca.',true);return;}}
  state.godparents=plan.entries;$('godparent-dialog').close();changed(id?'Duplas de padrinhos atualizadas.':'Padrinhos registrados na lista.');
 }catch(error){toast(error.message,true);renderGodparentPairing();}
}
function deleteGodparent(id){
 const p=state.godparents.find(p=>p.id===id);if(!p)return;
 askConfirm('Remover dos padrinhos?',`<p>Remover <strong>${esc(godparentMembers(state,p).map(g=>g.name).join(' e '))}</strong> desta seleção? Essas pessoas continuarão na lista de convidados.</p>`,'Remover seleção',()=>{state.godparents=state.godparents.filter(p=>p.id!==id);changed('Seleção de padrinhos removida.');},true);
}
function beginGodparentGuest(slot){
 const draft=godparentDraft();planningGuestReturn={draft,slot};$('godparent-dialog').close();openGuest('',{side:draft.side,category:'outros',subcategory:'outros'});
}
function resumeGodparentGuest(guestId=''){
 const returning=planningGuestReturn;if(!returning)return;planningGuestReturn=null;
 if(guestId)returning.draft[returning.slot]=guestId;
 requestAnimationFrame(()=>openGodparent(returning.draft.id,returning.draft));
}
function registerGuestAsGodparent(guest,original=null){
 if(planningGuestReturn||guest.inheritClassification||state.godparents.length>=1000||guest.category!=='compartilhados'||guest.subcategory!=='padrinhos'||original?.category==='compartilhados'&&original?.subcategory==='padrinhos'||godparentForGuest(state,guest.id))return;
 state.godparents.push({id:uid(),guestId:guest.id,partnerGuestId:'',side:guest.side,status:'escolhido',notes:''});
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-plan-action]');if(!b||b.disabled)return;$('file-menu').open=false;
 const id=b.dataset.id;
 switch(b.dataset.planAction){
  case 'add-column':openChecklistColumn();break;
  case 'edit-column':openChecklistColumn(id);break;
  case 'delete-column':deleteChecklistColumn(id);break;
  case 'add-task':openChecklistTask('',b.dataset.column);break;
  case 'edit-task':openChecklistTask(id);break;
  case 'delete-task':deleteChecklistTask(id);break;
  case 'clear-home-filters':clearHomeFilters();break;
  case 'add-godparent':openGodparent();break;
  case 'edit-godparent':openGodparent(id);break;
  case 'delete-godparent':deleteGodparent(id);break;
  case 'make-godparent':{const p=godparentForGuest(state,id);if(p)openGodparent(p.id);else openGodparent('',{guestId:id});break;}
  case 'edit-godparent-guest':openGuest(id);break;
  case 'new-godparent-guest':beginGodparentGuest(b.dataset.slot);break;
  case 'godparents-side':planningView.godparentSide=b.dataset.side;renderGodparents();break;
  case 'clear-godparents-filters':planningView.godparentSide='all';$('godparents-search').value='';$('godparents-status').value='all';renderGodparents();break;
 }
});
document.addEventListener('change',event=>{
 const id=event.target.dataset.taskCheck;if(!id)return;
 const item=state.checklistItems.find(t=>t.id===id);if(!item)return;
 const focusId=event.target.id,fromHome=view.page==='home';item.done=event.target.checked;changed();
 if(fromHome){$('home-pending-list').querySelector('[data-task-check]')?.focus({preventScroll:true});}else $(focusId||'task-check-'+id)?.focus({preventScroll:true});
});
$('checklist-column-form').addEventListener('submit',submitChecklistColumn);
$('checklist-task-form').addEventListener('submit',submitChecklistTask);
$('godparent-form').addEventListener('submit',submitGodparent);
$('checklist-search').addEventListener('input',renderChecklist);$('checklist-filter').addEventListener('change',renderChecklist);
$('home-responsible').addEventListener('change',renderHome);
for(const id of ['home-date-from','home-date-to'])$(id).addEventListener('input',renderHome);
$('godparents-search').addEventListener('input',renderGodparents);$('godparents-status').addEventListener('change',renderGodparents);
$('godparent-guest-search').addEventListener('input',fillGodparentChoices);
for(const id of ['godparent-guest','godparent-partner'])$(id).addEventListener('change',()=>{
 const f=$('godparent-form');if(id==='godparent-guest'&&f.dataset.sideTouched!=='true'){const g=state.guests.find(g=>g.id===f.elements.guestId.value);if(g)f.elements.side.value=g.side;}fillGodparentChoices();
});
$('godparent-side').addEventListener('change',()=>{$('godparent-form').dataset.sideTouched='true';renderGodparentPairing();});
$('godparent-status').addEventListener('change',renderGodparentPairing);$('godparent-notes').addEventListener('input',renderGodparentPairing);
$('guest-dialog').addEventListener('close',()=>{if(planningGuestReturn)resumeGodparentGuest();});
$('checklist-board').addEventListener('dragstart',event=>{
 const card=event.target.closest('[data-task-id]');if(!card||!event.dataTransfer)return;
 draggedTaskId=card.dataset.taskId;event.dataTransfer.setData('text/plain',draggedTaskId);event.dataTransfer.effectAllowed='move';card.classList.add('is-dragging');
});
$('checklist-board').addEventListener('dragover',event=>{
 const column=event.target.closest('[data-column-id]');if(!column||!draggedTaskId)return;
 event.preventDefault();event.dataTransfer.dropEffect='move';document.querySelectorAll('.is-drop-target').forEach(el=>el.classList.remove('is-drop-target'));column.classList.add('is-drop-target');
});
$('checklist-board').addEventListener('drop',event=>{
 const column=event.target.closest('[data-column-id]');if(!column||!draggedTaskId)return;
 event.preventDefault();const id=draggedTaskId;draggedTaskId='';document.querySelectorAll('.is-drop-target,.is-dragging').forEach(el=>el.classList.remove('is-drop-target','is-dragging'));moveChecklistTask(id,column.dataset.columnId);
});
$('checklist-board').addEventListener('dragend',()=>{draggedTaskId='';document.querySelectorAll('.is-drop-target,.is-dragging').forEach(el=>el.classList.remove('is-drop-target','is-dragging'));if(view.page==='checklist')renderChecklist();});
