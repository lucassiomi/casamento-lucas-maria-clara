import {validateSupplierOptions,supplierInstagram} from './supplier-options.mjs';
import {validateReviews} from './review-model.mjs';
import {defaultPlanning,validatePlanning} from './planning-model.mjs';
import {reconcileGuestClassification} from './guest-relationships.mjs';
const SIDES={noivo:'Noivo',noiva:'Noiva',casal:'Casal'};
const KINDS={adulto:'Adulto',crianca:'Criança',bebe:'Bebê'};
const GUEST_STATUS={lista:'Na lista',convidado:'Convidado',confirmado:'Confirmado',nao_ira:'Não irá'};
const PRIORITIES={A:'Essencial',B:'Queremos muito',C:'Se houver espaço',D:'Condicional'};
const PROVIDER_STATUS={pesquisa:'Em pesquisa',contato:'Em contato',orcamento:'Orçamento recebido',favorito:'Favorito',escolhido:'Escolhido',contratado:'Contratado',descartado:'Descartado'};
const AVAILABLE={nao_verificada:'Não verificada',sim:'Disponível',nao:'Indisponível'};
const FAMILY=[
 ['pais','Pais'],['padrastos','Padrasto / madrasta'],['avos_paternos','Avós paternos'],['avos_maternos','Avós maternos'],['bisavos','Bisavós'],
 ['irmaos','Irmãos e irmãs'],['cunhados','Cunhados e cunhadas'],['sobrinhos','Sobrinhos e sobrinhas'],
 ['tios_paternos','Tios e tias paternos'],['conjuges_tios_paternos','Cônjuges / companheiros dos tios paternos'],
 ['tios_maternos','Tios e tias maternos'],['conjuges_tios_maternos','Cônjuges / companheiros dos tios maternos'],
 ['primos_paternos','Primos e primas paternos'],['conjuges_primos_paternos','Cônjuges / namorados dos primos paternos'],['filhos_primos_paternos','Filhos dos primos paternos'],
 ['primos_maternos','Primos e primas maternos'],['conjuges_primos_maternos','Cônjuges / namorados dos primos maternos'],['filhos_primos_maternos','Filhos dos primos maternos'],
 ['tios_avos','Tios-avós e tias-avós importantes'],['segundo_grau','Primos de segundo grau com convivência'],
 ['batismo','Padrinho e madrinha de batismo'],['crisma','Padrinho e madrinha de crisma'],['afetiva','Família afetiva · pessoas sem parentesco']
];
const FRIENDS=[
 ['infancia','Amigos de infância'],['colegio','Amigos do colégio / escola'],['cursinho','Amigos de cursinho'],['faculdade','Amigos / colegas da faculdade'],
 ['atletica','Amigos de atlética'],['centro_academico','Amigos do centro acadêmico'],['entidades','Amigos de entidades da faculdade'],
 ['intercambio','Amigos de intercâmbio'],['viagens','Amigos de viagens'],['cursos','Amigos de cursos'],['esportes','Amigos de esportes / academia / futebol'],['hobbies','Amigos de hobbies'],
 ['bairro','Amigos do bairro / condomínio'],['antigos','Amigos antigos com quem mantém vínculo'],['atuais','Amigos atuais'],
 ['companheiros','Namorados / noivos / cônjuges dos amigos'],['filhos','Filhos dos amigos'],['amigos_irmaos','Amigos dos irmãos próximos da família'],['ex_vizinhos','Ex-vizinhos próximos'],
 ['distantes','Amigos em outra cidade / estado / país'],['afetivos','Pessoas com pouco contato e vínculo afetivo forte']
];
const WORK=[
 ['atual','Colegas do trabalho atual'],['gestor','Gestor direto'],['time','Pessoas do próprio time'],['outras_equipes','Pessoas próximas de outros times'],
 ['liderancas','Sócios / fundadores / lideranças próximas'],['ex_amigos','Ex-colegas de trabalho que viraram amigos'],['anteriores','Colegas de empregos anteriores'],
 ['parceiros','Clientes / parceiros profissionais próximos'],['ic','Pessoas da iniciação científica'],['professores','Professores / orientadores próximos']
];
const FATHER=[
 ['melhores','Melhores amigos'],['casais','Casais amigos'],['infancia','Amigos de infância'],['profissionais','Amigos profissionais'],['socios','Sócios / parceiros próximos'],
 ['hobbies','Amigos de clubes / esportes / hobbies'],['familia','Amigos da família'],['conjuges','Esposas / maridos / companheiros'],['filhos','Filhos próximos da família']
];
const MOTHER=[
 ['melhores','Melhores amigas'],['casais','Casais amigos'],['infancia','Amigas de infância'],['profissionais','Amigas profissionais'],['socios','Sócias / parceiros próximos'],
 ['hobbies','Amigas de grupos / clubes / hobbies'],['familia','Amigas da família'],['conjuges','Maridos / esposas / companheiros'],['filhos','Filhos próximos da família']
];
const SHARED=[
 ['amigos','Amigos em comum do casal'],['casais','Casais com quem saem juntos'],['namoro','Amigos feitos depois de começar a namorar'],['viagens','Amigos de viagens do casal'],
 ['outros_casais','Amigos de outros casais'],['vizinhos','Vizinhos próximos'],['casa','Pessoas que frequentam a casa de vocês'],
 ['padrinhos','Padrinhos e madrinhas do casamento'],['conjuges_padrinhos','Namorados / cônjuges dos padrinhos'],['filhos_padrinhos','Filhos dos padrinhos'],
 ['mentores','Mentores / professores importantes para os dois'],['momentos','Pessoas de momentos marcantes do relacionamento'],['casamentos','Pessoas que convidaram vocês para o casamento e seguem próximas']
];
function groupsFor(side){return side==='casal'?[
 {id:'compartilhados',label:'Relações do casal',icon:'heart',subs:SHARED},
 {id:'outros',label:'Outros vínculos',icon:'flower',subs:[['outros','Outros convidados / vínculo a classificar']]}
 ]:[
 {id:'familia',label:`Família ${side==='noivo'?'do noivo':'da noiva'}`,icon:'venue',subs:FAMILY},
 {id:'amigos',label:'Amigos e relações pessoais',icon:'users',subs:FRIENDS},
 {id:'trabalho',label:'Trabalho e vida profissional',icon:'folder',subs:WORK},
 {id:'amigos_pai',label:`Amigos do pai ${side==='noivo'?'do noivo':'da noiva'}`,icon:'users',subs:FATHER},
 {id:'amigos_mae',label:`Amigos da mãe ${side==='noivo'?'do noivo':'da noiva'}`,icon:'users',subs:MOTHER},
 {id:'outros',label:'Outros vínculos',icon:'flower',subs:[['outros','Outros convidados / vínculo a classificar']]}
 ];}
