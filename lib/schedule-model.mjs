export const G_START='2026-12-01',G_DAY='2027-12-04',G_END='2027-12-31';
export const G_CATS=['Orçamento e gestão financeira','Assessoria e cerimonial','Convidados','Padrinhos e madrinhas','Igreja e cerimônia religiosa','Local e infraestrutura','Buffet e gastronomia','Bebidas e bar','Decoração da igreja','Decoração da festa','Fotografia e filmagem','Música da igreja','Bandas, DJ e entretenimento','Som e iluminação','Doces, bolo e bem-casados','Convites e papelaria','Vestido da noiva','Traje do noivo','Beleza e preparação dos noivos','Alianças','Documentação e casamento civil','Hospedagem','Transporte e logística','Recreação infantil','Recepção de sexta-feira','Almoço de domingo','Operação do dia do casamento','Pós-casamento'];
export const G_STATUS={todo:'Não iniciada',doing:'Em andamento',waiting:'Aguardando terceiros',done:'Concluída',late:'Atrasada'};
export const G_PRI={high:'Alta',normal:'Média',low:'Baixa'};
export const gDay=s=>Date.parse(s+'T00:00:00Z')/86400000;
export const gIso=n=>new Date(n*86400000).toISOString().slice(0,10);
export const gToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const gStatus=(t,today=gToday())=>t.status==='done'?'done':t.end<today?'late':t.status;
export const gPercent=tasks=>tasks.length?Math.round(tasks.reduce((n,t)=>n+t.progress,0)/tasks.length):0;
export function gCheck(tasks){
 const fail=m=>{throw new Error(m)};
 if(!Array.isArray(tasks)||tasks.length>1500||new TextEncoder().encode(JSON.stringify(tasks)).length>1500000)fail('O cronograma chegou ao limite. Reduza os textos ou o número de tarefas.');
 const map=new Map();
 const validDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(gDay(s))&&gIso(gDay(s))===s&&s>=G_START&&s<=G_END;
 for(const t of tasks){
  if(!t||typeof t.id!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(t.id)||map.has(t.id))fail('Identificador de tarefa inválido.');
  for(const [key,max] of Object.entries({title:200,description:4000,category:120,owner:160,notes:8000,parent:100})){
   if(typeof t[key]!=='string'||t[key].length>max)fail('Revise os campos de texto da tarefa.');
  }
  if(!t.title.trim()||!t.category.trim())fail('Informe o nome e a categoria.');
  if(!validDate(t.start)||!validDate(t.end)||t.start>t.end||typeof t.milestone!=='boolean'||(t.milestone&&t.start!==t.end))fail('Confira as datas. Marcos têm início e fim no mesmo dia.');
  if(!Object.hasOwn(G_STATUS,t.status)||!Object.hasOwn(G_PRI,t.priority)||!Number.isInteger(t.progress)||t.progress<0||t.progress>100||(t.status==='done')!==(t.progress===100)||(t.status==='todo'&&t.progress!==0))fail('Confira o status e o percentual da tarefa.');
  if(!Array.isArray(t.deps)||t.deps.length>100||new Set(t.deps).size!==t.deps.length)fail('Revise as dependências.');
  map.set(t.id,t);
 }
 const seen=new Set(),path=new Set();
 function visit(t){
  if(path.has(t.id))fail('Essa ligação criaria um ciclo entre tarefas.');
  if(seen.has(t.id))return;
  path.add(t.id);
  if(t.parent){
   const parent=map.get(t.parent);
   if(!parent||parent.category!==t.category||parent.parent||parent.milestone)fail('Escolha uma tarefa principal da mesma categoria. Confira também as subtarefas existentes.');
   visit(parent);
  }
  for(const id of t.deps){if(!map.has(id))fail('Há uma dependência inexistente. Atualize a tarefa.');visit(map.get(id));}
  path.delete(t.id);seen.add(t.id);
 }
 tasks.forEach(visit);return tasks;
}
export function gChange(tasks,op){
 if(!op||!['save','delete'].includes(op.kind))throw new Error('Operação inválida.');
 const old=tasks.find(t=>t.id===op.id);
 if(JSON.stringify(old??null)!==JSON.stringify(op.before??null))throw Object.assign(new Error('Outra pessoa editou esta tarefa. Reabra para conferir a versão atual.'),{status:409});
 if(op.kind==='delete'){
  if(!old||tasks.some(t=>t.parent===op.id||t.deps.includes(op.id)))throw new Error('Remova os vínculos de subtarefas e dependências antes de excluir.');
  return tasks.filter(t=>t.id!==op.id);
 }
 if(!op.task||op.task.id!==op.id)throw new Error('Tarefa inválida.');
 const item=Object.fromEntries(['id','title','description','category','owner','notes','parent','start','end','priority','status','progress','milestone','deps'].map(key=>[key,op.task[key]]));
 const next=old?tasks.map(t=>t.id===op.id?item:t.parent===op.id?{...t,category:item.category}:t):[...tasks,item];
 return gCheck(next);
}
export function gSeed(){
 const tasks=[];
 function add(cat,id,title,start,end,owner='Casal',priority='normal',deps='',parent='',description='',status='todo',progress=0){
  const date=s=>(s[0]==='!'?'2026-':'2027-')+s.replace('!','');
  tasks.push({id,title,description,category:G_CATS[cat-1],owner,notes:'',parent,start:date(start),end:date(end||start),priority,status,progress,milestone:!end,deps:deps?deps.split(' '):[]});
 }
 add(1,'budget','Distribuir o orçamento de sábado','!12-14','!12-28','Casal','high','','','Faixa de R$ 250 mil a R$ 300 mil, sem a locação do espaço. Separar sexta e domingo e reservar margem para imprevistos.');
 add(1,'limits','Definir tetos por fornecedor','!12-14','!12-22','Casal','high','','budget','Considerar até 250 convidados, incluindo crianças, taxas, equipe e deslocamentos.');
 add(1,'cash','Montar calendário de sinais e parcelas','!12-22','01-15','Lucas','high','limits','budget');
 add(1,'review','Conferir valores contratados e saldo','06-01','06-15','Casal','high','cash');
 add(1,'finalpay','Conferir pagamentos e comprovantes','11-10','12-02','Lucas','high','review');
 add(2,'advisor','Assessoria completa contratada','!12-01','','Casal','high','','','Contratação já confirmada pelo casal.','done',100);
 add(2,'brief','Alinhar escopo, contatos e reuniões','!12-14','!12-21','Casal','high','advisor');
 add(2,'run','Aprovar roteiro com o cerimonial','10-10','11-12','Assessoria','high','brief');
 add(3,'list','Revisar lista e grupos familiares','!12-14','01-20','Casal','high','','','Até 250 pessoas, contando adultos e crianças. Conferir os grupos na aba Convidados.');
 add(3,'kids','Identificar idades e necessidades alimentares','01-05','01-20','Casal','normal','','list');
 add(3,'rsvp','Acompanhar confirmações de presença','09-01','11-04','Assessoria','high','invite');
 add(3,'count','Fechar número de adultos e crianças','11-05','','Casal','high','rsvp');
 add(4,'pairs','Escolher padrinhos, madrinhas e pares','01-10','02-20','Casal','high');
 add(4,'ask','Entregar os convites dos padrinhos','03-01','04-25','Casal','normal','pairs');
 add(4,'outfits','Enviar orientações de trajes e chegada','06-01','07-10','Casal','normal','ask');
 add(5,'priest','Padre Fernando definido','!12-01','','Casal','high','','','Cerimônia às 11h em Itapetininga.','done',100);
 add(5,'church','Confirmar reserva e regras da igreja','!12-14','01-12','Casal','high','priest','','Confirmar com a secretaria o horário das 11h, documentos e regras para decoração e música.');
 add(5,'churchdocs','Organizar documentos e preparação religiosa','05-01','09-10','Casal','high','church');
 add(5,'readings','Escolher leituras, leitores e cortejo','09-15','10-20','Casal','normal','church');
 add(5,'ceremony','Cerimônia às 11h em Itapetininga','12-04','','Padre Fernando','high','churchdocs readings');
 add(6,'venue','Império Village contratado','!12-01','','Casal','high','','','Sarapuí, de sexta-feira a domingo.','done',100);
 add(6,'visit','Fazer visita técnica ao espaço','01-15','02-20','Assessoria','high','venue','','Checar acesso, montagem, energia, gerador, cozinha, chuva e horários de entrada e saída.');
 add(6,'floor','Aprovar planta, circulação e plano de chuva','06-05','08-10','Assessoria','high','visit');
 add(7,'tasting','Degustações realizadas','!12-01','','Casal','high','','','Gustavo Riesch e L’Espai.','done',100);
 add(7,'buffet','Escolher e contratar o buffet','!12-14','02-15','Casal','high','tasting','','Comparar propostas por adulto, criança, equipe, frete, seguro e duração.');
 add(7,'menus','Comparar menus e adicionais','!12-14','01-25','Casal','high','tasting','buffet','Revisar as opções de Gustavo Riesch e L’Espai e as demais propostas recebidas.');
 add(7,'signfood','Revisar contrato e negociar condições','01-26','02-15','Casal','high','menus limits','buffet');
 add(7,'menuok','Fechar cardápio e restrições alimentares','09-05','10-15','Casal','high','buffet');
 add(7,'sendcount','Enviar quantidades finais ao buffet','11-06','11-12','Assessoria','high','count menuok');
 add(8,'bar','Comparar bares, bebidas e taxas de rolha','02-18','04-20','Casal','normal','buffet');
 add(8,'drinks','Fechar quantidades, gelo e entrega','11-06','11-19','Lucas','high','bar count');
 add(9,'flowers','Definir flores e decoração da igreja','03-01','05-15','Casal','normal','church');
 add(9,'altar','Confirmar montagem e retirada na igreja','10-05','11-10','Assessoria','normal','flowers');
 add(10,'partydecor','Contratar decoração da festa','01-10','03-15','Casal','high','limits');
 add(10,'mood','Selecionar referências, paleta e flores','01-10','01-31','Casal','normal','','partydecor');
 add(10,'sample','Aprovar mesa piloto e mobiliário','08-15','09-20','Casal','high','floor partydecor');
 add(11,'photo','Avaliar proposta de Thiago Nicolau','!12-14','01-10','Casal','high','','','Proposta de R$ 30 mil para foto e vídeo, em avaliação. Confirmar cobertura, equipe, deslocamento e entregas.','doing',0);
 add(11,'photosign','Contratar foto e vídeo','01-11','02-10','Casal','high','photo limits');
 add(11,'shots','Enviar lista de fotos e momentos importantes','10-15','11-18','Casal','normal','photosign');
 add(12,'choir','Escolher músicos para a cerimônia','02-10','04-15','Casal','normal','church');
 add(12,'songs','Aprovar repertório com a igreja','08-01','09-20','Casal','normal','choir');
 add(13,'band','Reservar banda e DJ','!12-20','02-28','Casal','high','limits','','Comparar duração, intervalos, transporte, hospedagem e necessidades técnicas.');
 add(13,'playlist','Alinhar repertório e músicas especiais','09-01','10-25','Casal','normal','band');
 add(14,'sound','Contratar som, palco e iluminação','03-05','05-15','Assessoria','high','band visit');
 add(14,'test','Agendar passagem de som e testes','11-01','11-25','Assessoria','high','sound');
 add(15,'sweet','Degustar e contratar doces, bolo e bem-casados','03-15','05-31','Casal');
 add(15,'sweetsize','Aprovar sabores, embalagens e quantidades','09-01','10-30','Casal','normal','sweet');
 add(16,'identity','Definir identidade visual e papelaria','01-20','03-01','Casal');
 add(16,'savethedate','Enviar aviso da data','03-05','04-04','Casal','normal','identity list');
 add(16,'invite','Produzir e enviar convites','06-15','08-31','Casal','high','savethedate');
 add(16,'print','Imprimir menus e sinalização','11-06','11-20','Assessoria','normal','count menuok');
 add(17,'dress','Escolher vestido e ateliê','!12-15','03-15','Maria Clara','high');
 add(17,'fitting','Programar provas e ajustes do vestido','06-01','11-15','Maria Clara','high','dress');
 add(18,'suit','Escolher traje e acessórios do noivo','05-01','08-15','Lucas');
 add(18,'tailor','Fazer prova final e retirar o traje','11-01','11-26','Lucas','high','suit');
 add(19,'beauty','Reservar maquiagem, cabelo e barbeiro','02-15','05-10','Casal','normal','','','Combinar locais e horários para que os dois estejam prontos antes da cerimônia das 11h.');
 add(19,'trial','Fazer prévia de cabelo e maquiagem','09-01','10-25','Maria Clara','normal','beauty');
 add(19,'groom','Confirmar o dia do noivo','10-01','11-10','Lucas','normal','beauty');
 add(20,'rings','Escolher alianças e gravação','04-01','07-15','Casal');
 add(20,'ringcheck','Conferir medidas e retirar alianças','09-01','10-10','Casal','high','rings');
 add(21,'civil','Consultar cartório sobre documentos e prazos','04-01','05-15','Casal','high');
 add(21,'papers','Organizar habilitação, testemunhas e data do civil','08-15','11-01','Casal','high','civil','','Ajustar o prazo à orientação do cartório escolhido.');
 add(22,'beds','Distribuir as 100 vagas do hotel','04-05','07-15','Casal','high','list venue','','Conferir a marcação de hotel em Convidados e combinar a divisão dos quartos.');
 add(22,'rooms','Confirmar quartos, entradas e saídas','11-06','11-19','Assessoria','normal','beds count');
 add(23,'shuttle','Cotar transporte entre Itapetininga e Sarapuí','04-01','06-30','Lucas','normal','visit');
 add(23,'routes','Divulgar horários, rotas e pontos de encontro','11-10','11-23','Assessoria','high','shuttle count');
 add(24,'recreation','Contratar recreação infantil','05-10','07-30','Casal','normal','kids');
 add(24,'childsafe','Validar equipe, faixas etárias e espaço infantil','10-10','11-15','Assessoria','normal','recreation floor');
 add(25,'friday','Planejar recepção de sexta e orçamento à parte','07-01','09-30','Casal','normal','venue');
 add(25,'welcome','Recepcionar os hóspedes no Império Village','12-03','','Casal','normal','friday rooms');
 add(26,'sunday','Definir o almoço de domingo e a equipe','08-01','10-15','Casal','normal','venue');
 add(26,'lunch','Almoço de domingo e saída dos hóspedes','12-05','','Casal','normal','sunday');
 add(27,'briefing','Distribuir roteiro e contatos de emergência','11-15','11-28','Assessoria','high','run');
 add(27,'setup','Conferir montagem e fornecedores','12-03','12-04','Assessoria','high','briefing test');
 add(27,'wedding','Festa no Império Village · Sarapuí','12-04','','Casal','high','ceremony setup');
 add(28,'returns','Conferir devoluções e acertos finais','12-05','12-10','Assessoria','high','wedding');
 add(28,'thanks','Agradecer aos convidados e acompanhar fotos','12-06','12-31','Casal','normal','wedding');
 return gCheck(tasks);
}
