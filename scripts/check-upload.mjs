import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const folder=process.argv[2]||'outputs/github-upload';
for(const f of ['index.html','admin.html']){
 const html=readFileSync(folder+'/'+f,'utf8');
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 assert(scripts.length>0);
 for(const s of scripts)new Script(s[1]);
 assert(!/<script[^>]+src=/.test(html));
 assert(!/<link[^>]+stylesheet/.test(html));
 if(f==='admin.html')assert(html.includes('data-guest-path="./"'));
 else assert(html.includes('href="./admin.html"'));
 console.log(f+': self-contained scripts and relative links verified');
}
