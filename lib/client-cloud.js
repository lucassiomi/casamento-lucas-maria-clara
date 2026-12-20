let cloudReady=false,cloudSending=false,cloudPolling=false,cloudRevision=-1,cloudConflict=null,cloudPending=[],cloudError='',cloudSendPromise=null;
let localBaseline=structuredClone(state);
const CLOUD_TAB=(()=>{try{const key='wedding-cloud-tab';let id=sessionStorage.getItem(key);if(!id){id=uid();sessionStorage.setItem(key,id);}return id;}catch{return uid();}})();
const PENDING_KEY=STORE_KEY+':pending:'+CLOUD_TAB;
function stashCloud(){
 try{localStorage.setItem(STORE_KEY,JSON.stringify(state));localStorage.setItem(PENDING_KEY,JSON.stringify(cloudPending));storageAvailable=true;}
 catch{storageAvailable=false;}
}
function setSaveStatus(){
 if(!CLOUD_MODE){setLocalSaveStatus();return;}
 const label=!cloudReady?'Conectando ao planejamento...':cloudConflict?'Conflito de edição · clique para revisar':cloudSending?'Salvando online...':cloudPending.length?`${cloudPending.length} alterações pendentes · ${cloudError?'tentando conectar':'aguarde'}`:cloudError?'Conexão indisponível · tentando novamente':'Sincronizado · online';
 $('save-status').textContent=label;$('save-status').style.color=cloudConflict||cloudError?'var(--rose)':'';
}
function save(){
 if(!CLOUD_MODE){saveLocal();return;}
 if(!cloudReady){toast('Aguarde o carregamento do planejamento.',true);return;}
 state.updatedAt=new Date().toISOString();const operations=diffState(localBaseline,state);localBaseline=structuredClone(state);
 if(operations.length)cloudPending.push({id:uid(),operations:structuredClone(operations),overwrite:false});
 stashCloud();setSaveStatus();void sendPending();
}
async function cloudRequest(method='GET',body=null){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch('/api/state',{method,credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,signal:controller.signal});
  let data;try{data=await response.json();}catch{throw new Error('Não foi possível conectar ao planejamento.');}
  return {response,data};
 }finally{clearTimeout(timeout);}
}
function refreshCloudView(){
 renderChrome();
 if(view.page==='settings'&&$('settings-form').contains(document.activeElement))return;
 if(isProviderPage(view.page)&&document.activeElement===$('decision-notes'))return;
 if(view.page==='checklist'&&draggedTaskId)return;
 const cards=[...document.querySelectorAll('[data-category-card]')].filter(d=>d.open).map(d=>d.dataset.categoryCard);
 renderCurrentPage();if(view.page==='categories')document.querySelectorAll('[data-category-card]').forEach(d=>d.open=cards.includes(d.dataset.categoryCard));
}
function projectPending(remote){
 let projected=remote;for(const entry of cloudPending)projected=applyDelta(projected,entry.operations,{overwrite:true});
 return validateState(projected);
}
async function connectCloud(){
 if(!CLOUD_MODE)return;
 $('cloud-loading').hidden=false;$('cloud-loading-text').textContent='Carregando a lista e as decisões salvas online...';$('cloud-retry').hidden=true;
 try{
  const {response,data}=await cloudRequest();if(!response.ok)throw new Error(data.error||'Não foi possível conectar.');
  const remote=validateState(data.state);
  if(!cloudReady){try{const stored=JSON.parse(localStorage.getItem(PENDING_KEY)||'[]');if(Array.isArray(stored)&&stored.every(p=>typeof p.id==='string'&&Array.isArray(p.operations)&&typeof p.overwrite==='boolean'))cloudPending=stored;}catch{cloudPending=[];}}
  try{state=projectPending(remote);}catch{state=remote;cloudError='Revisar alterações pendentes';}
  cloudRevision=data.revision;cloudReady=true;localBaseline=structuredClone(state);$('app-shell').removeAttribute('inert');$('cloud-loading').hidden=true;
  ratingViewer=data.user?.ratingKey?{id:data.user.ratingKey,name:(data.user.name||data.user.email||'Pessoa conectada').slice(0,200)}:null;
  receiveProposalMetadata(data);$('cloud-user').textContent=data.user?.name||data.user?.email||'Conta conectada';stashCloud();refreshCloudView();void sendPending();
 }catch(error){$('cloud-loading-text').textContent=error.message||'Não foi possível carregar. Tente novamente.';$('cloud-retry').hidden=false;cloudError='Sem conexão';setSaveStatus();}
}
function sendPending(){
 if(cloudSending)return cloudSendPromise;
 if(!CLOUD_MODE||!cloudReady||cloudConflict||!cloudPending.length)return Promise.resolve();
 cloudSending=true;setSaveStatus();
 cloudSendPromise=(async()=>{
 try{
  while(cloudPending.length&&!cloudConflict){
   const entry=cloudPending[0],{response,data}=await cloudRequest('POST',entry);
   if(response.status===409){cloudConflict=data;showCloudConflict();break;}
   if(!response.ok)throw new Error(data.error||'Não foi possível salvar online.');
   const remote=validateState(data.state);cloudPending.shift();cloudRevision=data.revision;cloudError='';
   try{state=projectPending(remote);localBaseline=structuredClone(state);}catch{cloudError='Revisar alterações pendentes';}
   stashCloud();refreshCloudView();
  }
 }catch{cloudError='Sem conexão';stashCloud();}
 finally{cloudSending=false;setSaveStatus();}
 })();return cloudSendPromise;
}
async function pollCloud(){
 if(!cloudReady||cloudSending||cloudPolling||cloudConflict||document.visibilityState==='hidden')return;
 if(cloudPending.length){void sendPending();return;}
 if(document.querySelector('dialog[open]')||view.page==='settings'||draggedTaskId||document.activeElement===$('decision-notes'))return;
 cloudPolling=true;
 try{
  const {response,data}=await cloudRequest();if(!response.ok)throw new Error();cloudError='';
  if(cloudPending.length||cloudSending||cloudConflict)return;
  receiveProposalMetadata(data);
  if(data.revision>cloudRevision){state=validateState(data.state);localBaseline=structuredClone(state);cloudRevision=data.revision;stashCloud();refreshCloudView();}
 }catch{cloudError='Sem conexão';}finally{cloudPolling=false;setSaveStatus();}
}
function showCloudConflict(){
 if(!cloudConflict)return;
 const hints=(cloudConflict.conflicts||[]).slice(0,6).map(path=>{
  const parts=String(path).split(' / '),id=parts.length>1?parts[1]:parts[0];
  const guest=state.guests.find(g=>g.id===id)||cloudConflict.state?.guests?.find(g=>g.id===id),provider=state.suppliers.find(p=>p.id===id)||cloudConflict.state?.suppliers?.find(p=>p.id===id);
  const rating=state.ratings.find(r=>r.id===id)||cloudConflict.state?.ratings?.find(r=>r.id===id);
  const ratedProvider=rating&&(state.suppliers.find(p=>p.id===rating.supplierId)||cloudConflict.state?.suppliers?.find(p=>p.id===rating.supplierId));
  const task=state.checklistItems.find(t=>t.id===id)||cloudConflict.state?.checklistItems?.find(t=>t.id===id),column=state.checklistColumns.find(c=>c.id===id)||cloudConflict.state?.checklistColumns?.find(c=>c.id===id),role=state.godparents.find(p=>p.id===id)||cloudConflict.state?.godparents?.find(p=>p.id===id);
  return ratedProvider?`Avaliação: ${ratedProvider.name}`:guest?`Convidado: ${guest.name}`:provider?`Fornecedor: ${provider.name}`:task?`Checklist: ${task.title}`:column?`Grupo: ${column.title}`:role?`Padrinhos: ${godparentMembers(state,role).map(g=>g.name).join(' e ')}`:parts[0]==='godparents'?'Seleção de padrinhos':parts[0]==='settings'?'Ajustes do casamento':parts[0]==='decisionNotes'?'Anotações de uma decisão':'Revisão de categorias';
 });
 $('cloud-conflicts').innerHTML=[...new Set(hints)].map(x=>`<li>${esc(x)}</li>`).join('');
 if(!$('cloud-conflict-dialog').open)$('cloud-conflict-dialog').showModal();setSaveStatus();
}
function resolveCloudConflict(keepMine){
 if(!cloudConflict)return;
 const remote=validateState(cloudConflict.state);
 if(!keepMine){
  download(JSON.stringify(state,null,2),`${fileBase()}-copia-antes-do-conflito.json`,'application/json;charset=utf-8');cloudPending=[];state=remote;localBaseline=structuredClone(state);cloudRevision=cloudConflict.revision;
 }else{
  for(const entry of cloudPending){
   entry.overwrite=true;
   entry.operations=entry.operations.map(op=>{
    if(op.kind==='fields'&&COLLECTIONS.includes(op.section)&&!remote[op.section].some(r=>r.id===op.id)){
     const record=state[op.section].find(r=>r.id===op.id);if(record)return {kind:'create',section:op.section,id:op.id,record:structuredClone(record)};
    }
    return op;
   });
  }
 }
 cloudConflict=null;cloudError='';$('cloud-conflict-dialog').close();stashCloud();refreshCloudView();void sendPending();
 if(!keepMine)toast('Versão online carregada. Sua cópia anterior foi baixada como backup.');
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-cloud-action]');if(!b)return;
 if(b.dataset.cloudAction==='retry'){if(cloudReady){void sendPending();void pollCloud();}else void connectCloud();}
 if(b.dataset.cloudAction==='online')resolveCloudConflict(false);
 if(b.dataset.cloudAction==='mine')resolveCloudConflict(true);
 if(b.dataset.cloudAction==='backup')exportJSON();
});
if(CLOUD_MODE){
 $('save-status').tabIndex=0;$('save-status').style.cursor='pointer';$('save-status').title='Clique para tentar sincronizar ou revisar um conflito';
 const check=()=>{if(cloudConflict)showCloudConflict();else if(cloudReady){void sendPending();void pollCloud();}else void connectCloud();};
 $('save-status').addEventListener('click',check);$('save-status').addEventListener('keydown',e=>{if(e.key==='Enter')check();});
 window.addEventListener('online',()=>{void sendPending();void pollCloud();});
 window.addEventListener('beforeunload',event=>{flushDecisionNotes();stashCloud();if(cloudPending.length){event.preventDefault();event.returnValue='';}});
 setInterval(()=>void pollCloud(),4500);
}
