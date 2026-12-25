import * as api from './api.js';
import {csv,download} from './helpers.js';
export function setupReset({token,onReset,onError}){
 const dialog=document.querySelector('#reset-dialog'),form=document.querySelector('#reset-form'),button=document.querySelector('#reset'),confirm=document.querySelector('#reset-confirm'),phrase=document.querySelector('#reset-phrase'),saved=document.querySelector('#backup-saved'),status=document.querySelector('#reset-status');
 let snapshot=null,busy=false;
 const show=message=>{status.textContent=message;status.hidden=!message};
 const enable=()=>{confirm.disabled=busy||!saved.checked||phrase.value!=='清空并重置'||!snapshot};
 const close=()=>{snapshot=null;phrase.value='';saved.checked=false;show('');enable()};
 dialog.addEventListener('close',close);
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 document.querySelector('#reset-cancel').addEventListener('click',()=>{if(!busy)dialog.close()});
 phrase.addEventListener('input',enable);saved.addEventListener('change',enable);
 button.addEventListener('click',async()=>{
  if(busy)return;busy=true;button.disabled=true;
  try{
   snapshot=await api.records(await token());
   download(csv(snapshot.slice().reverse()),'text/csv;charset=utf-8',`重置前名单备份_${new Date().toISOString().replace(/[:.]/g,'-')}.csv`);
   document.querySelector('#reset-count').textContent=snapshot.length;
   phrase.value='';saved.checked=false;show('');dialog.showModal();
  }catch(e){snapshot=null;onError(e.message)}finally{busy=false;button.disabled=false;enable()}
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||confirm.disabled||!snapshot)return;
  busy=true;enable();document.querySelector('#reset-cancel').disabled=true;show('正在重置，请稍候…');
  try{
   const result=await api.resetQueue(snapshot,phrase.value,await token());
   dialog.close();await onReset(result);
  }catch(e){show(e.message+'。若连接中断，请关闭此窗口并刷新名单，确认结果后再操作。');snapshot=null}
  finally{busy=false;document.querySelector('#reset-cancel').disabled=false;enable()}
 });
 return ()=>busy||dialog.open;
}
