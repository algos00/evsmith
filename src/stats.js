/* ---------- usage statistics: which regulation and which source the tools read (no DOM access) ---------- */
/* Each file in src/stats/ holds the counts of one regulation, online tournaments and Showdown ladder apart. select() turns one of
   those parts into the tables the tools use: TMETA (what the data is), TDATA (usage of every Pokémon), META (their usual
   abilities, items, moves and natures) and TEAMDATA (teammates). The newest regulation is the one shown until another is chosen. */
(function(G){
'use strict';
var SOURCES=['online','ladder'];
var FILES={};(G.STATS_DATA||[]).forEach(function(f){FILES[f.reg]=f;});
var cur={reg:'',src:'online'},want='online';
function has(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function sources(reg){var f=has(FILES,reg)?FILES[reg]:null;return f?SOURCES.filter(function(s){return !!f[s]}):[];}
/* the regulations with statistics, newest first */
function regs(){return G.REGS.map(function(r){return r.id}).filter(function(id){return sources(id).length}).reverse();}
/* the newest regulation that has started (today: 'YYYY-MM-DD') but is newer than every one with statistics */
function pending(today){var newest=regs()[0],ids=G.REGS.map(function(r){return r.id});
 for(var i=ids.length-1;i>ids.indexOf(newest);i--)if(G.REGS[i].from<=today)return ids[i];return '';}
function pct(c,n){return n?Math.round(c/n*1000)/10:0;}
function derive(d){var out={info:null,TDATA:{},META:[],TEAM:null},DEX=G.POKEDEX_CHAMPIONS;if(!d)return out;
 var teams=d.info.teams,solo={},sets={},pair={};out.info=d.info;
 d.mons.forEach(function(n,i){out.TDATA[n]={u:pct(d.n[i],teams),r:i+1};});
 d.sets.forEach(function(s,i){var n=d.mons[i],c=d.n[i],names=function(l){return l.map(function(x){return x[0]})},shares=function(l){var o={};l.forEach(function(x){o[x[0]]=pct(x[1],c)});return o;};
  var m={n:n,u:out.TDATA[n].u,ab:names(s.ab),it:names(s.it),mv:names(s.mv),pc:{ab:shares(s.ab),it:shares(s.it),mv:shares(s.mv)}};
  if(s.na&&s.na.length)m.na=s.na.map(function(x){return[x[0],pct(x[1],c)]});
  if(!DEX||has(DEX,n))out.META.push(m);
  solo[i]=c;sets[i]={mv:m.pc.mv,ab:m.pc.ab,it:m.pc.it};if(d.pair[i]&&d.pair[i].length)pair[i]=d.pair[i];});
 out.TEAM={info:d.info,mons:d.mons.slice(0,d.sets.length),n:teams,solo:solo,pair:pair,sets:sets};
 return out;}
/* reg '' = the newest one. src is remembered as a preference: a regulation without it shows the other one */
function select(reg,src){if(SOURCES.indexOf(src)>=0)want=src;
 var list=regs();cur.reg=list.indexOf(reg)>=0?reg:list[0]||'';
 var s=sources(cur.reg);cur.src=s.indexOf(want)>=0?want:s[0]||want;
 var v=derive(s.length?FILES[cur.reg][cur.src]:null);
 G.TDATA=v.TDATA;G.META=v.META;G.TEAMDATA=v.TEAM;
 G.TMETA=v.info?Object.assign({reg:cur.reg,src:cur.src},v.info):null;}
G.STATS={SOURCES:SOURCES,regs:regs,sources:sources,pending:pending,derive:derive,select:select,
 current:function(){return{reg:cur.reg,src:cur.src,want:want}}};
select('','online');
})(typeof window!=='undefined'?window:globalThis);
