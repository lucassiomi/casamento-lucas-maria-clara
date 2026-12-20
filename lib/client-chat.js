let chatTurns=[],chatConfigured=false,chatLoaded=false,chatLoading=false,chatSending=false,chatServerBusy=false,chatHasMore=false,chatLastLoad=0,chatDraftRequest=null;
const chatTime=value=>new Date(value).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
function renderChatThread(){
 const thread=$('chat-thread'),previousTop=thread.scrollTop,nearEnd=thread.scrollHeight-thread.scrollTop-thread.clientHeight<100;
 thread.innerHTML=chatTurns.length?chatTurns.map(turn=>`<article class="chat-message is-user"><header><strong>${esc(turn.author)}</strong><time>${esc(chatTime(turn.createdAt))}</time></header><p>${esc(turn.message)}</p></article>${turn.answer?`<article class="chat-message is-assistant"><header><strong>Assistente do casamento</strong><time>${esc(chatTime(turn.updatedAt))}</time></header><p>${esc(turn.answer)}</p></article>`:`<div class="chat-turn-state"><p>${esc(turn.status==='failed'?turn.error||'A resposta não foi concluída.':chatServerBusy?'O GPT está preparando a resposta...':'Resposta pendente.')}</p>${chatConfigured&&!chatServerBusy?`<button type="button" class="btn secondary small" data-chat-retry="${esc(turn.id)}" ${chatSending?'disabled':''}>Tentar resposta novamente</button>`:''}</div>`}`).join(''):`<div class="chat-empty">${icon('chat')}<h3>Vamos conversar sobre o grande dia?</h3><p>Uma dúvida, uma preferência ou uma ideia: tudo fica reunido aqui para planejar juntos.</p></div>`;
 if(nearEnd||chatSending)thread.scrollTop=thread.scrollHeight;else thread.scrollTop=previousTop;
 $('chat-older').hidden=!chatHasMore;$('chat-older').disabled=chatLoading;
 $('chat-send').disabled=!CLOUD_MODE||!chatConfigured||chatSending||chatServerBusy;
 $('chat-connection').textContent=!CLOUD_MODE?'Somente no site':!chatLoaded?'Carregando':!chatConfigured?'GPT aguardando ativação':chatServerBusy?'Respondendo':'GPT conectado';
}
async function loadChat(before=null){
 if(!CLOUD_MODE||chatLoading)return;chatLoading=true;
 const thread=$('chat-thread'),height=thread.scrollHeight,top=thread.scrollTop;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch('/api/chat'+(before?'?before='+before:''),{credentials:'same-origin',cache:'no-store',signal:controller.signal}),data=await response.json();
  if(!response.ok)throw new Error(data.error||'Não foi possível atualizar o chat.');
  if(before||!chatLoaded)chatHasMore=data.hasMore;
  const merged=new Map(chatTurns.map(t=>[t.id,t]));for(const turn of data.turns)merged.set(turn.id,turn);chatTurns=[...merged.values()].sort((a,b)=>a.seq-b.seq);
  chatConfigured=data.configured;chatServerBusy=data.busy;chatLoaded=true;chatLastLoad=Date.now();
  $('chat-notice').textContent=chatConfigured?'':'O chat está preparado. As respostas do GPT aguardam a ativação da conexão com a OpenAI pelo responsável pelo site.';
  $('chat-memory-text').textContent=data.memory||'As decisões e preferências vão sendo resumidas aqui conforme vocês conversam.';
  $('chat-memory-date').textContent=data.memoryUpdatedAt?'Atualizada em '+chatTime(data.memoryUpdatedAt):'';
  renderChatThread();if(before)thread.scrollTop=top+(thread.scrollHeight-height);
 }catch(error){$('chat-feedback').textContent=error.message||'Não foi possível carregar o chat. Tente atualizar.';}
 finally{clearTimeout(timeout);chatLoading=false;$('chat-older').disabled=false;}
}
function renderChatPage(){
 renderChatThread();
 if(!CLOUD_MODE){$('chat-notice').textContent='Abra o site publicado para conversar com o GPT e acessar o histórico compartilhado.';return;}
 if(!chatLoaded||Date.now()-chatLastLoad>5000)void loadChat();
}
async function sendChat(retryId=null){
 if(chatSending||!chatConfigured)return;
 const field=$('chat-message'),message=field.value.trim();if(!retryId&&!message)return;
 if(!retryId&&(!chatDraftRequest||chatDraftRequest.message!==message))chatDraftRequest={id:uid(),message};
 const body=retryId?{id:retryId,retry:true}:chatDraftRequest;
 chatSending=true;renderChatThread();$('chat-feedback').textContent='O GPT está preparando a resposta...';
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),105000);
 try{
  const response=await fetch('/api/chat',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Não foi possível responder.');
  const turn=data.turn;chatTurns=chatTurns.filter(t=>t.id!==turn.id);chatTurns.push(turn);chatTurns.sort((a,b)=>a.seq-b.seq);
  if(!retryId){if(field.value.trim()===message)field.value='';chatDraftRequest=null;}
  $('chat-feedback').textContent='Resposta salva no histórico compartilhado.';
 }catch(error){$('chat-feedback').textContent=controller.signal.aborted?'A resposta está demorando. Atualize o histórico antes de tentar novamente.':error.message||'Falha de conexão. Sua mensagem continua no campo para tentar novamente.';}
 finally{clearTimeout(timeout);chatSending=false;await loadChat();renderChatThread();}
}
$('chat-form').addEventListener('submit',event=>{event.preventDefault();void sendChat();});
$('chat-refresh').addEventListener('click',()=>void loadChat());
$('chat-older').addEventListener('click',()=>void loadChat(chatTurns[0]?.seq));
$('chat-message').addEventListener('keydown',event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();void sendChat();}});
document.addEventListener('click',event=>{const button=event.target.closest('[data-chat-prompt],[data-chat-retry]');if(!button||button.disabled)return;if(button.dataset.chatPrompt){$('chat-message').value=button.dataset.chatPrompt;$('chat-message').focus();}else void sendChat(button.dataset.chatRetry);});
if(CLOUD_MODE)setInterval(()=>{if(view.page==='chat'&&document.visibilityState==='visible')void loadChat();},5000);
