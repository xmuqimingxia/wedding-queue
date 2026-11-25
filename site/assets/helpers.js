export const formatNumber=n=>String(n).padStart(3,'0');
export const formatDate=s=>new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
export function csv(rows){const cell=s=>'"'+(/^[\s]*[=+@-]/u.test(s)?"'":'')+String(s).replaceAll('"','""')+'"';return '\uFEFF号码,姓名,取号时间\r\n'+rows.map(r=>[formatNumber(r.number),r.name,formatDate(r.created_at)].map(cell).join(',')).join('\r\n')}
export function download(value,type,name){const url=URL.createObjectURL(new Blob([value],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export function validName(name){return typeof name==='string'&&name.trim().length>0&&[...name.trim()].length<=30&&!/[\x00-\x1f\x7f]/.test(name)}
