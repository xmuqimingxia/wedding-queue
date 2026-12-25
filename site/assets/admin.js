import {setupDraw} from './draw.js';
import {setupReset} from './reset.js';
import * as api from './api.js';
import {formatNumber,formatDate,csv,download} from './helpers.js';
const $=selector=>document.querySelector(selector),loginCard=$('#login-card'),dashboard=$('#dashboard');
let session=null,rows=[],timer,loading=false,refreshing,recordsVersion=0;
let resetBusy=()=>false;
let drawUi={clear:()=>{},isBusy:()=>false};
try{session=JSON.parse(sessionStorage.getItem('queue-admin-v2')||'null')}catch{}
const error=(selector,message)=>{const el=$(selector);el.textContent=message;el.hidden=!message};
function saveSession(value){session={access_token:value.access_token,refresh_token:value.refresh_token,expires_at:Date.now()+value.expires_in*1000};try{sessionStorage.setItem('queue-admin-v2',JSON.stringify(session))}catch{}}
async function token(){if(!session)throw new api.ApiError('请先登录',401);if(session.expires_at<Date.now()+60000){refreshing??=api.refresh(session.refresh_token).then(saveSession).finally(()=>{refreshing=null});await refreshing}return session.access_token}
function lock(){drawUi.clear();clearInterval(timer);session=null;rows=[];try{sessionStorage.removeItem('queue-admin-v2')}catch{}$('#records').replaceChildren();dashboard.hidden=true;loginCard.hidden=false}
function render(){const q=$('#query').value.trim(),filtered=rows.filter(r=>r.name.includes(q)||formatNumber(r.number).includes(q));const frag=document.createDocumentFragment();for(const r of filtered){const tr=document.createElement('tr');for(const value of [formatNumber(r.number),r.name,formatDate(r.created_at)]){const td=document.createElement('td');td.textContent=value;tr.append(td)}frag.append(tr)}$('#records').replaceChildren(frag);$('#count').textContent=rows.length;$('#latest').textContent=rows.length?formatNumber(rows[0].number):'—';$('#empty').hidden=filtered.length>0;$('#empty').textContent=q?'没有找到匹配的记录':'还没有来宾取号，分享右侧二维码开始登记。';$('#export').disabled=!rows.length;$('#updated').textContent=`共 ${rows.length} 条记录 · 最近更新 ${new Date().toLocaleTimeString('zh-CN',{hour12:false})}`}
async function load(){if(loading||resetBusy())return;loading=true;const version=recordsVersion;try{const accessToken=await token();const result=await api.records(accessToken);if(!session||session.access_token!==accessToken||resetBusy()||version!==recordsVersion)return;rows=result;render();error('#admin-error','')}catch(e){if(e.status===401){lock();error('#login-error',e.message)}else error('#admin-error',e.message)}finally{loading=false}}
async function enter(){if(!await api.isAdmin(await token()))throw new api.ApiError('这个账号没有管理权限，请联系活动负责人。',403);loginCard.hidden=true;dashboard.hidden=false;await load();clearInterval(timer);if(session&&!dashboard.hidden)timer=setInterval(()=>{if(!document.hidden)load()},10000)}
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();$('#login-button').disabled=true;error('#login-error','');try{saveSession(await api.login($('#email').value.trim(),$('#password').value));$('#password').value='';await enter()}catch(e){lock();error('#login-error',e.message)}finally{$('#login-button').disabled=false}});
$('#logout').addEventListener('click',async()=>{if(resetBusy())return;try{await api.logout(await token());lock()}catch(e){error('#admin-error',e.message)}});
$('#query').addEventListener('input',render);$('#refresh').addEventListener('click',load);$('#export').addEventListener('click',()=>download(csv(rows.slice().reverse()),'text/csv;charset=utf-8','来宾取号记录.csv'));
resetBusy=setupReset({token,isBlocked:()=>drawUi.isBusy(),onError:message=>error('#admin-error',message),onReset:async result=>{recordsVersion++;drawUi.clear();rows=[];$('#query').value='';render();const notice=$('#reset-notice');notice.textContent='已重置 '+result.deleted_count+' 条记录，新一轮号码从 001 开始。';notice.hidden=false;setTimeout(load,0)}});
drawUi=setupDraw({token,isBlocked:resetBusy,getCandidates:()=>rows});
const guestUrl=new URL(document.body.dataset.guestPath||'../',location.href).href;let qrSvg='';if(window.qrcode){const qr=window.qrcode(0,'M');qr.addData(guestUrl);qr.make();qrSvg=qr.createSvgTag({cellSize:6,margin:24,scalable:true});$('#qr').innerHTML=qrSvg}
$('#print').addEventListener('click',()=>window.print());$('#download-qr').addEventListener('click',()=>download(qrSvg,'image/svg+xml','来宾取号二维码.svg'));$('#copy-link').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(guestUrl);$('#copy-link').textContent='链接已复制';setTimeout(()=>{$('#copy-link').textContent='复制取号链接'},2000)}catch{error('#admin-error','复制失败，请手动复制来宾页面的网址')}});
if(!api.configured){error('#login-error','登记服务尚未配置，请联系活动负责人。');$('#login-button').disabled=true}else if(session){enter().catch(e=>{lock();error('#login-error',e.message)})}
