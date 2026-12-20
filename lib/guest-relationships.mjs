export const RELATION_SUGGESTIONS=['Esposo','Esposa','Marido','Mulher','Namorado','Namorada','Noivo','Noiva','Cônjuge','Companheiro','Companheira','Pai','Mãe','Filho','Filha','Irmão','Irmã','Avô','Avó','Neto','Neta','Tio','Tia','Sobrinho','Sobrinha','Primo','Prima','Amigo','Amiga','Acompanhante'];
const relationKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim().replace(/\s+(?:de|do|da)\b.*$/,'');
const INVERSE_RELATIONS={esposo:'Esposa',esposa:'Esposo',marido:'Mulher',mulher:'Marido',namorado:'Namorada',namorada:'Namorado',noivo:'Noiva',noiva:'Noivo',conjuge:'Cônjuge',companheiro:'Companheira',companheira:'Companheiro',pai:'Filho(a)',mae:'Filho(a)',filho:'Pai/mãe',filha:'Pai/mãe','filho(a)':'Pai/mãe','pai/mae':'Filho(a)',irmao:'Irmão/irmã',irma:'Irmão/irmã','irmao/irma':'Irmão/irmã',avo:'Neto(a)','avo/avo':'Neto(a)',neto:'Avô/avó',neta:'Avô/avó','neto(a)':'Avô/avó',tio:'Sobrinho(a)',tia:'Sobrinho(a)',sobrinho:'Tio/tia',sobrinha:'Tio/tia','sobrinho(a)':'Tio/tia','tio/tia':'Sobrinho(a)',primo:'Primo(a)',prima:'Primo(a)','primo(a)':'Primo(a)',amigo:'Amigo(a)',amiga:'Amigo(a)','amigo(a)':'Amigo(a)',acompanhante:'Acompanhante'};
export const inverseGuestRelation=relation=>INVERSE_RELATIONS[relationKey(relation)]||'Vínculo';
export const effectiveInverseRelation=guest=>guest.inverseRelation?.trim()||inverseGuestRelation(guest.relation);
export const GUEST_CLASS_FIELDS=['side','category','subcategory','group'];
export const inheritsGuestClass=relation=>['esposo','esposa','marido','mulher','namorado','namorada','noivo','noiva','conjuge','companheiro','companheira','filho','filha','filho(a)','acompanhante'].includes(relationKey(relation));
export function reconcileGuestClassification(guests){
 const byId=new Map(guests.map(g=>[g.id,g]));
 const resolve=(fields,follow)=>{
 const resolved=new Map();
 for(const guest of guests){
  const path=[],seen=new Map();let current=guest,classification;
  while(current){
   if(resolved.has(current.id)){classification=resolved.get(current.id);break;}
   if(seen.has(current.id)){
    const anchor=path.slice(seen.get(current.id)).map(id=>byId.get(id)).sort((a,b)=>a.id.localeCompare(b.id))[0];
    classification=Object.fromEntries(fields.map(key=>[key,anchor[key]]));break;
   }
   seen.set(current.id,path.length);path.push(current.id);
   const parent=follow(current)&&byId.get(current.linkedId);
   if(!parent){classification=Object.fromEntries(fields.map(key=>[key,current[key]]));break;}
   current=parent;
  }
  for(const id of path)resolved.set(id,classification);
 }
 return resolved;
 };
 const classes=resolve(GUEST_CLASS_FIELDS.filter(key=>key!=='group'),g=>g.inheritClassification);
 const groups=resolve(['group'],g=>g.inheritClassification&&g.inheritGroup!==false);
 for(const guest of guests)if(guest.inheritClassification){
  if(!byId.has(guest.linkedId)){guest.inheritClassification=false;continue;}
  Object.assign(guest,classes.get(guest.id));if(guest.inheritGroup!==false)guest.group=groups.get(guest.id).group;
 }
 return guests;
}

// One saved link is projected onto both guests; incoming family links never
// replace a guest's own link. Old manually reciprocal links are shown once.
export function guestRelationships(guests,guestId){
 const guest=guests.find(g=>g.id===guestId);if(!guest)return [];
 const byId=new Map(guests.map(g=>[g.id,g])),links=new Map();
 const other=byId.get(guest.linkedId);
 if(other&&other.id!==guestId)links.set(other.id,{other,relation:guest.relation||'Vínculo',otherRelation:other.linkedId===guestId&&other.relation?other.relation:effectiveInverseRelation(guest),ownerId:guestId,ownerIds:[guestId]});
 for(const owner of guests){
  if(owner.id===guestId||owner.linkedId!==guestId)continue;
  const existing=links.get(owner.id);
  if(existing){existing.ownerIds.push(owner.id);continue;}
  links.set(owner.id,{other:owner,relation:effectiveInverseRelation(owner),otherRelation:owner.relation||'Vínculo',ownerId:owner.id,ownerIds:[owner.id]});
 }
 return [...links.values()].sort((a,b)=>a.other.name.localeCompare(b.other.name,'pt-BR'));
}
