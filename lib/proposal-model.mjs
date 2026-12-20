const proposalFold=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const parseProposalMoney=value=>{
 let clean=String(value).replace(/R\s*\$|BRL|reais/gi,'').replace(/\s/g,'');
 if(!/^[\d.,]+$/.test(clean))return null;
 if(clean.includes(',')){
  if(!/^\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?$|^\d+(?:,\d{1,2})?$/.test(clean))return null;
  clean=clean.replace(/\./g,'').replace(',','.');
 }else if(/^\d{1,3}(?:\.\d{3})+$/.test(clean))clean=clean.replace(/\./g,'');
 else if(!/^\d+(?:\.\d{1,2})?$/.test(clean))return null;
 const price=Number(clean);return Number.isFinite(price)&&price>=0&&price<=100000000?price:null;
};
export const parseProposalText=raw=>{
 const text=String(raw||'').replace(/\u00a0/g,' ').slice(0,200000),lines=text.split(/[\r\n]+/).map(x=>x.trim()).filter(Boolean),fields={},offers=[],warnings=[];
 const money=/(?:R\s*\$|\bBRL)\s*((?:\d{1,3}(?:[. ]\d{3})+|\d+)(?:,\d{1,2})?|\d+\.\d{1,2})(?![\d.,])|(?<![\d.,])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{2})(?![\d.,])\s*(?:reais)?/gi;
 const contacts=[],urls=[],packageSections=new Map();
 let packageName='',packageQuantity=null,included=[],collectIncluded=false;
 const quantityIn=line=>{const match=proposalFold(line).match(/\b(\d{1,5})\s*(?:pessoas|convidados|adultos|pax)\b/);return match&&Number(match[1])>0?Number(match[1]):null;};
 const allQuantity=[...new Set(lines.map(quantityIn).filter(Boolean))];if(allQuantity.length===1)fields.quantity=allQuantity[0];
 for(let i=0;i<lines.length;i++){
  const line=lines[i],fold=proposalFold(line),prior=lines[i-1]||'',next=lines[i+1]||'';
  const named=line.match(/^(?:fornecedor(?:a)?|empresa|raz[aã]o social|nome (?:do local|da empresa))\s*[:–-]\s*(.{2,200})$/i);if(named&&!fields.name)fields.name=named[1].trim();
  const heading=line.match(/^(?:pacote|plano|op[cç][aã]o|menu|card[aá]pio)\s+([^:]{1,90})(?:\s*[:–-].*)?$/i);
  if(heading){packageName=heading[0].split(/R\s*\$|BRL/i)[0].replace(/[:–-]\s*$/,'').trim().slice(0,100);collectIncluded=false;packageQuantity=null;if(!packageSections.has(packageName))packageSections.set(packageName,[]);}
  if(quantityIn(line))packageQuantity=quantityIn(line);
  if(/^(?:inclu[ií]do(?:s)?|o que est[aá] inclu[ií]do|servi[cç]os inclusos|itens inclusos|incluso(?:s)?|inclui|servi[cç]os)\s*[:–-]?/i.test(line)){collectIncluded=true;included.push(line);packageSections.get(packageName)?.push(line);}
  else if(collectIncluded){if(/(?:investimento|valor|pagamento|contato|telefone|whatsapp|r\s*\$|condicoes)/.test(fold))collectIncluded=false;else{included.push(line);packageSections.get(packageName)?.push(line);}}
  const noCnpj=line.replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g,'').replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g,'');
  for(const match of (/\b(?:cpf|cnpj|conta|agencia)\b/.test(fold)?'':noCnpj).matchAll(/(?<![\d./])(?:\+?55[\s.-]*)?\(?[1-9]\d\)?[\s.-]*\d{4,5}[\s.-]*\d{4}(?!\d)/g)){
   const digits=match[0].replace(/\D/g,'');if([10,11,12,13].includes(digits.length))contacts.push(match[0].trim());
  }
  for(const match of line.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi))contacts.push(match[0]);
  for(const match of line.matchAll(/https?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+/gi)){
   const candidate=match[0].replace(/[),.;]+$/,'');try{const parsed=new URL(/^www\./i.test(candidate)?'https://'+candidate:candidate);if(/^https?:$/.test(parsed.protocol)&&parsed.hostname.includes('.'))urls.push(parsed.href);}catch{}
  }
  const matches=[...line.matchAll(money)];
  if(!matches.length&&/^(?:valor(?: total)?|investimento(?: total)?|preco|custo(?: total)?)\s*[:–-]?\s*\d+(?:\s*reais)?$/i.test(line)){const match=line.match(/(\d+)\s*(?:reais)?$/i);matches.push(Object.assign([match[0],null,match[1]],{index:match.index}));}
  for(let m=0;m<matches.length;m++){
   const match=matches[m];
   const explicit=/R\s*\$|BRL/i.test(match[0]),context=fold+' '+proposalFold(prior),price=parseProposalMoney(match[1]||match[2]);
   if(price===null||(!explicit&&!/(?:valor|investimento|total|pacote|custo|preco|por pessoa|por convidado)/.test(context)))continue;
   // Deposits, installments and extras are not the package's full price.
   const previousEnd=m?matches[m-1].index+matches[m-1][0].length:0,prefix=line.slice(previousEnd,match.index).split(';').at(-1).trim();
   const suffix=line.slice(match.index+match[0].length,m+1<matches.length?matches[m+1].index:line.length).split(';')[0].trim();
   const fragment=proposalFold((prefix||prior)+' '+(matches.length===1?suffix:''));
   if(/\b(?:entrada|sinal|parcela(?:s)?|parcelamento|saldo|desconto|taxa(?:s)?|frete|hora extra|extras|adicional)\b|\b\d+\s*x\b/.test(fragment)&&!/\b(?:total final|total geral|valor total|investimento total)\b/.test(fragment))continue;
   const unitContext=proposalFold(prefix+' '+suffix)+(matches.length===1?' '+proposalFold(next):'');
   if(/(?:por|\/)\s*(?:hora|km|unidade)\b/.test(unitContext))continue;
   const priceType=/(?:por\s+(?:pessoa|convidado|adulto)|\/\s*(?:pessoa|convidado|adulto)|per\s+capita)/.test(unitContext)?'pessoa':'total';
   const quantity=quantityIn(line)||packageQuantity||fields.quantity||null;
   const meaningful=packageName||(/(?:valor|investimento|total|preco)/.test(proposalFold(prefix))?prefix.replace(/[:–-]\s*$/,'').trim():'Valor da proposta');
   const label=(meaningful||'Valor da proposta').slice(0,100),evidence=(prior+'\n'+line).trim().slice(0,350);
   if(!offers.some(o=>o.price===price&&o.priceType===priceType&&o.label===label&&o.quantity===quantity))offers.push({id:'offer-'+offers.length,label,price,priceType,quantity,evidence});
  }
 }
 if(contacts.length)fields.contact=[...new Set(contacts)].join(' · ').slice(0,200);
 if(urls.length)fields.url=urls[0].slice(0,2000);
 if(included.length)fields.includes=included.join('\n').slice(0,10000);
 for(const offer of offers){const section=packageSections.get(offer.label);if(section?.length)offer.includes=section.join('\n').slice(0,10000);}
 if(offers.length>1)warnings.push('Há mais de um valor ou pacote. Escolha a opção que deseja registrar.');
 if(!offers.length)warnings.push('Não foi possível identificar um valor completo com segurança. Preencha o preço manualmente.');
 return {fields,offers:offers.slice(0,30),warnings};
};
export const proposalFormValues=(result,offerId='')=>{
 const values={...result.fields},offer=result.offers.find(o=>o.id===offerId);delete values.quantity;
 if(result.offers.length>1)delete values.includes;
 if(offer){values.price=offer.price;values.priceType=offer.priceType;if(offer.quantity)values.quantity=offer.quantity;values.proposalPackage=offer.category==='menu'||/^(?:pacote|plano|op[cç][aã]o|menu|card[aá]pio)\b/i.test(offer.label)?offer.label:'';}
 if(offer?.includes)values.includes=offer.includes;
 return values;
};
export const proposalXmlText=xml=>{
 const prefix=xml.match(/xmlns:([\w.-]+)=["']http:\/\/schemas\.openxmlformats\.org\/wordprocessingml\/2006\/main["']/)?.[1];
 if(prefix&&prefix!=='w')xml=xml.replace(new RegExp('<(/?)'+prefix.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+':','g'),'<$1w:');
 const decode=text=>text.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi,entity=>{
  const named={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"};if(named[entity])return named[entity];
  const n=entity[2].toLowerCase()==='x'?parseInt(entity.slice(3,-1),16):parseInt(entity.slice(2,-1),10);return Number.isInteger(n)&&n>=0&&n<=0x10ffff?String.fromCodePoint(n):'';
 });
 return [...xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)].map(paragraph=>[...paragraph[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(br|tab)\b[^>]*\/?>/g)].map(m=>m[2]?(m[2]==='br'?'\n':'\t'):decode(m[1])).join('')).join('\n');
};
