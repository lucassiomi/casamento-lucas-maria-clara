import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),root=new URL('../',import.meta.url);
const target=new URL('public/vendor/',root);fs.mkdirSync(target,{recursive:true});
for(const packageName of ['pdfjs-dist','fflate']){
 const packagePath=require.resolve(packageName+'/package.json'),source=path.dirname(packagePath),folder=new URL(packageName==='pdfjs-dist'?'pdfjs/':'fflate/',target);fs.mkdirSync(folder,{recursive:true});
 if(packageName==='pdfjs-dist'){
  for(const file of ['pdf.mjs','pdf.worker.mjs'])fs.copyFileSync(path.join(source,'legacy/build',file),new URL(file,folder));
  for(const dir of ['cmaps','standard_fonts','wasm'])fs.cpSync(path.join(source,dir),new URL(dir,folder),{recursive:true});
  fs.copyFileSync(path.join(source,'LICENSE'),new URL('LICENSE',folder));
 }else{
  fs.copyFileSync(path.join(source,'esm/browser.js'),new URL('fflate.mjs',folder));
  fs.copyFileSync(path.join(source,'LICENSE'),new URL('LICENSE',folder));
 }
}
console.log('Proposal readers prepared as same-origin assets.');
