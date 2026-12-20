export const COUPLE_ITEMS={noiva:['Maquiagem','Cabelo','Dia da noiva','Vestido','Sapatos','Acessórios','Buquê','Outros itens'],noivo:['Barbeiro','Dia do noivo','Terno','Sapatos','Acessórios','Cuidados pessoais','Outros itens']};
export const personalProvider=type=>type==='noiva'||type==='noivo';
export const validReviewScore=value=>Number.isInteger(value)&&value>=0&&value<=5;
const reviewText=(value,max,required=true)=>{if(typeof value!=='string'||value.length>max||(required&&!value.trim())||['__proto__','constructor','prototype'].includes(value))throw new Error('Avaliação inválida.');return value.trim();};
export function validateReviews(value,suppliers){
 const reviews=value===undefined?[]:value;if(!Array.isArray(reviews)||reviews.length>5000)throw new Error('Lista de avaliações inválida.');
 const supplierIds=new Set(suppliers.map(p=>p.id)),ids=new Set(),people=new Set();
 return reviews.map(r=>{const item={id:reviewText(r?.id,200),supplierId:reviewText(r?.supplierId,200),raterId:reviewText(r?.raterId,200),raterName:reviewText(r?.raterName,200),score:r?.score,archived:!supplierIds.has(r?.supplierId)},pair=JSON.stringify([item.supplierId,item.raterId]);if(item.archived&&r.archived!==true||ids.has(item.id)||people.has(pair)||!validReviewScore(item.score))throw new Error('Cada pessoa pode dar uma nota de 0 a 5 por fornecedor.');ids.add(item.id);people.add(pair);return item;});
}
export function providerRating(state,supplierId){const reviews=(state.ratings||[]).filter(r=>r.supplierId===supplierId&&!r.archived);return {reviews,count:reviews.length,average:reviews.length?reviews.reduce((sum,r)=>sum+r.score,0)/reviews.length:null};}
export function reconcileRatings(state){const ids=new Set(state.suppliers.map(p=>p.id));state.ratings=(state.ratings||[]).map(r=>({...r,archived:!ids.has(r.supplierId)}));return state;}
const reviewHash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),byte=>byte.toString(16).padStart(2,'0')).join('');
export const reviewActor=userId=>reviewHash('wedding-rating:'+userId);
export const providerReviewId=async(supplierId,raterId)=>'rating-'+await reviewHash(JSON.stringify([supplierId,raterId]));
