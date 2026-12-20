export const OPTION_KINDS={menu:'Menus e pacotes',adicional:'Adicionais opcionais',taxa:'Taxas e outros custos'};
export const OPTION_UNITS={pessoa:'por pessoa',total:'valor total',hora:'por hora',unidade:'por unidade',percentual:'%',nao_informado:'unidade a confirmar'};
export function supplierInstagram(value){
 const text=String(value||'').trim();if(!text)return '';
 if(/^@?[a-z\d._]{1,30}$/i.test(text))return 'https://www.instagram.com/'+text.replace(/^@/,'')+'/';
 try{const url=new URL(/^www\./i.test(text)?'https://'+text:text);return /^https?:$/.test(url.protocol)&&['instagram.com','www.instagram.com'].includes(url.hostname)&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
export function validateSupplierOptions(value){
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>80)throw new Error('Use até 80 menus, adicionais e taxas por fornecedor.');
 const ids=new Set(),str=(v,n)=>{if(typeof v!=='string'||v.length>n)throw new Error('Texto inválido nas opções da proposta.');return v.trim();};
 return value.map(o=>{
  if(!o||typeof o!=='object')throw new Error('Opção da proposta inválida.');
  const item={id:str(o.id,200),label:str(o.label,200),category:o.category,price:o.price,priceType:o.priceType,quantity:o.quantity??null,includes:str(o.includes||'',12000),conditions:str(o.conditions||'',6000),sourceName:str(o.sourceName||'',255),evidence:str(o.evidence||'',1500)};
  if(!item.id||ids.has(item.id)||!item.label||!Object.hasOwn(OPTION_KINDS,item.category)||!Object.hasOwn(OPTION_UNITS,item.priceType))throw new Error('Nome ou classificação de opção inválidos.');
  if(item.price!==null&&(typeof item.price!=='number'||!Number.isFinite(item.price)||item.price<0||item.price>1e8))throw new Error('Valor de opção inválido.');
  if(item.quantity!==null&&(!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>100000))throw new Error('Quantidade de opção inválida.');
  ids.add(item.id);return item;
 });
}
export function normalizeProposalAnalysis(raw,sourceName=''){
 if(!raw||!raw.fields||!Array.isArray(raw.options))throw new Error('A leitura não retornou dados válidos.');
 const fields={};for(const [key,max] of Object.entries({name:200,address:1000,phone:200,contact:200,url:2000,instagram:2000,conditions:10000,includes:10000})){
  const v=raw.fields[key];if(typeof v==='string'&&v.trim())fields[key]=v.trim().slice(0,max);
 }
 if(fields.url){try{const u=new URL(/^www\./i.test(fields.url)?'https://'+fields.url:fields.url);if(!/^https?:$/.test(u.protocol)||u.username||u.password)delete fields.url;else fields.url=u.href;}catch{delete fields.url;}}
 if(fields.instagram){fields.instagram=supplierInstagram(fields.instagram);if(!fields.instagram)delete fields.instagram;}
 const options=validateSupplierOptions(raw.options.slice(0,80).map((o,i)=>({...o,id:'extracted-'+i,sourceName:sourceName.slice(0,255)})));
 const offers=options.filter(o=>o.category==='menu'&&o.price!==null&&['pessoa','total'].includes(o.priceType));
 const warnings=Array.isArray(raw.warnings)?raw.warnings.filter(x=>typeof x==='string').slice(0,12).map(x=>x.slice(0,500)):[];
 if(warnings.length)fields.conditions=[fields.conditions||'','Conferir leitura da proposta:',...warnings].filter(Boolean).join('\n').slice(0,10000);
 return {fields,offers,options,warnings};
}
