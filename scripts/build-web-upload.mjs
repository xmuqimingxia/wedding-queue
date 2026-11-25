// Produce two self-contained files for GitHub's browser upload (no folder dragging).
import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const config=JSON.parse(process.env.QUEUE_PUBLIC_CONFIG||'null')||(await import('../site/assets/config.js')).default;
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config?.supabaseUrl||'')||!config?.publishableKey?.startsWith('sb_publishable_'))throw Error('Missing public Supabase configuration');
const out=process.env.QUEUE_UPLOAD_DIR||'outputs/github-upload';mkdirSync(out,{recursive:true});
const css=readFileSync('site/assets/style.css','utf8');
for(const [input,output,entry] of [['site/index.html','index.html','site/assets/guest.js'],['site/admin/index.html','admin.html','site/assets/admin.js']]){
 const js=await build({entryPoints:[entry],bundle:true,write:false,format:'iife',plugins:[{name:'public-config',setup(b){b.onLoad({filter:/[\\/]assets[\\/]config\.js$/},()=>({contents:'export default '+JSON.stringify(config),loader:'js'}))}}]});
 let html=readFileSync(input,'utf8').replace(/<link rel="stylesheet"[^>]+>/,()=>'<style>'+css+'</style>').replace(/<script[^>]*>[\s\S]*?<\/script>/g,'');
 html=html.replace('href="./admin/"','href="./admin.html"');
 if(output==='admin.html')html=html.replaceAll('href="../"','href="./"').replace('<body>','<body data-guest-path="./">');
 let code=js.outputFiles[0].text;
 if(output==='admin.html'){const qr=readFileSync('site/assets/qrcode.js','utf8');html=html.replace('</body>',()=>'<script>'+qr.replaceAll('</script','<\\/script')+'</script></body>')}
 html=html.replace('</body>',()=>'<script>'+code.replaceAll('</script','<\\/script')+'</script></body>');
 writeFileSync(out+'/'+output,html);
}
console.log('Browser upload files ready: '+out);
