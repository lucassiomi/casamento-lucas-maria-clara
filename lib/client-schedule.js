const gUI={tab:'chart',zoom:'month',month:gToday().slice(0,7),extended:false,fold:new Set(),open:new Set([G_CATS[0],G_CATS[6],G_CATS[10]]),filters:{category:'',owner:'',priority:'',status:''},scope:'',tasks:[],files:[],ready:false,busy:false,fetching:false,serial:0,editing:null,deps:[],staged:[],drag:null,day:'',rev:-1};
const gFind=id=>gUI.tasks.find(t=>t.id===id);
const gMonths=Array.from({length:13},(_,i)=>new Date(Date.UTC(2026,11+i,1)).toISOString().slice(0,7));
const gMonthName=(m,short=false)=>new Date(m+'-01T12:00:00Z').toLocaleDateString('pt-BR',{month:short?'short':'long',year:short?'2-digit':'numeric',timeZone:'UTC'}).replace(' de ',' ').replace('.','');
const gShort=d=>d.slice(8)+'/'+d.slice(5,7);
const gRange=t=>t.start===t.end?gShort(t.end):gShort(t.start)+' – '+gShort(t.end);
const gCategories=()=>[...new Set([...G_CATS,...gUI.tasks.map(t=>t.category)])];
const gPeople=()=>[...new Set(['Casal','Lucas','Maria Clara','Assessoria',...gUI.tasks.map(t=>t.owner).filter(Boolean)])];
const gOpt=(val,label)=>'<option value="'+esc(val)+'">'+esc(label)+'</option>';
const gOptions=obj=>Object.entries(obj).map(([key,v])=>gOpt(key,v)).join('');
const gSet=(id,html,value)=>{const el=$(id);if(el.innerHTML!==html)el.innerHTML=html;el.value=value;};
const gTaskFiles=id=>gUI.files.filter(f=>f.taskId===id);
const gScopeTasks=()=>gUI.tasks.filter(t=>Object.entries(gUI.filters).every(([k,v])=>!v||(k==='status'?gStatus(t,gUI.day):k==='owner'?t.owner||'__none':t[k])===v));
const gSort=(a,b)=>a.end.localeCompare(b.end)||a.start.localeCompare(b.start)||a.title.localeCompare(b.title,'pt-BR');
const gPending=t=>t.status!=='done';
const gDaysLeft=t=>gDay(t.end)-gDay(gUI.day);
const gUpcoming=t=>gPending(t)&&gDaysLeft(t)>=0&&gDaysLeft(t)<=30;
const gLate=t=>gStatus(t,gUI.day)==='late';
function gFeedback(msg,error=false){
 const el=$('g-feedback');el.hidden=!msg;el.innerHTML=esc(msg)+(error?' <button class="btn secondary small" data-g="reload">Atualizar</button>':'');
}
async function gRequest(url,options={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),options.body instanceof File?180000:20000);
 try{
  const r=await fetch('/api/schedule'+url,{cache:'no-store',credentials:'same-origin',...options,signal:ctrl.signal});
  const data=await r.json();if(!r.ok)throw Object.assign(new Error(data.error||'Não foi possível salvar.'),{status:r.status});return data;
 }catch(e){if(e.status)throw e;throw new Error('Sem resposta do servidor. Confira a conexão e atualize antes de tentar novamente.');}finally{clearTimeout(timer);}
}
function gReceive(data){
 if(data.revision<gUI.rev)return;
 gUI.tasks=data.tasks;gUI.files=data.files;gUI.rev=data.revision;gUI.ready=true;
}
async function gLoad(silent=false){
 if(gUI.fetching||gUI.busy)return;
 const serial=gUI.serial;gUI.fetching=true;
 if(!gUI.ready)gFeedback('Abrindo o cronograma…');
 try{
  if(CLOUD_MODE){
   const data=await gRequest('');
   if(serial!==gUI.serial||gUI.drag)return;
   const same=gUI.ready&&gUI.rev===data.revision&&JSON.stringify(gUI.files)===JSON.stringify(data.files);
   gReceive(data);gFeedback('');if(silent&&same&&gUI.day===gToday())return;
  }else{
   const local=localStorage.getItem(STORE_KEY+':schedule');gReceive({tasks:local?gCheck(JSON.parse(local)):gSeed(),files:[],revision:0});gFeedback('');
  }
  if(view.page==='schedule')gRender();
 }catch(e){gFeedback(e.message,true);}finally{gUI.fetching=false;}
}
setInterval(()=>{if(CLOUD_MODE&&view.page==='schedule'&&!document.querySelector('dialog[open]')&&!gUI.drag&&document.visibilityState==='visible')void gLoad(true);},12000);
async function gCommit(before,task){
 const op={kind:task?'save':'delete',before,id:(task||before).id,task};
 const next=gChange(gUI.tasks,op);gUI.serial++;
 if(CLOUD_MODE)gReceive(await gRequest('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(op)}));
 else{localStorage.setItem(STORE_KEY+':schedule',JSON.stringify(next));gUI.tasks=next;}
 gFeedback('');
}
function gBusy(flag){
 gUI.busy=flag;
 for(const id of ['g-submit','g-date-save','g-delete','g-files'])$(id).disabled=flag||(!CLOUD_MODE&&id==='g-files');
 $('g-submit').textContent=flag?'Salvando…':'Salvar tarefa';
}
function gRender(){
 if(!gUI.ready){void gLoad();return;}
 gUI.day=gToday();
 if(!gMonths.includes(gUI.month))gUI.month=gUI.day<G_START?gMonths[0]:gMonths.at(-1);
 $('g-loaded').hidden=false;
 const all=gUI.tasks,pct=gPercent(all),days=gDay(G_DAY)-gDay(gUI.day);
 const stat=(action,title,value,sub,cl='')=>'<button class="g-stat '+cl+'" data-g="'+action+'"><span>'+title+'</span><strong>'+value+'</strong><small>'+sub+'</small></button>';
 $('g-stats').innerHTML=stat('progress','Progresso geral',pct+'%','<i><b style="width:'+pct+'%"></b></i>'+all.filter(t=>!gPending(t)).length+' de '+all.length+' concluídas','g-primary')+
 stat('wedding','Casamento',days===0?'Hoje':days<0?'Realizado':days+' dias','04 de dezembro de 2027')+
 stat('overdue','Atrasadas',all.filter(gLate).length,'Ver pendências',all.some(gLate)?'g-alert':'')+
 stat('upcoming','Próximos 30 dias',all.filter(gUpcoming).length,'Ver vencimentos');
 const filters={category:['Categorias',gCategories().map(v=>gOpt(v,v)).join('')],owner:['Responsáveis',gOpt('__none','Sem responsável')+gPeople().map(v=>gOpt(v,v)).join('')],priority:['Prioridades',gOptions(G_PRI)],status:['Todos os status',gOptions(G_STATUS)]};
 for(const [key,[label,items]] of Object.entries(filters)){
  const id='g-filter-'+key;gSet(id,gOpt('',label)+items,gUI.filters[key]);if(!$(id).value)gUI.filters[key]='';
 }
 const chart=gUI.tab==='chart',tasks=gScopeTasks();
 for(const el of document.querySelectorAll('.g-tabs button,#g-zoom button')){const on=[gUI.tab,gUI.zoom].includes(el.dataset.g);el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));}
 $('g-chart').hidden=!chart;$('g-agenda').hidden=chart;$('g-zoom').hidden=!chart;$('g-legend').hidden=!chart;
 if(chart)gChart(tasks);else gAgenda(tasks);
}
function gPeriod(){
 const start=gDay(G_START),end=gDay(gUI.extended?G_END:G_DAY),weekly=gUI.zoom==='week',cols=[];
 let day=start,x=0;
 while(day<=end){
  const date=new Date(day*86400000),next=weekly?day+7-((date.getUTCDay()+6)%7):Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1)/86400000;
  const stop=Math.min(end+1,next),width=weekly?111:Math.max(91,Math.floor((($('g-chart').clientWidth||1050)-330)/13));
  const label=weekly?gShort(gIso(day))+' – '+gShort(gIso(stop-1)):gMonthName(gIso(day).slice(0,7),true);
  cols.push({day,stop,width,x,label});day=stop;x+=width;
 }
 const pos=n=>{if(n<=start)return 0;if(n>end)return x;const c=cols.find(c=>n<c.stop);return c.x+(n-c.day)*c.width/(c.stop-c.day);};
 const at=p=>{if(p<=0)return start;if(p>=x)return end+1;const c=cols.find(c=>p<c.x+c.width);return c.day+Math.round((p-c.x)*(c.stop-c.day)/c.width);};
 return {start,end,cols,width:x,pos,at};
}
function gGroupRows(tasks){
 const rows=[],filtered=Object.values(gUI.filters).some(Boolean);
 for(const cat of gCategories()){
  const set=tasks.filter(t=>t.category===cat),direct=set.filter(t=>gDay(t.start)<=gUI.period.end);
  if(!direct.length&&filtered)continue;
  const expanded=gUI.open.has(cat),group={cat,expanded,set:direct};
  rows.push(group);
  if(!expanded)continue;
  const ids=new Set(direct.map(t=>t.id));
  for(const task of direct.filter(t=>!t.parent||!ids.has(t.parent)).sort((a,b)=>a.start.localeCompare(b.start)||gSort(a,b))){
   const children=direct.filter(t=>t.parent===task.id).sort(gSort);
   rows.push({task,children:children.length});
   if(!gUI.fold.has(task.id))for(const child of children)rows.push({task:child,sub:true});
  }
 }
 return rows;
}
function gChart(tasks){
 const el=$('g-chart'),left=el.scrollLeft||0,top=el.scrollTop||0,p=gUI.period=gPeriod(),rows=gGroupRows(tasks),today=gDay(gUI.day);
 const active=tasks.filter(t=>gDay(t.start)<=p.end),post=tasks.length-active.length;
 $('g-tools').innerHTML='<div><strong>'+active.length+' tarefas</strong> · '+(gUI.extended?'até 31/12/2027':'até 04/12/2027')+'</div><div><button data-g="expand">'+(gCategories().every(c=>gUI.open.has(c))?'Recolher tudo':'Expandir tudo')+'</button><button data-g="extend">'+(gUI.extended?'Até o casamento':'Ver pós-casamento'+(post?' ('+post+')':''))+'</button></div>';
 const grid=p.cols.map(c=>'<span class="g-tick" style="left:'+c.x+'px;width:'+c.width+'px">'+esc(c.label)+'</span>').join('');
 const ticks=p.cols.map(c=>'<i style="left:'+c.x+'px"></i>').join('');
 const right=(w=0)=>Math.max(0,p.width-w);
 const marker=today>=p.start&&today<=p.end?'<div class="g-now" style="left:'+p.pos(today+.5)+'px" title="Hoje · '+gShort(gUI.day)+'"></div>':'';
 const bars=new Map(),lines=[];
 const body=rows.map((row,i)=>{
  if(!row.task){
   const {cat,set,expanded}=row,key=esc(cat);
   let bar='';
   if(set.length){
    const a=p.pos(Math.min(...set.map(t=>gDay(t.start)))),b=p.pos(Math.max(...set.map(t=>gDay(t.end)))+1);
    bar='<span class="g-band" style="left:'+Math.min(a,right(7))+'px;width:'+Math.max(7,b-a)+'px"></span>';
   }
   return '<div class="g-row g-group"><div class="g-label"><button class="g-group-name" data-g="group" data-key="'+key+'" aria-expanded="'+expanded+'" title="'+key+'">'+icon('chevron')+'<span>'+key+'</span><small>'+set.length+'</small></button><button class="g-add" data-g="new" data-key="'+key+'" aria-label="Adicionar tarefa em '+key+'">'+icon('plus')+'</button></div><div class="g-lane">'+bar+'</div></div>';
  }
  const t=row.task,key=esc(t.id),status=gStatus(t,gUI.day),lo=p.pos(gDay(t.start)),hi=p.pos(gDay(t.end)+1);
  const w=t.milestone?17:Math.max(12,hi-lo),x=Math.max(0,Math.min(right(w),t.milestone?(lo+hi-w)/2:lo));
  bars.set(t.id,{x,w,y:i*64+32});
  const dep=t.deps.map(gFind).filter(Boolean),blocked=dep.filter(gPending),hint=t.title+' · '+gRange(t)+' · '+G_STATUS[status]+' · '+t.progress+'%'+(dep.length?' · Depende de: '+dep.map(o=>o.title).join(', '):'');
  const fold=row.children?'<button class="g-fold" data-g="fold" data-key="'+key+'" aria-expanded="'+!gUI.fold.has(t.id)+'" aria-label="Subtarefas de '+esc(t.title)+'">'+icon('chevron')+'</button>':'';
  return '<div class="g-row g-'+status+(row.sub?' g-sub':'')+'"><div class="g-label">'+fold+
   '<button class="g-task" data-g="edit" data-key="'+key+'" title="'+esc(hint)+'"><strong>'+(t.milestone?'◆ ':'')+esc(t.title)+'</strong><small><i></i>'+esc(t.owner||'A definir')+' · '+t.progress+'%'+(dep.length?' · '+(blocked.length?'Aguarda '+blocked.length:'Vinculada'):'')+(gTaskFiles(t.id).length?' · Anexo':'')+'</small></button>'+
   '<button class="g-datelink" data-g="dates" data-key="'+key+'" aria-label="Ajustar datas de '+esc(t.title)+'">'+gRange(t)+'</button></div>'+
   '<div class="g-lane"><button class="g-bar'+(t.milestone?' g-diamond':'')+'" data-g="dates" data-key="'+key+'" aria-label="'+esc(hint)+'" title="'+esc(hint)+'" style="left:'+x+'px;width:'+w+'px;--progress:'+t.progress+'%">'+(t.milestone?'':'<i data-grip="start"></i><i data-grip="end"></i>')+'</button></div></div>';
 }).join('');
 for(const {task:t} of rows)if(t){
  const b=bars.get(t.id);
  for(const id of t.deps){
   const a=bars.get(id);if(!a||Math.abs(a.y-b.y)>384)continue;
   const mid=Math.min(p.width-2,a.x+a.w+7),ex=Math.max(2,b.x-7),turn=a.y+(b.y>a.y?31:-31);
   lines.push('<path d="M '+(a.x+a.w)+' '+a.y+' H '+mid+' V '+turn+' H '+ex+' V '+b.y+' H '+b.x+'"/><circle cx="'+b.x+'" cy="'+b.y+'" r="2"/>');
  }
 }
 el.innerHTML=rows.length?'<div class="g-canvas" style="--timeline:'+p.width+'px"><div class="g-head"><div class="g-label">Categorias e tarefas</div><div class="g-lane">'+grid+'</div></div><div class="g-body"><div class="g-grid">'+ticks+marker+'<svg class="g-lines" aria-hidden="true" width="'+p.width+'" height="'+rows.length*64+'">'+lines.join('')+'</svg></div>'+body+'</div></div>':'<p class="g-empty">Nenhuma tarefa neste período. Ajuste os filtros ou inclua o pós-casamento.</p>';
 el.scrollLeft=left;el.scrollTop=top;
 $('g-legend').innerHTML=Object.entries(G_STATUS).map(([key,v])=>'<span class="g-'+key+'"><i></i>'+v+'</span>').join('')+'<span>◆ Marco</span><p>Toque no nome para editar ou na barra para mudar as datas. Arraste a barra ou suas pontas para reagendar.</p>';
}
function gAgenda(tasks){
 const month=gUI.tab==='agenda';
 $('g-tools').innerHTML=month?'<label for="g-month">Entregas de</label><select id="g-month">'+gMonths.map(m=>gOpt(m,gMonthName(m))).join('')+'</select>':'<div class="segmented">'+[['','Todos os prazos'],['late','Atrasadas'],['soon','Em 30 dias']].map(([v,l])=>'<button data-g="scope" data-key="'+v+'" class="'+(gUI.scope===v?'active':'')+'">'+l+'</button>').join('')+'</div>';
 if(month)$('g-month').value=gUI.month;
 const list=tasks.filter(t=>month?t.end.startsWith(gUI.month):gUI.scope==='late'?gLate(t):gUI.scope==='soon'?gUpcoming(t):gPending(t)||gUI.filters.status==='done').sort(gSort);
 $('g-agenda').innerHTML=list.length?list.map(t=>'<button class="g-delivery g-'+gStatus(t,gUI.day)+'" data-g="edit" data-key="'+esc(t.id)+'"><time>'+gShort(t.end)+'<small>'+t.end.slice(0,4)+'</small></time><span><strong>'+(t.milestone?'◆ ':'')+esc(t.title)+'</strong><small>'+esc(t.category)+' · '+esc(t.owner||'A definir')+' · '+G_PRI[t.priority]+'</small></span><span class="g-tag">'+G_STATUS[gStatus(t,gUI.day)]+' · '+t.progress+'%</span></button>').join(''):'<p class="g-empty">Nenhuma entrega neste período com os filtros atuais.</p>';
}
function gJump(date){
 gUI.tab='chart';if(date>G_DAY)gUI.extended=true;
 gRender();const el=$('g-chart'),p=gUI.period;
 const space=el.clientWidth-(el.querySelector('.g-label')?.offsetWidth||0);
 el.scrollLeft=Math.max(0,p.pos(gDay(date))-.35*space);el.scrollTop=0;
}

