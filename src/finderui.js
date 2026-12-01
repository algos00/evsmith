/* ---------- Teambuilding, resistance finder: interface ---------- */
(function(){
'use strict';
var U=window.EVUI,T=window.TEAM,DEX=POKEDEX_CHAMPIONS,MV=MOVES_CHAMPIONS,tr=U.tr,esc=U.esc;
function N_(s){return s;}
function $i(id){return document.getElementById(id);}
var KEY='evsmith.finder.v1',MAX=6,STEP=15;
var SORTS=[['imm',N_('Immunities')],['immStab',N_('Immunities to STAB moves')],['res',N_('Resistances')],['resStab',N_('Resistances to STAB moves')],['weak',N_('Fewest weaknesses')]],
 AMONG=[['used',N_('Most used Pokémon ({0})')],['seen',N_('Every Pokémon in the usage data ({0})')],['all',N_('Every Pokémon in the game ({0})')]],
 /* count, its title, and the class of its badge */
 KINDS=[['imm',N_('Immunities'),N_('Immune to')],['res',N_('Resistances'),N_('Resists')],['weak',N_('Weaknesses'),N_('Weak to')]];
var store=empty(),shown=STEP;

function has(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function isMon(n){return has(DEX,n);}
function blank(){return{sp:'',ab:'',mv:['','','','']};}
function empty(){return{v:1,sort:'imm',among:'used',mons:[blank()]};}
function str(x){return typeof x==='string'?x.slice(0,40):'';}
function oneOf(list,v){return list.some(function(x){return x[0]===v})?v:list[0][0];}
/* storage can hold anything: keep only what the form can show */
function clean(raw){if(!raw||typeof raw!=='object'||raw.v!==1||!Array.isArray(raw.mons))return null;
 var mons=raw.mons.slice(0,MAX).map(function(s){var o=blank();if(!s||typeof s!=='object')return o;o.sp=str(s.sp);o.of=isMon(o.sp)?o.sp:str(s.of);o.ab=str(s.ab);o.mv=[0,1,2,3].map(function(i){return str(s.mv&&s.mv[i])});return o;});
 return{v:1,sort:oneOf(SORTS,raw.sort),among:oneOf(AMONG,raw.among),mons:mons.length?mons:[blank()]};}
function save(){try{window.localStorage.setItem(KEY,JSON.stringify(store));}catch(e){}}

/* a new species starts empty: only a single ability is filled in */
function setSpecies(name){var n=blank();n.sp=n.of=name;if(isMon(name)){var d=DEX[name];if(/^Mega /.test(name)||d.abs.length===1)n.ab=d.ab;}return n;}
function option(v,label,cur){return '<option value="'+esc(v)+'"'+(v===cur?' selected':'')+'>'+esc(label)+'</option>';}
function acInput(i,f,kind,value,label,extra){return '<input class="ac" data-ac="'+kind+'" data-f="'+f+'" value="'+esc(value)+'" aria-label="'+esc(tr('{0}, attacker {1}',[label,i+1]))+'" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+esc(label)+'"'+(extra||'')+'>';}
function card(s,i){var d=isMon(s.sp)?DEX[s.sp]:null,del=store.mons.length>1||s.sp?'<button type="button" class="x" data-fdel="'+i+'" aria-label="'+esc(tr('Remove attacker {0}',[i+1]))+'">✕</button>':'';
 if(!d)return '<article class="set empty" data-slot="'+i+'"><div class="set-h"><b>#'+(i+1)+'</b>'+del+'</div><label>Pokémon</label>'+acInput(i,'sp','mon',s.sp,'Pokémon')+'</article>';
 var abs=/^Mega /.test(s.sp)?[d.ab]:d.abs;
 return '<article class="set" data-slot="'+i+'" style="--c1:'+U.TYC[d.t1]+';--c2:'+U.TYC[d.t2||d.t1]+'"><div class="set-h"><b>#'+(i+1)+'</b><span class="mu"></span>'+del+'</div>'+
  '<div class="atk-mon"><span class="av lg" data-ini="'+esc(s.sp[0])+'">'+U.spriteImg(s.sp,'small','')+'</span><div class="set-id">'+acInput(i,'sp','mon',s.sp,'Pokémon')+'<div class="tys">'+U.typeChips(s.sp)+'</div></div></div>'+
  '<label>'+tr('Ability')+'</label><select data-f="ab" aria-label="'+esc(tr('{0}, attacker {1}',[tr('Ability'),i+1]))+'">'+(abs.length>1?option('','—',s.ab):'')+abs.map(function(a){return option(a,a,s.ab)}).join('')+'</select>'+
  '<label>'+tr('Moves')+'</label><div class="atk-moves">'+s.mv.map(function(m,k){return acInput(i,'mv'+k,'tmove',m,tr('Move {0}',[k+1]),' data-sp="'+esc(s.sp)+'"')}).join('')+'</div></article>';}
function drawSlots(){$i('finderSlots').innerHTML=store.mons.map(card).join('');$i('finderAdd').hidden=store.mons.length>=MAX;}
function drawOptions(){$i('finderSort').innerHTML=SORTS.map(function(x){return option(x[0],tr(x[1]),store.sort)}).join('');$i('finderAmong').innerHTML=AMONG.map(function(x){return option(x[0],tr(x[1],[T.candidates(x[0]).length]),store.among)}).join('');}

function chip(a,x,twice){var c=U.TYC[a.type],times=x===.25?' ×¼':x>=4?' ×'+x:'';
 return '<span class="atk" style="--c:'+c+'" title="'+esc(a.by+' · '+tr(a.type))+'"><i></i>'+esc(a.mv)+(twice?' <small>'+esc(a.by)+'</small>':'')+(a.stab?' <b>STAB</b>':'')+times+'</span>';}
/* the data keeps one decimal: a Pokémon it has seen can round to 0 */
function use(u){return u===null?tr('Not in the usage data'):u<.1?tr('Usage: under 0.1%'):tr('Usage: {0}%',[u]);}
function row(r,rank,atks,twice){var d=DEX[r.name],n=r.n;
 var counts=KINDS.map(function(k){return '<span class="cnt '+k[0]+'"><b>'+n[k[0]]+'</b> '+esc(tr(k[1]))+' <small>'+esc(tr('STAB: {0}',[n[k[0]+'Stab']]))+'</small></span>'}).join('');
 var lines=KINDS.map(function(k){var hit=atks.map(function(a,i){var x=r.mult[i],is=k[0]==='imm'?x===0:k[0]==='res'?x>0&&x<1:x>1;return is?chip(a,x,twice[a.mv]):''}).join('');return hit?'<div class="atk-line"><span class="mu">'+esc(tr(k[2]))+'</span>'+hit+'</div>':''}).join('');
 var ab=r.needsAb?'<p class="mu atk-ab">'+esc(r.abShare===null?tr('Ability counted: {0}',[r.ab]):tr('Ability counted: {0} ({1}% of its sets)',[r.ab,r.abShare]))+'</p>':'';
 return '<li class="sug match" style="--c1:'+U.TYC[d.t1]+'"><div class="atk-mon"><span class="av lg" data-ini="'+esc(r.name[0])+'">'+U.spriteImg(r.name,'small','')+'</span><div class="sug-in"><div class="sug-h"><b>'+rank+'. '+esc(r.name)+'</b><span class="mu use">'+esc(use(r.usage))+'</span></div><div class="tys">'+U.typeChips(r.name)+'</div></div></div>'+ab+'<div class="cnts">'+counts+'</div>'+lines+'</li>';}
function drawResults(){var out=T.resist(store.mons,{sort:store.sort,among:store.among}),n=out.attacks.length,note;
 if(!n)note=tr('Add at least one Pokémon with a damaging move to see the ranking.');
 else{note=tr('Attacks counted: {0} (STAB: {1}). Pokémon compared: {2}.',[n,out.attacks.filter(function(a){return a.stab}).length,out.results.length]);}
 if(out.skipped.length)note+=' '+tr('Status moves are not counted: {0}.',[out.skipped.filter(function(m,i,a){return a.indexOf(m)===i}).join(', ')]);
 var unknown=[];store.mons.forEach(function(s){if(s.sp&&!isMon(s.sp))unknown.push(s.sp);else if(s.sp)s.mv.forEach(function(m){if(m&&!has(MV,m))unknown.push(m)});});
 if(unknown.length)note+=' '+tr('Not recognised, pick from the list: {0}.',[unknown.join(', ')]);
 $i('finderNote').textContent=note;
 /* the same move on two attackers is told apart by its user */
 var twice={},seen={};out.attacks.forEach(function(a){if(has(seen,a.mv)&&seen[a.mv]!==a.i)twice[a.mv]=1;seen[a.mv]=a.i;});
 $i('finderList').innerHTML=out.results.slice(0,shown).map(function(r,i){return row(r,i+1,out.attacks,twice)}).join('');
 $i('finderMore').hidden=out.results.length<=shown;}
function drawAll(){drawOptions();drawSlots();drawResults();}
function changed(){shown=STEP;save();drawResults();}
/* redraw the cards without losing the focused field (the change event fires before the focus moves on) */
function redrawKeepingFocus(){setTimeout(function(){var a=document.activeElement,box=a&&a.closest&&a.closest('#finderSlots .set'),key=box?[box.dataset.slot,a.dataset.f]:null;drawSlots();
 if(key&&key[1]){var el=document.querySelector('#finderSlots .set[data-slot="'+key[0]+'"] [data-f="'+key[1]+'"]');if(el)el.focus({preventScroll:true});}},0);}
function canon(list,v){var q=v.trim().toLowerCase();for(var i=0;i<list.length;i++)if(list[i].toLowerCase()===q)return list[i];return v.trim();}

$i('finderSlots').addEventListener('change',function(e){var t=e.target,box=t.closest('.set');if(!box)return;var i=+box.dataset.slot,s=store.mons[i],f=t.dataset.f;if(!s||!f)return;
 if(f==='sp'){var v=canon(Object.keys(DEX),t.value);if(v===s.sp)return;
  /* a half-typed or cleared name keeps the moves: only a different Pokémon starts empty */
  if(isMon(v)&&v!==s.of)store.mons[i]=setSpecies(v);else s.sp=v;redrawKeepingFocus();}
 else if(f==='ab')s.ab=t.value;
 else if(f.slice(0,2)==='mv'){s.mv[+f.slice(2)]=canon(Object.keys(MV),t.value);t.value=s.mv[+f.slice(2)];}
 changed();});
$i('finderSlots').addEventListener('click',function(e){var b=e.target.closest('[data-fdel]');if(!b)return;store.mons.splice(+b.dataset.fdel,1);if(!store.mons.length)store.mons.push(blank());drawSlots();changed();$i('finderAdd').focus();});
$i('finderAdd').onclick=function(){if(store.mons.length>=MAX)return;store.mons.push(blank());drawSlots();save();var el=document.querySelector('#finderSlots .set:last-child [data-f="sp"]');if(el)el.focus();};
function used(){return store.mons.some(function(s){return s.sp});}
$i('finderFromTeam').onclick=function(){var list=window.TEAMUI.current();if(!list.length){U.notify(tr('The team is empty.'));return;}
 if(used()&&!confirm(tr('Replace the attacking Pokémon with your team?')))return;
 store.mons=list.slice(0,MAX).map(function(x){var n=setSpecies(x.sp);n.ab=n.ab||x.ab;n.mv=[0,1,2,3].map(function(k){return x.mv[k]||''});return n;});drawSlots();changed();};
$i('finderClear').onclick=function(){if(used()&&!confirm(tr('Remove every attacking Pokémon?')))return;store.mons=empty().mons;drawSlots();changed();};
$i('finderSort').onchange=function(){store.sort=oneOf(SORTS,this.value);changed();};
$i('finderAmong').onchange=function(){store.among=oneOf(AMONG,this.value);changed();};
$i('finderMore').onclick=function(){var from=shown;shown+=STEP;drawResults();
 /* the button goes away with the last page: the keyboard goes on from the first result just added */
 if(this.hidden){var next=$i('finderList').children[from];if(next){next.tabIndex=-1;next.focus({preventScroll:true});}}};
/* the two parts of Teambuilding */
document.querySelector('#viewTeam .subnav').addEventListener('click',function(e){var b=e.target.closest('[data-panel]');if(!b)return;
 this.querySelectorAll('[data-panel]').forEach(function(x){var on=x===b;x.setAttribute('aria-pressed',on?'true':'false');$i(x.dataset.panel).hidden=!on;});});

try{var raw=window.localStorage.getItem(KEY),st=raw&&clean(JSON.parse(raw));if(st)store=st;}catch(e){}
U.onLang.push(drawAll);U.onStats.push(function(){drawOptions();drawResults();});
U.backup.push({id:'finder',
 get:function(){return JSON.parse(JSON.stringify(store));},
 clean:clean,
 describe:function(x){var names=x.mons.map(function(s){return s.sp}).filter(Boolean);return names.length?tr('Resistance finder: {0}',[names.join(', ')]):tr('Resistance finder: empty');},
 set:function(x){store=x;shown=STEP;save();drawAll();}});
drawAll();
})();
