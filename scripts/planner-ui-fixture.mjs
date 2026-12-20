import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {seedState} from '../lib/seed-data.ts';
export function createPlannerFixture({online=false,fetch=async()=>{throw new Error('Unexpected network request');}}={}){
const source=fs.readFileSync(new URL('../lib/planner-html.ts',import.meta.url),'utf8');
const html=JSON.parse(source.slice('export const plannerHtml = '.length).trim().slice(0,-1));
const markup=html.split('<script>')[0],script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const nodes=new Map(),events=[],attributes=text=>Object.fromEntries([...text.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
class Element{
 constructor(id='',tag='div'){this.id=id;this.tag=tag;this._value='';this._html='';this.textContent='';this.dataset={};this.style={};this.hidden=false;this.open=false;this.checked=false;this.disabled=false;this.children=[];this.listeners={};this.scrollLeft=0;this.options=[];this.classList={toggle(){},add(){},remove(){}};}
 get value(){return this._value;}
 set value(value){value=String(value??'');this._value=this.tag==='select'&&!this.options.includes(value)?'':value;}
 get innerHTML(){return this._html;}
 set innerHTML(value){
  this._html=value;
  for(const match of value.matchAll(/<([\w-]+)\b([^>]*\bid="[^"]+"[^>]*)>/g)){const a=attributes(match[2]);if(!nodes.has(a.id))nodes.set(a.id,new Element(a.id,match[1]));if(match[1]==='select')nodes.get(a.id).innerHTML=value.slice(match.index+match[0].length).split('</select>')[0];}
  if(this.id==='provider-specific-fields'){
   const form=nodes.get('provider-form');for(const key of Object.keys(form.elements))if(key.startsWith('detail_'))delete form.elements[key];
   for(const match of value.matchAll(/<(input|textarea)\b([^>]*)>/g)){const a=attributes(match[2]),el=nodes.get(a.id);if(!a.name||!el)continue;el.value=a.value??(match[1]==='textarea'?value.slice(match.index+match[0].length).split('</textarea>')[0]:'');el.defaultValue=el.value;form.elements[a.name]=el;}
  }
  if(this.tag==='select'){this.options=[...value.matchAll(/<option\b([^>]*)>/g)].map(m=>attributes(m[1]).value??'');if(!this.options.includes(this._value))this._value=this.options[0]||'';}
 }
 addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
 emit(name,event={}){for(const fn of this.listeners[name]||[])fn(event);}
 setAttribute(){}removeAttribute(){}focus(){}scrollIntoView(){}setCustomValidity(){}reportValidity(){return true;}
 showModal(){this.open=true;}close(){this.open=false;events.push(()=>this.emit('close'));}
 append(...items){this.children.push(...items);}remove(){}click(){}contains(){return false;}
 querySelectorAll(selector){if(selector==='[data-proposal-field]')return [...this._html.matchAll(/<input\b([^>]*data-proposal-field="[^"]+"[^>]*)>/g)].map(m=>{const a=attributes(m[1]),el=new Element();el.dataset.proposalField=a['data-proposal-field'];el.checked=/\schecked(?:\s|$)/.test(m[1]);return el;});return [];}querySelector(){return null;}
}
for(const match of markup.matchAll(/<([\w-]+)\b([^>]*\bid="[^"]+"[^>]*)>/g)){
 const a=attributes(match[2]);assert(!nodes.has(a.id),`Duplicate static ID ${a.id}`);nodes.set(a.id,new Element(a.id,match[1]));
}
for(const match of markup.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)){
 const form=nodes.get(attributes(match[1]).id);form.elements={};
 for(const field of match[2].matchAll(/<(input|select|textarea)\b([^>]*)>/g)){
  const a=attributes(field[2]);if(!a.name)continue;
  const el=nodes.get(a.id)||new Element(a.id||`${form.id}-${a.name}`,field[1]);el.name=a.name;form.elements[a.name]=el;
  if(field[1]==='select')el.innerHTML=match[2].slice(field.index+field[0].length).split('</select>')[0];
  el.defaultValue=a.value??el.value;
 }
 form.reset=()=>{for(const el of Object.values(form.elements)){el.value=el.defaultValue;el.checked=false;}};
}
for(const id of ['filter-category','filter-group','filter-priority','filter-status','filter-role','filter-hotel','checklist-filter','godparents-status']){const el=nodes.get(id);const start=markup.indexOf('id="'+id+'"');el.innerHTML=markup.slice(markup.indexOf('>',start)+1).split('</select>')[0];el.value='all';}
nodes.get('initial-data').textContent='null';
for(const match of markup.matchAll(/<label\b[^>]*for="([^"]+)"/g))assert(nodes.has(match[1]),`Missing label target ${match[1]}`);
const docEvents={},document={getElementById:id=>nodes.get(id)||null,querySelectorAll:selector=>selector==='.page'?[...nodes.values()].filter(el=>el.id.startsWith('page-')):[],querySelector:selector=>selector==='dialog[open]'?[...nodes.values()].find(el=>el.tag==='dialog'&&el.open)||null:new Element(),createElement:()=>new Element(),body:new Element(),visibilityState:'visible',activeElement:null,addEventListener:(name,fn)=>(docEvents[name]??=[]).push(fn)};
const storage=new Map(),sandbox={markup,TextEncoder,TextDecoder,File,fetch,clearTimeout(){},document,window:{scrollTo(){},addEventListener(){},print(){}},location:online?{protocol:'https:',hostname:'casamento-lucas-maria-clara.enter-6138.chatgpt.site',host:'casamento-lucas-maria-clara.enter-6138.chatgpt.site'}:{protocol:'file:',hostname:'',host:''},localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},sessionStorage:{getItem:()=>null,setItem(){}},crypto,structuredClone,Intl,URL,Blob,Date,Math,JSON,Set,console,assert,seedJson:JSON.stringify(seedState),setTimeout:()=>0,setInterval:()=>0,requestAnimationFrame:fn=>events.push(fn),AbortController,dispatchDocument:(name,event)=>{for(const fn of docEvents[name]||[])fn(event);},flushEvents:()=>{while(events.length)events.shift()();}};
return {script,markup,sandbox,nodes,events,storage};
}
