/* ---------- Calculator: two Pokémon, the field and the damage of every move ---------- */
(function(){
'use strict';
var U=window.EVUI,A=window.ENG,K=window.KO,T=window.TEAM,DEX=POKEDEX_CHAMPIONS,MV=MOVES_CHAMPIONS,tr=U.tr,esc=U.esc;
function N_(s){return s;}
function $i(id){return document.getElementById(id);}
var KEY='evsmith.calc.v1',STATS=[['hp','HP'],['at','Atk'],['df','Def'],['sa','SpA'],['sd','SpD'],['sp','Spe']],BOOSTS=['at','df','sa','sd','sp'];
var CATS=[['Physical',N_('Physical')],['Special',N_('Special')],['Status',N_('Status')]];
var FORMATS=[['d',N_('Doubles')],['s',N_('Singles')]];
var WE=[['auto',N_('Auto')],['',N_('None')],['Sun',N_('Sun')],['Rain',N_('Rain')],['Sand',N_('Sandstorm')],['Snow',N_('Snow')]];
var TE=[['auto',N_('Auto')],['',N_('None')],['Electric',N_('Electric')],['Grassy',N_('Grassy')],['Misty',N_('Misty')],['Psychic',N_('Psychic')]];
/* effects that belong to one side of the field */
var SIDE=[['protect',N_('Protect')],['helpingHand',N_('Helping Hand')],['auroraVeil',N_('Aurora Veil')],['reflect',N_('Reflect')],['lightScreen',N_('Light Screen')],['tailwind',N_('Tailwind')],['friendGuard',N_('Friend Guard')],
 ['sr',N_('Stealth Rock')],['leechSeed',N_('Leech Seed')],['saltCure',N_('Salt Cure')],['steelySpirit',N_('Steely Spirit')],['charge',N_('Charge')],['curse',N_('Curse')],['binding',N_('Binding')],['ingrain',N_('Ingrain')],['aquaRing',N_('Aqua Ring')]];
/* these the damage engine reads; the others only change the chance to knock out */
var ENGINE_SIDE=['protect','helpingHand','auroraVeil','reflect','lightScreen','tailwind','friendGuard','steelySpirit','charge'];

function has(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function isMon(n){return has(DEX,n);}
function isMove(n){return has(MV,n);}
function blankMove(){return{n:'',bp:0,ty:'',cat:'',crit:false,hits:0};}
function blankMon(){return{sp:'',ab:'',it:'',na:'Hardy',st:'Healthy',tox:1,abOn:false,fainted:0,inti:true,cm:false,cur:0,pts:{hp:0,at:0,df:0,sa:0,sd:0,sp:0},bo:{at:0,df:0,sa:0,sd:0,sp:0},mv:[blankMove(),blankMove(),blankMove(),blankMove()],link:null};}
function blankSide(){var o={spikes:0};SIDE.forEach(function(x){o[x[0]]=false});return o;}
function blankState(){return{v:1,fmt:'d',we:'auto',te:'auto',aura:false,grav:false,side:[blankSide(),blankSide()],mon:[blankMon(),blankMon()],sel:[0,0]};}
var st=blankState();

/* ---------- saved state ---------- */
function int(v,lo,hi,d){v=Math.round(+v);return isFinite(v)?Math.max(lo,Math.min(hi,v)):d;}
function pick(list,v,d){return list.indexOf(v)>=0?v:d;}
function keys(list){return list.map(function(x){return x[0]});}
function cleanMon(raw){var o=blankMon();if(!raw||typeof raw!=='object')return o;
 o.sp=typeof raw.sp==='string'?raw.sp.slice(0,40):'';
 o.ab=pick(ABILITIES_CHAMPIONS,raw.ab,'');o.it=typeof raw.it==='string'&&(U.items.indexOf(raw.it)>=0)?raw.it:'';
 o.na=has(NATURES,raw.na)?raw.na:'Hardy';o.st=pick(U.STA,raw.st,'Healthy');o.tox=int(raw.tox,1,15,1);o.abOn=raw.abOn===true;o.fainted=int(raw.fainted,0,5,0);o.inti=raw.inti!==false;o.cm=raw.cm===true&&raw.sp==='Dondozo';o.cur=int(raw.cur,0,999,0);
 STATS.forEach(function(k){o.pts[k[0]]=int(raw.pts&&raw.pts[k[0]],0,32,0)});BOOSTS.forEach(function(k){o.bo[k]=int(raw.bo&&raw.bo[k],-6,6,0)});
 o.mv=[0,1,2,3].map(function(i){var m=raw.mv&&raw.mv[i],b=blankMove();if(!m||typeof m!=='object')return b;b.n=typeof m.n==='string'?m.n.slice(0,40):'';b.bp=int(m.bp,0,999,0);b.ty=pick(A.TYPES,m.ty,'');b.cat=pick(keys(CATS),m.cat,'');b.crit=m.crit===true;b.hits=int(m.hits,0,10,0);return b;});
 var l=raw.link;if(l&&typeof l==='object')o.link={t:int(l.t,0,99,0),s:int(l.s,0,5,0)};
 return o;}
function clean(raw){if(!raw||typeof raw!=='object'||raw.v!==1)return null;var o=blankState();
 o.fmt=pick(keys(FORMATS),raw.fmt,'d');o.we=pick(keys(WE),raw.we,'auto');o.te=pick(keys(TE),raw.te,'auto');o.aura=raw.aura===true;o.grav=raw.grav===true;
 [0,1].forEach(function(i){var s=raw.side&&raw.side[i]||{};SIDE.forEach(function(x){o.side[i][x[0]]=s[x[0]]===true});o.side[i].spikes=int(s.spikes,0,3,0);o.mon[i]=cleanMon(raw.mon&&raw.mon[i]);});
 o.sel=[int(raw.sel&&raw.sel[0],0,1,0),int(raw.sel&&raw.sel[1],0,3,0)];return o;}
function save(){try{window.localStorage.setItem(KEY,JSON.stringify(st));}catch(e){}}

/* ---------- a set coming from another tool ---------- */
/* set: {sp, it, ab, na, st, mv:[names or {n,crit,hits}], pts, bo, abOn, fainted}; a Mega Stone gives the Mega form */
function fromSet(set){if(!set||!isMon(set.sp))return null;var m=blankMon(),n=T.effName(set.sp,set.it),d=DEX[n],mega=n!==set.sp;
 m.sp=n;m.ab=mega?d.abs[0]:(set.ab&&ABILITIES_CHAMPIONS.indexOf(set.ab)>=0?set.ab:d.abs.length===1?d.abs[0]:'');
 m.it=LOCK_ITEM_LOOKUP[n]||(U.items.indexOf(set.it)>=0?set.it:'');m.na=has(NATURES,set.na)?set.na:'Hardy';m.st=pick(U.STA,set.st,'Healthy');m.abOn=!!set.abOn;m.fainted=int(set.fainted,0,5,0);
 STATS.forEach(function(k){m.pts[k[0]]=int(set.pts&&set.pts[k[0]],0,32,0)});BOOSTS.forEach(function(k){m.bo[k]=int(set.bo&&set.bo[k],-6,6,0)});
 (set.mv||[]).slice(0,4).forEach(function(x,i){var o=typeof x==='string'?{n:x}:x||{};if(!isMove(o.n))return;m.mv[i].n=o.n;m.mv[i].crit=!!o.crit;m.mv[i].hits=int(o.hits,0,10,0);});
 return m;}
function toSet(i){var m=st.mon[i];return{sp:m.sp,it:m.it,ab:m.ab,na:m.na,st:m.st,abOn:m.abOn,fainted:m.fainted,mv:m.mv.map(function(x){return isMove(x.n)?x.n:''}),pts:Object.assign({},m.pts)};}
/* a new species starts empty: only what the game forces (Mega Stone, single ability) is filled in */
function newSpecies(name){var m=blankMon();m.sp=name;if(isMon(name)){if(LOCK_ITEM_LOOKUP[name])m.it=LOCK_ITEM_LOOKUP[name];if(DEX[name].abs.length===1)m.ab=DEX[name].abs[0];}return m;}
function formsOf(n){var key=T.baseKey(n);if(key==='Porygon')return[];return Object.keys(DEX).filter(function(x){return T.baseKey(x)===key});}
function changeForme(m,n){var d=DEX[n],wasStone=!!LOCK_ITEM_LOOKUP[m.sp];m.sp=n;if(d.abs.indexOf(m.ab)<0)m.ab=d.abs.length===1?d.abs[0]:'';m.it=LOCK_ITEM_LOOKUP[n]||(wasStone?'':m.it);m.abOn=false;m.cm=false;m.cur=0;}

/* ---------- calculation ---------- */
function fieldCfg(){var f={weather:st.we,terrain:st.te,singles:st.fmt==='s',spread:st.fmt!=='s',gravity:st.grav,fairyAura:st.aura};
 ['L','R'].forEach(function(s,i){ENGINE_SIDE.forEach(function(k){if(st.side[i][k])f[k+s]=1});});return f;}
function maxHP(m){return A.hpOf(DEX[m.sp].bs.hp,m.pts.hp);}
function curHP(m){var x=maxHP(m);return m.cur&&m.cur<x?m.cur:x;}
function engineMon(m){return A.mkPoke({name:m.sp,ability:m.ab||'None',item:m.it,nature:m.na,status:m.st,sp:m.pts,boosts:m.bo,abOn:m.abOn,fainted:m.fainted,curHP:curHP(m),noInti:!m.inti,commander:m.cm===true&&m.sp==='Dondozo',
  moves:m.mv.map(function(x){return{name:isMove(x.n)?x.n:'(No Move)',bp:x.bp,type:x.ty,category:x.cat,crit:x.crit,hits:x.hits}})});}
function compute(){if(!isMon(st.mon[0].sp)||!isMon(st.mon[1].sp))return null;A.mkField(fieldCfg());var p=[engineMon(st.mon[0]),engineMon(st.mon[1])],r=A.calc(p[0],p[1],true);return{p:p,r:r,out:[r.mine,r.theirs]};}
function moveCat(m){return m.cat||(MV[m.n]?MV[m.n].category:'Status');}
function moveState(c,i,j){var m=st.mon[i].mv[j];if(!m.n)return'empty';if(!isMove(m.n))return'unknown';if(MV[m.n].unsupported)return'unsupported';return c.out[i][j].why||'ok';}
var WHY={empty:N_('No move selected.'),unknown:N_('Unknown move.'),unsupported:N_('EVSmith cannot calculate this move.'),status:N_('Status move: no damage.'),immune:N_('No effect on this target.'),protect:N_('Blocked by Protect.')};
function pct(v,max){return (Math.floor(v*1000/max)/10).toFixed(1);}
function grounded(p,side){return st.grav||st.side[side].ingrain||p.item==='Iron Ball'||(p.types.indexOf('Flying')<0&&p.ab!=='Levitate'&&p.ab!=='Eelevate'&&p.item!=='Air Balloon');}
function knockOut(c,i,j){var o=c.out[i][j],a=c.p[i],d=c.p[1-i],s=st.side[1-i];
 return K.chance({hits:o.parts,later:o.later,hp:d.curHP,max:d.maxHP,move:st.mon[i].mv[j].n,attacker:{ability:a.ab,item:a.item},toxic:st.mon[1-i].tox,
  def:{types:d.types,ability:d.ab,item:d.item,status:d.status,grounded:grounded(d,1-i)},
  field:{weather:c.r.weather,terrain:c.r.terrain,sr:s.sr,spikes:s.spikes,leechSeed:s.leechSeed,saltCure:s.saltCure,ingrain:s.ingrain,curse:s.curse,binding:s.binding,aquaRing:s.aquaRing}});}
function chanceText(p){return p<0.0001?'<0.01':p>0.9999?'>99.99':String(Math.round(p*10000)/100);}
function joinList(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' '+tr('and')+' '+a[a.length-1];}
function koText(c,i,j){if(/^(Super Fang|Ruination|Nature's Madness)$/.test(st.mon[i].mv[j].n))return tr('it halves the HP left, so it cannot knock out on its own');
 var k=knockOut(c,i,j);if(!k.n)return tr('no knock out within 9 turns');
 var head=k.sure?(k.n===1?tr('guaranteed OHKO'):tr('guaranteed {0}HKO',[k.n])):k.n>4?tr('possible {0}HKO',[k.n]):k.n===1?tr('{0}% chance to OHKO',[chanceText(k.p)]):tr('{0}% chance to {1}HKO',[chanceText(k.p),k.n]);
 var after=k.hazards.map(function(x){return tr(x)}).concat(k.effects.map(function(e){return tr(e.k,e.a)}));
 return head+(after.length?' '+tr('after {0}',[joinList(after)]):'');}
/* everything the result box shows for one move */
function detail(c,i,j){var state=moveState(c,i,j),m=st.mon[i].mv[j],head=c.p[i].name+' '+(m.n||'')+' vs. '+c.p[1-i].name;
 if(state!=='ok')return{ok:false,desc:m.n?head:'',text:tr(WHY[state])};
 var o=c.out[i][j],max=c.p[1-i].maxHP,lo=o.damage[0],hi=o.damage[o.damage.length-1],range=lo+'-'+hi+' ('+pct(lo,max)+' - '+pct(hi,max)+'%)',ko=koText(c,i,j),
  rolls=o.parts.length>1?o.parts.map(function(r,n){return tr('Hit {0}',[n+1])+': ('+r.join(', ')+')'}).join(' · '):'('+o.parts[0].join(', ')+')';
 return{ok:true,desc:o.description,range:range,ko:ko,rolls:rolls,short:pct(lo,max)+' - '+pct(hi,max)+'%'};}
function listText(c,i,j){var s=moveState(c,i,j);if(s==='empty'||s==='unknown'||s==='unsupported')return'—';var o=c.out[i][j],max=c.p[1-i].maxHP;
 if(s!=='ok')return'0%';return pct(o.damage[0],max)+' - '+pct(o.damage[o.damage.length-1],max)+'%';}
/* the selected move; while it is empty the first move that does damage takes its place */
function selected(c){var s=st.sel;if(st.mon[s[0]].mv[s[1]].n)return s;
 for(var i=0;i<2;i++)for(var j=0;j<4;j++)if(moveState(c,i,j)==='ok')return[i,j];return s;}

/* ---------- results ---------- */
var lastText='';
function drawResults(){var box=$i('calcResults'),bar=$i('calcBar'),c=compute(),act=document.activeElement,key=act&&box.contains(act)?(act.dataset.sel?'[data-sel="'+act.dataset.sel+'"]':act.dataset.act?'[data-act="'+act.dataset.act+'"]':''):'';
 lastText='';
 [0,1].forEach(function(i){drawBattle(c,i)});
 $i('calcNow').textContent=c?nowText(c):'';
 if(!c){box.innerHTML='<p class="mu">'+esc(tr('Choose two Pokémon and their moves to see the damage.'))+'</p>';bar.hidden=true;return;}
 var sel=selected(c),d=detail(c,sel[0],sel[1]);
 var cols=[0,1].map(function(i){return '<div class="cr-side" role="group" aria-label="'+esc(tr('{0}’s moves',[c.p[i].name]))+'"><p class="cr-h">'+esc(tr('{0}’s moves',[c.p[i].name]))+'</p>'+[0,1,2,3].map(function(j){var m=st.mon[i].mv[j],on=sel[0]===i&&sel[1]===j;
   return '<button type="button" class="cr-mv" data-sel="'+i+','+j+'" aria-pressed="'+on+'"><span>'+esc(m.n||tr('Move {0}',[j+1]))+'</span><b>'+listText(c,i,j)+'</b></button>';}).join('')+'</div>';}).join('');
 var main=d.ok?'<p class="cr-desc">'+esc(d.desc+': '+d.range+' -- '+d.ko)+'</p><p class="cr-rolls mu">'+esc(d.rolls)+'</p>':'<p class="cr-desc">'+(d.desc?esc(d.desc)+': ':'')+esc(d.text)+'</p>';
 var m=st.mon[sel[0]].mv[sel[1]],can=isMove(m.n)&&!MV[m.n].unsupported&&moveCat(m)!=='Status';
 var acts='<div class="tools">'+(d.ok?'<button type="button" class="mini" data-act="copy">'+esc(tr('📋 Copy result'))+'</button>':'')+
  (can?'<button type="button" class="mini" data-act="evsurv">'+esc(tr('EV Builder: survive this move with {0}',[c.p[1-sel[0]].name]))+'</button><button type="button" class="mini" data-act="evko">'+esc(tr('EV Builder: get this KO with {0}',[c.p[sel[0]].name]))+'</button>':'')+'</div>';
 box.innerHTML='<div class="cr-cols">'+cols+'</div><div class="cr-main" role="status">'+main+'</div>'+acts;
 if(d.ok){lastText=d.desc+': '+d.range+' -- '+d.ko;bar.innerHTML='<b>'+esc(m.n)+'</b> '+esc(d.short)+'<span> · '+esc(d.ko)+'</span>';}else bar.innerHTML=m.n?'<b>'+esc(m.n)+'</b> '+esc(d.text):'';
 bar.hidden=!bar.innerHTML;
 if(key){var el=box.querySelector(key);if(el)el.focus({preventScroll:true});}}
function nowText(c){var w=keys(WE).indexOf(c.r.weather),t=keys(TE).indexOf(c.r.terrain),p=[];
 if(st.we==='auto')p.push(tr('weather: {0}',[tr(w>0?WE[w][1]:WE[1][1])]));if(st.te==='auto')p.push(tr('terrain: {0}',[tr(t>0?TE[t][1]:TE[1][1])]));
 return p.length?tr('Auto now means {0}.',[p.join(', ')]):'';}
/* speed and boosts as they are in battle (Intimidate, Defiant, Tailwind, paralysis…) */
function drawBattle(c,i){var el=$i('calcBattle'+i);if(!el)return;if(!c){el.textContent='';return;}
 var p=c.p[i],speed=i?c.r.oppSpeed:c.r.mySpeed,diff=BOOSTS.filter(function(k){return p.boosts[k]!==st.mon[i].bo[k]}).map(function(k){var v=Math.max(-6,Math.min(6,p.boosts[k]));return STATS.filter(function(s){return s[0]===k})[0][1]+' '+(v>0?'+':'')+v});
 el.textContent=tr('Speed in battle: {0}',[speed])+(diff.length?' · '+tr('Boosts in battle: {0}',[diff.join(', ')]):'');}

/* ---------- Pokémon panel ---------- */
function option(v,label,cur){return '<option value="'+esc(v)+'"'+(String(v)===String(cur)?' selected':'')+'>'+esc(label)+'</option>';}
function select(cf,i,list,cur,label,extra){return '<select data-cf="'+cf+'" aria-label="'+esc(tr('{0}, Pokémon {1}',[label,i+1]))+'"'+(extra||'')+'>'+list.map(function(x){return option(x[0],x[1],cur)}).join('')+'</select>';}
function field_(label,html){return '<div><label>'+esc(label)+'</label>'+html+'</div>';}
function setOptions(m){var h=option('',tr('— choose —'),'')+option('blank',tr('Blank set'),'');
 if(U.metaFor(m.sp))h+=option('meta',tr('Most used set'),'');
 /* once a Pokémon is chosen, only the saved sets of that Pokémon (any of its forms) are offered; before that, all */
 var key=isMon(m.sp)?T.baseKey(m.sp):'';
 window.TEAMUI.list().forEach(function(t,ti){var mine=t.slots.filter(function(s){return !key||T.baseKey(s.name)===key});if(mine.length)h+='<optgroup label="'+esc(t.label)+'">'+mine.map(function(s){return option('t:'+ti+':'+s.i,s.name,'')}).join('')+'</optgroup>';});return h;}
function acInput(cf,i,kind,value,label,extra){return '<input class="ac" data-ac="'+kind+'" data-cf="'+cf+'" value="'+esc(value)+'" aria-label="'+esc(tr('{0}, Pokémon {1}',[label,i+1]))+'" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+esc(label)+'"'+(extra||'')+'>';}
function moveRow(m,x,i,j){var d=isMove(x.n)?MV[x.n]:null,name=acInput('mv'+j,i,'tmove',x.n,tr('Move {0}',[j+1]),' data-sp="'+esc(m.sp)+'"');
 if(!d)return '<div class="cm-move">'+name+'</div>';
 var hr=d.hitRange,label=tr('Move {0}',[j+1]),hits='';
 if(hr&&hr.length===2){var l=[];for(var n=hr[0];n<=hr[1];n++)l.push([n,tr('{0} hits',[n])]);hits=select('hits'+j,i,l,x.hits||3,label+' · '+tr('Number of hits'));}
 return '<div class="cm-move">'+name+'<div class="cm-opts"><input type="number" min="0" max="999" inputmode="numeric" data-cf="bp'+j+'" value="'+(x.bp||d.bp)+'" aria-label="'+esc(tr('{0}, Pokémon {1}',[label+' · '+tr('Power'),i+1]))+'" title="'+esc(tr('Power'))+'">'+
  select('ty'+j,i,A.TYPES.map(function(t){return[t,tr(t)]}),x.ty||d.type,label+' · '+tr('Type'))+select('cat'+j,i,CATS.map(function(c){return[c[0],tr(c[1])]}),x.cat||d.category,label+' · '+tr('Category'))+hits+
  '<label class="tg"><input type="checkbox" data-cf="crit'+j+'"'+(x.crit?' checked':'')+'><span>'+esc(tr('Crit'))+'</span></label></div></div>';}
function hpBlock(m,i){var max=maxHP(m),cur=curHP(m);
 return '<div class="cm-hp"><label>'+esc(tr('Current HP'))+'</label><div class="cm-hp-row"><input type="number" min="1" max="'+max+'" inputmode="numeric" data-cf="cur" value="'+cur+'" aria-label="'+esc(tr('{0}, Pokémon {1}',[tr('Current HP'),i+1]))+'"><span>/ <b data-v="max">'+max+'</b></span><input type="number" min="1" max="100" inputmode="numeric" data-cf="curp" value="'+Math.round(cur*100/max)+'" aria-label="'+esc(tr('{0}, Pokémon {1}',[tr('Current HP in %'),i+1]))+'"><span>%</span></div><input type="range" min="1" max="'+max+'" data-cf="curr" value="'+cur+'" aria-label="'+esc(tr('{0}, Pokémon {1}',[tr('Current HP'),i+1]))+'"></div>';}
function total(m){return STATS.reduce(function(t,k){return t+m.pts[k[0]]},0);}
function statValue(m,k){var b=DEX[m.sp].bs[k];return k==='hp'?A.hpOf(b,m.pts[k]):A.statOf(b,m.pts[k],m.na,k);}
function statTable(m,i){return '<div class="stats cm-stats"><div class="st-h"><span>'+esc(tr('Stat Points'))+'</span><span class="st-tot'+(total(m)>66?' bad':'')+'">'+total(m)+'/66</span></div><div class="st-row st-lab"><span></span><span>'+esc(tr('Base'))+'</span><span>'+esc(tr('Points'))+'</span><span>'+esc(tr('Stat'))+'</span><span>'+esc(tr('Boost'))+'</span></div>'+
 STATS.map(function(k,n){return '<div class="st-row s'+n+'"><span>'+k[1]+'</span><span class="mu">'+DEX[m.sp].bs[k[0]]+'</span><input type="number" min="0" max="32" inputmode="numeric" data-cf="p_'+k[0]+'" value="'+(m.pts[k[0]]||'')+'" placeholder="0" aria-label="'+esc(tr('{0}, Pokémon {1}',[k[1]+' '+tr('Stat Points'),i+1]))+'"><b data-v="'+k[0]+'">'+statValue(m,k[0])+'</b>'+
  (k[0]==='hp'?'<span></span>':select('bo_'+k[0],i,U.BO,m.bo[k[0]],k[1]+' '+tr('Boost')))+'</div>';}).join('')+'<p class="mu cm-battle" id="calcBattle'+i+'"></p></div>';}
function panel(i){var m=st.mon[i],d=isMon(m.sp)?DEX[m.sp]:null,title='<h2 id="calcH'+i+'">'+esc(tr('Pokémon {0}',[i+1]))+'</h2>';
 var id='<div class="cm-id">'+(d?'<span class="av big" data-ini="'+esc(m.sp[0])+'">'+U.spriteImg(m.sp,'big','')+'</span>':'')+'<div class="cm-name">'+acInput('sp',i,'mon',m.sp,'Pokémon')+(d?'<div class="tys">'+U.typeChips(m.sp)+'</div>':'')+'</div></div>'+
  field_(tr('Load a set'),'<select data-cf="load" aria-label="'+esc(tr('{0}, Pokémon {1}',[tr('Load a set'),i+1]))+'">'+setOptions(m)+'</select>');
 var io='<details class="fld"><summary>'+esc(tr('Import / export (Pokémon Showdown text)'))+'</summary><textarea data-cf="text" rows="7" spellcheck="false" autocomplete="off" aria-label="'+esc(tr('{0}, Pokémon {1}',[tr('Set text'),i+1]))+'"></textarea><div class="tools"><button type="button" class="mini" data-act="import">'+esc(tr('Load this text'))+'</button>'+(d?'<button type="button" class="mini" data-act="export">'+esc(tr('📋 Copy set'))+'</button>':'')+'</div><p class="mu" data-msg role="status"></p></details>';
 if(!d)return title+id+io;
 var forms=formsOf(m.sp),locked=!!LOCK_ITEM_LOOKUP[m.sp],items=U.itemList.slice();if(m.it&&items.indexOf(m.it)<0)items.push(m.it);
 return title+id+(forms.length>1?field_(tr('Forme'),select('forme',i,forms.map(function(f){return[f,f]}),m.sp,tr('Forme'))):'')+statTable(m,i)+
  '<div class="g2">'+field_(tr('Nature'),select('na',i,Object.keys(NATURES).sort().map(function(n){return[n,U.natLab(n)]}),m.na,tr('Nature')))+
  field_(tr('Ability'),'<select data-cf="ab" aria-label="'+esc(tr('{0}, Pokémon {1}',[tr('Ability'),i+1]))+'">'+U.abOpts(m.sp,m.ab,true)+'</select>')+
  field_(tr('Item'),select('it',i,[['',tr('(no item)')]].concat(items.map(function(x){return[x,x]})),m.it,tr('Item'),locked?' disabled':''))+
  field_(tr('Status'),select('st',i,U.STA.map(function(s){return[s,tr(s)]}),m.st,tr('Status')))+'</div>'+
  (m.st==='Badly Poisoned'?field_(tr('Turns badly poisoned'),select('tox',i,[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].map(function(n){return[n,String(n)]}),m.tox,tr('Turns badly poisoned'))):'')+
  U.sitBlock(m.ab,m.abOn,m.fainted,{on:'data-cf="abOn"',fa:'data-cf="fainted"'})+
  (m.sp==='Dondozo'?'<div class="sit"><label class="ck"><input type="checkbox" data-cf="cm"'+(m.cm?' checked':'')+'> '+esc(tr('Tatsugiri is in its mouth (Commander): +2 in every stat, and spread moves hit it as a single target'))+'</label></div>':'')+
  (m.ab==='Intimidate'?'<div class="sit"><label class="ck"><input type="checkbox" data-cf="inti"'+(m.inti?' checked':'')+'> '+esc(tr('Intimidate lowers the other Pokémon’s Attack'))+'</label></div>':'')+
  hpBlock(m,i)+'<div class="cm-moves"><label>'+esc(tr('Moves'))+'</label>'+m.mv.map(function(x,j){return moveRow(m,x,i,j)}).join('')+'</div>'+io+
  '<div class="cm-send"><label>'+esc(tr('Save to team'))+'</label><div class="cm-save"><select data-cf="dest" aria-label="'+esc(tr('{0}, Pokémon {1}',[tr('Save to team'),i+1]))+'">'+window.TEAMUI.destinations(m.sp,m.link)+'</select><button type="button" class="mini" data-act="saveteam">'+esc(tr('Save'))+'</button></div><button type="button" class="add" data-act="toev">'+esc(tr('Use {0} in the EV Builder',[m.sp]))+'</button></div>';}

/* ---------- field panel ---------- */
function seg(cf,list,cur,label){return '<fieldset class="seg"><legend>'+esc(label)+'</legend>'+list.map(function(x){return '<label class="tg"><input type="radio" name="calc-'+cf+'" data-cf="'+cf+'" value="'+x[0]+'"'+(cur===x[0]?' checked':'')+'><span>'+esc(tr(x[1]))+'</span></label>'}).join('')+'</fieldset>';}
function toggle(cf,on,label){return '<label class="tg"><input type="checkbox" data-cf="'+cf+'"'+(on?' checked':'')+'><span>'+esc(label)+'</span></label>';}
function fieldPanel(){return '<h2>'+esc(tr('Field'))+'</h2>'+seg('fmt',FORMATS,st.fmt,tr('Format'))+seg('te',TE,st.te,tr('Terrain'))+seg('we',WE,st.we,tr('Weather'))+'<p class="mu" id="calcNow"></p>'+
 '<div class="seg">'+toggle('aura',st.aura,'Fairy Aura')+toggle('grav',st.grav,tr('Gravity'))+'</div><div class="cf-sides">'+[0,1].map(function(i){var s=st.side[i];
  return '<fieldset class="cf-side" data-side="'+i+'"><legend>'+esc(tr('Pokémon {0} side',[i+1]))+'</legend>'+SIDE.map(function(x){return toggle('sd_'+x[0],s[x[0]],tr(x[1]))}).join('')+
   '<label>'+esc(tr('Spikes'))+'</label><select data-cf="spikes" aria-label="'+esc(tr('{0}, Pokémon {1}',[tr('Spikes'),i+1]))+'">'+[0,1,2,3].map(function(n){return option(n,String(n),s.spikes)}).join('')+'</select></fieldset>';}).join('')+'</div>'+
 '<div class="tools"><button type="button" class="mini" data-act="swap">'+esc(tr('⇄ Swap the Pokémon'))+'</button><button type="button" class="mini" data-act="reset">'+esc(tr('↺ Reset calculator'))+'</button><span class="mu toolmsg" role="status" aria-live="polite"></span></div>';}

function drawPanel(i){var el=$i('calcMon'+i),open=el.querySelector('details'),was=open&&open.open;el.innerHTML=panel(i);if(was)el.querySelector('details').open=true;
 el.style.setProperty('--c1',isMon(st.mon[i].sp)?U.TYC[DEX[st.mon[i].sp].t1]:'var(--bd)');}
function drawAll(){drawPanel(0);drawPanel(1);$i('calcField').innerHTML=fieldPanel();drawResults();}
/* redraw one panel without losing the focused field (the change event fires before the focus moves on) */
function redraw(i){setTimeout(function(){var el=$i('calcMon'+i),a=document.activeElement,key=a&&el.contains(a)?a.dataset.cf||'':'';drawPanel(i);if(key){var f=el.querySelector('[data-cf="'+key+'"]');if(f)f.focus({preventScroll:true});}drawResults();},0);}
function sideOf(t){var b=t.closest('.calc-mon,.cf-side');return b?+b.dataset.side:-1;}
function canon(list,v){var q=v.trim().toLowerCase();for(var i=0;i<list.length;i++)if(list[i].toLowerCase()===q)return list[i];return v.trim();}

/* typing a number updates the result at once, without redrawing the panel */
function liveNumber(t,cf,i){var m=st.mon[i],box=$i('calcMon'+i);
 if(cf.slice(0,2)==='p_'){m.pts[cf.slice(2)]=int(t.value,0,32,0);box.querySelector('[data-v="'+cf.slice(2)+'"]').textContent=statValue(m,cf.slice(2));var tot=box.querySelector('.st-tot');tot.textContent=total(m)+'/66';tot.classList.toggle('bad',total(m)>66);if(cf==='p_hp')showHP(m,box,null);return true;}
 if(cf==='cur'||cf==='curr'||cf==='curp'){if(t.value==='')return false;var max=maxHP(m),v=cf==='curp'?Math.max(1,Math.round(max*int(t.value,1,100,100)/100)):int(t.value,1,max,max);m.cur=v>=max?0:v;showHP(m,box,t);return true;}
 if(cf.slice(0,2)==='bp'){var j=+cf.slice(2),d=MV[m.mv[j].n],bp=int(t.value,0,999,0);m.mv[j].bp=d&&bp===d.bp?0:bp;return true;}
 return false;}
function showHP(m,box,typing){var max=maxHP(m),cur=curHP(m),set=function(cf,v){var f=box.querySelector('[data-cf="'+cf+'"]');if(f&&f!==typing)f.value=v;};
 box.querySelector('[data-v="max"]').textContent=max;box.querySelector('[data-cf="cur"]').max=max;box.querySelector('[data-cf="curr"]').max=max;set('cur',cur);set('curr',cur);set('curp',Math.round(cur*100/max));}

$i('viewCalc').addEventListener('input',function(e){var t=e.target,cf=t.dataset.cf,i=sideOf(t);if(!cf||i<0||!isMon(st.mon[i].sp))return;if(liveNumber(t,cf,i)){save();drawResults();}});
$i('viewCalc').addEventListener('change',function(e){var t=e.target,cf=t.dataset.cf;if(!cf||cf==='text'||cf==='dest')return;
 var on=t.checked,v=t.value,i=sideOf(t);
 if(cf==='fmt'||cf==='te'||cf==='we')st[cf]=v;
 else if(cf==='aura'||cf==='grav')st[cf]=on;
 else if(i<0)return;
 else if(cf.slice(0,3)==='sd_')st.side[i][cf.slice(3)]=on;
 else if(cf==='spikes')st.side[i].spikes=+v;
 else{var m=st.mon[i];
  if(cf==='sp'){var n=canon(Object.keys(DEX),v);if(n===m.sp)return;
   /* a half-typed or cleared name keeps the rest of the set: only a different Pokémon starts a new one */
   if(isMon(n)&&n!==m.of){st.mon[i]=newSpecies(n);}else{m.of=m.of||(isMon(m.sp)?m.sp:'');m.sp=n;}save();redraw(i);return;}
  if(cf==='load'){loadChoice(i,v);return;}
  if(cf==='forme'){changeForme(m,v);save();redraw(i);return;}
  if(cf==='na'||cf==='ab'||cf==='it'||cf==='st'){m[cf]=v;if(cf==='ab'){m.abOn=false;m.fainted=0;}save();redraw(i);return;}
  if(cf==='tox')m.tox=+v;else if(cf==='abOn'||cf==='inti'||cf==='cm')m[cf]=on;else if(cf==='fainted')m.fainted=+v;
  else if(cf.slice(0,3)==='bo_')m.bo[cf.slice(3)]=+v;
  else if(cf.slice(0,2)==='mv'){var j=+cf.slice(2),name=canon(Object.keys(MV),v);if(name!==m.mv[j].n){m.mv[j]=blankMove();m.mv[j].n=name;
   /* the result on screen stays where it is; the new move is shown only if there was none */
   if(isMove(name)&&!st.mon[st.sel[0]].mv[st.sel[1]].n)st.sel=[i,j];}save();redraw(i);return;}
  else if(cf.slice(0,4)==='crit')m.mv[+cf.slice(4)].crit=on;
  else if(cf.slice(0,4)==='hits')m.mv[+cf.slice(4)].hits=+v;
  else if(cf.slice(0,2)==='ty'){var x=m.mv[+cf.slice(2)];x.ty=MV[x.n]&&MV[x.n].type===v?'':v;}
  else if(cf.slice(0,3)==='cat'){var y=m.mv[+cf.slice(3)];y.cat=MV[y.n]&&MV[y.n].category===v?'':v;}
  else{ /* number fields: show the value that was kept */
   if(cf.slice(0,2)==='p_')t.value=m.pts[cf.slice(2)]||'';else if(cf==='cur'||cf==='curp'||cf==='curr')showHP(m,$i('calcMon'+i),null);else if(cf.slice(0,2)==='bp'){var z=m.mv[+cf.slice(2)];t.value=z.bp||MV[z.n].bp;}return;}}
 save();drawResults();});

function loadChoice(i,v){if(!v)return;var m=st.mon[i],set=null,link=null;
 if(v==='blank'){st.mon[i]=newSpecies(m.sp);save();redraw(i);return;}
 if(v==='meta'){var meta=U.metaFor(m.sp);if(!meta)return;var s=U.metaSet(meta);set={sp:m.sp,ab:s.ab,it:s.it,na:meta.na&&meta.na.length?meta.na[0][0]:'',mv:meta.mv.slice(0,4),pts:m.pts};
  U.notify(tr('Most used set loaded. Stat Points are not filled in, so those stay as you set them.'));}
 else{var p=v.split(':');set=window.TEAMUI.get(+p[1],+p[2]);link={t:+p[1],s:+p[2]};}
 var o=fromSet(set);if(!o)return;o.link=link;st.mon[i]=o;st.sel=[i,0];save();redraw(i);}

/* ---------- send to the EV Builder ---------- */
/* what the EV Builder has no field for: listed so that a different number there is no surprise */
function notCarried(kind,a,d,x){var out=[],A_=st.mon[a],D=st.mon[d],sa=st.side[a],sd=st.side[d];
 if(st.fmt==='s')out.push(tr('Singles'));if(st.grav)out.push(tr('Gravity'));if(st.aura)out.push('Fairy Aura');
 if(x.bp||x.ty||x.cat)out.push(tr('the changed power, type or category of the move'));
 if(sd.protect)out.push(tr('Protect'));if(sa.steelySpirit)out.push(tr('Steely Spirit'));if(sa.charge)out.push(tr('Charge'));
 if(sd.sr||sd.spikes||sd.leechSeed||sd.saltCure||sd.curse||sd.binding||sd.ingrain||sd.aquaRing)out.push(tr('hazards and end-of-turn effects'));
 if(curHP(A_)<maxHP(A_))out.push(tr('the attacker’s current HP'));if(kind==='surv'&&curHP(D)<maxHP(D))out.push(tr('your current HP'));
 if(kind==='surv'&&A_.pts.sp&&/^(Gyro Ball|Electro Ball)$/.test(x.n))out.push(tr('the opponent’s Speed points'));
 if((A_.ab==='Intimidate'&&!A_.inti)||(D.ab==='Intimidate'&&!D.inti))out.push(tr('Intimidate switched off'));
 return out;}
function toEV(kind){var c=compute();if(!c)return;var sel=selected(c),a=sel[0],d=1-a,x=st.mon[a].mv[sel[1]],A_=st.mon[a],D=st.mon[d];
 if(!isMove(x.n)||MV[x.n].unsupported||moveCat(x)==='Status')return;
 var mine=kind==='surv'?d:a,foe=1-mine,cat=moveCat(x),atk=x.n==='Body Press'?'df':cat==='Special'?'sa':'at',def=cat==='Special'&&!MV[x.n].dealsPhysicalDamage?'sd':'df';
 var f={weather:st.we,terrain:st.te};['L','R'].forEach(function(s,n){var from=n===0?mine:foe;['tailwind','reflect','lightScreen','auroraVeil','helpingHand','friendGuard'].forEach(function(k){if(st.side[from][k])f[k+s]=true;});});
 var o=st.mon[foe],goal={sp:o.sp,ab:o.ab,it:o.it,na:o.na,st:o.st,mv:x.n,crit:x.crit,hits:x.hits,f:f};
 if(kind==='surv'){goal.spA=A_.pts[atk];goal.bo=A_.bo[atk];goal.db=D.bo.df;goal.sb=D.bo.sd;goal.abOn=A_.abOn;goal.fainted=A_.fainted;}
 else{goal.hp=D.pts.hp;goal.df=D.pts.df;goal.sd=D.pts.sd;goal.bo=D.bo[def];goal.mbo=A_.bo[atk];goal.pct=Math.ceil(curHP(D)*100/maxHP(D));}
 U.ev.goal(kind,toSet(mine),goal,notCarried(kind,a,d,x));}

$i('viewCalc').addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;
 if(b.dataset.sel){var p=b.dataset.sel.split(',');st.sel=[+p[0],+p[1]];save();drawResults();return;}
 var act=b.dataset.act;if(!act)return;var i=sideOf(b);
 if(act==='copy'){if(lastText)U.copy(lastText,tr('Result copied.'));}
 else if(act==='evsurv'||act==='evko')toEV(act.slice(2));
 else if(act==='swap'){st.mon.reverse();st.side.reverse();st.sel=[1-st.sel[0],st.sel[1]];save();drawAll();$i('calcField').querySelector('[data-act="swap"]').focus();}
 else if(act==='reset'){if(!confirm(tr('Reset both Pokémon and the field?')))return;st=blankState();save();drawAll();$i('calcField').querySelector('[data-act="reset"]').focus();}
 else if(act==='export'){var m=st.mon[i],text=U.showdownSet({name:m.sp,item:m.it,ability:m.ab,nature:m.na,S:m.pts,moves:toSet(i).mv.filter(Boolean)});$i('calcMon'+i).querySelector('textarea').value=text;U.copy(text,tr('Set copied.'));}
 else if(act==='import'){var box=$i('calcMon'+i),raw=box.querySelector('textarea').value.replace(/\r/g,'').trim().split(/\n\s*\n/)[0]||'',r=U.parseShowdownSet(raw),msg=box.querySelector('[data-msg]');
  if(!r.name){msg.textContent=r.warn[0]||tr('I could not read a Pokémon.');return;}
  /* Mega Stones are not in the item list the set reader knows: take them from the first line */
  var first=raw.split('\n')[0],stone=first.indexOf(' @ ')>=0?first.slice(first.lastIndexOf(' @ ')+3).trim():'';if(!r.item&&U.items.indexOf(stone)>=0){r.item=stone;r.warn=r.warn.filter(function(w){return w.indexOf('“'+stone+'”')<0});}
  st.mon[i]=fromSet({sp:r.name,it:r.item,ab:r.ability,na:r.nature,mv:r.moves,pts:r.ev});st.sel=[i,0];save();drawPanel(i);drawResults();var det=box.querySelector('details');det.open=true;det.querySelector('[data-msg]').textContent=[tr('Filled {0}.',[st.mon[i].sp])].concat(r.warn).join(' ');det.querySelector('[data-act="import"]').focus();}
 else if(act==='saveteam'){var el=$i('calcMon'+i),res=window.TEAMUI.save(el.querySelector('[data-cf="dest"]').value,toSet(i));if(!res)return;st.mon[i].link=res.link;save();drawPanel(0);drawPanel(1);drawResults();U.notify(res.message);$i('calcMon'+i).querySelector('[data-act="saveteam"]').focus();}
 else if(act==='toev')U.ev.receive(toSet(i),'calc');});

/* ---------- used by the other tools ---------- */
window.CALCUI={
 /* puts one Pokémon in panel i (0 or 1) */
 load:function(i,set,link){var m=fromSet(set);if(!m)return false;m.link=link||null;st.mon[i]=m;st.sel=[i,0];save();drawAll();return true;},
 /* a whole situation: {p1, p2, field:{weather, terrain, side:[{…},{…}]}, sel:[side, move]} */
 open:function(cfg){var a=fromSet(cfg.p1),b=fromSet(cfg.p2);if(!a||!b)return false;var n=blankState(),f=cfg.field||{};n.mon=[a,b];
  n.we=pick(keys(WE),f.weather,'auto');n.te=pick(keys(TE),f.terrain,'auto');[0,1].forEach(function(i){var s=f.side&&f.side[i]||{};SIDE.forEach(function(x){n.side[i][x[0]]=!!s[x[0]]});});
  n.sel=cfg.sel||[0,0];st=n;save();drawAll();return true;},
 empty:function(i){return !isMon(st.mon[i].sp);}
};
try{var raw=window.localStorage.getItem(KEY),c=raw&&clean(JSON.parse(raw));if(c)st=c;}catch(e){}
U.onLang.push(drawAll);U.onStats.push(drawAll);U.onView.push(function(v){if(v==='calc')drawAll();});
U.backup.push({id:'calc',
 get:function(){return JSON.parse(JSON.stringify(st));},
 clean:clean,
 describe:function(x){var n=x.mon.map(function(m){return m.sp}).filter(isMon);return n.length?tr('Calculator: {0}',[n.join(', ')]):tr('Calculator: no Pokémon');},
 set:function(x){st=x;save();drawAll();}});
drawAll();
})();
