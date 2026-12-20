function guestRelationshipLines(guest){
 const links=guestRelationships(state.guests,guest.id);
 return links.map(link=>`<button class="guest-relationship-link" data-action="edit-relationship" data-owner="${esc(link.ownerId)}" data-viewer="${esc(guest.id)}" aria-label="Editar vínculo entre ${esc(guest.name)} e ${esc(link.other.name)}">${icon('link')}<span>${esc(link.relation)} · ${esc(link.other.name)}</span></button>`).join('')||(!guest.linkedId&&guest.relation?`<div class="text-small">${esc(guest.relation)}</div>`:'');
}
function renderGuestConnections(){
 const id=$('guest-form').elements.id.value,links=guestRelationships(state.guests,id);
 $('guest-connections').hidden=!links.length;
 $('guest-connections-list').innerHTML=links.map(link=>`<div class="guest-connection-row"><div><strong>${esc(link.relation)} · ${esc(link.other.name)}</strong><p>Em ${esc(link.other.name)}: ${esc(link.otherRelation)}.</p></div><div class="actions"><button type="button" class="icon-btn" data-action="edit-relationship" data-owner="${esc(link.ownerId)}" data-viewer="${esc(id)}" title="Editar vínculo" aria-label="Editar vínculo com ${esc(link.other.name)}">${icon('edit')}</button><button type="button" class="icon-btn remove" data-action="remove-relationship" data-owner="${esc(link.ownerId)}" data-viewer="${esc(id)}" title="Remover vínculo dos dois convidados" aria-label="Remover vínculo com ${esc(link.other.name)}">${icon('trash')}</button></div></div>`).join('');
}
function updateGuestRelationshipPreview(){
 const f=$('guest-form'),target=state.guests.find(g=>g.id===f.elements.linkedId.value),relation=f.elements.relation.value;
 const inverse=f.elements.inverseRelation.value.trim()||inverseGuestRelation(relation);
 f.elements.inverseRelation.placeholder=`Automático: ${inverseGuestRelation(relation)}`;
 $('guest-inverse-hint').textContent=target?`No cadastro de ${target.name} aparecerá: ${inverse} · ${f.elements.name.value.trim()||'este convidado'}.`:'Escolha o outro convidado. O nome do vínculo no outro cadastro pode ser ajustado aqui.';
}
function syncGuestClassFields(mode='keep'){
 const f=$('guest-form'),target=state.guests.find(g=>g.id===f.elements.linkedId.value);
 if(f.dataset.groupDraft!==undefined&&f.elements.group.value!==f.dataset.groupDraft)f.dataset.inheritGroup='false';
 if(mode!=='keep')f.dataset.inheritClass=String(!!target&&inheritsGuestClass(f.elements.relation.value));
 const inherited=f.dataset.inheritClass==='true'&&!!target;
 if(inherited){f.elements.side.value=target.side;populateGuestCategories('guest',target.category,target.subcategory);if(f.dataset.inheritGroup!=='false')f.elements.group.value=target.group;}
 f.dataset.groupDraft=f.elements.group.value;
 for(const key of GUEST_CLASS_FIELDS)f.elements[key].disabled=inherited&&key!=='group';
 $('guest-group-hint').textContent=inherited&&f.dataset.inheritGroup!=='false'?`Grupo sugerido por ${target.name}. Você pode escolher outro grupo para esta pessoa.`:'Digite uma família/grupo ou escolha uma das sugestões. O grupo pode ser definido para qualquer convidado.';
 $('guest-classification-hint').hidden=!inherited;
 $('guest-classification-hint').textContent=inherited?`Mesma classificação de ${target.name}: ${SIDES[target.side]} · ${catInfo(target)?.label} · ${subLabel(target)}. Se a classificação dele(a) mudar, esta pessoa acompanhará.`:'';
 updateGuestRelationshipPreview();
}
function refreshGuestRelationshipEditor(){
 const f=$('guest-form'),id=f.elements.id.value,current=state.guests.find(g=>g.id===id),baseline=JSON.parse(f.dataset.baseline||'null');
 if(current&&baseline){
  for(const key of ['linkedId','relation','inverseRelation']){
   if(f.elements[key].value===String(baseline[key]??''))f.elements[key].value=current[key]??'';
   baseline[key]=current[key]??'';
  }
  if(f.dataset.inheritClass===String(!!baseline.inheritClassification))f.dataset.inheritClass=String(!!current.inheritClassification);
  baseline.inheritClassification=!!current.inheritClassification;f.dataset.baseline=JSON.stringify(baseline);
  if(f.dataset.inheritGroup===String(baseline.inheritGroup!==false))f.dataset.inheritGroup=String(current.inheritGroup!==false);
  baseline.inheritGroup=current.inheritGroup!==false;f.dataset.baseline=JSON.stringify(baseline);
  f.dataset.reverseBaseline=JSON.stringify(state.guests.find(g=>g.id===current.linkedId&&g.linkedId===id)||null);
 }
 renderGuestConnections();syncGuestClassFields();
}
function syncReciprocalGuestLink(previous,current,baseline,reverseBaseline){
 if(!previous||!baseline)return;
 const changedLink=['linkedId','relation','inverseRelation'].some(key=>(current[key]||'')!==(baseline[key]||''));
 if(!changedLink)return;
 if(baseline.linkedId!==current.linkedId){
  const reverse=state.guests.find(g=>g.id===baseline.linkedId&&g.linkedId===current.id);
  if(reverse&&reverseBaseline?.id===reverse.id){reverse.linkedId='';reverse.relation='';reverse.inverseRelation='';if(reverse.inheritClassification!==undefined)reverse.inheritClassification=false;}
 }
 const reverse=state.guests.find(g=>g.id===current.linkedId&&g.linkedId===current.id);
 if(reverse){reverse.relation=effectiveInverseRelation(current);reverse.inverseRelation=current.relation;if(reverse.inheritClassification&&!inheritsGuestClass(reverse.relation))reverse.inheritClassification=false;}
}
function openGuestRelationship(ownerId,viewerId){
 const viewer=state.guests.find(g=>g.id===viewerId),link=guestRelationships(state.guests,viewerId).find(l=>l.ownerIds.includes(ownerId));
 if(!viewer||!link){toast('Este vínculo foi alterado ou removido. Reabra o cadastro.',true);return;}
 const f=$('guest-relationship-form');f.reset();f.elements.ownerId.value=link.ownerId;f.elements.viewerId.value=viewerId;f.elements.otherId.value=link.other.id;
 f.dataset.baseline=JSON.stringify(link.ownerIds.map(id=>state.guests.find(g=>g.id===id)));
 f.elements.relation.value=link.relation;f.elements.inverseRelation.value=link.otherRelation;
 $('relationship-person-label').textContent=`${viewer.name} é, em relação a ${link.other.name}:`;
 $('relationship-other-label').textContent=`${link.other.name} é, em relação a ${viewer.name}:`;
 $('relationship-pair').textContent=`${viewer.name} & ${link.other.name}`;
 $('relationship-remove-button').dataset.owner=link.ownerId;$('relationship-remove-button').dataset.viewer=viewerId;
 modal('guest-relationship-dialog');f.elements.relation.focus();
}
function submitGuestRelationship(event){
 event.preventDefault();const f=$('guest-relationship-form'),viewerId=f.elements.viewerId.value,otherId=f.elements.otherId.value,baseline=JSON.parse(f.dataset.baseline||'[]');
 if(!baseline.length||!state.guests.some(g=>g.id===otherId)||!state.guests.some(g=>g.id===viewerId)||baseline.some(old=>!state.guests.some(g=>g.id===old.id&&g.linkedId===old.linkedId))){toast('Este vínculo mudou em outra edição. Feche e reabra para continuar.',true);return;}
 const relation=f.elements.relation.value.trim(),inverse=f.elements.inverseRelation.value.trim();
 if(!relation||!inverse){toast('Preencha o vínculo das duas pessoas.',true);return;}
 for(const old of baseline){
  const index=state.guests.findIndex(g=>g.id===old.id),edited={...old,relation:old.id===viewerId?relation:inverse,inverseRelation:old.id===viewerId?inverse:relation};
  if(edited.inheritClassification&&!inheritsGuestClass(edited.relation))edited.inheritClassification=false;
  state.guests[index]=mergeEditedRecord(state.guests[index],old,edited);
 }
 reconcileGuestClassification(state.guests);$('guest-relationship-dialog').close();refreshGuestRelationshipEditor();changed('Vínculo atualizado nos dois convidados.');
}
function removeGuestRelationship(ownerId,viewerId){
 const viewer=state.guests.find(g=>g.id===viewerId),link=guestRelationships(state.guests,viewerId).find(l=>l.ownerIds.includes(ownerId));if(!link||!viewer)return;
 const pairs=link.ownerIds.map(id=>({id,linkedId:state.guests.find(g=>g.id===id)?.linkedId}));
 askConfirm('Remover vínculo?',`<p>Remover o vínculo entre <strong>${esc(viewer.name)}</strong> e <strong>${esc(link.other.name)}</strong>? As duas pessoas continuarão na lista de convidados.</p>`,'Remover vínculo',()=>{
  for(const pair of pairs){const g=state.guests.find(g=>g.id===pair.id);if(!g||g.linkedId!==pair.linkedId){toast('Este vínculo mudou. Reabra o cadastro para continuar.',true);return;}}
  for(const pair of pairs){const g=state.guests.find(g=>g.id===pair.id);g.linkedId='';g.relation='';g.inverseRelation='';if(g.inheritClassification!==undefined)g.inheritClassification=false;}
  if($('guest-relationship-dialog').open)$('guest-relationship-dialog').close();refreshGuestRelationshipEditor();changed('Vínculo removido dos dois convidados.');
 },true);
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-action="edit-relationship"],[data-action="remove-relationship"]');if(!b||b.disabled)return;
 if(b.dataset.action==='edit-relationship')openGuestRelationship(b.dataset.owner,b.dataset.viewer);else removeGuestRelationship(b.dataset.owner,b.dataset.viewer);
});
$('guest-relationship-form').addEventListener('submit',submitGuestRelationship);
$('guest-linked').addEventListener('change',()=>syncGuestClassFields('link'));
 for(const eventName of ['input','change'])$('guest-group').addEventListener(eventName,()=>{$('guest-form').dataset.inheritGroup='false';syncGuestClassFields();});
$('guest-relation').addEventListener('input',()=>{
 const f=$('guest-form'),baseline=JSON.parse(f.dataset.baseline||'null');
 if(f.dataset.inverseTouched!=='true'&&f.elements.inverseRelation.value===inverseGuestRelation(baseline?.relation))f.elements.inverseRelation.value='';
 syncGuestClassFields('relation');
});
$('guest-inverse-relation').addEventListener('input',()=>{$('guest-form').dataset.inverseTouched='true';updateGuestRelationshipPreview();});
$('guest-name').addEventListener('input',updateGuestRelationshipPreview);
$('guest-relation-options').innerHTML=RELATION_SUGGESTIONS.map(relation=>`<option value="${esc(relation)}"></option>`).join('');
