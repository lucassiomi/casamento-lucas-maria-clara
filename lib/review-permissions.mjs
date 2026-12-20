import {reviewActor,providerReviewId,validReviewScore} from './review-model.mjs';
import {SyncConflict} from './sync-model.mjs';
export class ReviewPermissionError extends Error{}
export async function authorizeReviews(state,operations,user){
 if(!Array.isArray(operations))throw new Error('Alterações inválidas.');
 const actor=await reviewActor(user.userId),name=(user.displayName.trim()||user.email||'Pessoa conectada').slice(0,200),removed=new Set(operations.filter(op=>op?.section==='suppliers'&&op.kind==='delete').map(op=>op.id));
 const authorized=[];
 for(const op of operations){
  if(op?.section!=='ratings'){authorized.push(op);continue;}
  if(op.kind==='create'){
   const r=op.record;if(r&&!state.suppliers.some(p=>p.id===r.supplierId))throw new SyncConflict(['suppliers / '+r.supplierId]);if(!r||r.raterId!==actor||op.id!==await providerReviewId(r.supplierId,actor)||r.id!==op.id||!validReviewScore(r.score))throw new ReviewPermissionError('Você pode avaliar somente em seu próprio nome, de 0 a 5 estrelas.');
   authorized.push({...op,record:{id:op.id,supplierId:r.supplierId,raterId:actor,raterName:name,score:r.score,archived:false}});continue;
  }
  const current=state.ratings.find(r=>r.id===op.id);
  if(!current){if(op.kind==='delete')continue;throw new SyncConflict(['ratings / '+op.id]);}
  if(op.kind==='delete'&&removed.has(current.supplierId)){authorized.push(op);continue;}
  if(current.raterId!==actor)throw new ReviewPermissionError('Cada pessoa pode alterar somente a própria avaliação.');
  if(op.kind==='delete'){authorized.push(op);continue;}
  if(current.archived)throw new SyncConflict(['ratings / '+op.id]);
  if(op.kind!=='fields'||!Array.isArray(op.changes)||op.changes.some(c=>!Array.isArray(c?.path)||c.path.length!==1||!['score','raterName'].includes(c.path[0])||c.path[0]==='score'&&!validReviewScore(c.after)))throw new ReviewPermissionError('Avaliação inválida.');
  authorized.push({...op,changes:op.changes.map(c=>c.path[0]==='raterName'?{...c,before:current.raterName,after:name}:c)});
 }
 return authorized;
}
