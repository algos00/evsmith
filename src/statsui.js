/* ---------- the choice of tournament data: regulation, and online or official events ---------- */
(function(){
'use strict';
var U=window.EVUI,S=window.STATS,tr=U.tr,esc=U.esc;
function $i(id){return document.getElementById(id);}
var KEY='evsmith.stats.v1';
function today(){var d=new Date(),p=function(n){return String(n).padStart(2,'0')};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());}
function date(d){var t=new Date(d+'T00:00:00');return isNaN(t)?d:t.toLocaleDateString(document.documentElement.lang==='it'?'it-IT':'en-GB',{day:'numeric',month:'long'});}
function radios(){return [].slice.call(document.querySelectorAll('#stSrc input'));}
function drawBar(){var c=S.current(),list=S.regs(),bar=$i('statsBar'),m=window.TMETA;bar.hidden=!list.length;if(!m)return;
 var sel=$i('stReg');sel.innerHTML=list.map(function(r){return '<option value="'+esc(r)+'">Reg '+esc(r)+'</option>'}).join('');sel.value=c.reg;
 var have=S.sources(c.reg);radios().forEach(function(x){x.checked=x.value===c.src;x.disabled=have.indexOf(x.value)<0;});
 var num=function(x){return x.toLocaleString(document.documentElement.lang==='it'?'it-IT':'en-US')},note=[tr('{0} teams from {1} events, up to {2}.',[num(m.teams),num(m.events),date(m.to)])],later=S.pending(today());
 if(c.want!==c.src)note.push(c.src==='online'?tr('No official event data for this regulation yet: online events are shown.'):tr('No online event data for this regulation yet: official events are shown.'));
 if(c.reg!==list[0])note.push(tr('This is an earlier regulation.'));
 if(later)note.push(tr('Regulation {0} has started, but EVSmith has no data for it yet.',[later]));
 $i('stNote').textContent=note.join(' ');}
/* the regulation is not remembered: every visit starts from the newest one */
function choose(reg,src){S.select(reg,src);drawBar();U.onStats.forEach(function(f){f();});}
function keep(){try{window.localStorage.setItem(KEY,JSON.stringify({src:S.current().want}));}catch(e){}}
function clean(x){return x&&typeof x==='object'&&S.SOURCES.indexOf(x.src)>=0?{src:x.src}:null;}
$i('stReg').addEventListener('change',function(){choose(this.value,S.current().want);});
$i('stSrc').addEventListener('change',function(e){choose(S.current().reg,e.target.value);keep();});
U.onLang.push(drawBar);
U.backup.push({id:'stats',
 get:function(){return{src:S.current().want};},
 clean:clean,
 describe:function(x){return tr('Tournament data shown: {0}',[x.src==='official'?tr('Official events'):tr('Online events')]);},
 set:function(x){choose(S.current().reg,x.src);keep();}});
var saved=null;try{saved=clean(JSON.parse(window.localStorage.getItem(KEY)));}catch(e){}
if(saved&&saved.src!==S.current().want)choose('',saved.src);else drawBar();
})();
