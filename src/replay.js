/* ---------- Analyzer: reading Pokémon Showdown battle logs and summing up games (no DOM) ---------- */
(function(G){
'use strict';
function norm(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');}
function species(details){return String(details||'').split(',')[0].replace(/-\*$/,'').trim();}
/* the battle log inside what was given: the replay's JSON, its saved HTML page, or the log itself. A text may hold one game only */
function extract(text){var s=String(text||'').replace(/^﻿/,''),id='',time=0,format='';
 if(/^\s*\{/.test(s)){try{var j=JSON.parse(s);if(typeof j.log==='string'){id=String(j.id||'');time=+j.uploadtime||0;format=String(j.format||'');s=j.log;}}catch(e){}}
 else{var m=/<script[^>]*class="battle-log-data"[^>]*>([\s\S]*?)<\/script>/i.exec(s);if(m){s=m[1].replace(/\\\//g,'/');var r=/name="replayid"\s+value="([^"]*)"/i.exec(text);if(r)id=r[1];}}
 return{log:s,id:id,time:time,format:format};}
function hash(s){var h=5381;for(var i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h.toString(36);}
/* what happened, turn by turn: {t:turn, k:kind, s:side, m:its Pokémon, o:the other Pokémon, x:move, ability or cause} */
var EVMAX=150;
/* one game, or null when the text is not a battle log with two players and a start */
function parse(text){var x=extract(text),lines=x.log.split(/\r?\n/);
 function side(){return{name:'',preview:[],brought:[],leads:[],mega:[],mons:{}};}
 var g={id:x.id,time:x.time,format:x.format,p1:side(),p2:side(),winner:'',turns:0,set:'',bo:0,no:0,events:[]},started=false,ended=false,last=null,hit={};
 /* "p1a: Nick" -> side and species */
 function mon(id){var w=/^(p[12])([a-d])?: (.*)$/.exec(id||'');return w?{s:w[1],m:g[w[1]].mons[w[3]]||w[3],slot:w[1]+w[2]}:null;}
 function event(k,a,o,x){if(g.events.length<EVMAX)g.events.push({t:g.turns,k:k,s:a?a.s:'',m:a?a.m:'',o:o?o.m:'',x:x||''});}
 function tag(p,name){for(var i=3;i<p.length;i++)if(p[i].indexOf(name)===0)return p[i].slice(name.length).trim();return '';}
 function plainName(s){return String(s||'').replace(/^(move|ability|item):\s*/,'');}
 /* the events of one line */
 function happen(cmd,p){var a=mon(p[2]),h;
  if(cmd==='move'){last={by:a,move:p[3],target:mon(p[4])};}
  else if(cmd==='upkeep'){last=null;}
  else if((cmd==='switch'||cmd==='drag')&&a){delete hit[a.slot];}
  else if(cmd==='-damage'&&a){var from=tag(p,'[from]');hit[a.slot]=from?{x:plainName(from)}:last?{by:last.by,x:last.move}:null;}
  else if(cmd==='faint'&&a){h=hit[a.slot];event('ko',a,h&&h.by,h&&h.x);delete hit[a.slot];}
  else if(cmd==='-mega'&&a){event('mega',a);}
  else if(cmd==='-sidestart'&&/Tailwind/.test(p[3]||'')){var side=/^p[12]/.exec(p[2]||'');if(side)event('tailwind',{s:side[0],m:''});}
  else if(cmd==='-fieldstart'&&/Trick Room/.test(p[2]||'')){event('trickroom',mon(tag(p,'[of]')));}
  else if(cmd==='-enditem'&&a&&p[3]==='Focus Sash'){event('sash',a);}
  else if(cmd==='cant'&&a){if(p[3]==='flinch')event('flinch',a);else if(/^ability: /.test(p[3]||'')&&p[4])event('blocked',a,mon(tag(p,'[of]')),plainName(p[3])+'|'+p[4]);}
  else if(cmd==='-crit'&&a&&last){event('crit',last.by,a,last.move);}
  else if(cmd==='-miss'&&a&&last){event('miss',a,mon(p[3]),last.move);}}

 lines.forEach(function(line){if(line.charAt(0)!=='|')return;var p=line.split('|'),cmd=p[1];if(started)happen(cmd,p);var who=/^(p[12])([a-d])?(?::\s*(.*))?$/.exec(p[2]||''),sd=who&&g[who[1]];
  if(cmd==='player'&&sd){if(p[3])sd.name=p[3];}
  else if(cmd==='uhtml'&&p[2]==='bestof'){/* "Game 2 of <a href="/game-bestof3-format-number…">": the number names the set */
   var bo=/Game (\d+)<\/strong> of <a href="\/game-(bestof(\d+)-[a-z0-9]+-\d+)/.exec(line);if(bo){g.no=+bo[1];g.set=bo[2];g.bo=+bo[3];}}
  else if(cmd==='tier'){if(!g.format)g.format=p[2];}
  else if(cmd==='t:'){if(!g.time)g.time=+p[2]||0;}
  else if(cmd==='poke'&&sd){sd.preview.push(species(p[3]));}
  else if(cmd==='start'){started=true;}
  else if(cmd==='turn'){g.turns=+p[2]||g.turns;}
  else if((cmd==='switch'||cmd==='drag'||cmd==='replace')&&sd){var nick=who[3]||'',sp=sd.mons[nick];
   if(!sp){sp=sd.mons[nick]=species(p[3]);sd.brought.push(sp);}
   if(g.turns===0&&cmd==='switch'&&sd.leads.indexOf(sp)<0)sd.leads.push(sp);}
  else if(cmd==='-mega'&&sd){var m=sd.mons[who[3]||'']||p[3];if(m&&sd.mega.indexOf(m)<0)sd.mega.push(m);}
  else if(cmd==='win'){ended=true;g.winner=p[2]===g.p1.name?'p1':p[2]===g.p2.name?'p2':'';}
  else if(cmd==='tie'){ended=true;}
 });
 if(!started||!g.p1.name||!g.p2.name)return null;
 ['p1','p2'].forEach(function(k){delete g[k].mons;if(!g[k].preview.length)g[k].preview=g[k].brought.slice();});
 g.done=ended;if(!g.id)/* everything but chat and visitors, so two games that only start alike stay two */
 g.id='log-'+hash(lines.filter(function(l){return l.charAt(0)==='|'&&!/^\|(c|c:|chat|j|J|join|l|L|leave|raw|html|inactive|inactiveoff)\|/.test(l)}).join('\n'));
 return g;}
/* the same Pokémon whatever the form written: "Charizard" and "Mega Charizard Y", "Urshifu" and "Urshifu-Rapid-Strike" */
function base(n){n=String(n||'').replace(/^Mega\s+(.*?)(\s+[XY])?$/i,'$1').replace(/-Mega(-[XY])?$/i,'');return norm(n);}
function isSame(a,b){a=base(a);b=base(b);return !!a&&!!b&&(a===b||a.indexOf(b)===0||b.indexOf(a)===0);}
/* the side played under one of these names (comma separated), compared as Showdown does: letters and digits only */
function sideByName(game,names){var mine=String(names||'').split(',').map(norm).filter(Boolean);
 var hit=['p1','p2'].filter(function(k){return mine.indexOf(norm(game[k].name))>=0});return hit.length===1?hit[0]:'';}
/* the side that shares more Pokémon with the team; '' when it cannot be told */
function sideOf(game,names){var score=['p1','p2'].map(function(k){return names.filter(function(n){return game[k].preview.some(function(p){return isSame(n,p)})}).length});
 return score[0]===score[1]?'':score[0]>score[1]?'p1':'p2';}
function tally(map,key,won){var e=map[key]||(map[key]={key:key,games:0,wins:0});e.games++;if(won)e.wins++;return e;}
function rank(map){return Object.keys(map).map(function(k){return map[k]}).sort(function(a,b){return b.games-a.games||b.wins-a.wins||(a.key<b.key?-1:1)});}
/* games: [{p1,p2,winner,done,turns, me:'p1'|'p2'}]. Unfinished games are left out of every figure */
function stats(games){var mon={},lead={},mega={},foe={},res={games:0,wins:0,losses:0,ties:0};
 games.forEach(function(g){if(!g.done||!g.me)return;var me=g[g.me],other=g[g.me==='p1'?'p2':'p1'],won=g.winner===g.me;
  res.games++;if(won)res.wins++;else if(g.winner)res.losses++;else res.ties++;
  me.brought.forEach(function(n){tally(mon,n,won)});
  if(me.leads.length)tally(lead,me.leads.slice().sort().join(' + '),won);
  me.mega.forEach(function(n){tally(mega,n,won)});
  other.preview.forEach(function(n){tally(foe,n,won)});});
 res.mon=rank(mon);res.lead=rank(lead);res.mega=rank(mega);res.foe=rank(foe);return res;}
/* the games of one best-of set together, in game order; a game outside a set stands alone. The groups keep the order in
   which their first game comes. A set is won or lost only when enough of its games are here to decide it */
function sets(games){var by={},out=[];
 games.forEach(function(g){var k=g.set?'s:'+g.set:'g:'+g.id,e=by[k];if(!e){e=by[k]={set:g.set||'',bo:g.set?g.bo:0,games:[],wins:0,losses:0,result:''};out.push(e);}e.games.push(g);
  if(g.done&&g.me&&g.winner){if(g.winner===g.me)e.wins++;else e.losses++;}});
 out.forEach(function(e){if(!e.set)return;e.games.sort(function(a,b){return a.no-b.no});var need=Math.floor(e.bo/2)+1;e.result=e.wins>=need?'won':e.losses>=need?'lost':'';});
 return out;}
var SAMPLE=3;
function rate(e){return Math.round(100*e.wins/e.games);}
/* what stands out, as facts for the page to word: only from groups seen at least SAMPLE times, and only when they
   differ from the overall win rate by 15 points or more */
function observations(s){var out=[],all=s.games?100*s.wins/s.games:0;
 function pick(list,kind,dir){var best=null;list.forEach(function(e){if(e.games<SAMPLE)return;var d=(100*e.wins/e.games-all)*dir;if(d>=15&&(!best||d>best.d||d===best.d&&e.games>best.e.games))best={d:d,e:e};});
  if(best)out.push({kind:kind,key:best.e.key,games:best.e.games,wins:best.e.wins,rate:rate(best.e)});}
 pick(s.lead,'goodLead',1);pick(s.lead,'badLead',-1);pick(s.mon,'goodMon',1);pick(s.mon,'badMon',-1);pick(s.foe,'goodFoe',1);pick(s.foe,'badFoe',-1);
 return out;}
G.REPLAY={SAMPLE:SAMPLE,parse:parse,extract:extract,isSame:isSame,sideOf:sideOf,sideByName:sideByName,stats:stats,sets:sets,observations:observations,rate:rate};
})(typeof window!=='undefined'?window:this);
