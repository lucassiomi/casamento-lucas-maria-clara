let proposalAttachments=[],proposalDrafts=[],proposalReview=null,proposalBusy=false,proposalReading=false,proposalGeneration=0,proposalReaderPromise=null;
const proposalTouched=new Set();
const proposalFieldLabels={proposalPackage:'Pacote / opção da proposta',name:'Nome do fornecedor',address:'Local / endereço',phone:'Telefone / WhatsApp',contact:'Pessoa de contato / e-mail',url:'Site',instagram:'Instagram',conditions:'Condições gerais',price:'Valor da proposta',priceType:'Como o valor é cobrado',quantity:'Pessoas na proposta',includes:'Serviços incluídos'};
const proposalSize=bytes=>bytes>=1024*1024?(bytes/1024/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MB':Math.max(1,Math.ceil(bytes/1024))+' KB';
const proposalForSupplier=id=>proposalAttachments.filter(p=>p.supplierId===id);
function proposalStatus(message='',error=false){$('provider-proposal-status').textContent=message;$('provider-proposal-status').classList.toggle('error',error);}
function providerProposalPanel(p){
 const files=proposalForSupplier(p.id);return `<div class="provider-attachments" data-provider-proposals="${esc(p.id)}">${files.length?`<h3>Propostas anexadas · ${files.length}</h3><ul class="proposal-file-list">${files.map(file=>proposalSavedRow(file,false)).join('')}</ul>`:''}</div>`;
}
function proposalSavedRow(file,editing=true){return `<li class="proposal-file-row"><div><strong><a href="${esc(proposalDownloadUrl(file.id)+'&view=1')}" target="_blank" rel="noopener noreferrer">${esc(file.name)}</a></strong><small>${proposalSize(file.size)} · ${esc(new Date(file.createdAt).toLocaleDateString('pt-BR'))}</small></div><div class="actions"><a class="btn secondary small" href="${esc(proposalDownloadUrl(file.id)+'&view=1')}" target="_blank" rel="noopener noreferrer">Abrir proposta ↗</a><a class="btn secondary small" href="${esc(proposalDownloadUrl(file.id))}" download>${icon('download')}Baixar</a>${readableProposal(file.name)?`<button type="button" class="btn secondary small" data-proposal-action="read-saved" data-id="${esc(file.id)}" data-supplier-id="${esc(file.supplierId)}">Preencher campos</button>`:''}${editing?`<button type="button" class="icon-btn remove" data-proposal-action="remove-saved" data-id="${esc(file.id)}" aria-label="Remover ${esc(file.name)}">${icon('trash')}</button>`:''}</div></li>`;}
function refreshProposalPanels(){
 document.querySelectorAll('[data-provider-proposals]').forEach(node=>{const p=state.suppliers.find(s=>s.id===node.dataset.providerProposals);if(p){const files=proposalForSupplier(p.id);node.innerHTML=files.length?`<h3>Propostas anexadas · ${files.length}</h3><ul class="proposal-file-list">${files.map(file=>proposalSavedRow(file,false)).join('')}</ul>`:'';}});
 if($('provider-dialog').open)renderProposalFiles();
}
function receiveProposalMetadata(data){if(Array.isArray(data.proposals)){proposalAttachments=data.proposals;refreshProposalPanels();}}
function renderProposalFiles(){
 const id=$('provider-form').elements.id.value,saved=proposalForSupplier(id),staged=proposalDrafts.filter(p=>p.status!=='uploaded');
 $('provider-proposal-list').innerHTML=saved.map(file=>proposalSavedRow(file)).join('')+staged.map(d=>`<li class="proposal-file-row"><div><strong>${esc(d.file.name)}</strong><small>${proposalSize(d.file.size)} · ${d.status==='uploading'?'Enviando...':d.status==='error'?'Envio pendente · tente salvar novamente':'Será anexado ao salvar'}</small>${d.error?`<small class="proposal-file-error">${esc(d.error)}</small>`:''}</div><div class="actions">${readableProposal(d.file.name)?`<button type="button" class="btn secondary small" data-proposal-action="read-draft" data-id="${esc(d.id)}">${d.extraction?'Ver dados':'Ler proposta'}</button>`:''}<button type="button" class="icon-btn remove" data-proposal-action="remove-draft" data-id="${esc(d.id)}" aria-label="Retirar ${esc(d.file.name)}">${icon('trash')}</button></div></li>`).join('');
}
function openProposalFields(){
 proposalGeneration++;proposalDrafts=[];proposalReview=null;proposalTouched.clear();proposalStatus();$('provider-proposal-files').value='';$('provider-proposal-files').disabled=!CLOUD_MODE||proposalBusy||proposalReading;$('provider-submit').disabled=proposalBusy||proposalReading;$('provider-proposal-review').hidden=true;
 $('provider-proposal-hint').textContent=CLOUD_MODE?'Os arquivos serão anexados ao salvar. A leitura inteligente identifica fornecedor, contatos, links e todos os menus. Confira os dados antes de salvar. Fotos e digitalizações precisam de preenchimento manual. Acima de 10 MB, use Ler proposta quando quiser extrair os dados.':'Abra o site publicado para anexar e baixar propostas compartilhadas.';renderProposalFiles();
}
function proposalDisplay(key,value){return key==='price'?currency(value):key==='priceType'?(value==='pessoa'?'Por pessoa':'Valor total'):String(value);}
function applyProposalFormValues(values,{onlyEmpty=true,keys=null}={}){
 const f=$('provider-form'),quoteKeys=['price','priceType','quantity','proposalPackage'];let count=0;
 // Price, unit, quantity and package are one quote; importing only its number can change the meaning.
 const importQuote=values.price!==undefined&&(onlyEmpty?f.elements.price.value===''&&!quoteKeys.some(key=>proposalTouched.has(key))&&(!f.elements.proposalPackage.value||f.elements.proposalPackage.value===values.proposalPackage):!keys||keys.includes('price'));
 if(keys?.includes('price'))keys=[...new Set([...keys,...quoteKeys])];
 for(const [key,value] of Object.entries(values)){
  if(!proposalFieldLabels[key]||!f.elements[key]||keys&&!keys.includes(key))continue;
  const el=f.elements[key],quote=quoteKeys.includes(key);
  if(onlyEmpty&&(quote?!importQuote:el.value!==''))continue;
  if(el.value===String(value))continue;
  el.value=String(value);el.setCustomValidity('');count++;
 }
 if(count&&f.elements.status.value==='pesquisa'&&!proposalTouched.has('status'))f.elements.status.value='orcamento';
 updateProviderCalculation();renderSupplierLinkPreviews();return count;
}
function renderProposalReview(keepOffer=false){
 if(!proposalReview){$('provider-proposal-review').hidden=true;return;}
 const result=proposalReview.result,f=$('provider-form'),selector=$('proposal-offer'),previous=keepOffer?selector.value:'';
 selector.innerHTML='<option value="">Escolha um valor / pacote</option>'+result.offers.map(o=>`<option value="${esc(o.id)}">${esc(o.label)} · ${esc(currency(o.price))}${o.priceType==='pessoa'?' / pessoa':''}${o.quantity?' · '+o.quantity+' pessoas':''}</option>`).join('');
 selector.value=previous||(result.offers.length===1?result.offers[0].id:'');$('proposal-offer-field').hidden=!result.offers.length;
 const values=proposalFormValues(result,selector.value),offer=result.offers.find(o=>o.id===selector.value);
 $('proposal-review-fields').innerHTML=Object.entries(values).filter(([key])=>proposalFieldLabels[key]&&!['priceType','quantity','proposalPackage'].includes(key)).map(([key,value])=>{
  const current=f.elements[key]?.value||'',different=current!==''&&current!==String(value),display=key==='price'?(values.proposalPackage?values.proposalPackage+'\n':'')+currency(value)+(values.priceType==='pessoa'?' por pessoa'+(values.quantity?' · '+values.quantity+' pessoas':''):' · valor total'):proposalDisplay(key,value);
  const hint=key==='price'?'Ao usar o valor, o pacote, a forma de cobrança e a quantidade encontrada serão importados juntos.':different?'Já preenchido: '+proposalDisplay(key,current)+'. Marque para substituir.':'';
  return `<label class="proposal-detected"><input type="checkbox" data-proposal-field="${key}"${different?'':' checked'}><span><strong>${esc(key==='price'?'Pacote e valor da proposta':proposalFieldLabels[key])}</strong><span class="proposal-detected-value">${esc(display)}</span>${hint?`<em>${esc(hint)}${key==='price'&&different?' Há um valor preenchido. Marque para substituir.':''}</em>`:''}</span></label>`;
 }).join('')||'<p class="hint">Nenhum campo pôde ser identificado com segurança.</p>';
 $('proposal-review-source').textContent=proposalReview.name;$('proposal-offer-evidence').textContent=offer?.evidence||'Escolha um pacote para ver o trecho usado.';$('proposal-review-warnings').textContent=[...result.warnings,...(proposalReview.warnings||[])].join(' ');$('proposal-apply').disabled=Object.keys(values).length===0;$('provider-proposal-review').hidden=false;
}
async function analyzeProposal(file,draft=null){
 if(proposalReading||proposalBusy)return;
 proposalReading=true;$('provider-submit').disabled=true;$('provider-proposal-files').disabled=true;
 const generation=proposalGeneration;
 proposalStatus('Lendo '+file.name+'...');
 try{
  let result,warnings=[];
  if(draft?.extraction){result=draft.extraction;warnings=draft.readWarnings||[];}
  else{
   proposalReaderPromise??=import('/proposal-reader.mjs').catch(error=>{proposalReaderPromise=null;throw error;});
   const reader=await proposalReaderPromise,read=await reader.readProposal(file,message=>{if(generation===proposalGeneration)proposalStatus(message);},{xmlText:proposalXmlText});
   if(generation!==proposalGeneration)return;
   if(CLOUD_MODE){proposalStatus('Identificando fornecedor, menus, valores e condições...');const data=await proposalRequest('/api/proposals/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:file.name,text:read.text})},100000);result=data.result;}else result=parseProposalText(read.text);warnings=read.warnings;
   if(draft){draft.extraction=result;draft.readWarnings=warnings;}
  }
  if(generation!==proposalGeneration||!$('provider-dialog').open)return;
  if(draft&&!proposalDrafts.includes(draft))return;
  proposalReview={name:file.name,result,warnings,sourceId:draft?.id||null};
  receiveSupplierOptions(result.options||[],file.name);
  const offerId=result.offers.length===1?result.offers[0].id:'',values=proposalFormValues(result,offerId),count=applyProposalFormValues(values);
  renderProposalReview();renderProposalFiles();proposalStatus(count?`${count} campos vazios preenchidos. Confira os dados e salve a opção.`:result.offers.length>1?'Escolha o pacote, marque os campos que deseja usar e salve.':'Confira os dados encontrados. Os campos já preenchidos foram preservados.');
 }catch(error){if(generation===proposalGeneration&&$('provider-dialog').open)proposalStatus(error.message||'Não foi possível ler a proposta. O arquivo pode ser anexado normalmente.',true);}
 finally{proposalReading=false;$('provider-submit').disabled=proposalBusy;$('provider-proposal-files').disabled=proposalBusy||!CLOUD_MODE;}
}
async function stageProposalFiles(files){
 if(!CLOUD_MODE||proposalBusy||proposalReading)return;
 const accepted=[],id=$('provider-form').elements.id.value;
 for(const file of files){
  const problem=proposalFileProblem(file);if(problem){toast(file.name+': '+problem,true);continue;}
  if(proposalForSupplier(id).length+proposalDrafts.filter(d=>d.status!=='uploaded').length>=PROPOSAL_MAX_FILES){toast('Cada opção pode ter até 20 anexos.',true);break;}
  if(proposalDrafts.some(d=>d.file.name===file.name&&d.file.size===file.size&&d.file.lastModified===file.lastModified))continue;
  const draft={id:uid(),file,status:'pending',error:'',extraction:null};proposalDrafts.push(draft);accepted.push(draft);
 }
 $('provider-proposal-files').value='';renderProposalFiles();
 for(const draft of accepted){if(!proposalDrafts.includes(draft))break;if(readableProposal(draft.file.name)&&draft.file.size<=PROPOSAL_AUTO_READ_BYTES)await analyzeProposal(draft.file,draft);}
 if(accepted.some(d=>readableProposal(d.file.name)&&d.file.size>PROPOSAL_AUTO_READ_BYTES))proposalStatus('Arquivo grande selecionado. Salve para anexar; use Ler proposta se quiser preencher os campos automaticamente.');
 if(accepted.length&&!accepted.some(d=>readableProposal(d.file.name)))proposalStatus('Arquivos selecionados. Eles serão anexados ao salvar a opção.');
}
async function proposalRequest(url,options={},timeoutMs=60000){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),timeoutMs);
 try{const response=await fetch(url,{...options,credentials:'same-origin',cache:'no-store',signal:controller.signal});let data;try{data=await response.json();}catch{throw new Error(response.status===413?PROPOSAL_SIZE_ERROR:'Não foi possível enviar a proposta. Tente novamente.');}if(!response.ok)throw new Error(data.error||'Não foi possível acessar a proposta.');return data;}
 catch(error){if(controller.signal.aborted)throw new Error('O envio demorou demais. Confira a conexão e tente salvar novamente.');throw error;}
 finally{clearTimeout(timeout);}
}
function setProposalBusy(busy){proposalBusy=busy;$('provider-proposal-files').disabled=busy||proposalReading||!CLOUD_MODE;for(const id of ['provider-submit','provider-cancel','provider-close'])$(id).disabled=busy||(id==='provider-submit'&&proposalReading);}
async function saveProposalFiles(supplierId){
 if(!proposalDrafts.some(d=>d.status!=='uploaded'))return true;
 setProposalBusy(true);proposalStatus('Salvando a opção antes de enviar os anexos...');
 try{
  await sendPending();if(!cloudReady||cloudPending.length||cloudConflict)throw new Error('A opção precisa estar sincronizada antes de enviar os anexos. Tente salvar novamente.');
  if(!state.suppliers.some(p=>p.id===supplierId))throw new Error('Essa opção foi removida em outra edição.');
  for(const draft of proposalDrafts.filter(d=>d.status!=='uploaded')){
   draft.status='uploading';draft.error='';renderProposalFiles();proposalStatus('Enviando '+draft.file.name+' ('+proposalSize(draft.file.size)+'). Mantenha esta página aberta até terminar.');
   try{
    const data=await proposalRequest('/api/proposals?supplierId='+encodeURIComponent(supplierId)+'&id='+encodeURIComponent(draft.id),{method:'POST',headers:{'Content-Type':draft.file.type||'application/octet-stream','X-Proposal-Name':encodeURIComponent(draft.file.name),'X-Proposal-Size':String(draft.file.size)},body:draft.file},10*60*1000);
    draft.status='uploaded';proposalAttachments=proposalAttachments.filter(p=>p.id!==data.proposal.id);proposalAttachments.unshift(data.proposal);refreshProposalPanels();
   }catch(error){draft.status='error';draft.error=error.message;renderProposalFiles();throw error;}
  }
  proposalStatus('Propostas anexadas e disponíveis para download.');return true;
 }catch(error){proposalStatus(error.message||'O envio não terminou. Tente salvar novamente.',true);toast('A opção foi salva; o envio dos anexos está pendente. Tente salvar novamente.',true);return false;}
 finally{setProposalBusy(false);}
}
async function readSavedProposal(id,supplierId){
 if(proposalBusy)return;
 const row=proposalAttachments.find(p=>p.id===id);if(!row)return;
 if(!state.suppliers.some(p=>p.id===supplierId)){toast('Essa opção foi removida em outra edição.',true);return;}
 if(!$('provider-dialog').open||$('provider-form').elements.id.value!==supplierId)openProvider(supplierId);
 const generation=proposalGeneration;proposalStatus('Abrindo '+row.name+'...');
 try{const response=await fetch(proposalDownloadUrl(id),{credentials:'same-origin',cache:'no-store'});if(!response.ok)throw new Error('Não foi possível abrir a proposta. Atualize a página e tente novamente.');const blob=await response.blob();if(generation!==proposalGeneration)return;await analyzeProposal(new File([blob],row.name,{type:row.mime}));}
 catch(error){if(generation===proposalGeneration)proposalStatus(error.message,true);}
}
function removeSavedProposal(id){
 const row=proposalAttachments.find(p=>p.id===id);if(!row||proposalBusy)return;
 askConfirm('Remover anexo?',`<p>Remover <strong>${esc(row.name)}</strong> desta opção? O arquivo deixará de estar disponível para as pessoas do planejamento.</p>`,'Remover anexo',async()=>{
  try{await proposalRequest(proposalDownloadUrl(id),{method:'DELETE'});proposalAttachments=proposalAttachments.filter(p=>p.id!==id);proposalDrafts=proposalDrafts.filter(d=>d.id!==id);refreshProposalPanels();toast('Anexo removido.');}
  catch(error){toast(error.message,true);}
 },true);
}
$('provider-proposal-files').addEventListener('change',event=>void stageProposalFiles([...event.target.files]));
$('provider-form').addEventListener('input',event=>{if(event.target.name)proposalTouched.add(event.target.name);if(['url','instagram','phone'].includes(event.target.name))renderSupplierLinkPreviews();});
$('proposal-offer').addEventListener('change',()=>renderProposalReview(true));
$('proposal-apply').addEventListener('click',()=>{
 if(!proposalReview||proposalBusy)return;
 const keys=[...$('proposal-review-fields').querySelectorAll('[data-proposal-field]')].filter(input=>input.checked).map(input=>input.dataset.proposalField),values=proposalFormValues(proposalReview.result,$('proposal-offer').value);
 const count=applyProposalFormValues(values,{onlyEmpty:false,keys});proposalStatus(count?'Dados preenchidos. Confira o card e salve.':'Nenhum campo foi alterado. Marque os dados que deseja usar.');renderProposalReview(true);
});
$('provider-dialog').addEventListener('cancel',event=>{if(proposalBusy){event.preventDefault();proposalStatus('Aguarde o envio dos anexos terminar.');}});
$('provider-dialog').addEventListener('close',()=>{if(!proposalBusy&&!$('provider-dialog').open){proposalGeneration++;proposalDrafts=[];proposalReview=null;}});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-proposal-action]');if(!button||proposalBusy)return;
 const id=button.dataset.id;
 if(button.dataset.proposalAction==='read-saved')void readSavedProposal(id,button.dataset.supplierId);
 if(button.dataset.proposalAction==='remove-saved')removeSavedProposal(id);
 if(button.dataset.proposalAction==='read-draft'){const draft=proposalDrafts.find(d=>d.id===id);if(draft)void analyzeProposal(draft.file,draft);}
 if(button.dataset.proposalAction==='remove-draft'){proposalDrafts=proposalDrafts.filter(d=>d.id!==id);if(proposalReview?.sourceId===id){proposalReview=null;$('provider-proposal-review').hidden=true;}renderProposalFiles();}
});
if(CLOUD_MODE)window.addEventListener('beforeunload',event=>{if(proposalBusy||proposalDrafts.some(d=>d.status!=='uploaded')){event.preventDefault();event.returnValue='';}});
