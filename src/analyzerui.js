/* ---------- Analyzer: the games added from Showdown replays, their figures and notes ---------- */
(function(){
'use strict';
var U=window.EVUI,R=window.REPLAY,tr=U.tr,N_=function(k){return k;},esc=U.esc,KEY='evsmith.games.v1',MAXGAMES=500,NOTELEN=4000,MAXFILE=2e6;
function $i(id){return document.getElementById(id);}
function str(x,n){return typeof x==='string'?x.slice(0,n||80):'';}
var store={games:[],notes:{}},filter='';
function names(a){return Array.isArray(a)?a.slice(0,6).map(function(x){return str(x,40)}).filter(Boolean):[];}
function cleanSide(s){s=s||{};return{name:str(s.name,40),preview:names(s.preview),brought:names(s.brought),leads:names(s.leads),mega:names(s.mega)};}
function cleanGame(g){if(!g||typeof g!=='object'||!str(g.id))return null;
 return{id:str(g.id,100),time:+g.time||0,format:str(g.format),p1:cleanSide(g.p1),p2:cleanSide(g.p2),winner:g.winner==='p1'||g.winner==='p2'?g.winner:'',turns:Math.max(0,Math.floor(+g.turns)||0),done:g.done===true,set:str(g.set,100),bo:g.bo>0&&g.bo<100?Math.floor(g.bo):0,no:g.no>0&&g.no<100?Math.floor(g.no):0,
  me:g.me==='p1'||g.me==='p2'?g.me:'',team:str(g.team),ver:g.ver>0&&g.ver<1e9?Math.floor(g.ver):0,note:str(g.note,NOTELEN)};}
function clean(raw){if(!raw||raw.v!==1||!Array.isArray(raw.games))return null;var notes={};
 Object.keys(raw.notes||{}).slice(0,200).forEach(function(k){if(k!=='__proto__'&&str(raw.notes[k],NOTELEN))notes[str(k)]=str(raw.notes[k],NOTELEN);});
 return{v:1,games:raw.games.slice(0,MAXGAMES).map(cleanGame).filter(Boolean),notes:notes};}
function save(){try{window.localStorage.setItem(KEY,JSON.stringify({v:1,games:store.games,notes:store.notes}));return true;}catch(e){U.notify(tr('The browser did not save it: its storage may be full.'));return false;}}
function teams(){return window.TEAMUI.teams();}
function teamName(id){var t=teams().filter(function(x){return x.id===id})[0];return t?t.label:id?tr('Deleted team'):tr('No team');}
function opt(v,label,cur){return '<option value="'+esc(v)+'"'+(v===cur?' selected':'')+'>'+esc(label)+'</option>';}
function teamOf(id){return teams().filter(function(x){return x.id===id})[0]||null;}
/* the versions of a team, the last one first. A game keeps its number even if that version is gone */
function verOptions(id,cur){var t=teamOf(id),list=t?t.versions.map(function(v){return v.n}).reverse():[];if(cur&&list.indexOf(cur)<0)list.push(cur);
 return opt('',tr('Version not set'),cur?String(cur):'')+list.map(function(n){return opt(String(n),'v'+n,String(cur))}).join('');}
/* the version proposed for new games is the last one */
function drawVersion(keep){var id=$i('anTeam').value,t=teamOf(id),last=t&&t.versions.length?t.versions[t.versions.length-1].n:0,cur=keep?+$i('anVer').value:last;
 $i('anVerBox').hidden=!id;$i('anVer').innerHTML=verOptions(id,cur);
 $i('anVerHint').textContent=!t?'':!t.versions.length?tr('This team has no saved version: save one in Teambuilding to compare results later.'):t.changed?tr('The team has changed since v{0}. If you played with the new one, save a version in Teambuilding first.',[last]):'';}
/* results of each version of each team, in version order */
function byVersion(games){var by={};games.forEach(function(g){if(!g.me||!g.done||!g.team)return;var name=(filter?'':teamName(g.team)+' · ')+(g.ver?'v'+g.ver:tr('Version not set')),k=g.team+':'+g.ver,e=by[k]||(by[k]={key:name,team:g.team,n:g.ver,games:0,wins:0});e.games++;if(g.winner===g.me)e.wins++;});
 return Object.keys(by).map(function(k){return by[k]}).sort(function(a,b){return a.team<b.team?-1:a.team>b.team?1:a.n-b.n});}
function shown(){return store.games.filter(function(g){return !filter||g.team===filter});}
function line(e){return tr('{0}: {1} won of {2} ({3}%)',[e.key,e.wins,e.games,R.rate(e)]);}
function table(title,list){return list.length?'<h3>'+esc(title)+'</h3><ul class="an-list">'+list.slice(0,12).map(function(e){return '<li><span>'+esc(e.key)+'</span><span class="mu">'+e.wins+'/'+e.games+'</span><b>'+R.rate(e)+'%</b></li>'}).join('')+'</ul>':'';}
var SAY={goodLead:N_('You win more often when you lead {0}: {1} of {2} ({3}%).'),badLead:N_('You win less often when you lead {0}: {1} of {2} ({3}%).'),
 goodMon:N_('You win more often when you bring {0}: {1} of {2} ({3}%).'),badMon:N_('You win less often when you bring {0}: {1} of {2} ({3}%).'),
 goodFoe:N_('You do well against teams with {0}: {1} of {2} won ({3}%).'),badFoe:N_('You struggle against teams with {0}: {1} of {2} won ({3}%).')};
function sentences(s){return R.observations(s).map(function(o){return tr(SAY[o.kind],[o.key,o.wins,o.games,o.rate])});}
function drawFilter(){var ids=[];store.games.forEach(function(g){if(g.team&&ids.indexOf(g.team)<0)ids.push(g.team)});if(filter&&ids.indexOf(filter)<0)filter='';
 $i('anFilter').innerHTML=opt('',tr('All games'),filter)+ids.map(function(id){return opt(id,teamName(id),filter)}).join('');
 var cur=$i('anTeam').value;$i('anTeam').innerHTML=opt('',tr('No team'),cur)+teams().map(function(t){return opt(t.id,t.label,cur)}).join('');drawVersion(!!cur&&$i('anVer').options.length>0&&$i('anVer').dataset.team===cur);$i('anVer').dataset.team=$i('anTeam').value;}
function drawFigures(){var games=shown(),s=R.stats(games),open=games.filter(function(g){return !g.me||!g.done}).length,h='';
 if(!s.games)h='<p class="mu">'+esc(tr('No games to count yet.'))+'</p>';
 else{h='<p class="an-score">'+esc(tr('{0} games: {1} won, {2} lost, {3} tied',[s.games,s.wins,s.losses,s.ties]))+'</p>';
  var done=R.sets(games).filter(function(e){return e.result}),setsWon=done.filter(function(e){return e.result==='won'}).length;
  if(done.length)h+='<p>'+esc(tr('Best-of sets: {0} won, {1} lost',[setsWon,done.length-setsWon]))+'</p>';
  /* teams and variants side by side */
  if(!filter){var by={};games.forEach(function(g){if(!g.me||!g.done)return;var k=teamName(g.team),e=by[k]||(by[k]={key:k,games:0,wins:0});e.games++;if(g.winner===g.me)e.wins++;});h+=table(tr('By team'),Object.keys(by).map(function(k){return by[k]}));}
  if(games.some(function(g){return g.ver}))h+=table(tr('By version'),byVersion(games));
  h+=table(tr('Leads'),s.lead)+table(tr('Pokémon you brought'),s.mon)+table(tr('Mega Evolutions'),s.mega)+table(tr('Against'),s.foe);
  h+='<p class="mu">'+esc(tr('“Brought” counts only the Pokémon that entered battle: a replay does not show one you picked and never sent out.'))+'</p>';}
 if(open)h+='<p class="mu">'+esc(tr('Games left out because they are unfinished or your side is not chosen: {0}',[open]))+'</p>';
 $i('anFigures').innerHTML=h;
 var say=sentences(s);
 $i('anObs').innerHTML=say.length?'<ul>'+say.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul><p class="mu">'+esc(tr('These are counts from your games, not proof of the cause. Few games can mislead.'))+'</p>':'<p class="mu">'+esc(tr('Nothing stands out yet: a group needs at least {0} games and a clear difference.',[R.SAMPLE]))+'</p>';
 $i('anCopy').hidden=!say.length;}
function result(g){return !g.done?tr('Unfinished'):!g.winner?tr('Tie'):!g.me?tr('{0} won',[g[g.winner].name]):g.winner===g.me?tr('Won'):tr('Lost');}
function gameRow(g){var me=g.me||'p1',other=me==='p1'?'p2':'p1',id=esc(g.id),when=g.time?new Date(g.time*1000).toLocaleDateString(document.documentElement.lang==='it'?'it-IT':'en-GB'):'';
 var sel=function(field,label,body){return '<label>'+esc(label)+'<select data-game="'+id+'" data-f="'+field+'">'+body+'</select></label>';};
 return '<li class="an-game"><div>'+(g.no?'<span class="mu">'+esc(tr('Game {0}',[g.no]))+' · </span>':'')+'<b>'+esc(result(g))+'</b> <span class="mu">'+esc([g.p1.name+' vs '+g.p2.name,when,tr('{0} turns',[g.turns])].filter(Boolean).join(' · '))+'</span></div>'+
  (g.me?'<div>'+esc(tr('Your lead: {0}',[g[me].leads.join(' + ')||'—']))+'</div><div class="mu">'+esc(tr('Brought: {0}',[g[me].brought.join(', ')||'—']))+'</div><div class="mu">'+esc(tr('Opponent: {0}',[g[other].preview.join(', ')||'—']))+'</div>':'')+
  '<div class="g2">'+sel('me',tr('You are'),opt('',tr('Choose…'),g.me)+opt('p1',g.p1.name,g.me)+opt('p2',g.p2.name,g.me))+sel('team',tr('Team'),opt('',tr('No team'),g.team)+teams().map(function(t){return opt(t.id,t.label,g.team)}).join('')+(g.team&&!teams().some(function(t){return t.id===g.team})?opt(g.team,tr('Deleted team'),g.team):''))+(g.team?sel('ver',tr('Version'),verOptions(g.team,g.ver)):'')+'</div>'+
  '<details class="an-note"><summary class="mini">📝 '+esc(tr('Note'))+(g.note?' •':'')+'</summary><textarea rows="3" maxlength="'+NOTELEN+'" data-game="'+id+'" data-f="note" aria-label="'+esc(tr('Note'))+'">'+esc(g.note)+'</textarea></details>'+
  '<button type="button" class="mini" data-del="'+id+'">'+esc(tr('🗑 Remove game'))+'</button></li>';}
/* the games of a best-of under one heading, with the score as far as the games here tell */
function setBlock(e){if(!e.set)return gameRow(e.games[0]);var g=e.games[0],who=g.me?g[g.me==='p1'?'p2':'p1'].name:g.p1.name+' vs '+g.p2.name;
 return '<li class="an-set"><h3>'+esc(tr('Best of {0} vs {1}',[e.bo,who]))+(e.wins+e.losses?' <span class="mu">'+e.wins+'–'+e.losses+'</span>':'')+'</h3><ol class="an-games">'+e.games.map(gameRow).join('')+'</ol></li>';}
/* the last added first */
function drawGames(){var games=shown().slice().reverse();$i('anGames').innerHTML=games.length?'<ol class="an-games">'+R.sets(games).map(setBlock).join('')+'</ol>':'<p class="mu">'+esc(tr('No games yet.'))+'</p>';}
function drawNotes(){$i('anNotes').value=store.notes[filter||'all']||'';}
function drawAll(){$i('anText').setAttribute('aria-label',tr('Replay text'));$i('anNotes').setAttribute('aria-label',tr('Notes'));drawFilter();drawFigures();drawNotes();drawGames();}
/* texts, one game each. Returns what happened to them */
function add(texts){var added=0,dup=0,bad=0,full=0,team=$i('anTeam').value,t=teams().filter(function(x){return x.id===team})[0];
 texts.forEach(function(text){var g=R.parse(text);if(!g){bad++;return;}
  var old=store.games.filter(function(x){return x.id===g.id})[0];
  /* a game kept before sets were read learns its set when added again */
  if(old){if(!old.set&&g.set){old.set=g.set;old.bo=g.bo;old.no=g.no;}dup++;return;}
  if(store.games.length>=MAXGAMES){full++;return;}
  g.team=team;g.ver=team?+$i('anVer').value:0;g.me=t?R.sideOf(g,t.names):'';store.games.push(cleanGame(g));added++;});
 save();drawAll();
 $i('anMsg').textContent=[tr('Games added: {0}',[added]),dup?tr('already there: {0}',[dup]):'',bad?tr('not recognised as a replay: {0}',[bad]):'',full?tr('over the limit: {0}',[full]):''].filter(Boolean).join(' · ');
 return added;}
$i('anAdd').onclick=function(){var t=$i('anText').value;if(!t.trim())return;if(add([t]))$i('anText').value='';};
$i('anFile').onchange=function(){var files=Array.prototype.slice.call(this.files||[]).slice(0,100),input=this;
 Promise.all(files.map(function(f){return f.size>MAXFILE?Promise.resolve(''):f.text().catch(function(){return''})})).then(function(texts){add(texts);input.value='';});};
$i('anTeam').onchange=function(){drawVersion(false);this.dataset.t=this.value;$i('anVer').dataset.team=this.value;};
$i('anFilter').onchange=function(){filter=this.value;drawFigures();drawNotes();drawGames();};
$i('anNotes').addEventListener('input',function(){var k=filter||'all';if(this.value)store.notes[k]=this.value.slice(0,NOTELEN);else delete store.notes[k];save();});
$i('anCopy').onclick=function(){var k=filter||'all',text=sentences(R.stats(shown())).join('\n'),all=(store.notes[k]?store.notes[k]+'\n\n':'')+text;
 if(all.length>NOTELEN){U.notify(tr('The notes are full.'));return;}store.notes[k]=all;save();drawNotes();U.notify(tr('Added to the notes.'));};
function game(id){return store.games.filter(function(g){return g.id===id})[0];}
$i('anGames').addEventListener('change',function(e){var d=e.target.dataset,g=d.game&&game(d.game);if(!g)return;
 g[d.f]=d.f==='note'?e.target.value.slice(0,NOTELEN):d.f==='ver'?+e.target.value:e.target.value;
 /* a version belongs to its team */
 if(d.f==='team')g.ver=0;
 save();
 if(d.f==='note')return;
 /* choosing the team can tell the side */
 if(d.f==='team'&&!g.me){var t=teams().filter(function(x){return x.id===g.team})[0];if(t){g.me=R.sideOf(g,t.names);save();}}
 drawFilter();drawFigures();drawGames();var el=$i('anGames').querySelector('[data-game="'+CSS.escape(g.id)+'"][data-f="'+d.f+'"]');if(el)el.focus();});
$i('anGames').addEventListener('click',function(e){var b=e.target.closest('[data-del]');if(!b||!confirm(tr('Remove this game?')))return;
 store.games=store.games.filter(function(g){return g.id!==b.dataset.del});save();drawAll();});
try{var c=clean(JSON.parse(window.localStorage.getItem(KEY)));if(c)store=c;}catch(e){}
U.onView.push(function(v){if(v==='analyzer')drawAll();});
U.onLang.push(drawAll);
U.backup.push({id:'games',
 get:function(){return JSON.parse(JSON.stringify({v:1,games:store.games,notes:store.notes}));},
 clean:clean,
 describe:function(x){return tr('Analyzer: {0} games',[x.games.length]);},
 set:function(x){store=x;filter='';save();drawAll();}});
drawAll();
})();
