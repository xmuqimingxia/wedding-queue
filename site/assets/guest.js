import {configured,recover,register} from './api.js';
import {formatNumber,validName} from './helpers.js';
const form=document.querySelector('#guest-form'),name=document.querySelector('#name'),button=document.querySelector('#take-number'),error=document.querySelector('#error');
let key,busy=false;
const showError=message=>{error.textContent=message;error.hidden=!message};
function setBusy(value){busy=value;name.disabled=value;button.disabled=value;button.textContent=value?'正在连接…':'领取我的号码'}
function showTicket(t){if(!t||!t.number)throw Error('取号结果暂未确认，请重试');document.querySelector('#ticket-name').textContent=t.name;document.querySelector('#ticket-number').textContent=formatNumber(t.number);form.hidden=true;document.querySelector('#success').hidden=false;showError('')}
async function init(){try{if(!configured)throw Error('登记服务尚未配置，请联系活动工作人员。');key=localStorage.getItem('queue-device-v2');if(!/^[a-f0-9-]{36}$/.test(key||'')){key=crypto.randomUUID();localStorage.setItem('queue-device-v2',key)}const t=await recover(key);if(t)showTicket(t);setBusy(false)}catch(e){showError(e.message);if(key&&configured)setBusy(false);else{button.textContent='暂时无法取号';button.disabled=true}}}
form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;if(!validName(name.value)){showError('请填写 1–30 字的姓名');return}setBusy(true);showError('');try{showTicket(await register(name.value.trim(),key))}catch(e){showError(e.message)}finally{setBusy(false)}});
init();
