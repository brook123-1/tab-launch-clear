const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createService, safeUrl, normaliseData } = require('../extension/modules/context-core.js');
function setup({ local = {}, tabs = [] } = {}) {
  const data = structuredClone(local), memory = {}; const calls = []; let next = 100;
  const live = tabs.map((t,i) => ({ id:i+1, url:`https://example.org/${i}`, title:`Page ${i}`, windowId:1, index:i, pinned:false, ...t }));
  const controls = { failSave:false, failRemove:null, failCreate:null };
  const area = obj => ({ get:async key => structuredClone(key === null ? obj : Object.fromEntries((Array.isArray(key) ? key : [key]).filter(k => k in obj).map(k => [k,obj[k]]))), set:async values => {
    if (obj === data && controls.failSave && values.workspaceSnapshots) throw new Error('QUOTA');
    calls.push({ type:'save', values:structuredClone(values) }); Object.assign(obj,structuredClone(values));
  }});
  const api = { storage:{ local:area(data), session:area(memory) }, tabs:{
    query:async () => structuredClone(live), get:async id => { const t = live.find(t => t.id===id); if (!t) throw Error('Missing'); return structuredClone(t); },
    remove:async id => { if (controls.failRemove===id) throw Error('Blocked'); calls.push({type:'remove',id}); live.splice(live.findIndex(t => t.id===id),1); },
    create:async opts => { if(controls.failCreate===opts.url) throw Error('Blocked'); const t={id:next++,windowId:1,index:live.length,title:'Restored',...opts}; calls.push({type:'create',opts}); live.push(t); return structuredClone(t); },
  }};
  const service = createService(api); const send = (action,values={}) => service.dispatch({ action, ...values });
  return { data,memory,live,calls,controls,service,send,api };
}
const base = () => ({ schemaVersion:3, workspaces:[{id:'personal',name:'Personal'},{id:'work',name:'Work'}], workspaceSnapshots:[],workspaceStates:{} });
test('2.1 migration retains source evidence, rejects unsafe links and preserves workspace metadata',async () => {
 const f=setup({local:{quickAccess:[{url:'https://a.org',name:'A'}],deferred:[{id:'b',url:'javascript:alert(1)'},{id:'c',url:'https://b.org',tags:['x'],note:'note'}],custom:'keep'}});
 await f.send('state'); assert.equal(f.data.schemaVersion,3); assert.equal(f.data.migrationBaselineV2.custom,'keep'); assert.equal(f.data.custom,'keep');
 assert.equal(f.data.quickAccess[0].workspaceId,'personal'); assert.equal(f.data.deferred.length,1);
 const baseline=structuredClone(f.data.migrationBaselineV2); await f.send('state'); assert.deepEqual(f.data.migrationBaselineV2,baseline);
});
test('future schemas are rejected without writes',async()=>{const f=setup({local:{schemaVersion:99}});await assert.rejects(f.send('state'),/NEWER_SCHEMA/);assert.equal(f.calls.length,0)});
test('assign by physical ID and inherit opener, replace and remove membership',async()=>{
 const f=setup({local:base(),tabs:[{},{id:2,openerTabId:1}, {id:3,url:'chrome://settings'}, {id:4,incognito:true}]});
 const r=await f.send('assign',{workspaceId:'work',tabIds:[1,3,4]}); assert.equal(r.assigned,1);
 await f.service.inherit(f.live[1]); assert.equal(f.memory.tabWorkspaceOwners[2],'work');
 f.live[1].id=9; await f.service.replaceOwner(9,2); assert.equal(f.memory.tabWorkspaceOwners[9],'work'); assert.equal(f.memory.tabWorkspaceOwners[2],undefined);
 await f.service.removeOwner(9); assert.equal(f.memory.tabWorkspaceOwners[9],undefined);
});
test('Park saves BEFORE remove, protects pinned tabs and other workspace even with identical URL',async()=>{
 const f=setup({local:base(),tabs:[{url:'https://same.org'},{url:'https://same.org'},{pinned:true},{url:'chrome://newtab/'}]});
 await f.send('assign',{workspaceId:'work',tabIds:[1,3]}); await f.send('assign',{workspaceId:'personal',tabIds:[2]});
 const p=await f.send('preview',{workspaceId:'work'}); assert.equal(p.tabs.length,1); assert.equal(p.pinned,1);
 const r=await f.send('park',{workspaceId:'work',signature:p.signature});assert.equal(r.closed,1);assert.deepEqual(f.live.map(t=>t.id),[2,3,4]);
 const save=f.calls.findIndex(c=>c.values?.workspaceSnapshots?.length);const close=f.calls.findIndex(c=>c.type==='remove');assert.ok(save<close);
 assert.equal(f.data.workspaceStates.work.status,'parked');
});
test('failed snapshot write closes nothing',async()=>{
 const f=setup({local:base(),tabs:[{}]});await f.send('assign',{workspaceId:'work',tabIds:[1]});const p=await f.send('preview',{workspaceId:'work'});f.controls.failSave=true;
 await assert.rejects(f.send('park',{workspaceId:'work',signature:p.signature}),/QUOTA/);assert.equal(f.live.length,1);assert.ok(!f.calls.some(c=>c.type==='remove'));
});
test('preview changes abort before snapshot or close',async()=>{
 const f=setup({local:base(),tabs:[{}]});await f.send('assign',{workspaceId:'work',tabIds:[1]});const p=await f.send('preview',{workspaceId:'work'});f.live[0].url='https://changed.org';
 await assert.rejects(f.send('park',{workspaceId:'work',signature:p.signature}),/TABS_CHANGED/);assert.equal(f.data.workspaceSnapshots.length,0);
});
test('partial close retains full snapshot and exposes retry information',async()=>{
 const f=setup({local:base(),tabs:[{},{}]});await f.send('assign',{workspaceId:'work',tabIds:[1,2]});f.controls.failRemove=2;const p=await f.send('preview',{workspaceId:'work'});
 const r=await f.send('park',{workspaceId:'work',signature:p.signature});assert.equal(r.failed,1);assert.equal(f.data.workspaceSnapshots[0].tabs.length,2);assert.equal(f.data.workspaceStates.work.status,'partial');
});
test('Resume reuses eligible unassigned tabs, never steals other workspace, is idempotent',async()=>{
 const b=base();b.workspaceSnapshots=[{id:'snapshot',workspaceId:'work',tabs:[{url:'https://same.org',pinned:true},{url:'https://free.org'},{url:'https://same.org'}]}];
 const f=setup({local:b,tabs:[{url:'https://same.org'},{url:'https://free.org'}]});await f.send('assign',{workspaceId:'personal',tabIds:[1]});
 const r=await f.send('resume',{workspaceId:'work',windowId:1});assert.equal(r.opened,1);assert.equal(r.reused,1);assert.equal(f.memory.tabWorkspaceOwners[1],'personal');
 assert.equal(f.live.at(-1).pinned,true);const again=await f.send('resume',{workspaceId:'work'});assert.equal(again.opened,0);assert.equal(again.reused,2);
});
test('failed restore can be retried without reopening successes',async()=>{
 const b=base();b.workspaceSnapshots=[{id:'s',workspaceId:'work',tabs:[{url:'https://a.org'},{url:'https://b.org'}]}];const f=setup({local:b});f.controls.failCreate='https://b.org';
 const r=await f.send('resume',{workspaceId:'work'});assert.equal(r.failed,1);f.controls.failCreate=null;
 const again=await f.send('resume',{workspaceId:'work'});assert.equal(again.opened,1);assert.equal(f.live.length,2);
});
test('concurrent pages assign without lost membership',async()=>{
 const f=setup({local:base(),tabs:[{},{}]});await Promise.all([f.send('assign',{workspaceId:'work',tabIds:[1]}),f.send('assign',{workspaceId:'personal',tabIds:[2]})]);
 assert.equal(f.memory.tabWorkspaceOwners[1],'work');assert.equal(f.memory.tabWorkspaceOwners[2],'personal');
});
test('backups v2/v3 merge valid data with current records winning, never imports live IDs',async()=>{
 const b=base();b.quickAccess=[{id:'a',url:'https://a.org',name:'Current',workspaceId:'work'}];const f=setup({local:b});
 await f.send('merge-backup',{payload:{format:'tab-launch-clear-workspace-backup',version:3,data:{quickAccess:[{id:'a',url:'https://a.org',name:'Old',workspaceId:'work'},{url:'data:text/html,hi'}],snapshots:[{id:'s',workspaceId:'work',tabs:[{url:'https://b.org'}]}],tabWorkspaceOwners:{1:'work'}}}});
 assert.equal(f.data.quickAccess.length,1);assert.equal(f.data.quickAccess[0].name,'Current');assert.equal(f.data.workspaceSnapshots.length,1);assert.equal(f.data.tabWorkspaceOwners,undefined);
 await f.send('merge-backup',{payload:{format:'tab-launch-clear-workspace-backup',version:2,data:{deferred:[{id:'b',url:'https://b.org'}]}}});assert.equal(f.data.deferred.length,1);
});
test('500+ tabs refuse Park without silently truncating the snapshot',async()=>{
 const f=setup({local:base(),tabs:Array.from({length:501},()=>({}))});await f.send('assign',{workspaceId:'work',tabIds:f.live.map(t=>t.id)});const p=await f.send('preview',{workspaceId:'work'});
 await assert.rejects(f.send('park',{workspaceId:'work',signature:p.signature}),/TOO_MANY_TABS/);assert.equal(f.live.length,501);
});
test('invalid workspace and unsafe protocols cannot create browser contexts',async()=>{
 const f=setup({local:base()});await assert.rejects(f.send('assign',{workspaceId:'missing',tabIds:[1]}),/UNKNOWN_WORKSPACE/);
 for(const url of ['javascript:alert(1)','data:text/html,x','chrome://settings','about:blank']) assert.equal(safeUrl(url),false);
 assert.equal(normaliseData({quickAccess:[{url:'https://ok.org',name:123}]}).quickAccess[0].name,'123');
});

