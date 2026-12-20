import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateState} from '../lib/state-model.mjs';
import {diffState,applyDelta,SyncConflict,mergeEditedRecord} from '../lib/sync-model.mjs';
import {seedState} from '../lib/seed-data.ts';
import {godparentMembers,restoreGodparentLinks,planGodparentPairs,validChecklistDate,weddingToday,checklistTiming,pendingChecklist} from '../lib/planning-model.mjs';
import {guestRelationships,inverseGuestRelation,reconcileGuestClassification,GUEST_CLASS_FIELDS} from '../lib/guest-relationships.mjs';
const seed=validateState(seedState);
let count=0;
const test=(name,fn)=>{fn();count++;console.log('PASS',name);};
test('all uploaded records preserved',()=>{
 assert.equal(seed.guests.length,257);assert.equal(seed.guests.filter(g=>g.side==='noivo').length,205);assert.equal(seed.guests.filter(g=>g.side==='noiva').length,52);
 assert.equal(validateState(JSON.parse(JSON.stringify(seed))).guests.length,257);
});
test('no private guest IDs in the served HTML',()=>{
 const content=fs.readFileSync(new URL('../lib/planner-html.ts',import.meta.url),'utf8');
 for(const g of seed.guests)assert(!content.includes(g.id));
 assert(content.includes('initial-data'));assert(content.includes('/api/state'));
});
test('unchanged state produces no operations',()=>assert.equal(diffState(seed,structuredClone(seed)).length,0));
test('two guests edited concurrently merge independently',()=>{
 const lucas=structuredClone(seed),maria=structuredClone(seed);lucas.guests[0].notes='Lucas editou';maria.guests[1].notes='Maria editou';
 const first=applyDelta(seed,diffState(seed,lucas));const final=applyDelta(first,diffState(seed,maria));
 assert.equal(final.guests[0].notes,'Lucas editou');assert.equal(final.guests[1].notes,'Maria editou');validateState(final);
});
test('different fields on the same guest merge',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.guests[0].priority='B';b.guests[0].notes='Observação';
 const final=applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b));assert.equal(final.guests[0].priority,'B');assert.equal(final.guests[0].notes,'Observação');
});
test('same field changed concurrently produces a conflict',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.guests[0].notes='Primeira edição';b.guests[0].notes='Segunda edição';
 assert.throws(()=>applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b)),SyncConflict);
});
test('explicit conflict resolution preserves unrelated remote changes',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.guests[0].notes='Online';a.guests[1].group='Outra alteração';b.guests[0].notes='Minha versão';
 const final=applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b),{overwrite:true});assert.equal(final.guests[0].notes,'Minha versão');assert.equal(final.guests[1].group,'Outra alteração');
});
test('retrying an acknowledged mutation is idempotent',()=>{
 const edited=structuredClone(seed);edited.guests[0].notes='Salvo';const changes=diffState(seed,edited),once=applyDelta(seed,changes),twice=applyDelta(once,changes);assert.deepEqual(once,twice);
});
test('concurrent additions preserve both records',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.guests.push({...seed.guests[0],id:'new-one',name:'Novo um'});b.guests.push({...seed.guests[0],id:'new-two',name:'Novo dois'});
 const final=applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b));assert.equal(final.guests.length,259);validateState(final);
});
test('nullable required fields remain valid when cleared',()=>{
 const original=structuredClone(seed);original.guests[0].age=24;original.settings.budget=50000;const edited=structuredClone(original);edited.guests[0].age=null;edited.settings.budget=null;
 const final=applyDelta(original,diffState(original,edited));validateState(final);assert.equal(final.guests[0].age,null);assert.equal(final.settings.budget,null);
});
test('removing a parent clears surviving child references',()=>{
 const original=structuredClone(seed);original.guests[1].linkedId=original.guests[0].id;const after=structuredClone(original);after.guests.shift();
 const final=applyDelta(original,diffState(original,after));assert.equal(final.guests[0].linkedId,'');validateState(final);
});
test('removing a guest modified remotely requires a choice',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.guests[0].notes='Atualizado';b.guests.shift();assert.throws(()=>applyDelta(a,diffState(seed,b)),SyncConflict);
});
test('editing forms preserves unchanged fields updated online',()=>{
 const original=seed.guests[0],current={...original,group:'Família atualizada'},edited={...original,notes:'Minha nota'};const merged=mergeEditedRecord(current,original,edited);assert.equal(merged.group,'Família atualizada');assert.equal(merged.notes,'Minha nota');
});
test('malformed paths cannot alter prototypes',()=>{
 assert.throws(()=>applyDelta(seed,[{kind:'fields',section:'settings',changes:[{path:['__proto__','polluted'],before:null,after:true}]}]));assert.equal({}.polluted,undefined);
});
test('review flags and notes can be cleared in shared state',()=>{
 const a=structuredClone(seed);a.reviewed['noivo|familia|pais']=true;a.decisionNotes.local='Anotação';const b=structuredClone(seed);const final=validateState(applyDelta(a,diffState(a,b)));assert.equal(final.reviewed['noivo|familia|pais'],undefined);assert.equal(final.decisionNotes.local,'');
});
test('whole backup imports are translated into per-record changes',()=>{
 const after=structuredClone(seed);after.guests[0].priority='C';after.guests.splice(2,1);after.settings.target=300;const operations=diffState(seed,after),final=validateState(applyDelta(seed,operations));assert.deepEqual(final,after);
});
test('rapid uncheck and recheck does not conflict with its own pending save',()=>{
 const initial=structuredClone(seed);initial.reviewed['noivo|familia|pais']=true;
 const unchecked=structuredClone(initial);unchecked.reviewed['noivo|familia|pais']=false;
 const rechecked=structuredClone(unchecked);rechecked.reviewed['noivo|familia|pais']=true;
 const saved=validateState(applyDelta(initial,diffState(initial,unchecked)));
 const final=validateState(applyDelta(saved,diffState(unchecked,rechecked)));
 assert.equal(final.reviewed['noivo|familia|pais'],true);
});
const task=(id='flowers')=>({id,columnId:'decoracao',title:'Flores da cerimônia',notes:'',done:false,order:0,dueDate:'',responsible:''});
const role=(id='pair',first=seed.guests[0].id,second=seed.guests[1].id)=>({id,guestId:first,partnerGuestId:second,side:'casal',status:'escolhido',notes:''});
test('legacy backups gain groups without changing the existing guest records',()=>{
 assert.deepEqual(seed.guests,seedState.guests);assert.deepEqual(seed.checklistColumns.map(c=>c.title),['Decoração','Igreja','Festa','Buffet','Música']);assert.equal(seed.checklistItems.length,0);assert.equal(seed.godparents.length,0);
});
test('legacy guests categorized as wedding godparents appear once in the new view',()=>{
 const legacy=structuredClone(seedState);legacy.guests[0].side='casal';legacy.guests[0].category='compartilhados';legacy.guests[0].subcategory='padrinhos';
 const upgraded=validateState(legacy);assert.equal(upgraded.godparents.length,1);assert.equal(upgraded.godparents[0].guestId,legacy.guests[0].id);assert.deepEqual(validateState(upgraded),upgraded);
});
test('checklist and godparents survive a JSON backup roundtrip',()=>{
 const original=structuredClone(seed);original.checklistItems.push(task());original.godparents.push(role());assert.deepEqual(validateState(JSON.parse(JSON.stringify(original))),original);
});
test('checkbox completion and moving the same item merge independently',()=>{
 const original=structuredClone(seed);original.checklistItems.push(task());
 const a=structuredClone(original),b=structuredClone(original);a.checklistItems[0].done=true;b.checklistItems[0].columnId='igreja';
 const result=validateState(applyDelta(applyDelta(original,diffState(original,a)),diffState(original,b)));
 assert.equal(result.checklistItems[0].done,true);assert.equal(result.checklistItems[0].columnId,'igreja');
});
test('new tasks and new groups created by different people are preserved',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.checklistItems.push(task());b.checklistColumns.push({id:'honeymoon',title:'Lua de mel',tone:'sand',order:5});b.checklistItems.push({...task('tickets'),columnId:'honeymoon',title:'Passagens'});
 const result=validateState(applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b)));assert.equal(result.checklistItems.length,2);assert.equal(result.checklistColumns.length,6);
});
test('guest names update in godparents without duplicate guest records',()=>{
 const original=structuredClone(seed);original.godparents.push(role());const edited=structuredClone(original);edited.guests[0].name='Nome atualizado';
 const result=validateState(applyDelta(original,diffState(original,edited)));assert.equal(godparentMembers(result,result.godparents[0])[0].name,'Nome atualizado');assert.equal(result.guests.length,257);
});
test('old clients cannot discard the new planning collections',()=>{
 const original=structuredClone(seed);original.checklistItems.push(task());original.godparents.push(role());
 const oldClient=structuredClone(seedState),edited=structuredClone(oldClient);edited.guests[2].notes='Alterado no cliente anterior';
 const result=validateState(applyDelta(original,diffState(oldClient,edited)));assert.deepEqual(result.checklistItems,original.checklistItems);assert.deepEqual(result.godparents,original.godparents);assert.equal(result.guests[2].notes,edited.guests[2].notes);
});
test('selecting the same guest concurrently requires conflict resolution',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.godparents.push(role('one'));b.godparents.push(role('two',seed.guests[0].id,seed.guests[2].id));
 assert.throws(()=>applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b)),SyncConflict);
 const result=validateState(applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b),{overwrite:true}));
 assert.deepEqual(godparentMembers(result,result.godparents.find(p=>p.id==='two')).map(g=>g.id),[seed.guests[0].id,seed.guests[2].id]);
 assert.equal(result.godparents.find(p=>p.id==='one').guestId,seed.guests[1].id);assert.equal(result.guests.length,257);
});
test('deleting one person retains the other member of a godparent pair',()=>{
 const original=structuredClone(seed);original.godparents.push(role());const edited=structuredClone(original);edited.guests.shift();
 const result=validateState(applyDelta(original,diffState(original,edited)));assert.equal(result.godparents.length,1);assert.equal(result.godparents[0].guestId,seed.guests[1].id);assert.equal(result.godparents[0].partnerGuestId,'');
});
test('undoing a guest deletion restores godparent links and preserves later edits',()=>{
 const original=structuredClone(seed);original.godparents.push(role());const edited=structuredClone(original);edited.guests.shift();
 const result=validateState(applyDelta(original,diffState(original,edited))),after=structuredClone(result.godparents);result.guests.push(structuredClone(seed.guests[0]));result.guests[2].notes='Mudança posterior';
 restoreGodparentLinks(result,original.godparents,after);assert.deepEqual(result.godparents,original.godparents);assert.equal(result.guests[2].notes,'Mudança posterior');validateState(result);
});
test('undoing a deletion does not overwrite a subsequently edited godparent selection',()=>{
 const original=structuredClone(seed);original.godparents.push(role());const edited=structuredClone(original);edited.guests.shift();const result=validateState(applyDelta(original,diffState(original,edited))),after=structuredClone(result.godparents);
 result.godparents[0].notes='Alteração posterior';result.guests.push(structuredClone(seed.guests[0]));restoreGodparentLinks(result,original.godparents,after);assert.equal(result.godparents[0].notes,'Alteração posterior');assert.equal(result.godparents[0].partnerGuestId,'');
});
test('removing a group does not lose a remotely added item',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.checklistItems.push(task());b.checklistColumns=b.checklistColumns.filter(c=>c.id!=='decoracao');
 const result=validateState(applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b)));assert.equal(result.checklistItems.length,1);assert.equal(result.checklistItems[0].columnId,'igreja');
});
test('removing the last group with an outstanding item cannot lose that item',()=>{
 const original=structuredClone(seed);original.checklistColumns=original.checklistColumns.slice(0,1);const a=structuredClone(original),b=structuredClone(original);a.checklistItems.push(task());b.checklistColumns=[];
 assert.throws(()=>applyDelta(applyDelta(original,diffState(original,a)),diffState(original,b)),SyncConflict);
});
test('invalid group references, completion values and godparent duplicates are rejected',()=>{
 const invalid=structuredClone(seed);invalid.checklistItems.push({...task(),columnId:'missing'});assert.throws(()=>validateState(invalid));
 invalid.checklistItems=[{...task(),done:'yes'}];assert.throws(()=>validateState(invalid));
 invalid.checklistItems=[];invalid.godparents=[role(),role('duplicate',seed.guests[0].id,'')];assert.throws(()=>validateState(invalid));
 invalid.godparents=[role('missing','not-a-guest','')];assert.throws(()=>validateState(invalid));
 invalid.godparents=[role('self',seed.guests[0].id,seed.guests[0].id)];assert.throws(()=>validateState(invalid));
});
test('existing checklist cards receive optional date and responsible fields without losing content',()=>{
 const original=structuredClone(seed),old=task();delete old.dueDate;delete old.responsible;original.checklistItems.push(old);
 const upgraded=validateState(original);assert.deepEqual(upgraded.checklistItems[0],task());assert.deepEqual(upgraded.guests,original.guests);assert.deepEqual(validateState(upgraded),upgraded);
});
test('deadline validation accepts real calendar dates and rejects malformed or impossible dates',()=>{
 for(const value of ['', '2028-02-29','2000-02-29','0001-01-01','9999-12-31'])assert(validChecklistDate(value));
 for(const value of ['2027-02-29','2100-02-29','2026-04-31','2026-00-10','2026-12-00','0000-01-01','2026-1-01','2026-10-10T12:00:00Z',null,5])assert(!validChecklistDate(value));
 const invalid=structuredClone(seed);invalid.checklistItems.push({...task(),dueDate:'2027-02-29'});assert.throws(()=>validateState(invalid));invalid.checklistItems[0].dueDate='';invalid.checklistItems[0].responsible='x'.repeat(161);assert.throws(()=>validateState(invalid));
});
test('dated and assigned checklist cards survive export and import',()=>{
 const original=structuredClone(seed);original.checklistItems.push({...task(),dueDate:'2027-12-01',responsible:'Maria Clara'});assert.deepEqual(validateState(JSON.parse(JSON.stringify(original))),original);
});
test('Home orders overdue, upcoming and undated tasks while excluding completed items',()=>{
 const items=[{...task('undated')},{...task('later'),dueDate:'2026-11-01'},{...task('today'),dueDate:'2026-10-10'},{...task('late'),dueDate:'2026-10-08'},{...task('completed'),dueDate:'2026-01-01',done:true}];
 assert.deepEqual(pendingChecklist(items).map(t=>t.id),['late','today','later','undated']);assert.equal(items[0].id,'undated');
});
test('Home combines responsible and inclusive date bounds and supports unassigned items',()=>{
 const items=[{...task('first'),dueDate:'2026-10-10',responsible:'  MÁRIA Clara '},{...task('last'),dueDate:'2026-10-17',responsible:'Maria Clara'},{...task('other'),dueDate:'2026-10-12',responsible:'Lucas'},{...task('undated'),responsible:'Maria Clara'},{...task('unassigned'),dueDate:'2026-10-13'}];
 assert.deepEqual(pendingChecklist(items,{responsible:'person:maria clara',from:'2026-10-10',to:'2026-10-17'}).map(t=>t.id),['first','last']);
 assert.deepEqual(pendingChecklist(items,{responsible:'unassigned'}).map(t=>t.id),['unassigned']);
 assert(!pendingChecklist(items,{from:'2026-10-10'}).some(t=>t.id==='undated'));assert(!pendingChecklist(items,{to:'2026-10-17'}).some(t=>t.id==='undated'));
 assert.equal(pendingChecklist(items,{from:'2026-10-18',to:'2026-10-10'}).length,0);
});
test('Home uses the date in São Paulo around UTC midnight',()=>{
 assert.equal(weddingToday(new Date('2026-10-11T02:59:59Z')),'2026-10-10');assert.equal(weddingToday(new Date('2026-10-11T03:00:00Z')),'2026-10-11');
 assert.deepEqual(checklistTiming({...task(),dueDate:'2026-12-31'},'2027-01-01'),{status:'overdue',days:-1});assert.deepEqual(checklistTiming({...task(),dueDate:'2028-03-01'},'2028-02-28'),{status:'soon',days:2});
 assert.equal(checklistTiming(task(),'2026-10-10').status,'undated');assert.equal(checklistTiming({...task(),dueDate:'2026-10-10'},'2026-10-10').status,'today');assert.equal(checklistTiming({...task(),dueDate:'2026-10-17'},'2026-10-10').status,'soon');assert.equal(checklistTiming({...task(),dueDate:'2026-10-18'},'2026-10-10').status,'later');
});
test('different people can update deadline, responsible and completion independently',()=>{
 const original=structuredClone(seed);original.checklistItems.push(task());const date=structuredClone(original),person=structuredClone(original),done=structuredClone(original);date.checklistItems[0].dueDate='2027-12-01';person.checklistItems[0].responsible='Lucas';done.checklistItems[0].done=true;
 const result=validateState(applyDelta(applyDelta(applyDelta(original,diffState(original,date)),diffState(original,person)),diffState(original,done)));assert.equal(result.checklistItems[0].dueDate,'2027-12-01');assert.equal(result.checklistItems[0].responsible,'Lucas');assert.equal(result.checklistItems[0].done,true);
});
test('conflicting deadline changes require the existing conflict resolution',()=>{
 const original=structuredClone(seed);original.checklistItems.push(task());const a=structuredClone(original),b=structuredClone(original);a.checklistItems[0].dueDate='2027-11-01';b.checklistItems[0].dueDate='2027-11-02';assert.throws(()=>applyDelta(applyDelta(original,diffState(original,a)),diffState(original,b)),SyncConflict);
});
test('a previous checklist client can edit notes without discarding date and responsible',()=>{
 const current=structuredClone(seed);current.checklistItems.push({...task(),dueDate:'2027-12-01',responsible:'Lucas'});const previous=structuredClone(current);delete previous.checklistItems[0].dueDate;delete previous.checklistItems[0].responsible;const edited=structuredClone(previous);edited.checklistItems[0].notes='Atualizado no navegador antigo';
 const result=validateState(applyDelta(current,diffState(previous,edited)));assert.equal(result.checklistItems[0].dueDate,'2027-12-01');assert.equal(result.checklistItems[0].responsible,'Lucas');assert.equal(result.checklistItems[0].notes,edited.checklistItems[0].notes);
});
test('one saved spouse link appears with inverse roles on both guests',()=>{
 const guests=structuredClone(seed.guests.slice(0,3));guests[1].linkedId=guests[0].id;guests[1].relation='Esposo';
 assert.equal(guestRelationships(guests,guests[1].id)[0].relation,'Esposo');assert.equal(guestRelationships(guests,guests[0].id)[0].relation,'Esposa');assert.equal(guests[0].linkedId,'');assert.equal(guests.length,3);
 assert.equal(inverseGuestRelation(' esposa de '),'Esposo');assert.equal(inverseGuestRelation('Mãe'),'Filho(a)');assert.equal(inverseGuestRelation('Filha'),'Pai/mãe');
});
test('custom inverse names and family links coexist without overwriting other relationships',()=>{
 const guests=structuredClone(seed.guests.slice(0,4));guests[1].linkedId=guests[0].id;guests[1].relation='Esposo';guests[1].inverseRelation='Esposo';guests[2].linkedId=guests[0].id;guests[2].relation='Filha';guests[2].inverseRelation='Pai';guests[0].linkedId=guests[3].id;guests[0].relation='Filho';
 const links=guestRelationships(guests,guests[0].id);assert.equal(links.length,3);assert.equal(links.find(l=>l.other.id===guests[1].id).relation,'Esposo');assert.equal(links.find(l=>l.other.id===guests[2].id).relation,'Pai');assert.equal(guests[0].linkedId,guests[3].id);
});
test('old reciprocal links are displayed once and guest names stay current',()=>{
 const guests=structuredClone(seed.guests.slice(0,2));guests[0].linkedId=guests[1].id;guests[0].relation='Esposo';guests[1].linkedId=guests[0].id;guests[1].relation='Esposa';const copy=structuredClone(guests);
 assert.equal(guestRelationships(guests,guests[0].id).length,1);assert.equal(guestRelationships(guests,guests[0].id)[0].ownerIds.length,2);assert.deepEqual(guests,copy);guests[1].name='Nome atualizado';assert.equal(guestRelationships(guests,guests[0].id)[0].other.name,'Nome atualizado');
});
test('classification follows the primary guest and leaves age, type and invitation status independent',()=>{
 const state=structuredClone(seed),parent=state.guests[0],child=state.guests[1];parent.side='noiva';parent.category='amigos';parent.subcategory='atuais';parent.group='Amigos da família';child.linkedId=parent.id;child.relation='Filha';child.inheritClassification=true;child.kind='crianca';child.age=8;child.status='confirmado';
 const result=validateState(state),saved=result.guests[1];for(const key of GUEST_CLASS_FIELDS)assert.equal(saved[key],result.guests[0][key]);assert.equal(saved.kind,'crianca');assert.equal(saved.age,8);assert.equal(saved.status,'confirmado');assert.equal(result.guests.length,257);
});
test('legacy classification stays intact until an inherited classification is requested',()=>{
 const state=structuredClone(seed);state.guests[1].linkedId=state.guests[0].id;state.guests[1].relation='Esposa';state.guests[0].category='amigos';state.guests[0].subcategory='atuais';const original=structuredClone(state.guests[1]);assert.deepEqual(validateState(state).guests[1],original);
});
test('inherited classification chains and cycles resolve deterministically',()=>{
 const guests=structuredClone(seed.guests.slice(0,3));guests[0].category='amigos';guests[0].subcategory='atuais';guests[0].group='Grupo principal';guests[1].linkedId=guests[0].id;guests[1].inheritClassification=true;guests[2].linkedId=guests[1].id;guests[2].inheritClassification=true;reconcileGuestClassification(guests);assert.equal(guests[2].group,'Grupo principal');
 guests[0].linkedId=guests[2].id;guests[0].inheritClassification=true;guests[1].group='Divergente';const reversed=structuredClone(guests).reverse();reconcileGuestClassification(guests);reconcileGuestClassification(reversed);for(const g of guests)assert.equal(g.group,reversed.find(x=>x.id===g.id).group);const once=structuredClone(guests);reconcileGuestClassification(guests);assert.deepEqual(guests,once);
});
test('a primary classification change updates linked people online without redundant field writes',()=>{
 const original=structuredClone(seed);original.guests[1].linkedId=original.guests[0].id;original.guests[1].relation='Esposa';original.guests[1].inheritClassification=true;reconcileGuestClassification(original.guests);const updated=structuredClone(original);updated.guests[0].category='amigos';updated.guests[0].subcategory='atuais';updated.guests[0].group='Novo grupo';reconcileGuestClassification(updated.guests);const ops=diffState(original,updated);
 assert(!ops.some(op=>op.id===original.guests[1].id));const result=validateState(applyDelta(original,ops));assert.equal(result.guests[1].category,'amigos');assert.equal(result.guests[1].group,'Novo grupo');
});
test('concurrent primary classification and linked-person notes merge with the latest class',()=>{
 const original=structuredClone(seed);original.guests[1].linkedId=original.guests[0].id;original.guests[1].inheritClassification=true;reconcileGuestClassification(original.guests);const a=structuredClone(original),b=structuredClone(original);a.guests[0].category='amigos';a.guests[0].subcategory='atuais';a.guests[0].group='Novo grupo';reconcileGuestClassification(a.guests);b.guests[1].notes='Observação da esposa';const result=validateState(applyDelta(applyDelta(original,diffState(original,a)),diffState(original,b)));assert.equal(result.guests[1].group,'Novo grupo');assert.equal(result.guests[1].notes,'Observação da esposa');
});
test('new links follow a concurrently changed primary classification',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.guests[0].category='amigos';a.guests[0].subcategory='atuais';a.guests[0].group='Atualizado online';b.guests[1].linkedId=b.guests[0].id;b.guests[1].relation='Esposa';b.guests[1].inheritClassification=true;reconcileGuestClassification(b.guests);const result=validateState(applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b)));assert.equal(result.guests[1].group,'Atualizado online');assert.equal(result.guests[1].subcategory,'atuais');
});
test('deleting a primary guest clears reciprocal labels and classification inheritance',()=>{
 const original=structuredClone(seed);original.guests[1].linkedId=original.guests[0].id;original.guests[1].relation='Filho';original.guests[1].inverseRelation='Pai';original.guests[1].inheritClassification=true;reconcileGuestClassification(original.guests);const edited=structuredClone(original);edited.guests.shift();const result=validateState(applyDelta(original,diffState(original,edited)));assert.equal(result.guests[0].linkedId,'');assert.equal(result.guests[0].relation,'');assert.equal(result.guests[0].inverseRelation,'');assert.equal(result.guests[0].inheritClassification,false);assert.equal(guestRelationships(result.guests,result.guests[0].id).length,0);
});
test('inverse names and inheritance survive backups and invalid values are rejected',()=>{
 const state=structuredClone(seed);state.guests[1].linkedId=state.guests[0].id;state.guests[1].relation='Filha';state.guests[1].inverseRelation='Mãe';state.guests[1].inheritClassification=true;reconcileGuestClassification(state.guests);assert.deepEqual(validateState(JSON.parse(JSON.stringify(state))),state);state.guests[1].inverseRelation='x'.repeat(161);assert.throws(()=>validateState(state));state.guests[1].inverseRelation='Mãe';state.guests[1].inheritClassification='yes';assert.throws(()=>validateState(state));
});
test('assigning a group to a linked guest preserves category inheritance and other family groups',()=>{
 const original=structuredClone(seed);original.guests[1].linkedId=original.guests[0].id;original.guests[1].relation='Filha';original.guests[1].inheritClassification=true;reconcileGuestClassification(original.guests);const updated=structuredClone(original);updated.guests[1].group='Grupo escolhido';updated.guests[1].inheritGroup=false;
 const result=validateState(applyDelta(original,diffState(original,updated)));assert.equal(result.guests[1].group,'Grupo escolhido');assert.equal(result.guests[0].group,original.guests[0].group);result.guests[0].category='amigos';result.guests[0].subcategory='atuais';result.guests[0].group='Novo grupo principal';reconcileGuestClassification(result.guests);assert.equal(result.guests[1].category,'amigos');assert.equal(result.guests[1].group,'Grupo escolhido');
});
test('bulk group edits and unrelated invitation changes merge online',()=>{
 const grouped=structuredClone(seed),invited=structuredClone(seed);for(const i of [0,1,2]){grouped.guests[i].group='Família Toyota';grouped.guests[i].inheritGroup=false;}invited.guests[1].status='confirmado';invited.guests[2].notes='Observação preservada';
 const result=validateState(applyDelta(applyDelta(seed,diffState(seed,invited)),diffState(seed,grouped)));for(const i of [0,1,2])assert.equal(result.guests[i].group,'Família Toyota');assert.equal(result.guests[1].status,'confirmado');assert.equal(result.guests[2].notes,'Observação preservada');assert.equal(result.guests[3].group,seed.guests[3].group);
});
test('importing an older backup can clear optional relationship fields without invalid nulls',()=>{
 const current=structuredClone(seed);current.guests[1].linkedId=current.guests[0].id;current.guests[1].relation='Esposa';current.guests[1].inverseRelation='Esposo';current.guests[1].inheritClassification=true;current.guests[1].inheritGroup=false;const restored=validateState(applyDelta(current,diffState(current,seed)));assert.equal(restored.guests[1].linkedId,seed.guests[1].linkedId);assert.equal(restored.guests[1].inverseRelation,'');assert.equal(restored.guests[1].inheritClassification,false);assert.equal(restored.guests[1].inheritGroup,true);assert.equal(diffState(restored,seed).length,0);
});
test('conditional priority synchronizes without overwriting concurrent edits and survives a backup',()=>{
 const prioritized=structuredClone(seed),annotated=structuredClone(seed);prioritized.guests[0].priority='D';annotated.guests[0].notes='Anotação de outra pessoa';
 const result=validateState(applyDelta(applyDelta(seed,diffState(seed,prioritized)),diffState(seed,annotated)));assert.equal(result.guests[0].priority,'D');assert.equal(result.guests[0].notes,'Anotação de outra pessoa');assert.equal(result.guests.length,seed.guests.length);assert.deepEqual(validateState(JSON.parse(JSON.stringify(result))),result);result.guests[0].priority='E';assert.throws(()=>validateState(result));
});
const pairFixture=()=>{const s=structuredClone(seed);s.godparents=[{...role('pair-a',s.guests[0].id,s.guests[1].id),status:'confirmado',notes:'Observações da primeira dupla'},{...role('pair-b',s.guests[2].id,s.guests[3].id),status:'convidado',notes:'Observações da segunda dupla'},role('pair-c',s.guests[4].id,s.guests[5].id),{...role('single',s.guests[6].id,''),notes:'Observações individuais'}];return s;};
test('swapping godparent partners updates both pairs atomically and preserves guest relationships and invitation details',()=>{
 const original=pairFixture(),snapshot=structuredClone(original);original.guests[0].linkedId=original.guests[1].id;original.guests[0].relation='Esposo';snapshot.guests=structuredClone(original.guests);
 const plan=planGodparentPairs(original,{...original.godparents[0],partnerGuestId:original.guests[3].id},'spare'),updated={...original,godparents:plan.entries},operations=diffState(original,updated),result=validateState(applyDelta(original,operations));
 assert.equal(result.godparents[0].partnerGuestId,original.guests[3].id);assert.equal(result.godparents[1].partnerGuestId,original.guests[1].id);assert.equal(result.godparents.length,4);assert.deepEqual(result.guests,original.guests);assert.equal(result.godparents[1].notes,original.godparents[1].notes);assert.equal(result.godparents[1].status,'convidado');assert(operations.every(op=>op.section==='godparents'));assert.deepEqual(original,snapshot);assert.deepEqual(validateState(JSON.parse(JSON.stringify(result))),result);
});
test('both members can be changed using people from other pairs while preserving all previous godparents',()=>{
 const original=pairFixture(),plan=planGodparentPairs(original,{...original.godparents[0],guestId:original.guests[2].id,partnerGuestId:original.guests[4].id},'spare'),result=validateState({...original,godparents:plan.entries});
 assert.equal(result.godparents[0].guestId,original.guests[2].id);assert.equal(result.godparents[0].partnerGuestId,original.guests[4].id);assert.equal(result.godparents[1].guestId,original.guests[0].id);assert.equal(result.godparents[2].guestId,original.guests[1].id);assert.equal(new Set(result.godparents.flatMap(p=>[p.guestId,p.partnerGuestId].filter(Boolean))).size,7);
});
test('splitting a pair preserves its former partner as an individual and joining individuals carries their notes',()=>{
 const original=pairFixture(),split=planGodparentPairs(original,{...original.godparents[0],partnerGuestId:''},'former-partner'),splitState=validateState({...original,godparents:split.entries});
 const former=splitState.godparents.find(p=>p.id==='former-partner');assert.equal(former.guestId,original.guests[1].id);assert.equal(former.partnerGuestId,'');assert.equal(former.status,'confirmado');assert.equal(former.notes,original.godparents[0].notes);
 const singles=pairFixture();singles.godparents[0].partnerGuestId='';const joined=planGodparentPairs(singles,{...singles.godparents[0],partnerGuestId:singles.guests[6].id},'spare'),result=validateState({...singles,godparents:joined.entries});assert(!result.godparents.some(p=>p.id==='single'));assert(result.godparents[0].notes.includes('Observações individuais'));assert.equal(result.godparents[0].status,'confirmado');
});
test('replacing a pair with new guests retains the previous pair and creating a new pair can use already selected godparents',()=>{
 const original=pairFixture(),plan=planGodparentPairs(original,{...original.godparents[0],guestId:original.guests[7].id,partnerGuestId:original.guests[8].id},'previous-pair'),result=validateState({...original,godparents:plan.entries});assert.equal(result.godparents.find(p=>p.id==='previous-pair').guestId,original.guests[0].id);assert.equal(result.godparents.find(p=>p.id==='previous-pair').partnerGuestId,original.guests[1].id);assert.deepEqual(result.guests,original.guests);
 const created=planGodparentPairs(original,role('new-pair',original.guests[0].id,original.guests[2].id),'spare'),combined=validateState({...original,godparents:created.entries});assert.equal(combined.godparents.length,5);assert.equal(combined.godparents[0].guestId,original.guests[1].id);assert.equal(combined.godparents[1].guestId,original.guests[3].id);assert.equal(new Set(combined.godparents.flatMap(p=>[p.guestId,p.partnerGuestId].filter(Boolean))).size,7);
});
test('partner swaps merge with unrelated online notes and retries keep the same pairs',()=>{
 const original=pairFixture(),plan=planGodparentPairs(original,{...original.godparents[0],partnerGuestId:original.guests[3].id},'spare'),operations=diffState(original,{...original,godparents:plan.entries}),annotated=structuredClone(original);annotated.godparents[1].notes='Observação atualizada online';annotated.guests[1].status='confirmado';
 const result=validateState(applyDelta(annotated,operations));assert.equal(result.godparents[1].notes,'Observação atualizada online');assert.equal(result.guests[1].status,'confirmado');assert.deepEqual(validateState(applyDelta(result,operations)),result);
});
test('overlapping online partner swaps require conflict review instead of duplicating or removing people',()=>{
 const original=pairFixture(),first=planGodparentPairs(original,{...original.godparents[0],partnerGuestId:original.guests[3].id},'spare-a'),second=planGodparentPairs(original,{...original.godparents[1],partnerGuestId:original.guests[5].id},'spare-b'),saved=validateState(applyDelta(original,diffState(original,{...original,godparents:first.entries}))),snapshot=structuredClone(saved);assert.throws(()=>applyDelta(saved,diffState(original,{...original,godparents:second.entries})),SyncConflict);assert.deepEqual(saved,snapshot);
});
test('invalid pair choices and oversized combined notes leave the existing selection intact',()=>{
 const original=pairFixture(),snapshot=structuredClone(original);assert.throws(()=>planGodparentPairs(original,{...original.godparents[0],partnerGuestId:original.guests[0].id},'spare'));assert.throws(()=>planGodparentPairs(original,{...original.godparents[0],partnerGuestId:'missing-guest'},'spare'));assert.deepEqual(original,snapshot);
 const large=pairFixture();large.godparents[0].partnerGuestId='';large.godparents[0].notes='A'.repeat(3000);large.godparents[3].notes='B'.repeat(3000);assert.throws(()=>planGodparentPairs(large,{...large.godparents[0],partnerGuestId:large.guests[6].id},'spare'));assert.equal(large.godparents.length,4);
});
const choiceDetails={assessoria:{service:'Completa',team:'Equipe de três pessoas',scope:'Planejamento e acompanhamento no dia'},musica:{format:'Banda e DJ',hours:5.5,repertoire:'Repertório do casal e estrutura de som'},decoracao:{style:'Flores brancas e verde',spaces:'Cerimônia e salão',setup:'Flores, mobiliário e montagem'},doces:{quantity:2000,varieties:'Brigadeiro e bem-casados',delivery:'Entrega e montagem da mesa'},recreacao:{ages:'De 3 a 12 anos',monitors:3,hours:6}};
const choiceProvider=type=>({id:'choice-'+type,type,name:'Fornecedor de '+type,customType:'',status:'orcamento',available:'sim',price:1000,priceType:'total',quantity:250,extras:100,paid:200,details:structuredClone(choiceDetails[type]),includes:'Proposta completa',contact:'Contato do fornecedor',url:'',nextStep:'Comparar proposta',notes:'Observações da proposta'});
test('all five dedicated choices and their criteria survive validation and a JSON backup',()=>{
 const original=structuredClone(seed);original.suppliers=Object.keys(choiceDetails).map(choiceProvider);for(const type of Object.keys(choiceDetails))original.decisionNotes[type]='Critérios para '+type;const restored=validateState(JSON.parse(JSON.stringify(original)));assert.deepEqual(restored,original);assert.deepEqual(restored.guests,seed.guests);assert.equal(restored.suppliers[1].details.hours,5.5);assert.equal(restored.suppliers[3].details.quantity,2000);
});
test('new supplier choices entered by different people merge without overwriting each other or guest data',()=>{
 const a=structuredClone(seed),b=structuredClone(seed);a.suppliers=['assessoria','musica','decoracao'].map(choiceProvider);b.suppliers=['doces','recreacao'].map(choiceProvider);a.decisionNotes.musica='Repertório para comparar';b.decisionNotes.recreacao='Atividades para crianças';const result=validateState(applyDelta(applyDelta(seed,diffState(seed,a)),diffState(seed,b)));assert.equal(result.suppliers.length,5);assert.equal(result.decisionNotes.musica,'Repertório para comparar');assert.equal(result.decisionNotes.recreacao,'Atividades para crianças');assert.deepEqual(result.guests,seed.guests);
});
test('older backups receive blank criteria for the new choices and existing generic proposals remain intact',()=>{
 const original=structuredClone(seed);original.suppliers=[{...choiceProvider('musica'),type:'outros',customType:'Música',details:{}}];for(const type of Object.keys(choiceDetails))delete original.decisionNotes[type];const restored=validateState(original);assert.deepEqual(restored.suppliers,original.suppliers);for(const type of Object.keys(choiceDetails))assert.equal(restored.decisionNotes[type],'');assert.deepEqual(restored.guests,original.guests);
});
test('manual linked-person groups merge with a concurrent primary-group edit in either save order',()=>{
 const original=structuredClone(seed);original.guests[1].linkedId=original.guests[0].id;original.guests[1].relation='Esposa';original.guests[1].inheritClassification=true;reconcileGuestClassification(original.guests);const personal=structuredClone(original),primary=structuredClone(original);personal.guests[1].group='Grupo escolhido para a esposa';personal.guests[1].inheritGroup=false;primary.guests[0].group='Grupo principal alterado online';reconcileGuestClassification(primary.guests);
 const a=diffState(original,personal),b=diffState(original,primary);for(const [first,second] of [[a,b],[b,a]]){const result=validateState(applyDelta(applyDelta(original,first),second));assert.equal(result.guests[1].group,'Grupo escolhido para a esposa');assert.equal(result.guests[0].group,'Grupo principal alterado online');assert.equal(result.guests[1].linkedId,original.guests[0].id);assert.equal(result.guests[1].inheritClassification,true);assert.equal(result.guests[1].inheritGroup,false);assert.equal(validateState(JSON.parse(JSON.stringify(result))).guests[1].group,result.guests[1].group);}
});
test('different manual group choices for the same linked person still require conflict review',()=>{
 const original=structuredClone(seed);original.guests[1].linkedId=original.guests[0].id;original.guests[1].relation='Esposa';original.guests[1].inheritClassification=true;reconcileGuestClassification(original.guests);const a=structuredClone(original),b=structuredClone(original);a.guests[1].group='Grupo escolhido pela primeira pessoa';a.guests[1].inheritGroup=false;b.guests[1].group='Grupo escolhido pela segunda pessoa';b.guests[1].inheritGroup=false;const saved=validateState(applyDelta(original,diffState(original,a)));assert.throws(()=>applyDelta(saved,diffState(original,b)),SyncConflict);assert.equal(saved.guests[1].group,'Grupo escolhido pela primeira pessoa');assert.deepEqual(validateState(applyDelta(saved,diffState(original,a))),saved);
});
test('an unchanged automatic-group flag cannot undo another person’s manual group choice',()=>{
 const original=structuredClone(seed);original.guests[1].linkedId=original.guests[0].id;original.guests[1].relation='Esposa';original.guests[1].inheritClassification=true;reconcileGuestClassification(original.guests);const manual=structuredClone(original),noted=structuredClone(original);manual.guests[1].group='Grupo pessoal';manual.guests[1].inheritGroup=false;noted.guests[1].notes='Observação de outra pessoa';noted.guests[1].inheritGroup=true;const a=diffState(original,manual),b=diffState(original,noted);assert(!b.some(op=>op.changes?.some(c=>c.path[0]==='inheritGroup')));for(const [first,second] of [[a,b],[b,a]]){const saved=validateState(applyDelta(applyDelta(original,first),second));assert.equal(saved.guests[1].group,'Grupo pessoal');assert.equal(saved.guests[1].notes,'Observação de outra pessoa');assert.equal(saved.guests[1].inheritGroup,false);const legacy=[{kind:'fields',section:'guests',id:saved.guests[1].id,changes:[{path:['inheritGroup'],before:null,after:true}]}];assert.equal(validateState(applyDelta(saved,legacy)).guests[1].inheritGroup,false);}
});
test('drink proposals and their own criteria synchronize and survive a backup without changing other decisions',()=>{
 const original=structuredClone(seed),updated=structuredClone(seed),proposal={...choiceProvider('musica'),id:'drinks-test',type:'bebidas',name:'Fornecedor de bebidas',details:{menu:'Chope, drinks e bebidas sem álcool',quantities:'250 litros de chope e 550 drinks',service:'Equipe, gelo e copos incluídos'}};updated.suppliers.push(proposal);updated.decisionNotes.bebidas='Comparar marcas e reposição';const result=validateState(applyDelta(original,diffState(original,updated)));assert.deepEqual(result.suppliers[0],proposal);assert.equal(result.decisionNotes.bebidas,'Comparar marcas e reposição');assert.equal(result.decisionNotes.buffet,original.decisionNotes.buffet);assert.deepEqual(validateState(JSON.parse(JSON.stringify(result))),result);
});
console.log(JSON.stringify({tests:count,guests:seed.guests.length,status:'passed'}));
