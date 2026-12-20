let supplierOptionDrafts=[];
const optionPriceLabel=o=>o.price===null?'Valor a confirmar':o.priceType==='percentual'?number(o.price)+'%':currency(o.price);
function openSupplierOptions(provider){supplierOptionDrafts=structuredClone(provider.proposalOptions||[]);renderSupplierOptions();}
function renderSupplierOptions(){
 $('supplier-option-list').innerHTML=supplierOptionDrafts.length?supplierOptionDrafts.map(o=>`<div class="supplier-option-row"><div><strong>${esc(o.label)}</strong><small>${esc(OPTION_KINDS[o.category])} · ${esc(optionPriceLabel(o))} ${esc(o.priceType==='percentual'?'do valor de referência':OPTION_UNITS[o.priceType])}${o.sourceName?' · '+esc(o.sourceName):''}</small></div><div class="actions">${o.category==='menu'&&o.price!==null&&['pessoa','total'].includes(o.priceType)?`<button type="button" class="btn secondary small" data-option-action="use-draft" data-id="${esc(o.id)}">Usar no orçamento</button>`:''}<button type="button" class="btn secondary small" data-option-action="edit" data-id="${esc(o.id)}">Editar</button><button type="button" class="icon-btn" data-option-action="remove" data-id="${esc(o.id)}" aria-label="Retirar ${esc(o.label)}">${icon('trash')}</button></div></div>`).join(''):'<p class="supplier-option-empty">Anexe uma proposta para identificar os menus ou adicione uma opção manualmente.</p>';
}
function receiveSupplierOptions(options,sourceName){
 let added=0;
 for(const source of options||[]){
  if(supplierOptionDrafts.length>=80)break;
  if(supplierOptionDrafts.some(o=>o.sourceName===sourceName&&o.label===source.label&&o.price===source.price&&o.priceType===source.priceType))continue;
  supplierOptionDrafts.push({...source,id:uid(),sourceName});added++;
 }
 renderSupplierOptions();return added;
}
function openSupplierOption(id=''){
 const f=$('supplier-option-form');f.reset();const o=supplierOptionDrafts.find(x=>x.id===id)||{id:'',label:'',category:'menu',price:null,priceType:'pessoa',quantity:null,includes:'',conditions:''};
 f.dataset.baseline=JSON.stringify(o);for(const key of ['id','label','category','price','priceType','quantity','includes','conditions'])f.elements[key].value=o[key]??'';modal('supplier-option-dialog');
}
function useSupplierOption(o){
 if(!o||o.category!=='menu'||o.price===null||!['pessoa','total'].includes(o.priceType))return;
 const values={price:o.price,priceType:o.priceType,proposalPackage:o.label,includes:o.includes.slice(0,10000)};if(o.quantity)values.quantity=o.quantity;
 applyProposalFormValues(values,{onlyEmpty:false});renderProposalReview(true);proposalStatus('Menu escolhido para o orçamento. Confira quantidade e extras e salve o fornecedor.');
 for(const key of ['price','priceType','proposalPackage','quantity','includes'])proposalTouched.add(key);
}
function providerOptionsSummary(p){const count=(p.proposalOptions||[]).length;return `<div class="supplier-options-summary"><button type="button" class="btn secondary small" data-option-action="view" data-supplier="${esc(p.id)}">${count?`${count} menus, opções e custos · Ver detalhes`:'Ver proposta e detalhes'} ${icon('chevron')}</button></div>`;}
function providerExternalLinks(p){
 const links=[],website=safeUrl(p.url),instagram=supplierInstagram(p.instagram);
 if(website)links.push(`<a class="btn secondary small" href="${esc(website)}" target="_blank" rel="noopener noreferrer">Site ↗</a>`);
 if(instagram)links.push(`<a class="btn secondary small" href="${esc(instagram)}" target="_blank" rel="noopener noreferrer">Instagram ↗</a>`);
 const phone=String(p.phone||'').match(/(?:\+?55[\s.-]*)?\(?[1-9]\d\)?[\s.-]*\d{4,5}[\s.-]*\d{4}/)?.[0]?.replace(/\D/g,'');
 if(phone)links.push(`<a class="btn secondary small" href="tel:${phone}">Ligar</a>`);
 return links.join('');
}
function renderSupplierLinkPreviews(){const f=$('provider-form');$('supplier-link-previews').innerHTML=providerExternalLinks({url:f.elements.url.value,instagram:f.elements.instagram.value,phone:f.elements.phone.value});}
function supplierOptionCard(o,supplierId){
 return `<details class="supplier-menu"><summary><div><h4>${esc(o.label)}</h4><div class="supplier-menu-price">${esc(optionPriceLabel(o))}<small>${esc(o.priceType==='percentual'?'do valor de referência':OPTION_UNITS[o.priceType])}${o.quantity?' · '+number(o.quantity)+' convidados cotados':''}</small></div></div></summary><div class="supplier-menu-content"><h5>O que inclui</h5><p>${esc(o.includes||'Itens não informados. Consulte a proposta anexada.')}</p>${o.conditions?`<h5>Condições</h5><p>${esc(o.conditions)}</p>`:''}${o.sourceName?`<p class="supplier-source">Fonte: ${esc(o.sourceName)}</p>`:''}${o.evidence?`<details class="supplier-source"><summary>Trecho original do preço</summary><p>${esc(o.evidence)}</p></details>`:''}${o.category==='menu'&&o.price!==null&&['pessoa','total'].includes(o.priceType)?`<button type="button" class="btn secondary small" data-option-action="use-saved" data-supplier="${esc(supplierId)}" data-id="${esc(o.id)}">Usar este menu no orçamento</button>`:''}</div></details>`;
}
function openSupplierDetail(id){
 const p=state.suppliers.find(x=>x.id===id);if(!p)return;
 $('supplier-detail-dialog').dataset.supplier=id;$('supplier-detail-title').textContent=p.name;
 const options=p.proposalOptions||[];
 $('supplier-detail-content').innerHTML=`<p class="supplier-detail-intro">${esc(PROVIDERS[p.type].title)} · ${esc(PROVIDER_STATUS[p.status])}</p><div class="supplier-detail-meta">${[['Local / endereço',p.address],['Telefone / WhatsApp',p.phone],['Contato',p.contact],['Menu usado no orçamento',p.proposalPackage]].filter(([,value])=>value).map(([label,value])=>`<div><small>${esc(label)}</small>${esc(value)}</div>`).join('')}</div><div class="supplier-links">${providerExternalLinks(p)}</div>${providerProposalPanel(p)}${options.length?'<p class="supplier-menu-note">Abra cada opção para ver os itens. Adicionais e taxas ficam separados e não são somados automaticamente ao orçamento.</p>':''}${Object.entries(OPTION_KINDS).map(([kind,label])=>{const list=options.filter(o=>o.category===kind);return list.length?`<h3 class="supplier-detail-section">${label} · ${list.length}</h3><div class="supplier-menu-grid">${list.map(o=>supplierOptionCard(o,p.id)).join('')}</div>`:'';}).join('')}${!options.length?'<p class="supplier-menu-note">Nenhum menu detalhado cadastrado. Edite o fornecedor e use Preencher campos no anexo ou adicione as opções manualmente.</p>':''}${p.conditions?`<h3 class="supplier-detail-section">Condições gerais</h3><p class="supplier-conditions">${esc(p.conditions)}</p>`:''}<details><summary>Informações gerais e cardápio</summary><p class="supplier-conditions">${esc(p.includes||'Não informado.')}</p>${p.notes?`<p class="supplier-conditions">${esc(p.notes)}</p>`:''}</details>`;
 modal('supplier-detail-dialog');
}
$('supplier-option-form').addEventListener('submit',event=>{
 event.preventDefault();const f=$('supplier-option-form'),id=f.elements.id.value,old=supplierOptionDrafts.find(o=>o.id===id),item={...old,id:id||uid(),label:f.elements.label.value.trim(),category:f.elements.category.value,price:numericField(f,'price',true),priceType:f.elements.priceType.value,quantity:numericField(f,'quantity',true),includes:f.elements.includes.value.trim(),conditions:f.elements.conditions.value.trim()};
 try{const [clean]=validateSupplierOptions([item]);if(old)supplierOptionDrafts=supplierOptionDrafts.map(o=>o.id===id?clean:o);else{if(supplierOptionDrafts.length>=80)throw new Error('Limite de 80 opções por fornecedor.');supplierOptionDrafts.push(clean);}renderSupplierOptions();$('supplier-option-dialog').close();}catch(error){toast(error.message,true);}
});
$('supplier-detail-edit').addEventListener('click',()=>{const id=$('supplier-detail-dialog').dataset.supplier;$('supplier-detail-dialog').close();openProvider(id);});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-option-action]');
 if(button){const {optionAction:action,id,supplier}=button.dataset;
  if(action==='view')openSupplierDetail(supplier);
  if(action==='add'||action==='edit')openSupplierOption(id);
  if(action==='remove'){const previous=structuredClone(supplierOptionDrafts);supplierOptionDrafts=supplierOptionDrafts.filter(o=>o.id!==id);renderSupplierOptions();toast('Opção retirada do cadastro.',false,()=>{supplierOptionDrafts=previous;renderSupplierOptions();});}
  if(action==='use-draft')useSupplierOption(supplierOptionDrafts.find(o=>o.id===id));
  if(action==='use-saved'){const p=state.suppliers.find(x=>x.id===supplier),o=p?.proposalOptions?.find(x=>x.id===id);if(o){$('supplier-detail-dialog').close();openProvider(supplier);useSupplierOption(o);}}
  return;
 }
 if(event.target.closest('button,a,input,textarea,select,label,details,summary'))return;
 const card=event.target.closest('[data-provider-detail]');if(card)openSupplierDetail(card.dataset.providerDetail);
});
