import {createHash} from 'node:crypto';
import {PROPOSAL_SIZE_ERROR,PROPOSAL_MAX_BYTES,PROPOSAL_MAX_FILES,PROPOSAL_TYPES,proposalExtension,proposalFileProblem,cleanProposalName,proposalSignatureMatches} from './proposal-files.mjs';

const headers={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'};
const json=(body,status=200)=>Response.json(body,{status,headers});
const publicProposal=row=>({id:row.id,supplierId:row.supplier_id,name:row.name,mime:row.mime,size:row.size,createdAt:row.created_at});
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{10,100}$/.test(id);
const activeSuppliers=async db=>{
 const row=await db.prepare('SELECT state_json FROM wedding_plans WHERE id = ?').bind('main').first();
 if(!row)return new Set();
 return new Set((JSON.parse(row.state_json).suppliers||[]).map(p=>p.id));
};
export const listProposalMetadata=async(db,suppliers)=>{
 const active=new Set(suppliers.map(p=>p.id));
 if(!active.size)return [];
 const result=await db.prepare('SELECT id,supplier_id,name,mime,size,created_at FROM supplier_proposals ORDER BY created_at DESC, id').all();
 return result.results.filter(row=>active.has(row.supplier_id)).map(publicProposal);
};
const uploadSize=request=>{
 const declared=request.headers.get('X-Proposal-Size'),length=request.headers.get('Content-Length');
 for(const value of [declared,length])if(value!==null&&Number(value)>PROPOSAL_MAX_BYTES)throw {status:413,message:PROPOSAL_SIZE_ERROR};
 const value=declared??length;
 if(value===null)throw {status:411,message:'Não foi possível identificar o tamanho. Atualize a página e selecione o arquivo novamente.'};
 if(!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<=0)throw {status:400,message:'O arquivo está vazio ou tem um tamanho inválido.'};
 if(declared!==null&&length!==null&&Number(declared)!==Number(length))throw {status:400,message:'O tamanho informado não corresponde ao arquivo. Selecione-o novamente.'};
 if(!request.body)throw {status:400,message:'Escolha um arquivo.'};
 return Number(value);
};
// Only the signature prefix and the current network chunk stay in memory.
const hashProposal=async(reader,size,name,write=async()=>{})=>{
 const hash=createHash('sha256'),prefix=new Uint8Array(Math.min(size,4096));let received=0,prefixSize=0,checked=false;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   received+=value.byteLength;
   if(received>PROPOSAL_MAX_BYTES)throw {status:413,message:PROPOSAL_SIZE_ERROR};
   if(received>size)throw {status:400,message:'O arquivo recebido ultrapassou o tamanho informado. Tente novamente.'};
   const take=Math.min(value.byteLength,prefix.length-prefixSize);prefix.set(value.subarray(0,take),prefixSize);prefixSize+=take;
   if(!checked&&prefixSize===prefix.length){
    if(!proposalSignatureMatches(name,prefix))throw {status:415,message:'O conteúdo não corresponde ao tipo do arquivo. Confira a proposta.'};
    checked=true;
   }
   hash.update(value);await write(value);
  }
  if(received!==size)throw {status:400,message:'O envio foi interrompido antes de receber o arquivo completo. Tente salvar novamente.'};
  return hash.digest('hex');
 }catch(error){await reader.cancel(error).catch(()=>{});throw error;}
 finally{reader.releaseLock();}
};
const storeProposal=async(request,{size,name,mime,objectKey,bucket,createSizedStream})=>{
 const reader=request.body.getReader(),stream=createSizedStream(size),writer=stream.writable.getWriter();
 const pumping=(async()=>{
  try{const hash=await hashProposal(reader,size,name,chunk=>writer.write(chunk));await writer.close();return hash;}
  catch(error){await writer.abort(error).catch(()=>{});throw error;}
  finally{writer.releaseLock();}
 })();
 const storing=(async()=>{
  try{return await bucket.put(objectKey,stream.readable,{httpMetadata:{contentType:mime}});}
  catch(error){await Promise.allSettled([reader.cancel(error),writer.abort(error)]);throw error;}
 })();
 const [pumped,stored]=await Promise.allSettled([pumping,storing]);
 if(pumped.status==='rejected')throw pumped.reason;
 if(stored.status==='rejected')throw stored.reason;
 return pumped.value;
};
const contentDisposition=name=>{
 const ascii=name.normalize('NFKD').replace(/[^\x20-\x7e]|["\\]/g,'_');
 const encoded=encodeURIComponent(name).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
};
export const handleProposalRequest=async(request,{db,bucket,userId,appOrigin,createSizedStream=size=>new FixedLengthStream(size)})=>{
 if(!userId)return json({error:'Entre com sua conta para acessar as propostas.'},401);
 if(!db||!bucket)return json({error:'Os anexos estão indisponíveis. Tente novamente.'},503);
 const url=new URL(request.url),id=url.searchParams.get('id'),supplierId=url.searchParams.get('supplierId');
 if(request.method!=='GET'){
  const origin=request.headers.get('Origin');
  if(origin&&origin!==url.origin&&origin!==appOrigin)return json({error:'Origem inválida.'},403);
  if(request.headers.get('Sec-Fetch-Site')==='cross-site')return json({error:'Origem inválida.'},403);
 }
 try{
  const active=await activeSuppliers(db);
  if(request.method==='GET'&&!id){
   if(supplierId&&!active.has(supplierId))return json({error:'Essa opção foi removida.'},404);
   let query=db.prepare(supplierId?'SELECT id,supplier_id,name,mime,size,created_at FROM supplier_proposals WHERE supplier_id = ? ORDER BY created_at DESC, id':'SELECT id,supplier_id,name,mime,size,created_at FROM supplier_proposals ORDER BY created_at DESC, id');
   if(supplierId)query=query.bind(supplierId);
   const result=await query.all();return json({proposals:result.results.filter(row=>active.has(row.supplier_id)).map(publicProposal)});
  }
  if(!validId(id))return json({error:'Proposta inválida.'},400);
  if(request.method==='GET'||request.method==='DELETE'){
   const row=await db.prepare('SELECT * FROM supplier_proposals WHERE id = ?').bind(id).first();
   if(!row){if(request.method==='DELETE')return json({removed:id});return json({error:'Proposta não encontrada.'},404);}
   if(!active.has(row.supplier_id))return json({error:'Essa opção foi removida.'},404);
   if(request.method==='DELETE'){
    await db.prepare('DELETE FROM supplier_proposals WHERE id = ?').bind(id).run();
    try{await bucket.delete(row.object_key);}catch{console.error('Proposal object cleanup failed.');}
    return json({removed:id});
   }
   const object=await bucket.get(row.object_key);if(!object)return json({error:'Arquivo não encontrado. Anexe a proposta novamente.'},404);
   return new Response(object.body,{headers:{...headers,'Content-Type':row.mime,'Content-Length':String(row.size),'Content-Disposition':url.searchParams.get('view')==='1'&&['application/pdf','image/jpeg','image/png','image/webp'].includes(row.mime)?contentDisposition(row.name).replace(/^attachment/,'inline'):contentDisposition(row.name),'Content-Security-Policy':"sandbox; default-src 'none'"}});
  }
  if(request.method!=='POST')return json({error:'Método inválido.'},405);
  if(!supplierId||supplierId.length>200||!active.has(supplierId))return json({error:'Salve a opção antes de anexar a proposta.'},409);
  let rawName;try{rawName=decodeURIComponent(request.headers.get('X-Proposal-Name')||'');}catch{return json({error:'Nome de arquivo inválido.'},400);}
  const name=cleanProposalName(rawName),size=uploadSize(request),problem=proposalFileProblem({name,size});
  if(problem)return json({error:problem},400);
  const mime=PROPOSAL_TYPES[proposalExtension(name)];
  const existing=await db.prepare('SELECT * FROM supplier_proposals WHERE id = ?').bind(id).first();
  let hash;
  const same=row=>row&&row.supplier_id===supplierId&&row.sha256===hash&&row.name===name&&row.created_by===userId;
  if(existing){
   if(existing.supplier_id!==supplierId||existing.name!==name||existing.created_by!==userId)return json({error:'Este envio já foi utilizado. Selecione o arquivo novamente.'},409);
   hash=await hashProposal(request.body.getReader(),size,name);
   return same(existing)?json({proposal:publicProposal(existing)}):json({error:'Este envio já foi utilizado. Selecione o arquivo novamente.'},409);
  }
  const count=await db.prepare('SELECT COUNT(*) AS count FROM supplier_proposals WHERE supplier_id = ?').bind(supplierId).first();
  if(count.count>=PROPOSAL_MAX_FILES)return json({error:'Cada opção pode ter até 20 anexos. Remova um arquivo antes de enviar outro.'},409);
  const objectKey='proposals/'+crypto.randomUUID(),createdAt=new Date().toISOString();
  try{
   hash=await storeProposal(request,{size,name,mime,objectKey,bucket,createSizedStream});
   const result=await db.prepare('INSERT OR IGNORE INTO supplier_proposals (id,supplier_id,name,mime,size,object_key,sha256,created_at,created_by) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM wedding_plans, json_each(wedding_plans.state_json, \'$.suppliers\') AS supplier WHERE wedding_plans.id = \'main\' AND json_extract(supplier.value, \'$.id\') = ?) AND (SELECT COUNT(*) FROM supplier_proposals WHERE supplier_id = ?) < ?').bind(id,supplierId,name,mime,size,objectKey,hash,createdAt,userId,supplierId,supplierId,PROPOSAL_MAX_FILES).run();
   if(!result.meta.changes){
    await bucket.delete(objectKey);
    const prior=await db.prepare('SELECT * FROM supplier_proposals WHERE id = ?').bind(id).first();
    return same(prior)?json({proposal:publicProposal(prior)}):json({error:'A opção foi removida ou atingiu o limite de anexos. Reabra o cadastro.'},409);
   }
  }catch(error){try{await bucket.delete(objectKey);}catch{}throw error;}
  return json({proposal:publicProposal({id,supplier_id:supplierId,name,mime,size:size,created_at:createdAt})},201);
 }catch(error){return json({error:error?.status?error.message:'Não foi possível acessar a proposta. Tente novamente.'},error?.status||503);}
};

export {uploadSize, storeProposal, contentDisposition};
