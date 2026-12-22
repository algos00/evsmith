/* ---------- backup of everything EVSmith keeps in the browser, and its restore ---------- */
/* Each tool adds its part to EVUI.backup: {id, get() the data, clean(raw) the same data checked or null,
   describe(data) one line about it, set(data) puts it in use and saves it}. */
(function(){
'use strict';
var U=window.EVUI,tr=U.tr;
function $i(id){return document.getElementById(id);}
function has(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
var MAXLEN=5e6,ORDER=['team','games','finder','ev','calc','stats','lang'],undo=null;
function parts(){return U.backup.slice().sort(function(a,b){return ORDER.indexOf(a.id)-ORDER.indexOf(b.id)});}
function make(){var data={};parts().forEach(function(p){data[p.id]=p.get();});return{app:'EVSmith',kind:'backup',v:1,saved:new Date().toISOString(),data:data};}
/* a pasted or chosen text: {list:[{part,data}], unread, saved} or {error} */
function read(text){text=String(text||'').replace(/^﻿/,'').trim();
 if(!text)return{error:tr('Choose a backup file or paste its text.')};
 var o=null;if(text.length<=MAXLEN)try{o=JSON.parse(text);}catch(e){}
 if(!o||typeof o!=='object'||o.app!=='EVSmith'||o.kind!=='backup'||!o.data||typeof o.data!=='object')return{error:tr('This is not a complete EVSmith backup.')};
 if(o.v!==1)return{error:tr('This backup was made by a newer version of EVSmith.')};
 var list=[],unread=0;parts().forEach(function(p){if(!has(o.data,p.id))return;var d=null;try{d=p.clean(o.data[p.id]);}catch(e){}if(d===null||d===undefined)unread++;else list.push({part:p,data:d});});
 if(!list.length)return{error:tr('The backup holds nothing EVSmith can read.')};
 return{list:list,unread:unread,saved:String(o.saved||'').slice(0,10)};}
/* the stand-in used when the browser blocks storage keeps nothing */
function kept(){try{var s=window.localStorage;s.setItem('evsmith.test','1');var ok=s.getItem('evsmith.test')==='1';s.removeItem('evsmith.test');return ok;}catch(e){return false;}}
function summary(list){return list.map(function(x){return '• '+x.part.describe(x.data)}).join('\n');}
function current(){return parts().map(function(p){return{part:p,data:p.get()}});}
function say(text,ok){var el=$i('bkMsg');el.className=ok?'ok':'bad';el.textContent=text;}
function have(){$i('bkHave').textContent=tr('In this browser now:')+'\n'+summary(current());}
function apply(list){list.forEach(function(x){x.part.set(x.data);});have();}
function restore(text){var r=read(text);if(r.error){say(r.error);return;}
 if(!window.confirm(tr('Restore the backup saved on {0}?',[r.saved||'?'])+'\n\n'+summary(r.list)+'\n\n'+tr('It replaces what is in EVSmith now:')+'\n'+summary(current())))return;
 var before=read(JSON.stringify(make()));apply(r.list);undo=before.list||null;$i('bkUndo').hidden=!undo;$i('bkText').value='';
 var msg=[tr('Backup restored.')];if(r.unread)msg.push(tr('{0} parts of the file could not be read and were left as they were.',[r.unread]));
 if(!kept()){say(msg.concat(tr('This browser does not keep the data, though: it will be lost when you close the page.')).join(' '));return;}
 say(msg.join(' '),true);}
function fileName(){var d=new Date(),p=function(n){return String(n).padStart(2,'0')};return 'EVSmith-backup-'+d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'.json';}
$i('bkSave').onclick=function(){var name=fileName();
 try{var url=URL.createObjectURL(new Blob([JSON.stringify(make())],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},60000);
  say(tr('Backup file {0} created: look for it in your downloads. If nothing was downloaded, use “Copy the backup as text”.',[name]),true);}
 catch(e){say(tr('This browser could not create the file: use “Copy the backup as text”.'));}};
$i('bkCopy').onclick=function(){var text=JSON.stringify(make()),out=$i('bkOut');out.value=text;out.hidden=false;$i('bkMsg').textContent='';U.copy(text,tr('Backup copied: paste it into a note or a file and keep it.'));};
$i('bkLoad').onclick=function(){restore($i('bkText').value);};
$i('bkFile').addEventListener('change',function(){var input=this,f=input.files&&input.files[0];if(!f)return;
 if(f.size>MAXLEN){say(tr('This is not a complete EVSmith backup.'));input.value='';return;}
 var rd=new FileReader();rd.onload=function(){restore(rd.result);input.value='';};rd.onerror=function(){say(tr('The file could not be read.'));input.value='';};rd.readAsText(f);});
$i('bkUndo').onclick=function(){if(!undo)return;apply(undo);undo=null;this.hidden=true;say(tr('Restore undone: your previous data is back.'),true);};
$i('backupBox').addEventListener('toggle',function(){if(this.open)have();});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.bk-open');if(!b)return;var box=$i('backupBox');box.open=true;have();box.scrollIntoView({block:'start'});box.querySelector('summary').focus({preventScroll:true});});
U.onLang.push(function(){$i('bkMsg').textContent='';if($i('backupBox').open)have();});
window.BACKUP={make:make,read:read};
})();
