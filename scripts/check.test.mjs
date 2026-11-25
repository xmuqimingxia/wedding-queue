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
 const key='10000000-0000-4000-8000-000000000001',otherKey='20000000-0000-4000-8000-000000000002';
 await db.exec('set role anon');
 await assert.rejects(db.query('select name from public.queue_tickets'),/permission denied/);
 await assert.rejects(db.query('select public.is_queue_admin()'),/permission denied/);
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
 await assert.rejects(db.query('select * from queue_private.admins'),/permission denied/);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
 assert.equal((await db.query('select public.is_queue_admin() as allowed')).rows[0].allowed,true);
 assert.equal((await db.query('select number,name,created_at from public.queue_tickets')).rows.length,2);
 await assert.rejects(db.query('select request_key from public.queue_tickets'),/permission denied/);
 await assert.rejects(db.query("update public.queue_tickets set name='改名'"),/permission denied/);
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
