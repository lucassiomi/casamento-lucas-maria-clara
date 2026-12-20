import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { validateState } from '../../../lib/state-model.mjs';
import { applyDelta, SyncConflict } from '../../../lib/sync-model.mjs';
import {reviewActor} from '../../../lib/review-model.mjs';
import {authorizeReviews,ReviewPermissionError} from '../../../lib/review-permissions.mjs';
import snapshot from '../../../dados-privados/planejamento.json';
import { listProposalMetadata } from '../../../lib/proposal-storage.mjs';

export const dynamic='force-dynamic';
const PLAN_ID='main';
const APP_ORIGIN='https://casamento-lucas-maria-clara.enter-6138.chatgpt.site';
const headers={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});

async function readPlan(){
 if(!env.DB)throw new Error('Banco de dados indisponível.');
 let row=await env.DB.prepare('SELECT state_json, revision FROM wedding_plans WHERE id = ?').bind(PLAN_ID).first<{state_json:string;revision:number}>();
 if(!row){
  const initial=validateState(snapshot.state);
  await env.DB.prepare('INSERT OR IGNORE INTO wedding_plans (id,state_json,revision,updated_at) VALUES (?,?,0,?)').bind(PLAN_ID,JSON.stringify(initial),new Date().toISOString()).run();
  row=await env.DB.prepare('SELECT state_json, revision FROM wedding_plans WHERE id = ?').bind(PLAN_ID).first<{state_json:string;revision:number}>();
 }
 if(!row)throw new Error('Não foi possível carregar o planejamento.');
 return {state:validateState(JSON.parse(row.state_json)),revision:row.revision};
}

export async function GET(){
 const user=await getChatGPTUser();if(!user)return json({error:'Entre com sua conta para acessar o planejamento.'},401);
 try{const plan=await readPlan();return json({...plan,proposals:await listProposalMetadata(env.DB,plan.state.suppliers),user:{name:user.displayName,email:user.email,ratingKey:await reviewActor(user.userId)}});}catch{return json({error:'Não foi possível carregar o planejamento. Tente novamente.'},503);}
}

export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'Entre com sua conta para salvar.'},401);
 const origin=request.headers.get('Origin');
 if(origin&&origin!==new URL(request.url).origin&&origin!==APP_ORIGIN)return json({error:'Origem inválida.'},403);
 if(!request.headers.get('Content-Type')?.includes('application/json'))return json({error:'Envie JSON.'},415);
 try{
  const raw=await request.text();if(raw.length>5*1024*1024)return json({error:'Alteração grande demais. Divida a importação.'},413);
  const mutation=JSON.parse(raw);
  if(typeof mutation.id!=='string'||!/^[a-zA-Z0-9-]{10,100}$/.test(mutation.id)||typeof mutation.overwrite!=='boolean')return json({error:'Alteração inválida.'},400);
  const prior=await env.DB!.prepare('SELECT id FROM wedding_mutations WHERE id = ?').bind(mutation.id).first();
  if(prior)return json(await readPlan());
  for(let attempt=0;attempt<6;attempt++){
   const current=await readPlan();let next;
   try{next=validateState(applyDelta(current.state,await authorizeReviews(current.state,mutation.operations,user),{overwrite:mutation.overwrite}));}
   catch(error){if(error instanceof SyncConflict)return json({error:'Conflito de edição',conflicts:error.paths,...current},409);throw error;}
   const now=new Date().toISOString(),nextState={...next,updatedAt:now};
   const results=await env.DB!.batch([
    env.DB!.prepare('UPDATE wedding_plans SET state_json = ?, revision = revision + 1, updated_at = ?, last_mutation_id = ? WHERE id = ? AND revision = ?').bind(JSON.stringify(nextState),now,mutation.id,PLAN_ID,current.revision),
    env.DB!.prepare('INSERT INTO wedding_mutations (id,revision,created_at) SELECT ?,revision,? FROM wedding_plans WHERE id = ? AND last_mutation_id = ? AND revision = ? ON CONFLICT(id) DO NOTHING').bind(mutation.id,now,PLAN_ID,mutation.id,current.revision+1),
   ]);
   if(results[0].meta.changes>0)return json({state:nextState,revision:current.revision+1});
   if(await env.DB!.prepare('SELECT id FROM wedding_mutations WHERE id = ?').bind(mutation.id).first())return json(await readPlan());
  }
  return json({error:'O planejamento está sendo atualizado. Tente novamente.'},503);
 }catch(error){if(error instanceof ReviewPermissionError)return json({error:error.message},403);if(error instanceof SyntaxError)return json({error:'JSON inválido.'},400);return json({error:'Não foi possível salvar esta alteração. Exporte um backup e tente novamente.'},400);}
}
