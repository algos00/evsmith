/* ---------- the choice of usage data: regulation, and online tournaments or Showdown ladder ---------- */
(function(){
'use strict';
var U=window.EVUI,S=window.STATS,tr=U.tr,esc=U.esc;
function $i(id){return document.getElementById(id);}
var KEY='evsmith.stats.v1';
function today(){var d=new Date(),p=function(n){return String(n).padStart(2,'0')};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());}
function date(d){var t=new Date(d+'T00:00:00');return isNaN(t)?d:t.toLocaleDateString(document.documentElement.lang==='it'?'it-IT':'en-GB',{day:'numeric',month:'long'});}
/* 'YYYY-MM' */
function month(m){var t=new Date(m+'-01T00:00:00');return isNaN(t)?m:t.toLocaleDateString(document.documentElement.lang==='it'?'it-IT':'en-GB',{month:'long',year:'numeric'});}
function radios(){return [].slice.call(document.querySelectorAll('#stSrc input'));}
function drawBar(){var c=S.current(),list=S.regs(),bar=$i('statsBar'),m=window.TMETA;bar.hidden=!list.length;if(!m)return;
 var sel=$i('stReg');sel.innerHTML=list.map(function(r){return '<option value="'+esc(r)+'">Reg '+esc(r)+'</option>'}).join('');sel.value=c.reg;
 var have=S.sources(c.reg);radios().forEach(function(x){x.checked=x.value===c.src;x.disabled=have.indexOf(x.value)<0;});
 var num=function(x){return x.toLocaleString(document.documentElement.lang==='it'?'it-IT':'en-US')},note=[m.src==='ladder'?(m.from===m.to?tr('{0} ladder battles, {1}.',[num(m.battles),month(m.from)]):tr('{0} ladder battles, {1} to {2}.',[num(m.battles),month(m.from),month(m.to)])):tr('{0} teams from {1} events, up to {2}.',[num(m.teams),num(m.events),date(m.to)])],later=S.pending(today());
 if(c.want!==c.src)note.push(c.src==='online'?tr('No ladder statistics for this regulation yet: online tournaments are shown.'):tr('No tournament data for this regulation yet: the Showdown ladder is shown.'));
 if(c.reg!==list[0])note.push(tr('This is an earlier regulation.'));
 if(later)note.push(tr('Regulation {0} has started, but EVSmith has no data for it yet.',[later]));
 $i('stNote').textContent=note.join(' ');}
/* the regulation is not remembered: every visit starts from the newest one */
function choose(reg,src){S.select(reg,src);drawBar();U.onStats.forEach(function(f){f();});}
function keep(){try{window.localStorage.setItem(KEY,JSON.stringify({src:S.current().want}));}catch(e){}}
/* 'official' was a source up to 1.8.0: an old choice or backup shows the online tournaments */
function clean(x){if(!x||typeof x!=='object')return null;var src=x.src==='official'?'online':x.src;return S.SOURCES.indexOf(src)>=0?{src:src}:null;}
$i('stReg').addEventListener('change',function(){choose(this.value,S.current().want);});
$i('stSrc').addEventListener('change',function(e){choose(S.current().reg,e.target.value);keep();});
U.onLang.push(drawBar);
U.backup.push({id:'stats',
 get:function(){return{src:S.current().want};},
 clean:clean,
 describe:function(x){return tr('Usage data shown: {0}',[x.src==='ladder'?tr('Showdown ladder'):tr('Online tournaments')]);},
 set:function(x){choose(S.current().reg,x.src);keep();}});
var saved=null;try{saved=clean(JSON.parse(window.localStorage.getItem(KEY)));}catch(e){}
if(saved&&saved.src!==S.current().want)choose('',saved.src);else drawBar();
})();
