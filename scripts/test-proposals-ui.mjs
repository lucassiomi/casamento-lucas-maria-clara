import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createPlannerFixture} from './planner-ui-fixture.mjs';
import {seedState} from '../lib/seed-data.ts';
import {applyDelta} from '../lib/sync-model.mjs';
import {validateState} from '../lib/state-model.mjs';
import {parseProposalText} from '../lib/proposal-model.mjs';
import {readProposal} from '../public/proposal-reader.mjs';

let remote=validateState({...structuredClone(seedState),suppliers:[],ratings:[]}),revision=1,postGate=null,releasePost=null,failUpload=false;
const calls=[],files=new Map();
const fetchMock=async(url,options={})=>{
 const method=options.method||'GET';calls.push({url,method});
 if(url==='/api/state'){
  if(method==='POST'){if(postGate)await postGate;const mutation=JSON.parse(options.body);remote=validateState(applyDelta(remote,mutation.operations));revision++;return Response.json({state:remote,revision});}
  return Response.json({state:remote,revision,proposals:[...files.values()].map(f=>f.metadata),user:{name:'Pessoa conectada',email:'viewer@example.com',ratingKey:'viewer-key'}});
 }
 if(url==='/api/proposals/analyze')return Response.json({result:parseProposalText(JSON.parse(options.body).text)});
 const parsed=new URL(url,'https://wedding.example'),id=parsed.searchParams.get('id');
 if(method==='POST'){
  if(failUpload){failUpload=false;return Response.json({error:'Falha de envio de teste'},{status:503});}
  assert.equal(options.headers['X-Proposal-Size'],String(options.body.size));
  const metadata={id,supplierId:parsed.searchParams.get('supplierId'),name:decodeURIComponent(options.headers['X-Proposal-Name']),size:options.body.size,mime:options.body.type,createdAt:'2026-10-12T12:00:00Z'};
  files.set(id,{metadata,file:options.body});return Response.json({proposal:metadata},{status:201});
 }
 if(method==='DELETE'){files.delete(id);return Response.json({removed:id});}
 const file=files.get(id)?.file;return file?new Response(file):Response.json({error:'Arquivo ausente'},{status:404});
};
const {script,sandbox,nodes,events}=createPlannerFixture({online:true,fetch:fetchMock});
sandbox.assert=assert;sandbox.reader=readProposal;sandbox.setPostGate=()=>{postGate=new Promise(resolve=>releasePost=resolve);};sandbox.releasePost=()=>{releasePost?.();postGate=null;};sandbox.getUploadCalls=()=>calls.filter(c=>c.method==='POST'&&c.url.startsWith('/api/proposals?')).length;sandbox.failUpload=()=>{failUpload=true;};sandbox.serverFileCount=()=>files.size;sandbox.addPeerAttachment=id=>files.set('peer-proposal-001',{metadata:{id:'peer-proposal-001',supplierId:id,name:'Outro orçamento.txt',size:20,mime:'text/plain',createdAt:'2026-10-12T13:00:00Z'},file:new File(['Valor total: R$ 9000,00'],'Outro orçamento.txt')});
vm.createContext(sandbox);vm.runInContext(script,sandbox,{filename:'planner-client.js'});
await vm.runInContext(`(async()=>{
 await connectCloud();proposalReaderPromise=Promise.resolve({readProposal:reader});
 let tests=0;const test=async(name,fn)=>{await fn();tests++;console.log('PASS',name);},event={preventDefault(){}};
 await test('a new choice accepts a file and fills its company, phone, website, package and per-person amount',async()=>{
  route('buffet');openProvider();
  await stageProposalFiles([new File(['Fornecedor: Buffet de teste\\nTelefone: (15) 99999-1234\\nhttps://buffet.example.com\\nPacote Especial\\n200 convidados\\nValor: R$ 125,50 por pessoa'],'proposta.txt',{type:'text/plain'})]);
  const f=$('provider-form');assert.equal(f.elements.name.value,'Buffet de teste');assert.equal(f.elements.contact.value,'(15) 99999-1234');assert.equal(f.elements.url.value,'https://buffet.example.com/');assert.equal(f.elements.price.value,'125.5');assert.equal(f.elements.priceType.value,'pessoa');assert.equal(f.elements.quantity.value,'200');assert.equal(f.elements.proposalPackage.value,'Pacote Especial');assert.equal(f.elements.status.value,'orcamento');assert.equal(proposalDrafts.length,1);assert.equal($('provider-proposal-review').hidden,false);assert.equal($('provider-submit').disabled,false);
 });
 await test('saving waits for the new supplier to be acknowledged before uploading its proposal',async()=>{
  setPostGate();const before=getUploadCalls(),promise=submitProvider(event);assert.equal(getUploadCalls(),before);assert.equal(proposalBusy,true);assert.equal(cloudSending,true);assert.equal($('provider-submit').disabled,true);const id=$('provider-form').elements.id.value;assert(id);
  const sending=sendPending();assert.equal(sending,cloudSendPromise);releasePost();await promise;
  assert.equal(proposalBusy,false);assert.equal($('provider-dialog').open,false);assert.equal(getUploadCalls(),before+1);assert.equal(proposalForSupplier(id).length,1);assert.equal(serverFileCount(),1);renderProviders();assert($('provider-list').innerHTML.includes('proposta.txt'));assert($('provider-list').innerHTML.includes('Baixar'));assert($('provider-list').innerHTML.includes('Pacote Especial'));assert.equal(validateState(JSON.parse(localStorage.getItem(STORE_KEY))).suppliers[0].proposalPackage,'Pacote Especial');
 });
 await test('reading another quote preserves existing values until its fields are explicitly selected',async()=>{
  const p=state.suppliers[0];openProvider(p.id);const f=$('provider-form'),before=f.elements.price.value;
  await stageProposalFiles([new File(['Empresa: Outro fornecedor\\nhttps://outro.example.com\\nValor total: R$ 18000,00'],'outra.txt',{type:'text/plain'})]);
  assert.equal(f.elements.name.value,p.name);assert.equal(f.elements.url.value,p.url);assert.equal(f.elements.price.value,before);assert($('proposal-review-fields').innerHTML.includes('Marque para substituir'));
  applyProposalFormValues(proposalFormValues(proposalReview.result,proposalReview.result.offers[0].id),{onlyEmpty:false,keys:['price','priceType']});assert.equal(f.elements.price.value,'18000');assert.equal(f.elements.name.value,p.name);
 });
 await test('a failed upload keeps the draft and retry attaches it to the same card without duplication',async()=>{
  const id=$('provider-form').elements.id.value,count=state.suppliers.length;failUpload();await submitProvider(event);assert.equal($('provider-dialog').open,true);assert.equal(proposalBusy,false);assert.equal(proposalDrafts[0].status,'error');assert($('provider-proposal-status').textContent.includes('Falha de envio'));assert.equal(state.suppliers.length,count);
  const draftId=proposalDrafts[0].id;await submitProvider(event);assert.equal(state.suppliers.length,count);assert.equal($('provider-form').elements.id.value,id);assert(proposalForSupplier(id).some(p=>p.id===draftId));assert.equal(serverFileCount(),2);assert.equal($('provider-dialog').open,false);
 });
 await test('a shared attachment added by someone else appears even when the planning revision is unchanged',async()=>{
  const id=state.suppliers[0].id,previous=cloudRevision;addPeerAttachment(id);await pollCloud();assert.equal(cloudRevision,previous);assert.equal(proposalForSupplier(id).length,3);renderProviders();assert($('provider-list').innerHTML.includes('Outro orçamento.txt'));
 });
 await test('saved proposals can be reopened to fill fields and attachment names are escaped',async()=>{
  const id=state.suppliers[0].id;await readSavedProposal('peer-proposal-001',id);assert.equal($('provider-dialog').open,true);assert.equal(proposalReview.result.offers[0].price,9000);assert.equal($('provider-form').elements.price.value,'18000');
  const row=proposalAttachments[0],name=row.name;row.name='<img src=x onerror=alert(1)>.txt';assert(proposalSavedRow(row).includes('&lt;img'));assert(!proposalSavedRow(row).includes('<img'));row.name=name;
 });
 await test('choosing a package imports only selected fields and persists the selected package for comparison',async()=>{
  const f=$('provider-form');f.elements.price.value='';f.elements.proposalPackage.value='';proposalReview={name:'pacotes.txt',result:parseProposalText('Pacote Prata\\n200 pessoas\\nR$ 120,00 por pessoa\\nPacote Ouro\\n250 pessoas\\nR$ 180,00 por pessoa'),warnings:[]};renderProposalReview();assert.equal($('proposal-offer').value,'');assert.equal(f.elements.price.value,'');
  $('proposal-offer').value='offer-1';$('proposal-offer').emit('change');assert($('proposal-review-fields').innerHTML.includes('Pacote Ouro'));$('proposal-apply').emit('click');assert.equal(f.elements.price.value,'180');assert.equal(f.elements.proposalPackage.value,'Pacote Ouro');assert.equal(f.elements.priceType.value,'pessoa');assert.equal(f.elements.quantity.value,'250');
  await submitProvider(event);await sendPending();assert.equal(state.suppliers[0].proposalPackage,'Pacote Ouro');assert(providerDetailsLines(state.suppliers[0]).some(([label,value])=>label==='Pacote da proposta'&&value==='Pacote Ouro'));
 });
 await test('removing one attachment leaves other files, the card and its planning data intact',async()=>{
  const id=state.suppliers[0].id;openProvider(id);removeSavedProposal('peer-proposal-001');await confirmAction();$('confirm-dialog').close();assert(!proposalAttachments.some(p=>p.id==='peer-proposal-001'));assert.equal(proposalForSupplier(id).length,2);assert.equal(state.suppliers[0].proposalPackage,'Pacote Ouro');assert.equal(serverFileCount(),2);
 });
 await test('a proposal over 10 MB can upload without starting automatic extraction',async()=>{
  openProvider(state.suppliers[0].id);const content=new Uint8Array(12*1024*1024);content.set(new TextEncoder().encode('%PDF-1.4'));const file=new File([content],'proposta grande.pdf',{type:'application/pdf'});
  await stageProposalFiles([file]);assert.equal(proposalDrafts.length,1);assert.equal(proposalDrafts[0].extraction,null);assert.equal(proposalReading,false);assert.equal($('provider-submit').disabled,false);assert($('provider-proposal-status').textContent.includes('Arquivo grande'));assert($('provider-proposal-list').innerHTML.includes('Ler proposta'));
  const id=proposalDrafts[0].id;await submitProvider(event);assert.equal($('provider-dialog').open,false);assert(proposalAttachments.some(p=>p.id===id&&p.size===file.size));
 });
 await test('oversized selections show the current limit and do not stage a draft',async()=>{
  openProvider(state.suppliers[0].id);await stageProposalFiles([{name:'proposta enorme.pdf',size:PROPOSAL_MAX_BYTES+1}]);assert.equal(proposalDrafts.length,0);assert(proposalFileProblem({name:'proposta enorme.pdf',size:PROPOSAL_MAX_BYTES+1}).includes('50 MB'));
 });
 console.log(JSON.stringify({proposalUiTests:tests,status:'passed'}));
})()`,sandbox,{filename:'proposals-ui-checks.js'});
