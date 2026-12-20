const MAX_TEXT=200000;
const xmlText=xml=>{
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror'))throw new Error('O DOCX não pôde ser lido.');
 const namespace='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 return [...doc.getElementsByTagNameNS(namespace,'p')].map(p=>[...p.getElementsByTagNameNS(namespace,'t')].map(t=>t.textContent).join('')).join('\n');
};
export async function readProposal(file,onProgress=()=>{},adapters={}){
 const extension=file.name.split('.').at(-1).toLowerCase(),warnings=[];
 if(extension==='txt')return {text:(await file.text()).slice(0,MAX_TEXT),warnings};
 if(extension==='docx'){
  onProgress('Lendo o documento...');
  const {unzipSync}=await (adapters.loadZip?adapters.loadZip():import('/vendor/fflate/fflate.mjs'));
  const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
   if(!['word/document.xml','word/_rels/document.xml.rels'].includes(entry.name))return false;
   if(entry.originalSize>2*1024*1024)throw new Error('O conteúdo do DOCX é grande demais para leitura automática.');return true;
  }});
  if(!entries['word/document.xml'])throw new Error('Esse arquivo não contém um documento DOCX válido.');
  let text=(adapters.xmlText||xmlText)(new TextDecoder().decode(entries['word/document.xml']));
  if(entries['word/_rels/document.xml.rels']){
   const doc=new DOMParser().parseFromString(new TextDecoder().decode(entries['word/_rels/document.xml.rels']),'application/xml');
   text+='\n'+[...doc.getElementsByTagName('Relationship')].map(n=>n.getAttribute('Target')).filter(u=>/^https?:\/\//i.test(u||'')).join('\n');
  }
  if(text.length>MAX_TEXT)warnings.push('A leitura foi limitada ao início do documento.');return {text:text.slice(0,MAX_TEXT),warnings};
 }
 if(extension!=='pdf')throw new Error('Fotos e documentos escaneados ficam anexados. Para preencher automaticamente, use um PDF com texto, DOCX ou TXT.');
 const pdfjs=await (adapters.loadPdf?adapters.loadPdf():import('/vendor/pdfjs/pdf.mjs'));
 if(!adapters.loadPdf)pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.mjs';
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,cMapUrl:'/vendor/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/vendor/pdfjs/standard_fonts/',wasmUrl:'/vendor/pdfjs/wasm/'});
 const timeout=setTimeout(()=>void task.destroy(),60000);
 try{
  const pdf=await task.promise,pages=[];let total=0;
  if(pdf.numPages>40)warnings.push('Foram lidas as primeiras 40 páginas da proposta.');
  for(let n=1;n<=Math.min(pdf.numPages,40)&&total<MAX_TEXT;n++){
   onProgress('Lendo página '+n+' de '+Math.min(pdf.numPages,40)+'...');
   const page=await pdf.getPage(n),content=await page.getTextContent(),rows=[];
   for(const item of content.items.filter(i=>'str' in i).sort((a,b)=>b.transform[5]-a.transform[5]||a.transform[4]-b.transform[4])){
    let row=rows.find(r=>Math.abs(r.y-item.transform[5])<3);if(!row){row={y:item.transform[5],items:[]};rows.push(row);}row.items.push(item);
   }
   const lines=rows.map(row=>{let end=0;return row.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(item=>{const gap=item.transform[4]-end;end=item.transform[4]+(item.width||0);return (gap>25?'    ':' ')+item.str;}).join('').trim();});
   let links=[];if(page.getAnnotations)try{links=(await page.getAnnotations()).map(a=>a.url).filter(u=>/^https?:\/\//i.test(u||''));}catch{}
   const text='[Página '+n+']\n'+lines.join('\n')+(links.length?'\nLinks desta página: '+[...new Set(links)].join(' | '):'');pages.push(text);total+=text.length;page.cleanup();
  }
  const text=pages.join('\n').slice(0,MAX_TEXT);
  if(text.replace(/\s/g,'').length<20)throw new Error('Este PDF parece ser uma digitalização ou foto. O arquivo ficará anexado, mas os campos precisam ser preenchidos manualmente.');
  if(total>=MAX_TEXT)warnings.push('A leitura foi limitada ao início do documento.');return {text,warnings};
 }catch(error){
  if(error.name==='PasswordException')throw new Error('O PDF está protegido por senha. Anexe uma cópia sem senha para preencher os campos.');
  if(/destroy|aborted/i.test(error.message))throw new Error('A leitura demorou demais. O arquivo pode ser anexado; preencha os campos manualmente.');
  if(['InvalidPDFException','MissingPDFException','UnknownErrorException'].includes(error.name))throw new Error('Não foi possível ler este PDF. Confira o arquivo ou preencha os campos manualmente.');
  throw error;
 }finally{clearTimeout(timeout);await task.destroy();}
}
