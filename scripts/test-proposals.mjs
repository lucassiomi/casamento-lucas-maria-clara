import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {deflateSync} from 'node:zlib';
import {zipSync,strToU8,unzipSync} from 'fflate';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import {parseProposalText,parseProposalMoney,proposalFormValues,proposalXmlText} from '../lib/proposal-model.mjs';
import {proposalFileProblem,PROPOSAL_MAX_BYTES} from '../lib/proposal-files.mjs';
import {handleProposalRequest,listProposalMetadata} from '../lib/proposal-storage.mjs';
import {readProposal} from '../public/proposal-reader.mjs';
import {validateState} from '../lib/state-model.mjs';
import {applyDelta,diffState,SyncConflict} from '../lib/sync-model.mjs';
import {seedState} from '../lib/seed-data.ts';

let tests=0;
const test=async(name,fn)=>{await fn();tests++;console.log('PASS',name);};
await test('Brazilian currency separators, cents, spaces and real zero are parsed exactly',()=>{
 for(const [input,value] of [['R$ 12.500,45',12500.45],['12000',12000],['180,50',180.5],['R$ 180.50',180.5],['12 500,00',12500],['0,00',0]])assert.equal(parseProposalMoney(input),value);
 for(const input of ['-100','12,345','12.34.5','100000001','R$ a cotar'])assert.equal(parseProposalMoney(input),null);
});
await test('a proposal provides its company, phone, website and complete price without adding installments',()=>{
 const r=parseProposalText('Empresa: Flores da Serra\nCNPJ: 12.345.678/0001-90\nCPF: 12345678900\nTelefone: (15) 99999-1234\nwww.flores.com.br\nValor total: R$ 12.500,00\nEntrada: R$ 2.500,00\n5 parcelas de R$ 2.000,00\nTaxa extra: R$ 500,00');
 assert.equal(r.fields.name,'Flores da Serra');assert.equal(r.fields.contact,'(15) 99999-1234');assert.equal(r.fields.url,'https://www.flores.com.br/');assert.equal(r.offers.length,1);assert.equal(r.offers[0].price,12500);
});
await test('a deposit on the same line never replaces the full price',()=>{
 const r=parseProposalText('Valor total: R$ 10.000,00; Entrada: R$ 2.000,00');assert.equal(r.offers.length,1);assert.equal(r.offers[0].price,10000);
});
await test('multiple packages stay separate, preserve their quantities and require a choice',()=>{
 const r=parseProposalText('Pacote Prata\nPara 200 pessoas\nValor: R$ 180,00 por pessoa\nPacote Ouro\nPara 250 pessoas\nValor: R$ 250,00 por pessoa');
 assert.equal(r.offers.length,2);assert.equal(proposalFormValues(r).price,undefined);
 assert.deepEqual(proposalFormValues(r,r.offers[1].id),{price:250,priceType:'pessoa',quantity:250,proposalPackage:'Pacote Ouro'});
 assert.equal(r.offers[0].quantity,200);assert.equal(r.offers[1].quantity,250);
});
await test('selecting a package uses that package’s services and leaves the other package out',()=>{
 const r=parseProposalText('Pacote Prata\nValor: R$ 10000,00\nInclui:\nFotografia por 6 horas\nPacote Ouro\nValor: R$ 16000,00\nInclui:\nFotografia e filme por 10 horas');
 assert.equal(proposalFormValues(r).includes,undefined);assert.equal(proposalFormValues(r,r.offers[1].id).includes,'Inclui:\nFotografia e filme por 10 horas');assert.equal(proposalFormValues(r,r.offers[0].id).includes,'Inclui:\nFotografia por 6 horas');
});
await test('decimal-point values and labeled prices without a currency sign are not truncated',()=>{
 assert.equal(parseProposalText('Investimento total R$ 180.50').offers[0].price,180.5);
 assert.equal(parseProposalText('Investimento: 12000').offers[0].price,12000);
});
await test('unrelated dates, IDs and hourly fees do not become the package price',()=>{
 const r=parseProposalText('Casamento 04.12.2027\nCNPJ 12.345.678/0001-90\nContato: contato@flores.com.br\nHora extra: R$ 800,00\nR$ 500,00 por hora');
 assert.equal(r.offers.length,0);assert.equal(r.fields.contact,'contato@flores.com.br');assert.equal(r.fields.url,undefined);assert.equal(r.fields.name,undefined);
});
await test('services are extracted as text and unsafe website protocols are ignored',()=>{
 const r=parseProposalText('Serviços inclusos:\nFlores e mobiliário\nMontagem da cerimônia\nValor total: R$ 6000,00\nSite: javascript:alert(1)');
 assert.equal(r.fields.includes,'Serviços inclusos:\nFlores e mobiliário\nMontagem da cerimônia');assert.equal(r.fields.url,undefined);
});
await test('DOCX entities and adjacent Word text runs retain readable names and numbers',()=>{
 const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Empresa: Flores &amp; Cia</w:t></w:r></w:p><w:p><w:r><w:t>Valor total: R$ </w:t></w:r><w:r><w:t>12.500,00</w:t></w:r></w:p></w:body></w:document>';
 const text=proposalXmlText(xml);assert.equal(parseProposalText(text).fields.name,'Flores & Cia');assert.equal(parseProposalText(text).offers[0].price,12500);
});
await test('Word documents with another namespace prefix remain readable',()=>{
 const xml='<a:document xmlns:a="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><a:body><a:p><a:r><a:t>Valor total: R$ 12345,00</a:t></a:r></a:p></a:body></a:document>';assert.equal(parseProposalText(proposalXmlText(xml)).offers[0].price,12345);
});
await test('legacy supplier records keep their data and package selection merges with another person’s contact edit',()=>{
 const legacy={id:'supplier-one',type:'outros',name:'Fornecedor existente',customType:'Decoração',status:'pesquisa',available:'nao_verificada',price:null,priceType:'total',quantity:250,extras:0,paid:0,details:{},includes:'',contact:'',url:'',nextStep:'',notes:''};
 const original=validateState({...structuredClone(seedState),suppliers:[legacy]});assert.deepEqual(original.suppliers[0],legacy);
 const a=structuredClone(original),b=structuredClone(original);a.suppliers[0].proposalPackage='Pacote Ouro';a.suppliers[0].price=12500;b.suppliers[0].contact='Contato atualizado por outra pessoa';
 const merged=validateState(applyDelta(applyDelta(original,diffState(original,a)),diffState(original,b)));assert.equal(merged.suppliers[0].proposalPackage,'Pacote Ouro');assert.equal(merged.suppliers[0].contact,b.suppliers[0].contact);assert.equal(merged.suppliers[0].price,12500);
 const conflicting=structuredClone(original);conflicting.suppliers[0].proposalPackage='Pacote Prata';assert.throws(()=>applyDelta(merged,diffState(original,conflicting)),SyncConflict);
});
await test('an actual zipped DOCX is decoded and parsed without contacting any external server',async()=>{
 const bytes=zipSync({'word/document.xml':strToU8('<w:document><w:body><w:p><w:r><w:t>Fornecedor: Buffet da Serra</w:t></w:r></w:p><w:p><w:r><w:t>Investimento total: R$ 25.400,00</w:t></w:r></w:p></w:body></w:document>'),'irrelevant/image.bin':new Uint8Array(1000)});
 const result=await readProposal(new File([bytes],'proposta.docx'),()=>{},{loadZip:async()=>({unzipSync}),xmlText:proposalXmlText});
 const parsed=parseProposalText(result.text);assert.equal(parsed.fields.name,'Buffet da Serra');assert.equal(parsed.offers[0].price,25400);
});
await test('oversized decompressed DOCX content is rejected before inflation',async()=>{
 const bytes=zipSync({'word/document.xml':new Uint8Array(2*1024*1024+1)});
 await assert.rejects(()=>readProposal(new File([bytes],'proposta.docx'),()=>{},{loadZip:async()=>({unzipSync}),xmlText:proposalXmlText}),/grande demais/);
});
function pdfFixture(lines){
 const compressed=deflateSync(Buffer.from('BT /F1 12 Tf 50 750 Td '+lines.map((line,i)=>(i?'0 -20 Td ':'')+'('+line.replace(/[()\\]/g,c=>'\\'+c)+') Tj').join('\n')+' ET','latin1'));
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',Buffer.concat([Buffer.from('<< /Length '+compressed.length+' /Filter /FlateDecode >>\nstream\n'),compressed,Buffer.from('\nendstream')])];
 const parts=[Buffer.from('%PDF-1.4\n')],offsets=[0];let size=parts[0].length;
 objects.forEach((object,i)=>{offsets.push(size);const bytes=Buffer.concat([Buffer.from((i+1)+' 0 obj\n'),Buffer.isBuffer(object)?object:Buffer.from(object),Buffer.from('\nendobj\n')]);parts.push(bytes);size+=bytes.length;});
 parts.push(Buffer.from('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+size+'\n%%EOF'));return Buffer.concat(parts);
}
const nodePdf={...pdfjs,getDocument:options=>pdfjs.getDocument({...options,cMapUrl:new URL('../node_modules/pdfjs-dist/cmaps/',import.meta.url).pathname,standardFontDataUrl:new URL('../node_modules/pdfjs-dist/standard_fonts/',import.meta.url).pathname,wasmUrl:new URL('../node_modules/pdfjs-dist/wasm/',import.meta.url).pathname})};
await test('a real compressed PDF is decoded into a phone, website and per-person package',async()=>{
 const result=await readProposal(new File([pdfFixture(['Empresa: Buffet da Serra','Telefone: (15) 99999-1234','https://buffet.example.com','Pacote Ouro','250 pessoas','Valor: R$ 180,50 por pessoa'])],'proposta.pdf'),()=>{},{loadPdf:async()=>nodePdf});
 const r=parseProposalText(result.text);assert.equal(r.fields.name,'Buffet da Serra');assert.equal(r.fields.contact,'(15) 99999-1234');assert.equal(r.fields.url,'https://buffet.example.com/');assert.equal(r.offers[0].price,180.5);assert.equal(r.offers[0].priceType,'pessoa');assert.equal(r.offers[0].quantity,250);
});
await test('a PDF without text reports manual entry while remaining a valid attachment',async()=>{
 await assert.rejects(()=>readProposal(new File([pdfFixture([])],'digitalizacao.pdf'),()=>{},{loadPdf:async()=>nodePdf}),/digitaliza/);
});
await test('TXT works and images give a clear manual-entry explanation',async()=>{
 const r=await readProposal(new File(['Valor total: R$ 4500,00'],'proposta.txt'));assert.equal(parseProposalText(r.text).offers[0].price,4500);
 await assert.rejects(()=>readProposal(new File([new Uint8Array([137,80])],'foto.png')),/Fotos/);
 assert(proposalFileProblem({name:'arquivo.exe',size:100}));assert(proposalFileProblem({name:'proposta.pdf',size:PROPOSAL_MAX_BYTES+1}));
});

function environment(){
 const sqlite=new DatabaseSync(':memory:');
 for(const filename of ['0000_goofy_redwing.sql','0001_spicy_barracuda.sql'])sqlite.exec(fs.readFileSync(new URL('../drizzle/'+filename,import.meta.url),'utf8'));
 const state={suppliers:[{id:'supplier-one'},{id:'supplier-two'}],guests:[{id:'existing-guest',name:'Existing guest'}]};
 sqlite.prepare('INSERT INTO wedding_plans (id,state_json,revision,updated_at) VALUES (?,?,?,?)').run('main',JSON.stringify(state),42,'2026-10-12');
 const db={prepare(sql){let values=[];return {bind(...v){values=v;return this;},async first(){return sqlite.prepare(sql).get(...values)||null;},async all(){return {results:sqlite.prepare(sql).all(...values)};},async run(){const r=sqlite.prepare(sql).run(...values);return {meta:{changes:Number(r.changes)}};}};}};
 const objects=new Map(),bucket={async put(key,stream){assert(stream instanceof ReadableStream,'Uploads must stream to storage');objects.set(key,new Uint8Array(await new Response(stream).arrayBuffer()));},async get(key){const data=objects.get(key);return data?{body:new Blob([data]).stream()}:null;},async delete(key){objects.delete(key);}};
 return {sqlite,state,objects,context:{db,bucket,userId:'viewer-a',appOrigin:'https://wedding.example',createSizedStream:()=>new TransformStream()}};
}
const fileBytes=new TextEncoder().encode('%PDF-1.4\nA wedding proposal\n%%EOF'),base='https://wedding.example/api/proposals',upload=(id='proposal-00001',supplierId='supplier-one',name='proposta.pdf',bytes=fileBytes)=>new Request(base+'?id='+id+'&supplierId='+supplierId,{method:'POST',headers:{Origin:'https://wedding.example','X-Proposal-Name':encodeURIComponent(name),'Content-Type':'application/pdf','X-Proposal-Size':String(bytes.byteLength)},body:bytes});
await test('an uploaded proposal persists in SQL and R2 and downloads identical bytes for another collaborator',async()=>{
 const e=environment(),response=await handleProposalRequest(upload(),e.context);assert.equal(response.status,201);const data=await response.json();assert.equal(data.proposal.supplierId,'supplier-one');assert.equal(e.objects.size,1);assert.equal(e.sqlite.prepare('SELECT COUNT(*) AS n FROM supplier_proposals').get().n,1);
 const download=await handleProposalRequest(new Request(base+'?id='+data.proposal.id),{...e.context,userId:'viewer-b'});assert.equal(download.status,200);assert.deepEqual(new Uint8Array(await download.arrayBuffer()),fileBytes);assert.match(download.headers.get('Content-Disposition'),/^attachment;/);assert.equal(download.headers.get('X-Content-Type-Options'),'nosniff');
 const metadata=await listProposalMetadata(e.context.db,e.state.suppliers);assert.equal(metadata.length,1);assert.equal(metadata[0].name,'proposta.pdf');assert.equal(metadata[0].objectKey,undefined);assert.equal(e.sqlite.prepare('SELECT revision FROM wedding_plans').get().revision,42);assert.equal(JSON.parse(e.sqlite.prepare('SELECT state_json FROM wedding_plans').get().state_json).guests[0].id,'existing-guest');
});
await test('retrying the same upload is idempotent and cannot overwrite someone else’s file',async()=>{
 const e=environment();assert.equal((await handleProposalRequest(upload(),e.context)).status,201);assert.equal((await handleProposalRequest(upload(),e.context)).status,200);assert.equal(e.objects.size,1);assert.equal((await handleProposalRequest(upload(),{...e.context,userId:'viewer-b'})).status,409);assert.equal(e.objects.size,1);
});
await test('anonymous readers and cross-origin writes are blocked before accessing attachments',async()=>{
 const e=environment();assert.equal((await handleProposalRequest(new Request(base),{...e.context,userId:undefined})).status,401);
 const request=upload();request.headers.set('Origin','https://another.example');assert.equal((await handleProposalRequest(request,e.context)).status,403);assert.equal(e.objects.size,0);
});
await test('missing suppliers, wrong signatures and oversized request bodies are rejected',async()=>{
 const e=environment();assert.equal((await handleProposalRequest(upload('proposal-00001','missing-provider'),e.context)).status,409);assert.equal((await handleProposalRequest(upload('proposal-00001','supplier-one','proposta.pdf',new TextEncoder().encode('<script>alert(1)</script>')),e.context)).status,415);
 const request=upload();request.headers.set('Content-Length',String(PROPOSAL_MAX_BYTES+1));assert.equal((await handleProposalRequest(request,e.context)).status,413);assert.equal(e.objects.size,0);
});
await test('a deleted supplier hides its files and undo restores access without losing attachments',async()=>{
 const e=environment();await handleProposalRequest(upload(),e.context);e.sqlite.prepare('UPDATE wedding_plans SET state_json = ?').run(JSON.stringify({...e.state,suppliers:[]}));assert.equal((await handleProposalRequest(new Request(base+'?id=proposal-00001'),e.context)).status,404);assert.equal((await listProposalMetadata(e.context.db,[])).length,0);assert.equal(e.objects.size,1);
 e.sqlite.prepare('UPDATE wedding_plans SET state_json = ?').run(JSON.stringify(e.state));assert.equal((await handleProposalRequest(new Request(base+'?id=proposal-00001'),e.context)).status,200);
});
await test('a provider deletion during upload is detected atomically and the new object is cleaned up',async()=>{
 const e=environment(),put=e.context.bucket.put;e.context.bucket.put=async(key,bytes)=>{await put(key,bytes);e.sqlite.prepare('UPDATE wedding_plans SET state_json = ?').run(JSON.stringify({...e.state,suppliers:[]}));};
 assert.equal((await handleProposalRequest(upload(),e.context)).status,409);assert.equal(e.objects.size,0);assert.equal(e.sqlite.prepare('SELECT COUNT(*) AS n FROM supplier_proposals').get().n,0);
});
await test('simultaneous retries cannot create duplicate database rows or leave a second object',async()=>{
 const e=environment(),responses=await Promise.all([handleProposalRequest(upload(),e.context),handleProposalRequest(upload(),e.context)]);assert(responses.every(r=>[200,201].includes(r.status)));assert.equal(e.objects.size,1);assert.equal(e.sqlite.prepare('SELECT COUNT(*) AS n FROM supplier_proposals').get().n,1);
});
await test('explicit file removal deletes only that attachment and can be retried safely',async()=>{
 const e=environment();await handleProposalRequest(upload(),e.context);await handleProposalRequest(upload('proposal-00002','supplier-two'),e.context);
 const deletion=()=>handleProposalRequest(new Request(base+'?id=proposal-00001',{method:'DELETE',headers:{Origin:'https://wedding.example'}}),{...e.context,userId:'viewer-b'});
 assert.equal((await deletion()).status,200);assert.equal((await deletion()).status,200);assert.equal(e.objects.size,1);assert.equal((await listProposalMetadata(e.context.db,e.state.suppliers))[0].supplierId,'supplier-two');
});
await test('the per-supplier limit is enforced without affecting another supplier’s uploads',async()=>{
 const e=environment();for(let n=0;n<20;n++)assert.equal((await handleProposalRequest(upload('proposal-limit-'+String(n).padStart(3,'0')),e.context)).status,201);
 assert.equal((await handleProposalRequest(upload('proposal-limit-999'),e.context)).status,409);assert.equal((await handleProposalRequest(upload('proposal-limit-998','supplier-two'),e.context)).status,201);assert.equal(e.objects.size,21);
});
await test('Unicode filenames survive download headers and unsafe path characters are removed',async()=>{
 const e=environment();await handleProposalRequest(upload('proposal-00001','supplier-one','Proposta Açúcar "2027".pdf'),e.context);const response=await handleProposalRequest(new Request(base+'?id=proposal-00001'),e.context);const header=response.headers.get('Content-Disposition');assert(header.includes("filename*=UTF-8''Proposta%20A%C3%A7%C3%BAcar"));assert(!header.includes('\r'));
});
const streamedUpload=(actualSize,declaredSize=actualSize,{failAfter=null}={})=>{
 let offset=0;
 const body=new ReadableStream({pull(controller){
  if(failAfter!==null&&offset>=failAfter){controller.error(new Error('Connection interrupted'));return;}
  if(offset>=actualSize){controller.close();return;}
  const bytes=new Uint8Array(Math.min(65536,actualSize-offset));if(!offset)bytes.set(fileBytes);offset+=bytes.length;controller.enqueue(bytes);
 }});
 return new Request(base+'?id=proposal-large-001&supplierId=supplier-one',{method:'POST',headers:{Origin:'https://wedding.example','X-Proposal-Name':'grande.pdf','X-Proposal-Size':String(declaredSize)},body,duplex:'half'});
};
await test('a 50 MB proposal streams to storage and downloads intact to another collaborator',async()=>{
 assert.equal(PROPOSAL_MAX_BYTES,50*1024*1024);assert.equal(proposalFileProblem({name:'grande.pdf',size:PROPOSAL_MAX_BYTES}),'');
 const e=environment(),response=await handleProposalRequest(streamedUpload(PROPOSAL_MAX_BYTES),e.context);assert.equal(response.status,201);const data=await response.json();assert.equal(data.proposal.size,PROPOSAL_MAX_BYTES);
 const download=await handleProposalRequest(new Request(base+'?id='+data.proposal.id),{...e.context,userId:'viewer-b'});assert.equal(Number(download.headers.get('Content-Length')),PROPOSAL_MAX_BYTES);
 const hash=createHash('sha256'),reader=download.body.getReader();let total=0;while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;hash.update(value);}assert.equal(total,PROPOSAL_MAX_BYTES);
 assert.equal(hash.digest('hex'),e.sqlite.prepare('SELECT sha256 FROM supplier_proposals WHERE id = ?').get(data.proposal.id).sha256);
 const retry=await handleProposalRequest(streamedUpload(PROPOSAL_MAX_BYTES),e.context);assert.equal(retry.status,200);assert.equal(e.objects.size,1);
});
await test('oversized, shortened, expanded and interrupted streams never create an attachment',async()=>{
 for(const request of [streamedUpload(PROPOSAL_MAX_BYTES+1),streamedUpload(8192,16384),streamedUpload(16384,8192),streamedUpload(PROPOSAL_MAX_BYTES+1,PROPOSAL_MAX_BYTES),streamedUpload(100000,100000,{failAfter:65536})]){
  const e=environment(),response=await handleProposalRequest(request,e.context);assert([400,413,503].includes(response.status));assert.equal(e.objects.size,0);assert.equal(e.sqlite.prepare('SELECT COUNT(*) AS n FROM supplier_proposals').get().n,0);
 }
});
await test('a storage outage cancels the incoming stream and leaves no row or object',async()=>{
 const e=environment();e.context.bucket.put=async(key,stream)=>{await stream.cancel(new Error('Storage unavailable'));throw new Error('Storage unavailable');};
 const response=await handleProposalRequest(streamedUpload(20*1024*1024),e.context);assert.equal(response.status,503);assert.equal(e.objects.size,0);assert.equal(e.sqlite.prepare('SELECT COUNT(*) AS n FROM supplier_proposals').get().n,0);
});
await test('legacy browsers may provide Content-Length and contradictory lengths are rejected',async()=>{
 const e=environment(),request=upload();request.headers.delete('X-Proposal-Size');request.headers.set('Content-Length',String(fileBytes.length));assert.equal((await handleProposalRequest(request,e.context)).status,201);
 const conflict=upload('proposal-00002');conflict.headers.set('Content-Length',String(fileBytes.length+1));assert.equal((await handleProposalRequest(conflict,e.context)).status,400);
 const missing=upload('proposal-00003');missing.headers.delete('X-Proposal-Size');assert.equal((await handleProposalRequest(missing,e.context)).status,411);
});
console.log(JSON.stringify({proposalTests:tests,status:'passed'}));
