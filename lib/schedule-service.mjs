import {gSeed,gChange} from './schedule-model.mjs';
import {uploadSize,storeProposal,contentDisposition} from './proposal-storage.mjs';
import {cleanProposalName,proposalExtension,proposalFileProblem,PROPOSAL_TYPES} from './proposal-files.mjs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const failure=(status,error)=>json({error},status);
async function load(db,initialTasks){
 const row=await db.prepare("SELECT tasks,revision FROM wedding_schedule WHERE id='main'").first();
 return row?{tasks:JSON.parse(row.tasks),revision:row.revision}:{tasks:initialTasks??gSeed(),revision:0};
}
async function snapshot(db,initialTasks){
 const plan=await load(db,initialTasks);
 const files=await db.prepare('SELECT id,task_id AS taskId,name,size FROM wedding_schedule_files ORDER BY created_at,id').all();
 return json({...plan,files:files.results});
}
export async function scheduleRequest(req,{db,userId,bucket,appOrigin,initialTasks=/** @type {any[] | undefined} */ (undefined),createSizedStream=size=>new FixedLengthStream(size)},files=false){
 if(!userId)return failure(401,'Entre na sua conta para abrir o planejamento.');
 const url=new URL(req.url),origin=req.headers.get('Origin');
 if(req.method!=='GET'&&((origin&&origin!==url.origin&&origin!==appOrigin)||req.headers.get('Sec-Fetch-Site')==='cross-site'))return failure(403,'Origem inválida.');
 try{
  if(!files){
   if(req.method==='GET')return await snapshot(db,initialTasks);
   if(req.method!=='POST')return failure(405,'Método inválido.');
   if(!req.headers.get('Content-Type')?.includes('application/json'))return failure(415,'Envie JSON.');
   const raw=await req.text();if(raw.length>85000)return failure(413,'Alteração grande demais.');
   const op=JSON.parse(raw);
   for(let attempt=0;attempt<5;attempt++){
    const {tasks,revision}=await load(db,initialTasks);
    let next;
    try{next=gChange(tasks,op);}catch(e){return failure(e.status||400,e.message);}
    if(op.kind==='delete'&&await db.prepare('SELECT id FROM wedding_schedule_files WHERE task_id=? LIMIT 1').bind(op.id).first())return failure(409,'Remova os anexos antes de excluir esta tarefa.');
    const statement=revision===0?db.prepare("INSERT OR IGNORE INTO wedding_schedule (id,tasks,revision) VALUES ('main',?,1)").bind(JSON.stringify(next)):
     db.prepare("UPDATE wedding_schedule SET tasks=?,revision=revision+1 WHERE id='main' AND revision=? AND (?!='delete' OR NOT EXISTS (SELECT 1 FROM wedding_schedule_files WHERE task_id=?))").bind(JSON.stringify(next),revision,op.kind,op.id);
    const saved=await statement.run();if(saved.meta.changes)return await snapshot(db,initialTasks);
   }
   return failure(409,'O cronograma mudou. Atualize e tente novamente.');
  }
  const id=url.searchParams.get('id'),taskId=url.searchParams.get('task');
  if(!bucket)return failure(503,'Anexos indisponíveis.');
  if(req.method!=='POST'){
   if(!['GET','DELETE'].includes(req.method))return failure(405,'Método inválido.');
   if(!id)return failure(400,'Selecione um arquivo.');
   const row=await db.prepare('SELECT * FROM wedding_schedule_files WHERE id=?').bind(id).first();
   if(!row)return failure(404,'Arquivo não encontrado.');
   if(req.method==='DELETE'){
    await bucket.delete(row.object_key);
    await db.prepare('DELETE FROM wedding_schedule_files WHERE id=?').bind(id).run();
    return json({removed:id});
   }
   const object=await bucket.get(row.object_key);if(!object)return failure(404,'Arquivo indisponível.');
   return new Response(object.body,{headers:{...headers,'Content-Type':row.mime,'Content-Length':String(row.size),'Content-Disposition':contentDisposition(row.name),'Content-Security-Policy':"sandbox; default-src 'none'"}});
  }
  if(!taskId||!(await load(db,initialTasks)).tasks.some(t=>t.id===taskId))return failure(404,'Tarefa não encontrada.');
  const name=cleanProposalName(decodeURIComponent(req.headers.get('X-File-Name')||'')),size=uploadSize(req);
  const issue=proposalFileProblem({name,size});if(issue)return failure(400,issue);
  const mime=PROPOSAL_TYPES[proposalExtension(name)],fileId=crypto.randomUUID(),objectKey='schedule/'+fileId;
  try{
   await storeProposal(req,{size,name,mime,objectKey,bucket,createSizedStream});
   const inserted=await db.prepare(`INSERT INTO wedding_schedule_files(id,task_id,name,mime,size,object_key,created_at)
    SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM wedding_schedule, json_each(wedding_schedule.tasks) AS task WHERE wedding_schedule.id='main' AND json_extract(task.value,'$.id')=?)
    AND (SELECT COUNT(*) FROM wedding_schedule_files WHERE task_id=?)<20`).bind(fileId,taskId,name,mime,size,objectKey,new Date().toISOString(),taskId,taskId).run();
   if(!inserted.meta.changes){await bucket.delete(objectKey);return failure(409,'Salve a tarefa e confira o limite de 20 arquivos.');}
  }catch(e){await bucket.delete(objectKey).catch(()=>{});throw e;}
  return json({file:{id:fileId,taskId,name,size}},201);
 }catch(e){
  if(e instanceof SyntaxError||e instanceof URIError)return failure(400,'Dados inválidos.');
  if([400,411,413,415].includes(e.status))return failure(e.status,e.message);
  return failure(503,'Não foi possível acessar o planejamento. Tente novamente.');
 }
}
