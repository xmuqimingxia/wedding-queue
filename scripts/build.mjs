import {cpSync,mkdirSync,writeFileSync} from 'node:fs';
const defaults=(await import('../site/assets/config.js')).default;
const url=(process.env.SUPABASE_URL||defaults.supabaseUrl)?.replace(/\/$/,''),key=process.env.SUPABASE_PUBLISHABLE_KEY||defaults.publishableKey;
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url||''))throw Error('Set repository variable SUPABASE_URL to your Supabase project URL');
let valid=key?.startsWith('sb_publishable_');
if(key?.startsWith('eyJ')){try{valid=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon'}catch{}}
if(!valid)throw Error('Only a publishable/anon key may be built into the website. Never use service_role or secret keys.');
mkdirSync('dist',{recursive:true});cpSync('site','dist',{recursive:true});
writeFileSync('dist/assets/config.js','export default '+JSON.stringify({supabaseUrl:url,publishableKey:key})+';\n');
writeFileSync('dist/.nojekyll','');console.log('GitHub Pages artifact built in dist/');
