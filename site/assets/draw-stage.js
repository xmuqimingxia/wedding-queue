import {formatNumber} from './helpers.js';

// Presentation only: the server remains the source of winners.
export function setupDrawStage({onDraw,getCandidates}){
 const $=s=>document.querySelector(s),dialog=$('#draw-stage'),form=$('#stage-form'),count=$('#stage-count'),startButton=$('#stage-start'),title=$('#stage-title'),subtitle=$('#stage-subtitle'),status=$('#stage-status'),results=$('#stage-results'),confetti=$('#stage-confetti'),fullscreenButton=$('#stage-fullscreen'),digits=[...dialog.querySelectorAll('.stage-digit')];
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 let rolling=null,started=0,busy=false,activeSignal=null,wasFullscreen=false;
 function stop(){clearInterval(rolling);rolling=null}
 function setBusy(value){busy=value;startButton.disabled=value;count.disabled=value;startButton.textContent=value?'正在抽取…':dialog.dataset.phase==='done'?'再抽一轮':'开始抽签'}
 function resetVisual(){stop();results.replaceChildren();confetti.replaceChildren();dialog.dataset.phase='idle';title.textContent='今晚的幸运，属于谁？';subtitle.textContent='欢聚此刻 · 好运将至';status.textContent='准备好，一起见证幸运时刻';digits.forEach(d=>{d.textContent='—'});setBusy(false)}
 function close(){if(dialog.open)dialog.close();document.body.classList.remove('draw-stage-open');if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{})}
 function fullscreen(){if(!document.documentElement.requestFullscreen){status.textContent='可按浏览器 F11 键进入全屏';return}document.documentElement.requestFullscreen().catch(()=>{status.textContent='已进入大屏展示，可按浏览器 F11 键隐藏工具栏'})}
 function open({count:n,fullscreen:full=false}={}){
  if(!dialog.open){count.value=n||1;dialog.showModal();document.body.classList.add('draw-stage-open');startButton.focus()}
  if(full)fullscreen();
 }
 function roll(){
  if(reduced.matches)return;
  const candidates=getCandidates(),row=candidates.length?candidates[Math.floor(Math.random()*candidates.length)]:null;
  const value=row?formatNumber(row.number):Array.from({length:3},()=>Math.floor(Math.random()*10)).join('');
  digits.forEach((d,i)=>{d.textContent=value.length>3?(i===1?value:''):value[i]});
  dialog.classList.toggle('stage-long-number',value.length>3);
 }
 function start(n,signal){
  resetVisual();activeSignal=signal;setBusy(true);count.value=n;started=performance.now();dialog.dataset.phase='spinning';title.textContent='好运正在靠近';subtitle.textContent=`即将揭晓 ${n} 位幸运来宾`;status.textContent='抽签进行中…';
  roll();if(!reduced.matches)rolling=setInterval(roll,85);
  signal.addEventListener('abort',()=>{if(activeSignal===signal){stop();activeSignal=null}},{once:true});
 }
 function pause(ms,signal){return new Promise(resolve=>{if(signal.aborted){resolve();return}const finish=()=>{clearTimeout(id);signal.removeEventListener('abort',finish);resolve()};const id=setTimeout(finish,ms);signal.addEventListener('abort',finish,{once:true})})}
 async function reveal(result,signal){
  await pause(Math.max(0,(reduced.matches?200:3600)-(performance.now()-started)),signal);if(signal.aborted)return;
  stop();dialog.dataset.phase='reveal';title.textContent='幸运来宾，恭喜！';subtitle.textContent=`从 ${result.candidates_count} 位来宾中抽出 ${result.winners.length} 位`;status.textContent='幸运名单已揭晓';
  results.classList.toggle('stage-many',result.winners.length>12);results.classList.toggle('stage-single',result.winners.length===1);
  const fragment=document.createDocumentFragment();
  for(const [i,winner] of result.winners.entries()){
   const li=document.createElement('li'),label=document.createElement('small'),number=document.createElement('strong'),name=document.createElement('span');
   li.style.setProperty('--reveal-delay',`${reduced.matches?0:Math.min(i*100,1000)}ms`);label.textContent=`幸运来宾 · ${String(i+1).padStart(2,'0')}`;number.textContent=formatNumber(winner.number);name.textContent=winner.name;li.append(label,number,name);fragment.append(li);
  }
  results.replaceChildren(fragment);results.scrollTop=0;
  if(!reduced.matches){const pieces=document.createDocumentFragment();for(let i=0;i<64;i++){const piece=document.createElement('i');piece.style.cssText=`--x:${Math.random()*100}%;--delay:${Math.random()*.7}s;--drift:${(Math.random()-.5)*35}vw;--spin:${Math.random()*1000-500}deg;--hue:${i%3}`;pieces.append(piece)}confetti.replaceChildren(pieces)}
  await pause(reduced.matches?0:Math.min((result.winners.length-1)*100,1000)+650,signal);if(signal.aborted)return;
  dialog.dataset.phase='done';activeSignal=null;
 }
 function fail(message){stop();activeSignal=null;dialog.dataset.phase='error';title.textContent='稍等一下';subtitle.textContent=message;status.textContent='请调整人数或检查连接后重试';setBusy(false)}
 form.addEventListener('submit',e=>{e.preventDefault();if(!busy)onDraw(count.value)});
 $('#stage-close').addEventListener('click',close);
 fullscreenButton.addEventListener('click',()=>{if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});else fullscreen()});
 document.addEventListener('fullscreenchange',()=>{const full=document.fullscreenElement===document.documentElement;fullscreenButton.textContent=full?'退出全屏':'全屏展示';if(wasFullscreen&&!full)close();wasFullscreen=full});
 dialog.addEventListener('close',()=>{document.body.classList.remove('draw-stage-open');if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{})});
 dialog.addEventListener('keydown',e=>{if(e.code!=='Space'||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,button,textarea,select'))return;e.preventDefault();if(!busy)form.requestSubmit()});
 resetVisual();
 return {open,start,reveal,fail,setBusy,clear(){activeSignal=null;resetVisual();close()}};
}
