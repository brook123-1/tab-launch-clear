/* Minimal DOM harness: checks script integration and rendered strings, not layout. */
const {test}=require('node:test'); const assert=require('node:assert/strict');
const vm=require('node:vm'); const fs=require('node:fs'); const path=require('node:path');
const {webcrypto}=require('node:crypto');
const ext=path.join(__dirname,'../extension');
class Element {
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.style={};this.hidden=false;this.value='';this.attributes={};this.textContent='';this.innerHTML='';this.listeners={};this.className='';this.open=false;this.checked=false;this.classList={add(){},remove(){},contains(){return false},toggle(){return false}};}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;this.innerHTML='';}
 setAttribute(k,v){this.attributes[k]=String(v)}
 getAttribute(k){return this.attributes[k]||null}
 addEventListener(k,fn){(this.listeners[k]||=[]).push(fn)}
 remove(){} focus(){} blur(){} reset(){} click(){} scrollIntoView(){}
 querySelector(){return new Element()}
 querySelectorAll(){return []}
 closest(){return null}
 showModal(){this.open=true}close(){this.open=false}
}
async function harness({local={},tabs=[],history=[]}={}) {
 const elements={};const html=fs.readFileSync(path.join(ext,'index.html'),'utf8');
 for(const match of html.matchAll(/\bid="([^"]+)"/g)) elements[match[1]]=new Element();
 const document={hidden:false,documentElement:new Element(),body:new Element(),getElementById:id=>elements[id]||null,createElement:tag=>new Element(tag),querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};
 const listeners=()=>({addListener(){}});const errors=[];
 const data=structuredClone(local), session={};let next=100;const live=tabs.map((t,i)=>({id:i+1,title:`Page ${i}`,url:`https://e.org/${i}`,windowId:1,index:i,pinned:false,...t}));
 const area=obj=>({get:async key=>structuredClone(key===null?obj:Object.fromEntries((Array.isArray(key)?key:[key]).filter(k=>k in obj).map(k=>[k,obj[k]]))),set:async values=>Object.assign(obj,structuredClone(values))});
 const api={runtime:{id:'test',getURL:p=>'chrome-extension://test/'+p.replace(/^\//,''),sendMessage:async message=>message.type==='tab-launch:get-open-tabs'?{tabs:structuredClone(live)}:{ok:true,data:await service.dispatch(message)}},
 storage:{local:area(data),session:area(session),onChanged:listeners()},tabs:{query:async()=>structuredClone(live),get:async id=>structuredClone(live.find(t=>t.id===id)),create:async opts=>{const t={id:next++,windowId:1,index:live.length,title:'Restored',...opts};live.push(t);return t},remove:async ids=>{for(const id of Array.isArray(ids)?ids:[ids]){const at=live.findIndex(t=>t.id===id);if(at>=0)live.splice(at,1)}},update:async()=>{},onCreated:listeners(),onRemoved:listeners(),onUpdated:listeners()},
 windows:{getCurrent:async()=>({id:1}),update:async()=>{}},history:{search:(query,callback)=>{const found=history.filter(h=>(h.title+' '+h.url).toLowerCase().includes(query.text.toLowerCase()));callback(found)}}};
 const core=require('../extension/modules/context-core.js');const service=core.createService(api);
 const context=vm.createContext({chrome:api,document,navigator:{language:'en-US'},window:{location:{assign(){}},innerWidth:1400,innerHeight:900},console:{log(){},warn(){},error(...args){errors.push(args)}},URL,Blob,Map,Set,Date,Math,Intl,crypto:webcrypto,structuredClone,setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},requestAnimationFrame:()=>0,performance});
 for(const match of html.matchAll(/<script src="([^"]+)"/g)) vm.runInContext(fs.readFileSync(path.join(ext,match[1]),'utf8'),context,{filename:match[1]});
 // Await explicitly so all initialisation microtasks have finished.
 await vm.runInContext('initialiseApp()',context);
 return {context,errors,data,live,elements,run:code=>vm.runInContext(code,context)};
}
test('all scripts initialise migrated dashboard without runtime errors',async()=>{
 const h=await harness({local:{quickAccess:[{id:'q',name:'Website',url:'https://e.org'}]},tabs:[{}]});
 assert.deepEqual(h.errors,[]);assert.match(h.elements.contextStatus.textContent,/1 unassigned/);assert.equal(h.data.schemaVersion,3);
});
test('workspace view isolates tabs; All and Inbox are available; Park/Resume UI calls work',async()=>{
 const h=await harness({tabs:[{},{}]});await h.run("contextRequest('assign',{workspaceId:'personal',tabIds:[1]})");await h.run('renderDashboard()');
 assert.equal(h.run('getRealTabs().length'),1);assert.equal(h.run("contextScope='all'; getRealTabs().length"),2);assert.equal(h.run("contextScope='unassigned'; getRealTabs().length"),1);
 await h.run("showContextDialog('park')");assert.equal(h.elements.contextDialog.open,true);assert.match(h.elements.contextDialogDescription.textContent,/1 tabs/);
 await h.run('commitContextDialog()');assert.equal(h.live.length,1);assert.equal(h.data.workspaceSnapshots.length,1);
 await h.run("showContextDialog('resume')");await h.run('commitContextDialog()');assert.equal(h.live.length,2);assert.deepEqual(h.errors,[]);
});
test('recall reaches tabs, shortcuts, archived links, sessions, parked snapshots and queried local history',async()=>{
 const h=await harness({tabs:[{title:'Needle tab'}],history:[{title:'Needle old article',url:'https://old.org',lastVisitTime:Date.now()}],local:{
  workspaces:[{id:'personal',name:'Personal'}],quickAccess:[{id:'q',name:'Needle shortcut',url:'https://q.org'}],deferred:[{id:'d',title:'Needle archived',url:'https://d.org',completed:true}],
  workspaceSessions:[{id:'s',title:'Research',workspaceId:'personal',createdAt:new Date().toISOString(),tabs:[{title:'Needle session page',url:'https://s.org'}]}],
 }});
 await h.run("contextRequest('assign',{workspaceId:'personal',tabIds:[1]})");await h.run("showContextDialog('park')");await h.run('commitContextDialog()');
 const results=await h.run("collectGlobalSearchResults('Needle')");
 for(const source of ['Quick access','Saved for later','Sessions','Workspace history','Recently opened']) assert.ok(results.some(r=>r.category===source),source);
 assert.deepEqual(h.errors,[]);
});
test('untrusted titles, IDs, notes and URLs cannot inject markup into templates',async()=>{
 const h=await harness();const attack='<img src=x onerror=alert(1)>"';h.context.attack=attack;
 const saved=h.run("renderDeferredItem({id:attack,title:attack,note:attack,url:'javascript:alert(1)',tags:[attack]})");
 const tab=h.run("renderDomainCard({domain:'example.org',tabs:[{id:1,url:'https://example.org',title:attack}]})");
 const archive=h.run("renderArchiveItem({title:attack,url:'javascript:alert(1)'})");
 for(const output of [saved,tab,archive]) {assert.ok(!output.includes('<img src=x'));assert.ok(!output.includes('href="javascript:'));assert.ok(output.includes('&lt;img'));}
 assert.deepEqual(h.errors,[]);
});
test('cleanup functions cannot close another workspace at the same hostname',async()=>{
 const h=await harness({tabs:[{url:'https://same.org/a'},{url:'https://same.org/b'}],local:{workspaces:[{id:'personal',name:'Personal'},{id:'other',name:'Other'}]}});
 await h.run("contextRequest('assign',{workspaceId:'personal',tabIds:[1]})");await h.run("contextRequest('assign',{workspaceId:'other',tabIds:[2]})");await h.run('fetchOpenTabs()');
 await h.run("closeTabsByUrls(['https://same.org/a'])");assert.deepEqual(h.live.map(t=>t.id),[2]);
});
test('Chinese and Japanese context dialogs use translated labels',async()=>{
 const h=await harness();for(const language of ['zh','ja']){await h.run(`setDashboardLanguage('${language}')`);await h.run("showContextDialog('resume')");assert.equal(h.elements.contextDialogDescription.textContent,language==='zh'?'尚无已暂存快照。':'休止したスナップショットはありません。');}
 assert.deepEqual(h.errors,[]);
});
test('named session UI restores without duplicating an unassigned page',async()=>{
 const h=await harness({tabs:[{url:'https://session.org'}],local:{workspaceSessions:[{id:'named',workspaceId:'personal',tabs:[{url:'https://session.org',title:'Existing'}]}]}});
 await h.run("openSessionMissing('named')");assert.equal(h.live.length,1);assert.equal(h.run('contextOwners[1]'),'personal');assert.deepEqual(h.errors,[]);
});
