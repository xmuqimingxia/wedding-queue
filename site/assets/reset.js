import * as api from './api.js';
export function setupReset({token,onReset,onError,isBlocked=()=>false}){
 const button=document.querySelector('#reset');
 let busy=false;
 button.addEventListener('click',async()=>{
  if(busy)return;if(isBlocked()){onError('正在抽签，请稍后再重置名单');return}
  busy=true;button.disabled=true;button.textContent='正在重置…';onError('');document.querySelector('#reset-notice').hidden=true;
  try{
   const accessToken=await token();
   const snapshot=await api.records(accessToken);
   const result=await api.resetQueue(snapshot,accessToken);
   await onReset(result);
  }catch(e){onError(e.message+'。若连接中断，请刷新名单检查结果后再操作。')}
  finally{busy=false;button.disabled=false;button.textContent='重置名单'}
 });
 return ()=>busy;
}
