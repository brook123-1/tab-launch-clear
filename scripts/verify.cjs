const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
for(const folder of ['extension','edge/extension']){
 const dir=path.join(root,folder), files=walk(dir);
 for(const file of files.filter(f=>f.endsWith('.js'))){const checked=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});if(checked.status!==0)throw Error(checked.stderr);}
 const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));assert.equal(manifest.manifest_version,3);assert.equal(manifest.version,'3.1.0');
 assert.deepEqual(manifest.permissions,['tabs','activeTab','storage','history','favicon','alarms']);
 assert.deepEqual(manifest.optional_host_permissions,['https://*/*','http://localhost/*','http://127.0.0.1/*']);
 const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
 for(const m of html.matchAll(/(?:src|href)="([^"#]+\.(?:js|css))"/g))assert.ok(fs.existsSync(path.join(dir,m[1])),`${folder}: missing ${m[1]}`);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,'duplicate HTML ids');
 for(const file of files.filter(f=>/\.(js|html|css)$/.test(f))) { const source=fs.readFileSync(file,'utf8');assert.ok(!source.includes('google.com/s2/favicons'),file);assert.ok(!source.includes('fonts.googleapis.com'),file);assert.ok(!/\sonerror\s*=/.test(source),file);}
}
const chromeFiles=walk(path.join(root,'extension')).filter(f=>!f.endsWith('manifest.json')&&!f.endsWith('config.local.js'));
for(const file of chromeFiles){const relative=path.relative(path.join(root,'extension'),file);assert.equal(fs.readFileSync(file).toString('base64'),fs.readFileSync(path.join(root,'edge/extension',relative)).toString('base64'),`Edge mismatch ${relative}`);}
const result=spawnSync(process.execPath,['--test',...walk(path.join(root,'tests')).filter(f=>f.endsWith('.test.cjs'))],{stdio:'inherit'});
if(result.status!==0)process.exit(result.status||1);
console.log('Syntax, manifests, local assets, source parity and all tests passed.');
