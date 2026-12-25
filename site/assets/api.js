import config from './config.js';
export const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.supabaseUrl) && !!config.publishableKey;
export class ApiError extends Error { constructor(message,status,code=null){super(message);this.status=status;this.code=code;} }
export async function request(path,{method='GET',data,token,headers={}}={}){
 if(!configured)throw new ApiError('登记服务尚未配置，请联系活动工作人员。',503);
 const resetting=path==='/rest/v1/rpc/reset_queue';
 let r;try{r=await fetch(config.supabaseUrl+path,{method,headers:{apikey:config.publishableKey,...(token?{Authorization:'Bearer '+token}:(config.publishableKey.startsWith('eyJ')?{Authorization:'Bearer '+config.publishableKey}:{})),'Content-Type':'application/json',...headers},...(data!==undefined?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(20000)});}catch{throw new ApiError(resetting?'重置请求连接中断，请先刷新名单检查结果，避免重复重置':'网络连接失败，请检查网络后重试；重复提交不会重复取号。',0)}
 const result=await r.text();let value;try{value=result?JSON.parse(result):null}catch{value=null}
 if(!r.ok){const code=value?.code;const reference=/^[A-Z0-9]{3,12}$/.test(code||'')?`（${code}）`:'';const msg=code==='22023'?value.message:code==='P0001'?'名单刚刚发生变化，请再次点击“重置名单”':r.status===429?'尝试次数较多，请稍后重试':r.status===401?'登录已过期，请重新登录':r.status===403?'没有管理权限，请联系活动负责人':resetting?`重置未完成${reference}，请刷新后台重试；若仍失败，请将此提示发给维护人员`:r.status===400?'提交未完成，请检查输入内容':'服务暂不可用，请稍后重试';throw new ApiError(msg,r.status,code)}
 return value;
}
const rpc=(name,data,token)=>request('/rest/v1/rpc/'+name,{method:'POST',data,token});
export const recover=key=>rpc('recover_ticket',{p_key:key}).then(rows=>rows[0]||null);
export const register=(name,key)=>rpc('register_guest',{p_name:name,p_key:key}).then(rows=>rows[0]);
export const isAdmin=token=>rpc('is_queue_admin',{},token);
export const drawQueue=(count,token)=>rpc('draw_queue',{p_count:count},token);
export const resetQueue=(records,token)=>rpc('reset_queue',{p_confirmation:'清空并重置',p_expected_records:records},token);
export async function login(email,password){return request('/auth/v1/token?grant_type=password',{method:'POST',data:{email,password}})}
export async function refresh(refreshToken){return request('/auth/v1/token?grant_type=refresh_token',{method:'POST',data:{refresh_token:refreshToken}})}
export const logout=token=>request('/auth/v1/logout?scope=local',{method:'POST',token});
export async function records(token){let result=[];for(let offset=0;;offset+=1000){const rows=await request('/rest/v1/queue_tickets?select=number,name,created_at&order=number.desc&offset='+offset+'&limit=1000',{token});result.push(...rows);if(rows.length<1000)return result;}}