const catInfo=g=>groupsFor(g.side).find(x=>x.id===g.category);
const subLabel=g=>catInfo(g)?.subs.find(x=>x[0]===g.subcategory)?.[1]||'A classificar';
const categoryKey=(side,category,sub)=>`${side}|${category}|${sub}`;
const ALL_CATEGORY_KEYS=Object.keys(SIDES).flatMap(side=>groupsFor(side).flatMap(group=>group.subs.map(s=>categoryKey(side,group.id,s[0]))));
const REMINDERS=[
 'Avós, bisavós e pessoas mais velhas da família','Sobrinhos e filhos dos primos','Cônjuges / namorados dos primos','Namorados sérios, noivos e cônjuges dos amigos',
 'Padrinhos de batismo e de crisma','Amigos dos irmãos próximos da família','Ex-vizinhos e antigos amigos do bairro','Amigos dos pais conhecidos desde a infância',
 'Professores, orientadores e mentores próximos','Ex-colegas de trabalho que viraram amigos','Amigos em outra cidade, estado ou país','Pessoas com pouco contato e vínculo afetivo forte',
 'Crianças e bebês de todas as famílias','Acompanhantes e filhos dos padrinhos','Pessoas que participaram de momentos do casal','Amigos em comum cadastrados uma única vez'
];
const PROVIDERS={
 local:{title:'Local',icon:'venue',description:'Compare espaços, capacidade, disponibilidade e o que cada proposta inclui.',criteria:'Pensem em acesso, plano para chuva, capacidade, horários, estacionamento e estrutura para os fornecedores.',fields:[['capacity','Capacidade de convidados','number'],['address','Cidade / endereço','text'],['structure','Estrutura / plano para chuva','textarea']]},
 fotografia:{title:'Fotografia',icon:'camera',description:'Organize portfólios, propostas, cobertura e entregas antes de escolher.',criteria:'Pensem no estilo das fotos, equipe, horas de cobertura, vídeo, prazo de entrega e direitos de uso.',fields:[['hours','Horas de cobertura','number'],['team','Equipe / profissionais','text'],['delivery','Prazo e formato de entrega','text']]},
 buffet:{title:'Buffet',icon:'plate',description:'Compare cardápios, serviço e custo completo para o número de pessoas da proposta.',criteria:'Registrem equipe, montagem, louças, bebidas, taxas e atendimento às crianças para comparar o custo completo.',fields:[['service','Formato do serviço','text'],['menu','Cardápio / bebidas','textarea'],['staff','Equipe / montagem / louças','text']]},
 bebidas:{title:'Bebidas',icon:'glass',description:'Compare propostas de chope, cerveja, vinhos, drinks e bebidas sem álcool.',criteria:'Compare marcas, quantidades, serviço de bar, equipe, gelo, copos, reposição e o que cada proposta inclui.',fields:[['menu','Bebidas / marcas / opções','textarea'],['quantities','Quantidades / litros / unidades','textarea'],['service','Serviço / equipe / gelo / copos','text']]},
 assessoria:{title:'Assessoria',icon:'checklist',description:'Compare assessorias, formas de acompanhamento e a equipe que cuidará do casamento.',criteria:'Compare assessoria completa, parcial ou do dia, reuniões, cronograma, equipe presente e acompanhamento dos fornecedores.',fields:[['service','Modalidade da assessoria','text'],['team','Equipe / profissionais','text'],['scope','Acompanhamento / serviços previstos','textarea']]},
 musica:{title:'Música',icon:'music',description:'Organize propostas de bandas, DJs e músicos para a cerimônia e a festa.',criteria:'Compare repertório, duração, formação da equipe, som, iluminação e estrutura necessária no local.',fields:[['format','Formato / banda / DJ','text'],['hours','Horas de apresentação','number'],['repertoire','Repertório / som / iluminação','textarea']]},
 decoracao:{title:'Decoração',icon:'flower',description:'Compare estilos, ambientes decorados, flores, mobiliário e montagem.',criteria:'Registrem os ambientes contemplados, referências, flores, mobiliário, montagem, desmontagem e itens alugados.',fields:[['style','Estilo / cores / referências','text'],['spaces','Ambientes contemplados','text'],['setup','Flores / mobiliário / montagem','textarea']]},
 doces:{title:'Doces',icon:'cake',description:'Organize propostas de doces, bolo e bem-casados com quantidades e entregas.',criteria:'Compare quantidade, variedades, degustação, apresentação, embalagem, entrega e montagem da mesa.',fields:[['quantity','Quantidade de doces / unidades','number'],['varieties','Variedades / bolo / bem-casados','textarea'],['delivery','Entrega / montagem / embalagens','text']]},
 recreacao:{title:'Recreação',icon:'baby',description:'Compare equipes e atividades para as crianças durante o casamento.',criteria:'Registrem faixas etárias atendidas, número de monitores, duração, atividades, espaço e materiais incluídos.',fields:[['ages','Faixas etárias / atividades','textarea'],['monitors','Quantidade de monitores','number'],['hours','Horas de recreação','number']]},
 noiva:{title:'Escolhas da noiva',icon:'heart',description:'Organize vestido, maquiagem, cabelo, dia da noiva e os detalhes pessoais deste dia.',criteria:'Compare estilo, conforto, provas, agendamentos, deslocamentos, prazos e serviços incluídos.',fields:[['schedule','Provas / datas / agendamentos','text'],['place','Local / endereço','text'],['personalDetails','Peças / serviços / detalhes','textarea']]},
 noivo:{title:'Escolhas do noivo',icon:'users',description:'Organize terno, barbeiro, dia do noivo, sapatos e outros cuidados pessoais.',criteria:'Compare conforto, ajustes, horários, deslocamentos, prazos de entrega e serviços incluídos.',fields:[['schedule','Provas / datas / agendamentos','text'],['place','Local / endereço','text'],['personalDetails','Peças / serviços / detalhes','textarea']]},
 outros:{title:'Outras decisões',icon:'folder',description:'Organize também convites, lembranças, transporte e outras escolhas do casamento.',criteria:'Registrem o que está incluído, o que ainda falta decidir e o próximo passo com cada fornecedor.',fields:[]}
};
const APP_FORMAT='nosso-casamento';
const defaultState=()=>({format:APP_FORMAT,schemaVersion:1,settings:{groom:'Lucas',bride:'Maria Clara',date:'2027-12-04',city:'Itapetininga · SP',target:250,budget:null,notes:''},guests:[],suppliers:[],ratings:[],reviewed:{},reminders:{},decisionNotes:Object.fromEntries(Object.keys(PROVIDERS).map(type=>[type,''])),...defaultPlanning(),updatedAt:null});
function limitedString(value,max=10000){if(typeof value!=='string'||value.length>max)throw new Error('O backup contém um texto inválido ou muito longo.');return value;}
function validNumber(value,min,max,nullable=false,integer=false){if(value===null&&nullable)return null;if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))throw new Error('O backup contém um número inválido.');return value;}
function validChoice(value,choices){if(!Object.prototype.hasOwnProperty.call(choices,value))throw new Error('O backup contém uma classificação desconhecida.');return value;}
function validateState(value){
 if(!value||value.format!==APP_FORMAT||value.schemaVersion!==1||!value.settings||!Array.isArray(value.guests)||!Array.isArray(value.suppliers)||value.guests.length>10000||value.suppliers.length>2000)throw new Error('Escolha um backup JSON exportado por esta página.');
 const s=value.settings,clean=defaultState();
 clean.settings={groom:limitedString(s.groom,120).trim(),bride:limitedString(s.bride,120).trim(),date:limitedString(s.date,10),city:limitedString(s.city,160),target:validNumber(s.target,1,100000,false,true),budget:validNumber(s.budget,0,1e8,true),notes:limitedString(s.notes,10000)};
 if(!clean.settings.groom||!clean.settings.bride||(clean.settings.date&&!/^\d{4}-\d{2}-\d{2}$/.test(clean.settings.date)))throw new Error('Os dados do casamento no backup são inválidos.');
 const ids=new Set();
 clean.guests=value.guests.map(g=>{
  if(!g||typeof g!=='object')throw new Error('Convidado inválido no backup.');
  const item={id:limitedString(g.id,200),name:limitedString(g.name,200).trim(),side:validChoice(g.side,SIDES),category:limitedString(g.category,80),subcategory:limitedString(g.subcategory,80),group:limitedString(g.group,160),kind:validChoice(g.kind,KINDS),priority:validChoice(g.priority,PRIORITIES),status:validChoice(g.status,GUEST_STATUS),linkedId:limitedString(g.linkedId,200),relation:limitedString(g.relation,160),age:validNumber(g.age,0,120,true,true),contact:limitedString(g.contact,200),notes:limitedString(g.notes,5000)};
  if(g.hotelInvited!==undefined&&typeof g.hotelInvited!=='boolean')throw new Error('O convite para o hotel deve ser sim ou não.');
  if(g.hotelInvited!==undefined)item.hotelInvited=g.hotelInvited;
  if(g.inverseRelation!==undefined)item.inverseRelation=limitedString(g.inverseRelation,160).trim();
  if(g.inheritClassification!==undefined){if(typeof g.inheritClassification!=='boolean')throw new Error('A classificação vinculada do convidado é inválida.');item.inheritClassification=g.inheritClassification;}
  if(g.inheritGroup!==undefined){if(typeof g.inheritGroup!=='boolean')throw new Error('O grupo vinculado do convidado é inválido.');item.inheritGroup=g.inheritGroup;}
  if(!item.id||!item.name||ids.has(item.id)||!ALL_CATEGORY_KEYS.includes(categoryKey(item.side,item.category,item.subcategory)))throw new Error('Convidado com nome, identificador ou categoria inválida no backup.');
  ids.add(item.id);return item;
 });
 clean.guests.forEach(g=>{if(g.linkedId&&(!ids.has(g.linkedId)||g.linkedId===g.id))throw new Error('Há um vínculo entre convidados inválido no backup.');});
 reconcileGuestClassification(clean.guests);
 const providerIds=new Set();
 clean.suppliers=value.suppliers.map(p=>{
  if(!p||typeof p!=='object')throw new Error('Fornecedor inválido no backup.');
  const item={id:limitedString(p.id,200),type:validChoice(p.type,PROVIDERS),name:limitedString(p.name,200).trim(),customType:limitedString(p.customType,160),status:validChoice(p.status,PROVIDER_STATUS),available:validChoice(p.available,AVAILABLE),price:validNumber(p.price,0,1e8,true),priceType:validChoice(p.priceType,{total:1,pessoa:1}),quantity:validNumber(p.quantity,1,100000,false,true),extras:validNumber(p.extras,0,1e8),paid:validNumber(p.paid,0,1e8),details:{},includes:limitedString(p.includes,10000),contact:limitedString(p.contact,200),url:limitedString(p.url,2000),nextStep:limitedString(p.nextStep,1000),notes:limitedString(p.notes,10000)};
  for(const [key,max] of Object.entries({address:1000,phone:200,instagram:2000,conditions:10000})){if(p[key]!==undefined)item[key]=limitedString(p[key],max);}
  if(item.instagram&&!supplierInstagram(item.instagram))throw new Error('O link do Instagram é inválido.');
  if(p.proposalOptions!==undefined)item.proposalOptions=validateSupplierOptions(p.proposalOptions);
  if(p.proposalPackage!==undefined)item.proposalPackage=limitedString(p.proposalPackage??'',200);
  if(!item.id||!item.name||providerIds.has(item.id))throw new Error('Fornecedor sem nome ou com identificador repetido no backup.');
  if(item.url&&!safeUrl(item.url))throw new Error('O backup contém um link de fornecedor inválido.');
  PROVIDERS[item.type].fields.forEach(([key,,kind])=>{const d=p.details?.[key];item.details[key]=kind==='number'?validNumber(d,0,100000,true):limitedString(d??'',10000);});
  providerIds.add(item.id);return item;
 });
 clean.ratings=validateReviews(value.ratings,clean.suppliers);
 const plainObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
 if(!plainObject(value.reviewed)||!plainObject(value.reminders)||!plainObject(value.decisionNotes))throw new Error('O checklist do backup é inválido.');
 ALL_CATEGORY_KEYS.forEach(k=>{if(value.reviewed[k]===true)clean.reviewed[k]=true;});
 REMINDERS.forEach((_,i)=>{if(value.reminders[i]===true)clean.reminders[i]=true;});
 Object.keys(PROVIDERS).forEach(k=>{clean.decisionNotes[k]=limitedString(value.decisionNotes[k]??'',10000);});
 Object.assign(clean,validatePlanning(value,clean.guests));
 clean.updatedAt=value.updatedAt===null?null:limitedString(value.updatedAt,40);
 if(clean.updatedAt&&!Number.isFinite(Date.parse(clean.updatedAt)))throw new Error('A data do backup é inválida.');
 return clean;
}

function safeUrl(value){try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:null;}catch{return null;}}
export { validateState, defaultState };