function gParents(parent=''){
 const current=gUI.editing,cat=$('g-category').value.trim();
 const parents=gUI.tasks.filter(t=>t.id!==current?.id&&!t.parent&&!t.milestone&&t.category===cat);
 gSet('g-parent',gOpt('','Sem tarefa principal')+parents.map(t=>gOpt(t.id,t.title)).join(''),parents.some(t=>t.id===parent)?parent:'');
 $('g-parent').disabled=gUI.tasks.some(t=>t.parent===current?.id);
}
function gDependencies(){
 const available=gUI.tasks.filter(t=>t.id!==gUI.editing?.id&&!gUI.deps.includes(t.id));
 gSet('g-dep',gOpt('','Adicionar dependência…')+available.map(t=>gOpt(t.id,t.category+' · '+t.title)).join(''),'');
 $('g-deps').innerHTML=gUI.deps.map(id=>{const t=gFind(id);return '<div class="g-file"><span>'+esc(t?.title||'Tarefa removida')+' · '+(t?gShort(t.end)+' · '+G_STATUS[gStatus(t,gUI.day)]:'')+'</span><button type="button" class="icon-btn" data-g="undep" data-key="'+esc(id)+'" aria-label="Desvincular dependência">'+icon('close')+'</button></div>';}).join('');
 gWarn();
}
function gWarn(){
 const blockers=gUI.deps.map(gFind).filter(t=>t&&gPending(t)),start=$('g-start').value;
 $('g-warning').textContent=blockers.some(t=>t.end>start)?'Há uma dependência com prazo depois do início desta tarefa. Confira as datas.':blockers.length?'Aguardando '+blockers.length+' tarefa(s) antes de iniciar.':'';
}
function gFiles(){
 $('g-saved-files').innerHTML=gTaskFiles(gUI.editing?.id).map(f=>'<div class="g-file"><a href="/api/schedule/files?id='+encodeURIComponent(f.id)+'" download>'+esc(f.name)+'</a><button type="button" data-g="unfile" data-key="'+esc(f.id)+'" class="icon-btn" aria-label="Excluir anexo '+esc(f.name)+'">'+icon('trash')+'</button></div>').join('');
 $('g-staged').innerHTML=gUI.staged.map((f,i)=>'<div class="g-file"><span>'+esc(f.name)+' · pronto para enviar</span><button type="button" class="icon-btn" data-g="unstage" data-key="'+i+'" aria-label="Retirar arquivo">'+icon('close')+'</button></div>').join('');
 $('g-files').disabled=!CLOUD_MODE||gUI.busy;
 if(!CLOUD_MODE)$('g-files-hint').textContent='Abra o site compartilhado para enviar e baixar arquivos.';
}
function gError(msg=''){$('g-form-error').hidden=!msg;$('g-form-error').textContent=msg;}
function gEdit(id='',category='',parent=''){
 if(gUI.busy||!gUI.ready)return;
 const before=id?gFind(id):null;if(id&&!before)return;
 const day=gUI.day<G_START?G_START:gUI.day>G_END?G_END:gUI.day;
 const t=before||{title:'',description:'',category:category||gUI.filters.category||G_CATS[0],owner:gUI.filters.owner==='__none'?'':gUI.filters.owner||'Casal',priority:'normal',status:'todo',progress:0,start:day,end:day,notes:'',milestone:false,parent,deps:[]};
 gUI.editing=before?structuredClone(before):null;gUI.deps=[...t.deps];gUI.staged=[];gError();
 $('g-edit-title').textContent=before?'Editar tarefa':parent?'Nova subtarefa':'Nova tarefa';
 $('g-delete').hidden=!before;$('g-files').value='';
 $('g-categories').innerHTML=gCategories().map(v=>gOpt(v,v)).join('');
 $('g-people').innerHTML=gPeople().map(v=>gOpt(v,v)).join('');
 gSet('g-status',gOptions(G_STATUS),t.status);gSet('g-priority',gOptions(G_PRI),t.priority);
 for(const [key,value] of Object.entries({name:t.title,description:t.description,category:t.category,start:t.start,end:t.end,person:t.owner,progress:t.progress,notes:t.notes}))$('g-'+key).value=value;
 $('g-milestone').checked=t.milestone;$('g-end').disabled=t.milestone;
 const children=gUI.tasks.filter(o=>o.parent===id&&id);
 $('g-milestone').disabled=!!children.length;
 $('g-children').innerHTML=before&&!t.parent&&!t.milestone?'<strong>Subtarefas · '+children.length+'</strong>'+children.map(c=>'<span>'+esc(c.title)+' · '+c.progress+'%</span>').join('')+'<button type="button" class="btn secondary" data-g="child">Salvar e adicionar subtarefa</button>':'';
 gParents(t.parent);gDependencies();gFiles();
 if(!$('g-dialog').open)modal('g-dialog');
 $('g-dialog').scrollTop=0;
}
function gReadTask(){
 const val=k=>$('g-'+k).value.trim();
 return {id:gUI.editing?.id||uid(),title:val('name'),category:val('category'),description:val('description'),start:val('start'),end:$('g-milestone').checked?val('start'):val('end'),status:val('status'),priority:val('priority'),owner:val('person'),progress:Number(val('progress')),milestone:$('g-milestone').checked,notes:val('notes'),deps:[...gUI.deps],parent:val('parent')};
}
async function gSaveTask(child=false){
 if(gUI.busy||!$('g-form').reportValidity())return;
 const t=gReadTask();gBusy(true);gError();let saved=false;
 try{
  if(child&&(t.parent||t.milestone))throw new Error('Para criar subtarefas, escolha uma tarefa principal que não seja marco.');
  await gCommit(gUI.editing,t);saved=true;gUI.editing=structuredClone(gFind(t.id));$('g-delete').hidden=false;
  while(gUI.staged.length){
   const f=gUI.staged[0];
   const data=await gRequest('/files?task='+encodeURIComponent(t.id),{method:'POST',headers:{'X-File-Name':encodeURIComponent(f.name),'X-Proposal-Size':String(f.size)},body:f});
   gUI.files.push(data.file);gUI.staged.shift();gFiles();
  }
  gUI.open.add(t.category);gUI.fold.delete(t.parent);if(t.end>G_DAY)gUI.extended=true;
  if(!gScopeTasks().some(o=>o.id===t.id))gResetFilters();
  if(gUI.tab==='agenda')gUI.month=t.end.slice(0,7);
  $('g-dialog').close();gRender();toast('Tarefa salva.');
  if(child){gBusy(false);gEdit('',t.category,t.id);}
 }catch(e){gError((saved?'Tarefa salva. Anexo pendente: ':'')+e.message);if(e.status===409)void gAfterConflict();if(saved)gRender();}
 finally{gBusy(false);}
}
async function gAfterConflict(){gBusy(false);await gLoad();gFeedback('O cronograma foi atualizado. Reabra a tarefa antes de refazer a alteração.',true);}
function gDates(t){
 if(!t||gUI.busy)return;
 gUI.quick=structuredClone(t);$('g-dates-title').textContent=t.title;$('g-date-a').value=t.start;$('g-date-b').value=t.end;
 $('g-date-b').disabled=t.milestone;$('g-date-error').textContent='';
 $('g-date-note').textContent=(t.milestone?'Marco de um dia. ':'')+(t.deps.length?'Depende de: '+t.deps.map(gFind).filter(Boolean).map(v=>v.title+' ('+gShort(v.end)+')').join(', '):'As demais tarefas mantêm suas datas.');
 modal('g-dates-dialog');
}
async function gSaveDates(old,a,b,dialog=false){
 if(gUI.busy)return;gBusy(true);
 try{
  await gCommit(old,{...old,start:a,end:old.milestone?a:b});
  if(b>G_DAY)gUI.extended=true;
  if(dialog)$('g-dates-dialog').close();
  const conflict=gUI.tasks.some(t=>t.deps.includes(old.id)&&t.start<b)||old.deps.some(id=>gFind(id)?.end>a);
  toast(conflict?'Datas salvas. Confira os prazos das tarefas vinculadas.':'Datas atualizadas.');gRender();
 }catch(e){if(dialog)$('g-date-error').textContent=e.message;else{toast(e.message,true);gRender();}if(e.status===409)void gAfterConflict();}
 finally{gBusy(false);}
}
function gRemove(id,file=false){
 if(gUI.busy||!gUI.editing)return;
 const t=gUI.editing,name=file?gUI.files.find(f=>f.id===id)?.name:t.title;
 if(!file&&(gTaskFiles(t.id).length||gUI.tasks.some(o=>o.parent===t.id||o.deps.includes(t.id)))){gError('Remova os anexos, subtarefas e vínculos que dependem desta tarefa antes de excluí-la.');return;}
 askConfirm(file?'Excluir anexo?':'Excluir tarefa?','<p>'+esc(name)+' será removido do planejamento compartilhado.</p>','Excluir',async()=>{
  if(gUI.busy)return;gBusy(true);
  try{
   if(file){await gRequest('/files?id='+encodeURIComponent(id),{method:'DELETE'});gUI.files=gUI.files.filter(f=>f.id!==id);gFiles();}
   else{await gCommit(t,null);$('g-dialog').close();}
   gRender();toast(file?'Anexo excluído.':'Tarefa excluída.');
  }catch(e){gError(e.message);if(e.status===409)void gAfterConflict();}finally{gBusy(false);}
 },true);
}
function gResetFilters(){for(const k in gUI.filters)gUI.filters[k]='';gUI.scope='';}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-g]');if(!button||gUI.busy)return;
 const {g:a,key:k}=button.dataset;
 if(a==='reload'){void gLoad();return;}
 if(!gUI.ready)return;
 switch(a){
  case 'chart':case 'agenda':case 'due':gUI.tab=a;gUI.scope='';break;
  case 'progress':gResetFilters();gUI.tab='chart';break;
  case 'upcoming':case 'overdue':gResetFilters();gUI.scope=a==='upcoming'?'soon':'late';gUI.tab='due';break;
  case 'scope':gUI.scope=k;break;
  case 'today':gJump(gToday());$('g-chart').scrollIntoView({block:'nearest'});return;
  case 'wedding':gResetFilters();gUI.open.add(G_CATS[26]);gJump(G_DAY);$('g-chart').scrollTop=$('g-chart').scrollHeight;return;
  case 'month':case 'week':{const anchor=gUI.period?.at($('g-chart').scrollLeft||0);gUI.zoom=a;gRender();if(anchor)$('g-chart').scrollLeft=gUI.period.pos(anchor);return;}
  case 'extend':gUI.extended=!gUI.extended;if(gUI.extended){gUI.open.add(G_CATS[25]);gUI.open.add(G_CATS[27]);gJump('2027-12-05');$('g-chart').scrollTop=$('g-chart').scrollHeight;return;}break;
  case 'clear':gResetFilters();$('g-chart').scrollTop=0;break;
  case 'expand':gUI.open=gCategories().every(c=>gUI.open.has(c))?new Set():new Set(gCategories());gUI.fold.clear();break;
  case 'group':gUI.open.has(k)?gUI.open.delete(k):gUI.open.add(k);break;
  case 'fold':gUI.fold.has(k)?gUI.fold.delete(k):gUI.fold.add(k);break;
  case 'new':gEdit('',k);return;
  case 'edit':gEdit(k);return;
  case 'dates':if(!gUI.suppress)gDates(gFind(k));return;
  case 'full':$('g-dates-dialog').close();gEdit(gUI.quick.id);return;
  case 'child':void gSaveTask(true);return;
  case 'delete':gRemove(gUI.editing.id);return;
  case 'cancel':$('g-dialog').close();return;
  case 'undep':gUI.deps=gUI.deps.filter(id=>id!==k);gDependencies();return;
  case 'unstage':gUI.staged.splice(Number(k),1);gFiles();return;
  case 'unfile':gRemove(k,true);return;
  default:return;
 }
 gRender();
});
for(const k in gUI.filters)$('g-filter-'+k).addEventListener('change',e=>{
 gUI.filters[k]=e.target.value;
 if(gUI.tab==='chart'){
  const matches=gScopeTasks();
  if(matches.length&&matches.every(t=>t.start>G_DAY))gUI.extended=true;
  for(const t of matches)gUI.open.add(t.category);
  $('g-chart').scrollTop=0;
 }
 gRender();
});
$('g-tools').addEventListener('change',e=>{if(e.target.id==='g-month'){gUI.month=e.target.value;gRender();}});
$('g-form').addEventListener('submit',e=>{e.preventDefault();void gSaveTask();});
$('g-dates-form').addEventListener('submit',e=>{e.preventDefault();void gSaveDates(gUI.quick,$('g-date-a').value,$('g-date-b').value,true);});
for(const id of ['g-dialog','g-dates-dialog'])$(id).addEventListener('cancel',e=>{if(gUI.busy)e.preventDefault();});
$('g-category').addEventListener('change',()=>gParents($('g-parent').value));
$('g-dep').addEventListener('change',e=>{if(e.target.value)gUI.deps.push(e.target.value);gDependencies();});
$('g-start').addEventListener('change',()=>{if($('g-milestone').checked||$('g-end').value<$('g-start').value)$('g-end').value=$('g-start').value;gWarn();});
$('g-date-a').addEventListener('change',()=>{if(gUI.quick.milestone)$('g-date-b').value=$('g-date-a').value;});
$('g-milestone').addEventListener('change',()=>{$('g-end').disabled=$('g-milestone').checked;if($('g-milestone').checked)$('g-end').value=$('g-start').value;});
$('g-status').addEventListener('change',e=>{
 const p=$('g-progress');if(e.target.value==='done')p.value=100;else if(e.target.value==='todo'||Number(p.value)===100)p.value=0;
});
$('g-progress').addEventListener('input',e=>{
 const s=$('g-status'),n=Number(e.target.value);
 if(n===100)s.value='done';else if(s.value==='done'||(s.value==='todo'&&n>0))s.value=n?'doing':'todo';
});
$('g-files').addEventListener('change',e=>{
 gError();for(const f of e.target.files){
  const issue=proposalFileProblem(f);if(issue){gError(issue);continue;}
  if(gUI.staged.length+gTaskFiles(gUI.editing?.id).length>=20){gError('Limite de 20 anexos por tarefa.');break;}
  gUI.staged.push(f);
 }
 e.target.value='';gFiles();
});
const gBoard=$('g-chart');
gBoard.addEventListener('pointerdown',e=>{
 const bar=e.target.closest('.g-bar');if(!bar||gUI.busy||e.button!==0||!e.isPrimary)return;
 const task=gFind(bar.dataset.key);if(!task)return;
 const p=gUI.period,a=gDay(task.start),b=gDay(task.end);
 const grip=task.milestone||bar.offsetWidth<28?'move':e.target.dataset.grip||'move';
 if(b>p.end)return;
 gUI.drag={bar,task,a,b,grip,p,startX:e.clientX,scroll:gBoard.scrollLeft,id:e.pointerId,x:p.pos(grip==='end'?b+1:a)};
 bar.setPointerCapture(e.pointerId);
});
gBoard.addEventListener('pointermove',e=>{
 const d=gUI.drag;if(!d||e.pointerId!==d.id)return;
 const delta=e.clientX-d.startX+gBoard.scrollLeft-d.scroll;if(!d.moved&&Math.abs(delta)<5)return;
 d.moved=true;const p=d.p,shift=p.at(d.x+delta)-p.at(d.x);
 const move=Math.max(p.start-d.a,Math.min(p.end-d.b,shift));
 d.from=d.grip==='start'?Math.min(d.b,Math.max(p.start,d.a+shift)):d.grip==='move'?d.a+move:d.a;
 d.to=d.grip==='end'?Math.max(d.a,Math.min(p.end,d.b+shift)):d.grip==='move'?d.b+move:d.b;
 const x=p.pos(d.from),end=p.pos(d.to+1),w=d.task.milestone?17:Math.max(12,end-x);
 d.bar.style.left=Math.max(0,Math.min(p.width-w,d.task.milestone?(x+end-w)/2:x))+'px';d.bar.style.width=w+'px';
 d.bar.dataset.moving=gRange({start:gIso(d.from),end:gIso(d.to)});
});
gBoard.addEventListener('pointerup',e=>{
 const d=gUI.drag;if(!d||d.id!==e.pointerId)return;gUI.drag=null;
 if(!d.moved)return;gUI.suppress=true;setTimeout(()=>{gUI.suppress=false;},350);
 if(d.from!==d.a||d.to!==d.b)void gSaveDates(d.task,gIso(d.from),gIso(d.to));else gRender();
});
gBoard.addEventListener('pointercancel',()=>{if(gUI.drag){gUI.drag=null;gRender();}});

