import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createPlannerFixture} from './planner-ui-fixture.mjs';
import {seedState} from '../lib/seed-data.ts';
let configured=false,fail=false;const turns=[],requests=[];
const fetchMock=async(url,options={})=>{
 if(url==='/api/state')return Response.json({state:structuredClone(seedState),revision:1,proposals:[],user:{name:'Participante',email:'test@example.com',ratingKey:'test-key'}});
 if(options.method==='POST'){
  const body=JSON.parse(options.body);requests.push(body);
  if(fail)return Response.json({error:'Falha temporária. Tente novamente.'},{status:503});
  const turn={id:body.id,seq:turns.length+1,author:'Maria Clara',message:body.message,answer:'Vamos planejar juntos.',status:'done',createdAt:Date.now(),updatedAt:Date.now()};turns.push(turn);return Response.json({turn});
 }
 return Response.json({configured,turns,memory:turns.length?'O casal prefere flores brancas.':'',memoryUpdatedAt:turns.length?Date.now():null,hasMore:false,busy:false});
};
const {script,sandbox}=createPlannerFixture({online:true,fetch:fetchMock});
sandbox.assert=assert;sandbox.enableChat=()=>{configured=true;};sandbox.failChat=value=>{fail=value;};sandbox.chatRequests=()=>requests;
vm.createContext(sandbox);vm.runInContext(script,sandbox);
await vm.runInContext(`(async()=>{
 await connectCloud();await loadChat();route('chat');
 assert.equal($('page-chat').hidden,false);assert.equal($('chat-send').disabled,true);assert($('chat-notice').textContent.includes('ativação'));assert.equal(chatTurns.length,0);
 console.log('PASS the shared chat page clearly reports missing activation without fake messages');
 enableChat();await loadChat();assert.equal($('chat-send').disabled,false);assert.equal($('chat-notice').textContent,'');
 $('chat-message').value='Preferimos flores brancas.';await sendChat();assert.equal(chatTurns.length,1);assert.equal($('chat-message').value,'');assert($('chat-thread').innerHTML.includes('Maria Clara'));assert.equal($('chat-memory-text').textContent,'O casal prefere flores brancas.');
 console.log('PASS a message and answer appear with their author and shared memory');
 $('chat-message').value='Segunda pergunta';failChat(true);await sendChat();assert.equal($('chat-message').value,'Segunda pergunta');const failedId=chatRequests().at(-1).id;failChat(false);await sendChat();assert.equal(chatRequests().at(-1).id,failedId);assert.equal(chatTurns.length,2);
 console.log('PASS network failures retain the draft and reuse its request ID on retry');
 chatTurns[0].author='<img src=x onerror=alert(1)>';chatTurns[0].message='<script>alert(1)</script>';chatTurns[0].answer='<img src=x>';renderChatThread();assert(!$('chat-thread').innerHTML.includes('<img'));assert(!$('chat-thread').innerHTML.includes('<script'));assert($('chat-thread').innerHTML.includes('&lt;script&gt;'));
 console.log('PASS participant and GPT content render as text rather than executable HTML');
 console.log(JSON.stringify({chatUiTests:4,status:'passed'}));
})()`,sandbox);
