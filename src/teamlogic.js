/* ---------- Teambuilding: partner suggestions and resistance finder (no DOM access) ---------- */
/* A team is {slots:[{sp,it,ab,na,mv:[4],pts:{hp..}}]}. Every candidate gets three sub-scores from 0 to 1:
   meta (how often it is on the same teams), type (shared weaknesses it covers, types its own-type attacks add)
   and roles (useful moves the team does not have yet). */
(function(G){
'use strict';
function N_(s){return s;}
var DEX=G.POKEDEX_CHAMPIONS,MV=G.MOVES_CHAMPIONS,LOCK=G.LOCK_ITEM_LOOKUP,LS=G.LEARNSETS,MN=G.MOVE_NAMES,TD={},TYPES=G.ENG.TYPES,te=G.ENG.te,ATE=G.ENG.ATE,IGN=G.ENG.IGN;
var WEIGHTS={meta:.35,type:.30,roles:.15};
var ROLES=[
 {id:'speed',w:1,mv:['Tailwind','Trick Room','Icy Wind','Electroweb','Thunder Wave'],why:N_('Adds speed control ({0}), which your team does not have')},
 {id:'fakeout',w:.8,mv:['Fake Out'],why:N_('Brings {0}, which your team does not have')},
 {id:'redirect',w:.7,mv:['Follow Me','Rage Powder'],why:N_('Can draw attacks away from its partners ({0})')},
 {id:'intimidate',w:.6,mv:[],ab:['Intimidate'],why:N_('Brings {0}, which your team does not have')},
 {id:'disrupt',w:.4,mv:['Taunt','Encore','Spore','Will-O-Wisp','Snarl','Parting Shot'],why:N_('Adds a way to disrupt opponents ({0})')}
];
var SETUP=['Swords Dance','Nasty Plot','Dragon Dance','Calm Mind','Quiver Dance','Bulk Up','Shell Smash','Trick Room'];
/* moves that also hit the partner next to the user */
var ALLY={Earthquake:'Ground',Bulldoze:'Ground',Surf:'Water',Discharge:'Electric','Lava Plume':'Fire','Sludge Wave':'Poison'};
var IMMUNE={Levitate:'Ground',Eelevate:'Ground','Earth Eater':'Ground','Flash Fire':'Fire','Well-Baked Body':'Fire','Water Absorb':'Water','Storm Drain':'Water','Dry Skin':'Water','Volt Absorb':'Electric','Lightning Rod':'Electric','Motor Drive':'Electric','Sap Sipper':'Grass'};
var HALF={'Thick Fat':['Fire','Ice'],Heatproof:['Fire'],'Water Bubble':['Fire'],'Purifying Salt':['Ghost']};

var META_BY={},DATA=null,IX={},PROF={};
function setData(d){DATA=d||null;IX={};PROF={};if(DATA)DATA.mons.forEach(function(n,i){IX[n]=i;});}
/* the usage tables change with the regulation and the source chosen */
function reload(){TD=G.TDATA||{};META_BY={};(G.META||[]).forEach(function(m){META_BY[m.n]=m;});setData(G.TEAMDATA);}
reload();

/* own keys only: typed or stored text like "constructor" is not a Pokémon or a move */
function has(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function isMega(n){return /^Mega /.test(n);}
function megaBase(n){return n.replace(/^Mega /,'').replace(/ [XYZ]$/,'');}
/* Species Clause: forms of the same species cannot share a team */
function baseKey(n){var b=isMega(n)?megaBase(n):n;return b==='Kommo-o'?b:b.split('-')[0];}
/* the Pokémon the slot really is in battle: a Mega Stone turns it into its Mega form */
function effName(sp,it){if(!has(DEX,sp)||isMega(sp)||!it)return sp;
 for(var m in LOCK){if(LOCK[m]===it&&DEX[m]&&(megaBase(m)===sp||(m==='Mega Floette'&&sp==='Floette-Eternal')||(/^Meowstic/.test(sp)&&m===(sp==='Meowstic-F'?'Mega Meowstic-F':'Mega Meowstic-M'))))return m;}return sp;}
function types(n){var d=DEX[n];return [d.t1,d.t2].filter(Boolean);}
/* what an ability does to the damage of a type or of a move, immunities apart. Fluffy doubles Fire damage; Fluffy and Aura
   Guard halve contact damage, Punk Rock halves sound damage, so a Fire contact move on Fluffy stays as it was. A type on its own counts as a move without
   contact */
function abilityFactor(ab,type,contact,sound){var x=has(HALF,ab)&&HALF[ab].indexOf(type)>=0?.5:1;
 if(type==='Fire'){if(ab==='Dry Skin')x*=1.25;if(ab==='Fluffy')x*=2;}
 if(contact&&(ab==='Fluffy'||ab==='Aura Guard'))x*=.5;
 if(sound&&ab==='Punk Rock')x*=.5;return x;}
function mult(atk,ty,ab){if(has(IMMUNE,ab)&&IMMUNE[ab]===atk)return 0;return ty.reduce(function(x,t){return x*te(atk,t)},1)*abilityFactor(ab,atk);}
function isDamage(m){return has(MV,m)&&MV[m].category!=='Status';}
function canLearn(n,m){if(!has(LS,n))return false;var l=LS[n];for(var i=0;i<l.length;i++)if(MN[l[i]]===m)return true;return false;}

/* ---------- what a candidate usually brings ---------- */
function profile(n){var key=(DATA?'d':'m')+n;if(PROF[key]&&PROF[key].data===DATA)return PROF[key];
 var i=IX[n],p={mv:{},ab:{},src:'none',data:DATA};
 if(DATA&&i!==undefined&&DATA.sets[i]){p.mv=DATA.sets[i].mv;p.ab=DATA.sets[i].ab;p.src='teams';}
 else if(META_BY[n]&&META_BY[n].pc){p.mv=META_BY[n].pc.mv;p.ab=META_BY[n].pc.ab;p.src='meta';}
 var abs=DEX[n].abs;
 p.main=isMega(n)||abs.length===1?DEX[n].ab:Object.keys(p.ab).filter(function(a){return abs.indexOf(a)>=0}).sort(function(a,b){return p.ab[b]-p.ab[a]})[0]||'';
 return PROF[key]=p;}
function abShare(n,p,a){if((isMega(n)||DEX[n].abs.length===1)&&DEX[n].ab===a)return 100;return p.ab[a]||0;}
function mvShare(p,m){return p.mv[m]||0;}
/* the type a move really has once an ability changes it */
function moveType(m,ab){var v=MV[m];if(has(ATE,ab)&&v.type==='Normal')return ATE[ab];return ab==='Liquid Voice'&&v.isSound?'Water':v.type;}
/* A candidate only counts the attacks of its own types: off-type moves would let almost anything hit almost everything.
   With known sets, it must really use such an attack. */
function attackTypes(n,p){var own=types(n);if(p.src==='none')return own;
 return own.filter(function(t){return Object.keys(p.mv).some(function(m){return p.mv[m]>=30&&isDamage(m)&&moveType(m,p.main)===t})});}
function usage(n){if(TD[n])return TD[n].u;var i=IX[n];return DATA&&i!==undefined&&DATA.n?Math.round((DATA.solo[i]||0)/DATA.n*1000)/10:0;}

/* ---------- the user's team ---------- */
function members(slots){var out=[];(slots||[]).forEach(function(s){if(!s||!has(DEX,s.sp))return;var n=effName(s.sp,s.it),d=DEX[n],mv=(s.mv||[]).filter(function(m){return has(MV,m)}),
  own=s.ab||(DEX[s.sp].abs.length===1?DEX[s.sp].ab:''),ab=isMega(n)?d.ab:own;
  out.push({sp:s.sp,name:n,key:baseKey(n),types:types(n),ab:ab,abs:[ab,own].filter(Boolean),mv:mv,it:s.it||''});});return out;}
function analyse(ms){var weak={},res={},need={},total=0,covered={};
 TYPES.forEach(function(t){weak[t]=0;res[t]=0;ms.forEach(function(m){var x=mult(t,m.types,m.ab);if(x>1)weak[t]++;else if(x<1)res[t]++;});need[t]=weak[t]?Math.max(0,weak[t]-res[t]):0;total+=need[t];});
 ms.forEach(function(m){var at=m.mv.filter(isDamage).map(function(x){return moveType(x,m.ab)});if(!at.length)at=m.types;
  at.forEach(function(a){TYPES.forEach(function(d){if(te(a,d)>1)covered[d]=1;});});});
 return{weak:weak,res:res,need:need,total:total,covered:covered};}
function hasAny(ms,mv,ab){return ms.some(function(m){return mv.some(function(x){return m.mv.indexOf(x)>=0})||(ab||[]).some(function(a){return m.abs.indexOf(a)>=0})});}

function clamp(x){return Math.max(0,Math.min(1,x));}
function why(list,cat,w,text,args,warn){list.push({cat:cat,w:w,k:text,a:args||[],warn:!!warn});}

function metaScore(c,ms,R){var u=usage(c),ci=IX[c];
 if(DATA){var sum=0,n=0,best=null;ms.forEach(function(m){var mi=IX[m.name];if(mi===undefined)return;var tot=DATA.solo[mi]||0;if(!tot)return;
   var cnt=0;if(ci!==undefined){[[mi,ci],[ci,mi]].forEach(function(q){(DATA.pair[q[0]]||[]).forEach(function(e){if(e[0]===q[1])cnt=Math.max(cnt,e[1]);});});}
   var r=Math.min(1,cnt/tot);sum+=r;n++;if(!best||r>best.r)best={r:r,m:m.name};});
  if(n){var avg=sum/n,s=.75*clamp(avg/.35)+.25*clamp(u/25);
   if(best.r>=.08)why(R,'meta',s,N_('On {0}% of the teams with {1}'),[Math.round(best.r*100),best.m]);
   else if(u>=8)why(R,'meta',s*.6,N_('Used by {0}% of teams'),[u]);
   return s;}}
 var su=clamp(u/25);if(u>=5)why(R,'meta',su,N_('Used by {0}% of teams'),[u]);return su;}

function typeScore(c,p,T,R){var ab=p.main,ty=types(c),gain=0,pen=0,good=[],imm=[],bad=[];
 TYPES.forEach(function(t){var x=mult(t,ty,ab);
  if(T.need[t]&&x<1){gain+=T.need[t]*(x===0?1.25:1);(x===0?imm:good).push(t);}
  if(T.weak[t]&&x>1){pen+=(T.need[t]||.25*T.weak[t])*(x>=4?1.5:1);if(T.need[t])bad.push(t);}});
 var byNeed=function(a,b){return T.need[b]-T.need[a]},uncovered=TYPES.filter(function(d){return !T.covered[d]}),
  at=attackTypes(c,p),fresh=uncovered.filter(function(d){return at.some(function(a){return te(a,d)>1})});
 var def=clamp(.5+(gain-pen)/(T.total+2)),off=uncovered.length?clamp(fresh.length/Math.min(uncovered.length,4)):0;
 if(imm.length)why(R,'type',def+.05,N_('Immune to {0}, which your team is weak to'),[{types:imm.sort(byNeed).slice(0,3)}]);
 if(good.length)why(R,imm.length?'type2':'type',def,N_('Resists {0}, which your team is weak to'),[{types:good.sort(byNeed).slice(0,3)}]);
 if(fresh.length){var shown=fresh.slice(0,3),via=at.filter(function(a){return shown.some(function(d){return te(a,d)>1})});
  why(R,'offense',off*.6,N_('Its {0} attacks can hit {1} super effectively, which your team cannot yet'),[{types:via},{types:shown}]);}
 if(bad.length)why(R,'weak',pen,N_('Adds to your weakness to {0}'),[{types:bad.sort(byNeed).slice(0,3)}],true);
 return .75*def+.25*off;}

function roleScore(c,p,ms,R){var sum=0;
 ROLES.forEach(function(r){var mv=r.mv;
  if(hasAny(ms,mv,r.ab))return;
  var best=0,via='';mv.forEach(function(m){var s=mvShare(p,m);if(s>best){best=s;via=m;}});(r.ab||[]).forEach(function(a){var s=abShare(c,p,a);if(s>best){best=s;via=a;}});
  if(best>=25){var v=r.w*clamp(best/60);sum+=v;why(R,'role-'+r.id,v*.8,r.why,[via]);}
  else if(p.src==='none'){var l=mv.filter(function(m){return canLearn(c,m)})[0];if(l){sum+=r.w*.15;why(R,'role-'+r.id,r.w*.1,N_('Can learn {0} (no usage sets for it)'),[l]);}}});
 var red=['Follow Me','Rage Powder'].filter(function(m){return mvShare(p,m)>=25})[0];
 if(red)ms.some(function(m){var s=m.mv.filter(function(x){return SETUP.indexOf(x)>=0})[0];if(!s)return false;sum+=.5;why(R,'combo',.7,N_('{0} can protect {1} while it uses {2}'),[red,m.name,s]);return true;});
 ms.some(function(m){var a=m.mv.filter(function(x){return ALLY[x]&&mult(ALLY[x],types(c),p.main)===0})[0];if(!a)return false;sum+=.6;why(R,'ally',.8,N_('Immune to {0} from your {1}, which also hits partners'),[a,m.name]);return true;});
 var ph=0,sp=0;ms.forEach(function(m){m.mv.forEach(function(x){if(!isDamage(x))return;if(MV[x].category==='Physical')ph++;else sp++;});});
 if(ph+sp>=3){var cp=0,cs=0;Object.keys(p.mv).forEach(function(x){if(!isDamage(x))return;if(MV[x].category==='Physical')cp+=p.mv[x];else cs+=p.mv[x];});
  if(!cp&&!cs){cp=DEX[c].bs.at>DEX[c].bs.sa+15?1:0;cs=DEX[c].bs.sa>DEX[c].bs.at+15?1:0;}
  if(ph/(ph+sp)>=.75&&cs>cp){sum+=.5;why(R,'balance',.45,N_('Adds special attacks: your moves are mostly physical'));}
  if(sp/(ph+sp)>=.75&&cp>cs){sum+=.5;why(R,'balance',.45,N_('Adds physical attacks: your moves are mostly special'));}}
 return clamp(sum/2);}

/* the three strongest reasons (one per kind), plus the most important drawback */
function pickReasons(R){var seen={},good=[],bad=null;
 R.slice().sort(function(a,b){return b.w-a.w}).forEach(function(r){if(r.warn){if(!bad)bad=r;return;}if(good.length<3&&!seen[r.cat]){seen[r.cat]=1;good.push(r);}});
 return bad?good.concat([bad]):good;}

function pool(){var o={};Object.keys(TD).forEach(function(n){if(DEX[n]&&TD[n].u>=.5)o[n]=1;});if(DATA)DATA.mons.forEach(function(n){if(DEX[n])o[n]=1;});return Object.keys(o);}

function evaluate(c,ms,T){var p=profile(c),R=[],parts={};
 parts.meta=metaScore(c,ms,R);
 if(ms.length){parts.type=typeScore(c,p,T,R);parts.roles=roleScore(c,p,ms,R);}
 var sum=0,w=0;Object.keys(parts).forEach(function(k){sum+=parts[k]*WEIGHTS[k];w+=WEIGHTS[k];});
 var total=w?sum/w:0,megas=ms.filter(function(m){return isMega(m.name)}).length;
 if(isMega(c)&&megas>=2){total*=.6;why(R,'mega',3,N_('Your team already has {0} Mega Pokémon, and only one can Mega Evolve per battle'),[megas],true);}
 var reasons=pickReasons(R);
 if(!reasons.some(function(r){return !r.warn}))reasons.unshift({cat:'meta',w:0,k:N_('Used by {0}% of teams'),a:[usage(c)],warn:false});
 return{name:c,score:Math.round(total*100),parts:parts,reasons:reasons,total:total};}

function suggest(team,limit){var ms=members(team.slots),T=analyse(ms),taken={};
 ms.forEach(function(m){taken[m.key]=1;});
 var all=pool().filter(function(n){return !taken[baseKey(n)]}).map(function(n){return evaluate(n,ms,T)});
 all.sort(function(a,b){return b.total-a.total||usage(b.name)-usage(a.name)||a.name.localeCompare(b.name)});
 var out=[],seen={};for(var i=0;i<all.length&&out.length<(limit||8);i++){var k=baseKey(all[i].name);if(!seen[k]){seen[k]=1;out.push(all[i]);}}
 return out;}

/* ---------- resistance finder: which Pokémon take a list of attacks best ---------- */
/* Attackers are [{sp,ab,mv:[names]}]. Only what changes the damage by type is counted: the type chart, immunities
   from abilities, and abilities that raise or lower the damage of a type. Items, weather and terrain do not change
   the damage here; weather and terrain only set the type of Weather Ball and Terrain Pulse. */
var WEATHER={Drought:'Fire',Drizzle:'Water','Sand Stream':'Rock','Snow Warning':'Ice'},TERRAIN={'Electric Surge':'Electric','Grassy Surge':'Grass','Psychic Surge':'Psychic'};
/* moves that Damp stops */
var BOOM=/^(Self-Destruct|Explosion|Mind Blown|Misty Explosion)$/;
/* abilities that stop priority moves */
var NOPRIO={'Armor Tail':1,'Queenly Majesty':1,Dazzling:1};
/* the amount of damage of these moves ignores the type: only an immunity counts against them */
var FLAT=['Seismic Toss','Night Shade','Super Fang',"Nature's Madness",'Ruination','Counter','Mirror Coat','Metal Burst','Comeuppance','Endeavor','Final Gambit','Fissure','Sheer Cold','Horn Drill','Guillotine'];
var NOATE=/^(Judgment|Multi-Attack|Natural Gift|Revelation Dance|Techno Blast|Terrain Pulse|Weather Ball)$/;
/* the best result first: each count in turn, more immunities and resistances, fewer weaknesses */
var ORDER=['imm','immStab','res','resStab','weak','weakStab'];

/* the weather or terrain the listed attackers bring, when they agree on one */
function shared(list,table){var o={};list.forEach(function(m){if(has(table,m.ab))o[table[m.ab]]=1;});var k=Object.keys(o);return k.length===1?k[0]:'';}
function attackType(name,m,wx,tr){var own=types(m.sp);
 if(name==='Weather Ball')return m.ab==='Mega Sol'?'Fire':(has(WEATHER,m.ab)?WEATHER[m.ab]:wx)||'Normal';
 if(name==='Terrain Pulse'){var t=has(TERRAIN,m.ab)?TERRAIN[m.ab]:tr;return t&&own.indexOf('Flying')<0&&m.ab!=='Levitate'&&m.ab!=='Eelevate'?t:'Normal';}
 if(name==='Raging Bull'&&/^Tauros-Paldea/.test(m.sp))return /Aqua/.test(m.sp)?'Water':/Blaze/.test(m.sp)?'Fire':'Fighting';
 if(name==='Aura Wheel'&&/^Morpeko/.test(m.sp))return /Hangry/.test(m.sp)?'Dark':'Electric';
 if(name==='Revelation Dance'&&/^Oricorio/.test(m.sp))return own[0];
 return NOATE.test(name)?MV[name].type:moveType(name,m.ab);}
/* every attack of the list; status moves (and Struggle, which has no type) are left out */
function attacks(list){var ms=(list||[]).filter(function(m){return m&&has(DEX,m.sp)}).map(function(m){var d=DEX[m.sp];return{sp:m.sp,ab:isMega(m.sp)||d.abs.length===1?d.ab:m.ab||'',mv:m.mv||[]};}),
  wx=shared(ms,WEATHER),tr=shared(ms,TERRAIN),out={list:[],skipped:[]};
 ms.forEach(function(m,i){m.mv.forEach(function(name){if(!has(MV,name))return;if(!isDamage(name)||name==='Struggle'){out.skipped.push(name);return;}
   var type=attackType(name,m,wx,tr);
   out.list.push({mv:name,by:m.sp,i:i,type:type,stab:m.ab==='Protean'||m.ab==='Libero'||types(m.sp).indexOf(type)>=0,flat:FLAT.indexOf(name)>=0,contact:!!MV[name].makesContact&&m.ab!=='Long Reach',scrappy:m.ab==='Scrappy',mold:m.ab==='Mold Breaker'});});});
 return out;}
/* the damage multiplier of one attack on a Pokémon with these types and this ability: 0 is an immunity */
function against(a,ty,ab){var v=MV[a.mv];if(a.mold&&has(IGN,ab))ab='';
 if((has(IMMUNE,ab)&&IMMUNE[ab]===a.type)||(ab==='Soundproof'&&v.isSound)||(ab==='Bulletproof'&&v.isBullet)||(v.isPriority&&has(NOPRIO,ab))||(ab==='Damp'&&BOOM.test(a.mv)))return 0;
 var x=ty.reduce(function(x,t){var y=a.mv==='Freeze-Dry'&&t==='Water'?2:te(a.type,t);
  if(!y&&(a.mv==='Future Sight'||a.mv==='Doom Desire'||(a.scrappy&&t==='Ghost'&&(a.type==='Normal'||a.type==='Fighting'))))y=1;
  return x*y*(a.mv==='Flying Press'?te('Flying',t):1);},1);
 if(!x||a.flat)return x?1:0;
 return x*abilityFactor(ab,a.type,a.contact,v.isSound);}
function tally(atks,ty,ab){var n={imm:0,immStab:0,res:0,resStab:0,weak:0,weakStab:0},mults=atks.map(function(a){var x=against(a,ty,ab),k=x===0?'imm':x<1?'res':x>1?'weak':'';
  if(k){n[k]++;if(a.stab)n[k+'Stab']++;}return x;});return{ab:ab,n:n,mult:mults};}
function order(first){return ORDER.indexOf(first)>0?[first].concat(ORDER.filter(function(k){return k!==first})):ORDER;}
function compare(a,b,keys){for(var i=0;i<keys.length;i++){var k=keys[i],d=k.indexOf('weak')===0?a.n[k]-b.n[k]:b.n[k]-a.n[k];if(d)return d;}return 0;}
function same(a,b){return !compare(a,b,ORDER);}
/* a candidate is shown with whichever of its abilities does best here; on a tie, with the one it usually has */
function defender(c,atks,keys){var p=profile(c),d=DEX[c],abs=isMega(c)||d.abs.length===1?[d.ab]:d.abs.slice();
 abs.sort(function(a,b){return (b===p.main)-(a===p.main)||(p.ab[b]||0)-(p.ab[a]||0)});
 var all=abs.map(function(a){return tally(atks,types(c),a)}),best=all.reduce(function(x,y){return compare(y,x,keys)<0?y:x});
 /* the ability is worth naming when the counts depend on it */
 var usual=all.filter(function(x){return x.ab===p.main})[0];
 best.name=c;best.needsAb=!same(best,tally(atks,types(c),''))||!!(usual&&!same(best,usual));
 best.abShare=abs.length>1&&p.src!=='none'?p.ab[best.ab]||0:null;
 return best;}
/* who is compared: 'used' the most used Pokémon (the ones partners are suggested from), 'seen' every Pokémon the usage
   data counts at least once, 'all' every Pokémon of the game. Without usage data it is always every Pokémon. */
function candidates(among){var names=[];if(among==='seen'){var o={};Object.keys(TD).concat(DATA?DATA.mons:[]).forEach(function(n){if(has(DEX,n))o[n]=1;});names=Object.keys(o);}
 else if(among!=='all')names=pool();return names.length?names:Object.keys(DEX);}
/* options: sort (the count to look at first), among (see candidates). usage is null for a Pokémon the data does not have */
function resist(list,options){var o=options||{},found=attacks(list),keys=order(o.sort),names=candidates(o.among);
 var results=found.list.length?names.map(function(c){return defender(c,found.list,keys)}):[];
 results.forEach(function(r){r.usage=has(TD,r.name)||IX[r.name]!==undefined?usage(r.name):null;});
 results.sort(function(a,b){return compare(a,b,keys)||usage(b.name)-usage(a.name)||a.name.localeCompare(b.name)});
 return{attacks:found.list,skipped:found.skipped,results:results};}

/* rule problems of the team the user typed */
function problems(slots){var out=[],sp={},it={},megas=0;
 (slots||[]).forEach(function(s,i){if(!s||!s.sp)return;if(!has(DEX,s.sp)){out.push({k:N_('Slot {0}: pick a Pokémon from the list.'),a:[i+1]});return;}
  var n=effName(s.sp,s.it),key=baseKey(n);if(sp[key])out.push({k:N_('{0} is on the team twice.'),a:[key]});sp[key]=1;if(isMega(n))megas++;
  if(s.it){if(it[s.it])out.push({k:N_('Two Pokémon hold {0}.'),a:[s.it]});it[s.it]=1;}
  var mv={};(s.mv||[]).forEach(function(m){if(!m)return;if(!has(MV,m))out.push({k:N_('{0}: “{1}” is not a move in this game.'),a:[s.sp,m]});else{if(!canLearn(s.sp,m)&&!canLearn(n,m))out.push({k:N_('{0} cannot learn {1}.'),a:[s.sp,m]});if(mv[m])out.push({k:N_('{0} has {1} twice.'),a:[s.sp,m]});mv[m]=1;}});
  var t=0;['hp','at','df','sa','sd','sp'].forEach(function(k){t+=(s.pts&&+s.pts[k])||0;});if(t>66)out.push({k:N_('{0} uses {1} Stat Points (the limit is 66).'),a:[s.sp,t]});});
 if(megas>2)out.push({k:N_('{0} Mega Pokémon: only one can Mega Evolve per battle.'),a:[megas]});
 return out;}

G.TEAM={WEIGHTS:WEIGHTS,suggest:suggest,members:members,analyse:analyse,problems:problems,effName:effName,baseKey:baseKey,mult:mult,resist:resist,candidates:candidates,attacks:attacks,against:against,setData:setData,reload:reload,data:function(){return DATA},pool:pool};
})(typeof window!=='undefined'?window:globalThis);
