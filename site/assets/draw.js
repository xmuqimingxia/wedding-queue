import * as api from './api.js';
import {formatNumber,formatDate,csv,download} from './helpers.js';
export function setupDraw({token,isBlocked}){
 const $=s=>document.querySelector(s),form=$('#draw-form'),button=$('#draw-button'),error=$('#draw-error'),output=$('#draw-results'),meta=$('#draw-meta'),exportButton=$('#draw-export');
 let busy=false,winners=[],generation=0;
 const showError=message=>{error.textContent=message;error.hidden=!message};
 function clear(){generation++;winners=[];output.replaceChildren();meta.textContent='结果将显示在这里';exportButton.disabled=true;showError('')}
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  if(isBlocked()){showError('请先完成或取消重置操作');return}
  const n=Number($('#draw-count').value);
  if(!Number.isSafeInteger(n)||n<1){showError('请输入大于 0 的整数人数');return}
  busy=true;button.disabled=true;button.textContent='正在抽取…';showError('');const requestGeneration=generation;
  try{
   const result=await api.drawQueue(n,await token());
   if(requestGeneration!==generation)return;
   winners=result.winners;
   const frag=document.createDocumentFragment();
   for(const [i,r] of winners.entries()){
    const li=document.createElement('li'),number=document.createElement('strong'),name=document.createElement('span');
    number.textContent=formatNumber(r.number);name.textContent=r.name;li.setAttribute('aria-label',`第 ${i+1} 位，号码 ${formatNumber(r.number)}，${r.name}`);li.append(number,name);frag.append(li);
   }
   output.replaceChildren(frag);meta.textContent=`从 ${result.candidates_count} 人中抽取 ${n} 人 · ${formatDate(result.drawn_at)}`;exportButton.disabled=false;
  }catch(e){showError(e.message)}finally{busy=false;button.disabled=false;button.textContent='开始抽签'}
 });
 exportButton.addEventListener('click',()=>{if(winners.length)download(csv(winners),'text/csv;charset=utf-8','抽签结果.csv')});
 return {clear,isBusy:()=>busy};
}
