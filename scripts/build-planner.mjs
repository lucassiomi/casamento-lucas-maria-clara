import fs from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const inlineModule=path=>fs.readFileSync(new URL(path,root),'utf8')
 .replace(/^import .*?;\s*$/gm,'')
 .replace(/^export\s+(?=(?:const|let|function|class)\b)/gm,'')
 .replace(/^export\s*\{[^}]*\};?\s*$/gm,'');
let html=fs.readFileSync(new URL('lib/planner-template.html',root),'utf8');
for(const [slot,path] of Object.entries({GANTT_STYLES:'lib/schedule.css',GANTT_PAGE:'lib/schedule-page.html',GANTT_DIALOGS:'lib/schedule-dialogs.html',PROVIDER_OPTIONS_STYLES:'lib/provider-options.css',PROVIDER_OPTIONS_DIALOGS:'lib/provider-options.html',CHAT_STYLES:'lib/planner-chat.css',CHAT_PAGE:'lib/planner-chat.html',MOBILE_STYLES:'lib/planner-mobile.css',PLANNING_STYLES:'lib/planner-planning.css',PROPOSAL_STYLES:'lib/planner-proposals.css',PROPOSAL_UPLOAD:'lib/planner-proposals.html',PLANNING_PAGES:'lib/planner-planning-pages.html',PLANNING_DIALOGS:'lib/planner-planning-dialogs.html'})){
 const marker=slot.endsWith('_STYLES')?`/* {{${slot}}} */`:`<!-- {{${slot}}} -->`;
 if(html.split(marker).length!==2)throw new Error(`Missing or duplicate template slot: ${slot}`);
 html=html.replace(marker,()=>fs.readFileSync(new URL(path,root),'utf8'));
}
for(const [slot,path] of Object.entries({GANTT_MODEL:'lib/schedule-model.mjs',GANTT_CLIENT:'lib/client-schedule.js',SUPPLIER_OPTIONS:'lib/supplier-options.mjs',PROVIDER_OPTIONS_CLIENT:'lib/client-provider-options.js',CHAT_CLIENT:'lib/client-chat.js',REVIEW_MODEL:'lib/review-model.mjs',PROPOSAL_FILES:'lib/proposal-files.mjs',PROPOSAL_MODEL:'lib/proposal-model.mjs',PLANNING_MODEL:'lib/planning-model.mjs',GUEST_RELATIONSHIPS:'lib/guest-relationships.mjs',STATE_MODEL:'lib/state-model.mjs',SYNC_MODEL:'lib/sync-model.mjs',PLANNING_CLIENT:'lib/client-planning.js',RELATIONSHIP_CLIENT:'lib/client-relationships.js',GUEST_SELECTION_CLIENT:'lib/client-guest-selection.js',REVIEW_CLIENT:'lib/client-reviews.js',PROPOSAL_CLIENT:'lib/client-proposals.js',CLOUD_CLIENT:'lib/client-cloud.js'})){
 const marker=`/* {{${slot}}} */`;
 if(html.split(marker).length!==2)throw new Error(`Missing or duplicate template slot: ${slot}`);
 html=html.replace(marker,()=>inlineModule(path));
}
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if(scripts.length!==1)throw new Error('Expected one application script.');
new vm.Script(scripts[0][1],{filename:'planner-client.js'});
fs.writeFileSync(new URL('lib/planner-html.ts',root),`export const plannerHtml = ${JSON.stringify(html)};\n`);
console.log('Planner HTML generated; application script syntax passed.');
