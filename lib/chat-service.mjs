import {CHAT_DEFAULT_MODEL,CHAT_INSTRUCTIONS,weddingChatContext,parseChatResponse} from './chat-context.mjs';
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'}});
const publicTurn=row=>({seq:row.seq,id:row.id,author:row.author,message:row.message,answer:row.answer,status:row.status,error:row.error,createdAt:row.created_at,updatedAt:row.updated_at});
const error=(status,message)=>Object.assign(new Error(message),{status});
const readBody=async request=>{
 if(!request.body)throw error(400,'Escreva uma mensagem.');
 const reader=request.body.getReader(),parts=[];let bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>20000){await reader.cancel();throw error(413,'Escreva até 4000 caracteres por mensagem.');}parts.push(value);}}finally{reader.releaseLock();}
 const result=new Uint8Array(bytes);let offset=0;for(const part of parts){result.set(part,offset);offset+=part.length;}
 try{return JSON.parse(new TextDecoder().decode(result));}catch{throw error(400,'Mensagem inválida.');}
};
export async function handleChatRequest(request,{db,user,apiKey,model=CHAT_DEFAULT_MODEL,fetchAI=fetch,now=()=>Date.now(),appOrigin}){
 if(!user?.userId)return json({error:'Entre com sua conta para acessar o chat.'},401);
 if(!db)return json({error:'O chat está temporariamente indisponível.'},503);
 const url=new URL(request.url);
 if(request.method!=='GET'&&((request.headers.get('Origin')&&![url.origin,appOrigin].includes(request.headers.get('Origin')))||request.headers.get('Sec-Fetch-Site')==='cross-site'))return json({error:'Origem inválida.'},403);
 let token=null,turn=null;
 try{
  if(request.method==='GET'){
   const before=Number(url.searchParams.get('before')||Number.MAX_SAFE_INTEGER);if(!Number.isSafeInteger(before)||before<1)throw error(400,'Página inválida.');
   const result=await db.prepare('SELECT * FROM wedding_chat_turns WHERE seq < ? ORDER BY seq DESC LIMIT 51').bind(before).all();
   const memory=await db.prepare('SELECT summary,updated_at,through_seq FROM wedding_chat_memory WHERE id = ?').bind('main').first();
   const lock=await db.prepare('SELECT expires_at FROM wedding_chat_locks WHERE id = ?').bind('main').first();
   return json({turns:result.results.slice(0,50).reverse().map(publicTurn),hasMore:result.results.length>50,memory:memory?.summary||'',memoryUpdatedAt:memory?.updated_at||null,configured:Boolean(apiKey),model,busy:Boolean(lock&&lock.expires_at>now())});
  }
  if(request.method!=='POST')throw error(405,'Método inválido.');
  if(!apiKey)throw error(503,'O GPT ainda aguarda a ativação da conexão com a OpenAI.');
  const body=await readBody(request);
  if(!body||typeof body.id!=='string'||!/^[a-zA-Z0-9-]{10,100}$/.test(body.id))throw error(400,'Identificador inválido.');
  const retry=body.retry===true,message=typeof body.message==='string'?body.message.trim():'';
  if(!retry&&(!message||message.length>4000))throw error(400,'Escreva uma mensagem com até 4000 caracteres.');
  let existing=await db.prepare('SELECT * FROM wedding_chat_turns WHERE id = ?').bind(body.id).first();
  if(retry&&!existing)throw error(404,'Mensagem não encontrada.');
  if(existing&&!retry&&(existing.user_id!==user.userId||existing.message!==message))throw error(409,'Esse envio já foi utilizado. Atualize o chat.');
  if(existing?.status==='done')return json({turn:publicTurn(existing)});
  const timestamp=now();token=crypto.randomUUID();
  const acquired=await db.prepare('INSERT INTO wedding_chat_locks (id,token,expires_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET token=excluded.token, expires_at=excluded.expires_at WHERE wedding_chat_locks.expires_at <= ?').bind('main',token,timestamp+120000,timestamp).run();
  if(!acquired.meta.changes){token=null;throw error(409,'O GPT está respondendo a outra mensagem. Aguarde alguns instantes e envie novamente.');}
  existing=await db.prepare('SELECT * FROM wedding_chat_turns WHERE id = ?').bind(body.id).first();
  if(existing&&!retry&&(existing.user_id!==user.userId||existing.message!==message))throw error(409,'Esse envio já foi utilizado. Atualize o chat.');
  if(existing?.status==='done')return json({turn:publicTurn(existing)});
  await db.prepare('DELETE FROM wedding_chat_usage WHERE expires_at <= ?').bind(timestamp).run();
  for(const [key,period,limit,message] of [['user:'+user.userId,60000,6,'Aguarde um minuto antes de enviar outra pergunta.'],['site',86400000,150,'O chat chegou ao limite diário de 150 solicitações. Tente mais tarde.']]){
   const window=Math.floor(timestamp/period),usage=await db.prepare('INSERT INTO wedding_chat_usage (id,count,expires_at) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=wedding_chat_usage.count+1 WHERE wedding_chat_usage.count < ?').bind(key+':'+window,(window+1)*period,limit).run();
   if(!usage.meta.changes)throw error(429,message);
  }
  if(!existing)await db.prepare('INSERT INTO wedding_chat_turns (id,user_id,author,message,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').bind(body.id,user.userId,(user.displayName||'Participante').slice(0,200),message,'pending',timestamp,timestamp).run();
  else await db.prepare('UPDATE wedding_chat_turns SET status = ?, error = NULL, updated_at = ? WHERE id = ?').bind('pending',timestamp,body.id).run();
  turn=await db.prepare('SELECT * FROM wedding_chat_turns WHERE id = ?').bind(body.id).first();
  const plan=await db.prepare('SELECT state_json FROM wedding_plans WHERE id = ?').bind('main').first();
  if(!plan)throw error(409,'Carregue o planejamento antes de usar o chat.');
  const memory=await db.prepare('SELECT summary,through_seq FROM wedding_chat_memory WHERE id = ?').bind('main').first();
  const recent=await db.prepare('SELECT * FROM wedding_chat_turns ORDER BY seq DESC LIMIT 30').all();
  const turns=recent.results.reverse();
  const input={dataAtual:new Date(timestamp).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}),planejamento:weddingChatContext(JSON.parse(plan.state_json)),memoriaAnterior:memory?.summary||'',historico:turns.map(t=>({autor:t.author,mensagem:t.message,resposta:t.answer||null})),perguntaAtual:{autor:turn.author,mensagem:turn.message}};
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),85000);
  let completion;
  try{
   const response=await fetchAI('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({model,instructions:CHAT_INSTRUCTIONS,input:JSON.stringify(input),store:false,reasoning:{effort:'none'},max_output_tokens:5000,text:{format:{type:'json_schema',name:'wedding_assistant',strict:true,schema:{type:'object',properties:{answer:{type:'string'},memory:{type:'string'}},required:['answer','memory'],additionalProperties:false}}}})});
   if(!response.ok)throw error(502,response.status===429?'A OpenAI atingiu o limite de uso ou de saldo. Tente novamente mais tarde.':response.status===401||response.status===403?'A conexão com a OpenAI precisa ser revisada pelo responsável pelo site.':'O GPT está temporariamente indisponível. Tente novamente.');
   completion=parseChatResponse(await response.json());
  }catch(e){if(controller.signal.aborted)throw error(504,'O GPT demorou para responder. A pergunta foi salva; tente novamente.');throw e;}finally{clearTimeout(timeout);}
  const finished=now(),through=turns.at(-1)?.seq||turn.seq;
  const operations=[db.prepare('UPDATE wedding_chat_turns SET answer = ?, status = ?, error = NULL, updated_at = ? WHERE id = ? AND EXISTS (SELECT 1 FROM wedding_chat_locks WHERE id = ? AND token = ? AND expires_at > ?)').bind(completion.answer,'done',finished,body.id,'main',token,finished)];
  if(completion.memory!==null)operations.push(db.prepare('INSERT INTO wedding_chat_memory (id,summary,through_seq,updated_at) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM wedding_chat_locks WHERE id = ? AND token = ? AND expires_at > ?) ON CONFLICT(id) DO UPDATE SET summary=excluded.summary, through_seq=excluded.through_seq, updated_at=excluded.updated_at').bind('main',completion.memory||memory?.summary||'',through,finished,'main',token,finished));
  const saved=await db.batch(operations);if(!saved[0].meta.changes)throw error(409,'A resposta não pôde ser salva. Atualize o chat e tente novamente.');
  const result=await db.prepare('SELECT * FROM wedding_chat_turns WHERE id = ?').bind(body.id).first();return json({turn:publicTurn(result)});
 }catch(e){
  const message=e?.status?e.message:'Não foi possível concluir a resposta. Sua pergunta pode ser reenviada.';
  if(turn&&token)try{await db.prepare('UPDATE wedding_chat_turns SET status = ?, error = ?, updated_at = ? WHERE id = ? AND status != ? AND EXISTS (SELECT 1 FROM wedding_chat_locks WHERE id = ? AND token = ?)').bind('failed',message,now(),turn.id,'done','main',token).run();}catch{}
  return json({error:message},e?.status||503);
 }finally{if(token)try{await db.prepare('DELETE FROM wedding_chat_locks WHERE id = ? AND token = ?').bind('main',token).run();}catch{}}
}
