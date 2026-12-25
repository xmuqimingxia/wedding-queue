import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {csv,validName} from '../site/assets/helpers.js';

test('Database allocation, recovery and actual PostgreSQL permissions',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema public,auth to anon,authenticated; grant execute on function auth.uid() to authenticated;`);
 await db.exec(readFileSync(new URL('../database/001_queue.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../database/002_reset.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../database/003_draw_and_reset.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../database/004_reset_filtered_delete.sql',import.meta.url),'utf8'));
 const key='10000000-0000-4000-8000-000000000001',otherKey='20000000-0000-4000-8000-000000000002';
 await db.exec('set role anon');
 await assert.rejects(db.query('select name from public.queue_tickets'),/permission denied/);
 await assert.rejects(db.query('select public.is_queue_admin()'),/permission denied/);
 await assert.rejects(db.query("select public.reset_queue('清空并重置','[]')"),/permission denied/);
 await assert.rejects(db.query('select public.draw_queue(1)'),/permission denied/);
 await assert.rejects(db.query('select * from public.register_guest($1,$2)',[' ',key]),/Invalid name/);
 const first=(await db.query('select * from public.register_guest($1,$2)',['同名来宾',key])).rows[0];
 const retries=await Promise.all(Array.from({length:12},()=>db.query('select * from public.register_guest($1,$2)',['修改姓名',key])));
 assert(retries.every(r=>String(r.rows[0].number)===String(first.number)&&r.rows[0].name==='同名来宾'));
 const second=(await db.query('select * from public.register_guest($1,$2)',['同名来宾',otherKey])).rows[0];
 assert.equal(Number(second.number),Number(first.number)+1);
 assert.equal((await db.query('select * from public.recover_ticket($1)',[key])).rows[0].name,'同名来宾');
 assert.equal((await db.query('select * from public.recover_ticket($1)',['30000000-0000-4000-8000-000000000003'])).rows.length,0);
 await assert.rejects(db.query('insert into public.queue_tickets(request_key,name) values($1,$2)',[crypto.randomUUID(),'私自添加']),/permission denied/);
 await db.exec('reset role');
 const admin='40000000-0000-4000-8000-000000000004',outsider='50000000-0000-4000-8000-000000000005';
 await db.query('insert into auth.users values($1),($2)',[admin,outsider]);
 await db.query('insert into queue_private.admins values($1)',[admin]);
 await db.exec('set role authenticated');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);
 assert.equal((await db.query('select public.is_queue_admin() as allowed')).rows[0].allowed,false);
 assert.equal((await db.query('select number,name from public.queue_tickets')).rows.length,0);
 await assert.rejects(db.query("select public.reset_queue('清空并重置','[]')"),/Only a queue administrator/);
 await assert.rejects(db.query('select public.draw_queue(1)'),/Only a queue administrator/);
 await assert.rejects(db.query('select * from queue_private.admins'),/permission denied/);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
 assert.equal((await db.query('select public.is_queue_admin() as allowed')).rows[0].allowed,true);
 assert.equal((await db.query('select number,name,created_at from public.queue_tickets')).rows.length,2);
 await assert.rejects(db.query('select request_key from public.queue_tickets'),/permission denied/);
 await assert.rejects(db.query("update public.queue_tickets set name='改名'"),/permission denied/);
 const snapshot=async()=> (await db.query("select coalesce(jsonb_agg(jsonb_build_object('number',number,'name',name,'created_at',created_at)),'[]'::jsonb) as data from public.queue_tickets")).rows[0].data;
 const before=await snapshot();
 await assert.rejects(db.query('select public.reset_queue($1,$2)', ['确认',JSON.stringify(before)]),/重置名单参数无效/);
 await db.query('select * from public.register_guest($1,$2)',['备份后新来宾',crypto.randomUUID()]);
 await assert.rejects(db.query('select public.reset_queue($1,$2)', ['清空并重置',JSON.stringify(before)]),/名单刚刚发生变化/);
 assert.equal((await snapshot()).length,3);
 for(const n of [0,-1,4,null])await assert.rejects(db.query('select public.draw_queue($1)',[n]),/抽取人数/);
 const original=await snapshot();
 for(const n of [1,2,3]){
  const drawn=(await db.query('select public.draw_queue($1) as result',[n])).rows[0].result;
  assert.equal(drawn.candidates_count,3);assert.equal(drawn.winners.length,n);
  assert.equal(new Set(drawn.winners.map(r=>r.number)).size,n);
  assert(drawn.winners.every(r=>original.some(o=>o.number===r.number&&o.name===r.name)));
  assert(drawn.winners.every(r=>!('request_key' in r)));
 }
 assert.deepEqual(await snapshot(),original,'Drawing must preserve the list');
 const latest=await snapshot();
 const reset=(await db.query('select public.reset_queue($1,$2) as result',['清空并重置',JSON.stringify(latest)])).rows[0].result;
 assert.equal(reset.deleted_count,3);assert.equal(reset.next_number,1);
 assert.equal((await snapshot()).length,0);
 const emptyReset=(await db.query('select public.reset_queue($1,$2) as result',['清空并重置','[]'])).rows[0].result;
 assert.deepEqual(emptyReset,{deleted_count:0,next_number:1});
 await assert.rejects(db.query('select public.draw_queue(1)'),/抽取人数/);
 assert.equal((await db.query('select * from public.recover_ticket($1)',[key])).rows.length,0);
 const next=(await db.query('select * from public.register_guest($1,$2)',['新一轮来宾',key])).rows[0];
 assert.equal(Number(next.number),1);
 }finally{await db.close()}
});

test('CSV preserves Chinese and safely quotes formulas; names reject controls',()=>{
 const result=csv([{number:1,name:' =HYPERLINK("bad")',created_at:'2026-11-25T00:00:00Z'}]);
 assert(result.startsWith('\uFEFF'));assert(result.includes('"\' =HYPERLINK(""bad"")"'));assert(validName('张三'));assert(!validName(''));assert(!validName('a'.repeat(31)));assert(!validName('张\n三'));
});

test('Build is relocatable, publishes only static files and rejects privileged keys',()=>{
 const work=mkdtempSync(join(tmpdir(),'queue-build-'));cpSync(new URL('../site',import.meta.url),join(work,'site'),{recursive:true});
 const run=key=>spawnSync(process.execPath,[fileURLToPath(new URL('./build.mjs',import.meta.url))],{cwd:work,env:{...process.env,SUPABASE_URL:'https://test-project.supabase.co',SUPABASE_PUBLISHABLE_KEY:key},encoding:'utf8'});
 assert.notEqual(run('sb_secret_FORBIDDEN').status,0);
 const forbiddenJwt='eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')+'.test';
 assert.notEqual(run(forbiddenJwt).status,0);
 const build=run('sb_publishable_TEST_ONLY');assert.equal(build.status,0,build.stderr);
 assert(existsSync(join(work,'dist/.nojekyll')));assert(existsSync(join(work,'dist/admin/index.html')));
 assert(!existsSync(join(work,'dist/database')));
 for(const page of ['index.html','admin/index.html'])assert(!/\b(?:src|href)="\//.test(readFileSync(join(work,'dist',page),'utf8')),'Assets must work below /wedding-queue/');
 assert(readFileSync(join(work,'dist/assets/config.js'),'utf8').includes('sb_publishable_TEST_ONLY'));
});
