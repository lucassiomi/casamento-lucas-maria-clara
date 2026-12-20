import {reconcileRatings} from './review-model.mjs';
import {reconcilePlanning} from './planning-model.mjs';
import {reconcileGuestClassification,GUEST_CLASS_FIELDS} from './guest-relationships.mjs';
const ROOT_SECTIONS=['settings','reviewed','reminders','decisionNotes'];
const COLLECTIONS=['guests','suppliers','checklistColumns','checklistItems','godparents','ratings'];
const equals=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const safeKey=k=>typeof k==='string'&&k.length<=200&&!['__proto__','prototype','constructor'].includes(k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const guestFieldDefaults={hotelInvited:false,inverseRelation:'',inheritClassification:false,inheritGroup:true};

export function fieldChanges(before,after,prefix=[]){
 const changes=[];
 for(const key of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){
  if(!safeKey(key)||key==='id')continue;
  const a=before?.[key]??null,b=after?.[key]??null;
  if(equals(a,b))continue;
  if(plain(a)&&plain(b))changes.push(...fieldChanges(a,b,[...prefix,key]));
  else changes.push({path:[...prefix,key],before:a,after:b});
 }
 return changes;
}

export function diffState(before,after){
 const operations=[];
 for(const section of ROOT_SECTIONS){
  const flags=section==='reviewed'||section==='reminders';
  const canonical=value=>flags?Object.fromEntries(Object.entries(value).filter(([,v])=>v===true)):value;
  const changes=fieldChanges(canonical(before[section]),canonical(after[section]));
  if(changes.length)operations.push({kind:'fields',section,changes});
 }
 for(const section of COLLECTIONS){
  const old=new Map((before[section]||[]).map(r=>[r.id,r]));
  for(const record of after[section]||[]){
   const previous=old.get(record.id);old.delete(record.id);
   if(!previous)operations.push({kind:'create',section,id:record.id,record});
   else{
    const changes=fieldChanges(previous,record).map(change=>section==='guests'&&change.path.length===1&&Object.hasOwn(guestFieldDefaults,change.path[0])?{...change,before:change.before??guestFieldDefaults[change.path[0]],after:change.after??guestFieldDefaults[change.path[0]]}:change).filter(change=>!(section==='ratings'&&change.path[0]==='archived')&&!equals(change.before,change.after)&&!(section==='guests'&&record.inheritClassification&&GUEST_CLASS_FIELDS.includes(change.path[0])&&(change.path[0]!=='group'||record.inheritGroup!==false)));
    if(changes.length)operations.push({kind:'fields',section,id:record.id,changes});
   }
  }
  for(const record of old.values())operations.push({kind:'delete',section,id:record.id,before:record});
 }
 return operations;
}

export class SyncConflict extends Error{
 constructor(paths){super('Outra pessoa alterou os mesmos dados.');this.paths=paths;}
}

export function applyDelta(state,operations,{overwrite=false}={}){
 if(!Array.isArray(operations)||operations.length>25000)throw new Error('Alterações inválidas.');
 const next=structuredClone(state),conflicts=[];
 for(const op of operations){
  if(!op||(!ROOT_SECTIONS.includes(op.section)&&!COLLECTIONS.includes(op.section)))throw new Error('Seção inválida.');
  const collection=COLLECTIONS.includes(op.section);
  if(collection&&!Array.isArray(next[op.section]))next[op.section]=[];
  if(collection&&(!safeKey(op.id)||!op.id))throw new Error('Identificador inválido.');
  if(op.kind==='create'){
   if(!collection||!plain(op.record)||op.record.id!==op.id)throw new Error('Registro inválido.');
   const index=next[op.section].findIndex(r=>r.id===op.id);
   if(index<0)next[op.section].push(structuredClone(op.record));
   else if(!equals(next[op.section][index],op.record)){if(overwrite)next[op.section][index]=structuredClone(op.record);else conflicts.push(op.id);}
  }else if(op.kind==='delete'){
   if(!collection)throw new Error('Remoção inválida.');
   const index=next[op.section].findIndex(r=>r.id===op.id);
   if(index>=0){if(!overwrite&&!equals(next[op.section][index],op.before))conflicts.push(op.id);else next[op.section].splice(index,1);}
  }else if(op.kind==='fields'){
   if(!Array.isArray(op.changes)||op.changes.length>10000)throw new Error('Campos inválidos.');
   const record=collection?next[op.section].find(r=>r.id===op.id):next[op.section];
   if(!record){conflicts.push(op.id);continue;}
   // A parent's automatic group update does not conflict with choosing a
   // personal group. Two explicit choices for the same guest still conflict.
   const personalGroup=op.section==='guests'&&record.inheritClassification&&record.inheritGroup!==false&&op.changes.some(change=>Array.isArray(change?.path)&&change.path.length===1&&change.path[0]==='inheritGroup'&&change.before!==false&&change.after===false);
   for(const change of op.changes){
    if(!change||!Array.isArray(change.path)||change.path.length<1||change.path.length>3||change.path.some(k=>!safeKey(k)||k==='id'))throw new Error('Caminho inválido.');
    let parent=record;
    for(const key of change.path.slice(0,-1)){if(!plain(parent[key]))throw new Error('Campo inválido.');parent=parent[key];}
    const key=change.path.at(-1),defaultField=op.section==='guests'&&change.path.length===1&&Object.hasOwn(guestFieldDefaults,key),fallback=defaultField?guestFieldDefaults[key]:null,current=parent[key]??fallback,before=defaultField?change.before??fallback:change.before,after=defaultField?change.after??fallback:change.after;
    if(defaultField&&equals(before,after))continue;
    if(!overwrite&&!(personalGroup&&change.path.length===1&&key==='group')&&!equals(current,before)&&!equals(current,after)){conflicts.push([op.section,op.id,...change.path].filter(Boolean).join(' / '));continue;}
    parent[key]=structuredClone(after);
   }
  }else throw new Error('Operação inválida.');
 }
 const ids=new Set(next.guests.map(g=>g.id));
 next.guests.forEach(g=>{if(g.linkedId&&!ids.has(g.linkedId)){g.linkedId='';g.relation='';if(g.inverseRelation!==undefined)g.inverseRelation='';if(g.inheritClassification!==undefined)g.inheritClassification=false;}});
 reconcileGuestClassification(next.guests);
 reconcilePlanning(next);reconcileRatings(next);
 if(!next.checklistColumns?.length&&next.checklistItems?.length)conflicts.push('checklistColumns / último grupo');
 const touched=operations.filter(op=>op.section==='godparents'&&op.kind!=='delete').map(op=>op.id),assigned=new Map();
 for(const p of next.godparents||[])for(const id of [p.guestId,p.partnerGuestId].filter(Boolean)){
  const previous=assigned.get(id);
  if(previous&&previous.id!==p.id){
   if(overwrite){
    const winner=touched.lastIndexOf(p.id)>touched.lastIndexOf(previous.id)?p:previous;
    const loser=winner===p?previous:p;
    if(loser.guestId===id)loser.guestId='';if(loser.partnerGuestId===id)loser.partnerGuestId='';assigned.set(id,winner);
   }else conflicts.push(`godparents / ${p.id} / guestId`);
  }else if(previous)conflicts.push(`godparents / ${p.id} / partnerGuestId`);
  else assigned.set(id,p);
 }
 if(conflicts.length)throw new SyncConflict([...new Set(conflicts)]);
 reconcilePlanning(next);
 return next;
}

export function mergeEditedRecord(current,original,edited){
 const result=structuredClone(current);
 for(const [key,value] of Object.entries(edited)){
  if(key==='id')continue;
  if(equals(value,original?.[key]))continue;
  result[key]=plain(value)&&plain(original?.[key])&&plain(current?.[key])?mergeEditedRecord(current[key],original[key],value):structuredClone(value);
 }
 return result;
}
