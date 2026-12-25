import * as api from './api.js';
import {formatNumber,formatDate,csv,download} from './helpers.js';
import {setupDrawStage} from './draw-stage.js';
export function setupDraw({token,isBlocked,getCandidates=()=>[]}){
 const $=s=>document.querySelector(s),form=$('#draw-form'),button=$('#draw-button'),input=$('#draw-count'),error=$('#draw-error'),output=$('#draw-results'),meta=$('#draw-meta'),exportButton=$('#draw-export');
 let busy=false,winners=[],controller=null;
 const showError=message=>{error.textContent=message;error.hidden=!message};
 const stage=setupDrawStage({onDraw:n=>{input.value=n;form.requestSubmit()},getCandidates});
 function clear(){controller?.abort();controller=null;busy=false;button.disabled=false;input.disabled=false;button.textContent='开始抽签';winners=[];output.replaceChildren();meta.textContent='结果将显示在这里';exportButton.disabled=true;showError('');stage.clear()}
 $('#draw-screen').addEventListener('click',()=>{
  if(isBlocked()){showError('请先完成或取消重置操作');return}
  stage.open({count:input.value,fullscreen:true});
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  if(isBlocked()){showError('请先完成或取消重置操作');return}
  const n=Number(input.value);
  if(!Number.isSafeInteger(n)||n<1){showError('请输入大于 0 的整数人数');return}
  const task=new AbortController();controller=task;
  busy=true;button.disabled=true;input.disabled=true;button.textContent='正在抽取…';showError('');winners=[];output.replaceChildren();exportButton.disabled=true;meta.textContent='抽签进行中，请稍候…';
  stage.open({count:n});stage.start(n,task.signal);
  try{
   const accessToken=await token();if(task.signal.aborted)return;
   const result=await api.drawQueue(n,accessToken);if(task.signal.aborted)return;
   await stage.reveal(result,task.signal);if(task.signal.aborted)return;
   winners=result.winners;
   const frag=document.createDocumentFragment();
   for(const [i,r] of winners.entries()){
    const li=document.createElement('li'),number=document.createElement('strong'),name=document.createElement('span');
    number.textContent=formatNumber(r.number);name.textContent=r.name;li.setAttribute('aria-label',`第 ${i+1} 位，号码 ${formatNumber(r.number)}，${r.name}`);li.append(number,name);frag.append(li);
   }
   output.replaceChildren(frag);meta.textContent=`从 ${result.candidates_count} 人中抽取 ${n} 人 · ${formatDate(result.drawn_at)}`;exportButton.disabled=false;
  }catch(e){if(!task.signal.aborted){showError(e.message);meta.textContent='本次抽签未完成，请重试';stage.fail(e.message)}}
  finally{if(controller===task){controller=null;busy=false;button.disabled=false;input.disabled=false;button.textContent='开始抽签';stage.setBusy(false)}}
 });
 exportButton.addEventListener('click',()=>{if(winners.length)download(csv(winners),'text/csv;charset=utf-8','抽签结果.csv')});
 return {clear,isBusy:()=>busy};
}