test('restart recovers unique URL ownership and leaves ambiguous URLs unassigned',async()=>{
 const b=base();b.workspaceOpenPages=[{workspaceId:'work',url:'https://unique.org'},{workspaceId:'work',url:'https://shared.org'},{workspaceId:'personal',url:'https://shared.org'}];
 const f=setup({local:b,tabs:[{url:'https://unique.org'},{url:'https://shared.org'}]});
 const s=await f.send('state');assert.equal(s.owners[1],'work');assert.equal(s.owners[2],undefined);
 await f.send('assign',{workspaceId:'work',tabIds:[1]});f.live[0].url='https://navigated.org';await f.service.refreshOwnership();
 assert.equal(f.data.workspaceOpenPages[0].url,'https://navigated.org');
});
test('ownership survives worker suspension and an extension reload through URL hints',async()=>{
 const f=setup({local:base(),tabs:[{}]});await f.send('assign',{workspaceId:'work',tabIds:[1]});
 const restarted=createService(f.api);assert.equal((await restarted.dispatch({action:'state'})).owners[1],'work');
 for (const key of Object.keys(f.memory)) delete f.memory[key];f.live[0].id=77;
 assert.equal((await restarted.dispatch({action:'state'})).owners[77],'work');
});
test('named session restore shares reuse and workspace isolation rules with Resume',async()=>{
 const b=base();b.workspaceSessions=[{id:'named',workspaceId:'work',tabs:[{url:'https://same.org'},{url:'https://free.org'}]}];
 const f=setup({local:b,tabs:[{url:'https://same.org'},{url:'https://free.org'}]});await f.send('assign',{workspaceId:'personal',tabIds:[1]});
 const r=await f.send('open-session',{workspaceId:'work',sessionId:'named'});assert.equal(r.opened,1);assert.equal(r.reused,1);assert.equal(f.data.workspaceStates.work.latestSnapshotId,null);
});
test('park including pinned tabs preserves pin information for restore',async()=>{
 const f=setup({local:base(),tabs:[{pinned:true}]});await f.send('assign',{workspaceId:'work',tabIds:[1]});const p=await f.send('preview',{workspaceId:'work',includePinned:true});
 await f.send('park',{workspaceId:'work',includePinned:true,signature:p.signature});assert.equal(f.data.workspaceSnapshots[0].tabs[0].pinned,true);
 await f.send('resume',{workspaceId:'work'});assert.equal(f.live[0].pinned,true);
});

test('a navigation pending during Park preview is detected before closing',async()=>{
 const f=setup({local:base(),tabs:[{}]});await f.send('assign',{workspaceId:'work',tabIds:[1]});const p=await f.send('preview',{workspaceId:'work'});
 f.live[0].pendingUrl='https://new-navigation.org';await assert.rejects(f.send('park',{workspaceId:'work',signature:p.signature}),/TABS_CHANGED/);
 assert.equal(f.live.length,1);assert.equal(f.data.workspaceSnapshots.length,0);
});
