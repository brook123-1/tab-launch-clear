// Run after editing Chrome sources. Preserve Edge's manifest identity.
const fs = require('node:fs'); const path = require('node:path');
const root=path.resolve(__dirname,'..'), src=path.join(root,'extension'), dest=path.join(root,'edge/extension');
for(const name of ['app.js','background.js','index.html','style.css','context.css','notes.css','LICENSE']) fs.copyFileSync(path.join(src,name),path.join(dest,name));
fs.cpSync(path.join(src,'modules'),path.join(dest,'modules'),{recursive:true});
// User-specific configuration is intentionally never copied over Edge's own config.
if(!fs.existsSync(path.join(dest,'config.local.js'))) fs.writeFileSync(path.join(dest,'config.local.js'),'// Optional personal Edge configuration.\n');
const chrome=JSON.parse(fs.readFileSync(path.join(src,'manifest.json'))), edge=JSON.parse(fs.readFileSync(path.join(dest,'manifest.json')));
fs.writeFileSync(path.join(dest,'manifest.json'),JSON.stringify({...chrome,name:edge.name,action:{...chrome.action,default_title:edge.action.default_title}},null,2)+'\n');
console.log('Synced shared Chrome/Edge extension sources.');
