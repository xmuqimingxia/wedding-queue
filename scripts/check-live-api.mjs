import assert from 'node:assert/strict';
import config from '../site/assets/config.js';
const headers={apikey:config.publishableKey,'Content-Type':'application/json'};
const recovery=await fetch(config.supabaseUrl+'/rest/v1/rpc/recover_ticket',{method:'POST',headers,body:JSON.stringify({p_key:crypto.randomUUID()})});
assert.equal(recovery.status,200,await recovery.clone().text());assert.deepEqual(await recovery.json(),[]);
const listing=await fetch(config.supabaseUrl+'/rest/v1/queue_tickets?select=number,name',{headers});
assert([401,403].includes(listing.status),'Anonymous visitors must not be able to enumerate names');
const admin=await fetch(config.supabaseUrl+'/rest/v1/rpc/is_queue_admin',{method:'POST',headers,body:'{}'});
assert([401,403].includes(admin.status),'Admin check must require a signed-in account');
for(const [name,args] of [['draw_queue',{p_count:0}],['reset_queue',{p_confirmation:'',p_expected_records:[]}]]){
 const response=await fetch(config.supabaseUrl+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(args)});
 assert([401,403].includes(response.status),name+' must reject anonymous access');
}
console.log('PASS live API: anonymous recovery works; name listing, admin access, draw and reset are denied. No records changed.');
