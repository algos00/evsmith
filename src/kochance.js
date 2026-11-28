/* ---------- Calculator: chance to knock out ----------
   Exact probability over the 16 damage rolls of every hit, turn after turn, including entry hazards, healing
   berries and end-of-turn effects. The wording and the list of effects follow the KO descriptions of Nerd of
   Now's NCP VGC Damage Calculator; the code was written for EVSmith. */
(function(G){
'use strict';
function N_(s){return s;}
var TURNS=9;
function part(max,d){return Math.floor(max/d);}
function has(list,x){return list.indexOf(x)>=0;}

/* damage taken when the defender comes in: Stealth Rock and Spikes */
function entryHazards(def,field,max){var out={dmg:0,names:[]};if(def.ability==='Magic Guard')return out;
 if(field.sr){var eff=def.types.reduce(function(m,t){return m*G.ENG.te('Rock',t)},1);out.dmg+=Math.max(1,Math.floor(eff*max/8));out.names.push(N_('Stealth Rock'));}
 if(def.grounded&&field.spikes>0){var n=Math.min(3,field.spikes);out.dmg+=Math.max(1,part(max,[8,6,4][n-1]));out.names.push([N_('1 layer of Spikes'),N_('2 layers of Spikes'),N_('3 layers of Spikes')][n-1]);}
 return out;}

/* end-of-turn effects in the order the game applies them: hp>0 heals, hp<0 damages; toxic grows every turn */
function endOfTurn(o){var def=o.def,f=o.field,max=o.max,ab=def.ability,guard=ab==='Magic Guard',heal=!o.noHeal,w=f.weather,out=[];
 function add(v,name){if(v)out.push({v:v,name:name});}
 if(w==='Sun'&&(ab==='Dry Skin'||ab==='Solar Power'))add(-part(max,8),ab==='Dry Skin'?N_('Dry Skin damage'):N_('Solar Power damage'));
 if(w==='Rain'&&heal){if(ab==='Dry Skin')add(part(max,8),N_('Dry Skin recovery'));else if(ab==='Rain Dish')add(part(max,16),N_('Rain Dish recovery'));}
 if(w==='Sand'&&!has(def.types,'Rock')&&!has(def.types,'Ground')&&!has(def.types,'Steel')&&!has(['Magic Guard','Overcoat','Sand Force','Sand Rush','Sand Veil'],ab))add(-part(max,16),N_('sandstorm damage'));
 if(w==='Snow'&&ab==='Ice Body'&&heal)add(part(max,16),N_('Ice Body recovery'));
 if(f.terrain==='Grassy'&&def.grounded&&heal)add(part(max,16),N_('Grassy Terrain recovery'));
 if(def.item==='Leftovers'&&heal&&!o.noItem)add(part(max,16),N_('Leftovers recovery'));
 if(f.aquaRing&&heal)add(part(max,16),N_('Aqua Ring recovery'));
 if(f.ingrain&&heal)add(part(max,16),N_('Ingrain recovery'));
 if(f.leechSeed&&!guard)add(-part(max,8),N_('Leech Seed damage'));
 if(def.status==='Poisoned'||def.status==='Badly Poisoned'){
  if(ab==='Poison Heal'){if(heal)add(part(max,8),N_('Poison Heal'));}
  else if(!guard){if(def.status==='Poisoned')add(-part(max,8),N_('poison damage'));else out.push({toxic:Math.max(1,o.toxic||1),name:N_('toxic damage')});}}
 if(def.status==='Burned'){if(ab==='Heatproof')add(-part(max,32),N_('reduced burn damage'));else if(!guard)add(-part(max,16),N_('burn damage'));}
 if(f.curse&&!guard)add(-part(max,4),N_('Curse damage'));
 if(f.saltCure&&!guard){var extra=has(def.types,'Water')||has(def.types,'Steel');add(-part(max,extra?8:16),extra?N_('extra Salt Cure damage'):N_('Salt Cure damage'));}
 if(f.binding&&!guard)add(-part(max,o.bindingBand?6:8),N_('binding damage'));
 return out;}

/* healing berry of the defender: how much, and at which HP it is eaten */
function berryOf(o){var def=o.def,max=o.max;if(o.noHeal||o.noItem||o.noBerry)return null;
 var heal=def.item==='Sitrus Berry'?part(max,4):def.item==='Oran Berry'?10:0;if(!heal)return null;
 if(def.ability==='Ripen')heal*=2;return{heal:heal,at:Math.floor(max/2),name:def.item,ripen:def.ability==='Ripen'};}

/* o: {hits:[rolls per hit] of the first turn, later:[…] of the following ones, hp, max, def:{types,ability,item,status,grounded},
   field:{weather,terrain,sr,spikes,leechSeed,saltCure,ingrain,curse,binding,aquaRing}, move, attacker:{ability,item}, toxic}
   → {n: turn on which the knock out becomes possible (0 = not within 9), p: its chance, sure, hazards, effects} */
function chance(o){var max=o.max,mv=o.move||'',att=o.attacker||{};
 var env={def:o.def,field:o.field||{},max:max,toxic:o.toxic,
  noHeal:mv==='Psychic Noise',noItem:mv==='Knock Off'||mv==='Psychic Noise',
  noBerry:mv==='Bug Bite'||mv==='Pluck'||mv==='Incinerate'||att.ability==='Unnerve',bindingBand:att.item==='Binding Band'};
 var hz=entryHazards(env.def,env.field,max),eot=endOfTurn(env),berry=berryOf(env),usedBerry=false,usedEot={};
 /* alive: chance of every state still standing, keyed by HP*2 + (berry eaten ? 1 : 0) */
 var alive=new Map(),down=0;
 function put(map,hp,eaten,p){
  if(hp<=0){down+=p;return;}
  if(berry&&!eaten&&hp<=berry.at){hp=Math.min(max,hp+berry.heal);eaten=1;usedBerry=true;}
  var key=hp*2+eaten;map.set(key,(map.get(key)||0)+p);}
 /* a berry still held at that HP was not eaten when it was reached: only a drop caused by the hazards eats it before the hit */
 var start=o.hp-hz.dmg;
 if(berry&&o.hp<=berry.at&&start>0)alive.set(start*2,1);else put(alive,start,0,1);
 function result(n,p,sure,withEot){var fx=[];
  if(withEot)eot.forEach(function(e){if(usedEot[e.name])fx.push({k:e.name});});
  if(withEot&&usedBerry)fx.push({k:berry.ripen?N_('Ripen {0} recovery'):N_('{0} recovery'),a:[berry.name]});
  return{n:n,p:p,sure:sure,hazards:hz.names,effects:fx};}
 if(!alive.size)return result(1,1,true,false);
 for(var turn=1;turn<=TURNS;turn++){
  var hits=turn===1?o.hits:(o.later||o.hits);
  hits.forEach(function(rolls){var next=new Map(),q=1/rolls.length;alive.forEach(function(p,key){var hp=key>>1,eaten=key&1;rolls.forEach(function(r){put(next,hp-r,eaten,p*q);});});alive=next;});
  /* a knock out by the hits alone is reported without the effects that only come after it */
  if(turn===1&&down>0){var net=eot.reduce(function(t,e){return t+(e.toxic?-1:e.v)},0);if(!alive.size)return result(1,1,true,false);if(net>=0)return result(1,down,false,false);}
  eot.forEach(function(e){if(!alive.size)return;var v=e.toxic?-Math.floor((e.toxic+turn-1)*max/16):e.v,next=new Map();usedEot[e.name]=1;
   alive.forEach(function(p,key){put(next,Math.min(max,(key>>1)+v),key&1,p);});alive=next;});
  if(!alive.size)return result(turn,1,true,true);
  if(down>0)return result(turn,down,false,true);}
 return result(0,0,false,true);}
G.KO={chance:chance};
})(typeof window!=='undefined'?window:globalThis);
