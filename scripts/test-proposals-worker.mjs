import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {PROPOSAL_MAX_BYTES} from '../lib/proposal-files.mjs';

// Exercise the native FixedLengthStream, D1 and R2 implementations in workerd.
const require=createRequire(import.meta.url),wranglerRequire=createRequire(require.resolve('wrangler'));
const {Miniflare}=wranglerRequire('miniflare');
const root=path.resolve(import.meta.dirname,'..');
const runtime=new Miniflare({
 compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
 d1Databases:['DB'],r2Buckets:['BUCKET'],
 modules:[
  {type:'ESModule',path:path.join(root,'scripts/proposal-test-worker.mjs'),contents:`
   import {handleProposalRequest} from '../lib/proposal-storage.mjs';
   export default {fetch(request,env){return handleProposalRequest(request,{db:env.DB,bucket:env.BUCKET,userId:'test-collaborator',appOrigin:'https://wedding.example'});}};
  `},
  ...['proposal-storage.mjs','proposal-files.mjs'].map(name=>({type:'ESModule',path:path.join(root,'lib',name),contents:fs.readFileSync(path.join(root,'lib',name),'utf8')})),
 ],
});
try{
 const db=await runtime.getD1Database('DB');
 for(const name of ['0000_goofy_redwing.sql','0001_spicy_barracuda.sql'])for(const sql of fs.readFileSync(path.join(root,'drizzle',name),'utf8').split('--> statement-breakpoint'))await db.prepare(sql.trim()).run();
 await db.prepare('INSERT INTO wedding_plans (id,state_json,revision,updated_at) VALUES (?,?,?,?)').bind('main',JSON.stringify({suppliers:[{id:'test-supplier'}]}),1,'2026-10-12').run();
 const expected=createHash('sha256');let sent=0;
 const body=new ReadableStream({pull(controller){
  if(sent===PROPOSAL_MAX_BYTES){controller.close();return;}
  const chunk=new Uint8Array(Math.min(65536,PROPOSAL_MAX_BYTES-sent));
  if(!sent)chunk.set(new TextEncoder().encode('%PDF-1.4\nLarge upload test\n'));
  expected.update(chunk);sent+=chunk.length;controller.enqueue(chunk);
 }});
 const url='https://wedding.example/api/proposals?id=test-proposal-large&supplierId=test-supplier';
 const upload=await runtime.dispatchFetch(url,{method:'POST',headers:{Origin:'https://wedding.example','X-Proposal-Name':'proposta.pdf','X-Proposal-Size':String(PROPOSAL_MAX_BYTES)},body,duplex:'half'});
 const data=await upload.json();assert.equal(upload.status,201,JSON.stringify(data));assert.equal(data.proposal.size,PROPOSAL_MAX_BYTES);
 const download=await runtime.dispatchFetch('https://wedding.example/api/proposals?id=test-proposal-large');
 assert.equal(download.status,200);const actual=createHash('sha256');let received=0;
 for await(const chunk of download.body){received+=chunk.byteLength;actual.update(chunk);}
 assert.equal(received,PROPOSAL_MAX_BYTES);assert.equal(actual.digest('hex'),expected.digest('hex'));
 console.log('PASS workerd streams a 50 MB proposal into R2 and returns the exact bytes');
 const partial=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('%PDF-1.4\nIncomplete'));controller.close();}});
 const failed=await runtime.dispatchFetch(url.replace('test-proposal-large','test-proposal-partial'),{method:'POST',headers:{Origin:'https://wedding.example','X-Proposal-Name':'partial.pdf','X-Proposal-Size':'8192'},body:partial,duplex:'half'});
 assert.equal(failed.status,400);const bucket=await runtime.getR2Bucket('BUCKET');assert.equal((await bucket.list()).objects.length,1);
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM supplier_proposals').first()).n,1);
 console.log('PASS incomplete uploads abort the native stream without orphaned files or rows');
 console.log(JSON.stringify({workerTests:2,status:'passed'}));
}finally{await runtime.dispose();}
