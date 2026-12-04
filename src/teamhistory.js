/* ---------- Teambuilding: saved versions of a team and what changed between two of them (no DOM) ---------- */
(function(G){
'use strict';
var MAX=30,STATS=['hp','at','df','sa','sd','sp'];
/* the Pokémon of a team as a version keeps them: empty places are left out */
function snapshot(slots){return JSON.parse(JSON.stringify((slots||[]).filter(function(s){return s&&s.sp})));}
function moves(s){return (s.mv||[]).filter(Boolean);}
function key(s){return [s.sp,s.it,s.ab,s.na,moves(s),STATS.map(function(k){return +(s.pts||{})[k]||0})];}
function same(a,b){return JSON.stringify(snapshot(a).map(key))===JSON.stringify(snapshot(b).map(key));}
/* what a has that b has not, one for one */
function missing(a,b){var left=b.slice();return a.filter(function(x){var i=left.indexOf(x);if(i<0)return true;left.splice(i,1);return false;});}
function compareSet(a,b){var out={sp:b.sp,fields:[],movesOut:missing(moves(a),moves(b)),movesIn:missing(moves(b),moves(a)),pts:[]};
 ['it','ab','na'].forEach(function(k){if((a[k]||'')!==(b[k]||''))out.fields.push({k:k,a:a[k]||'',b:b[k]||''});});
 STATS.forEach(function(k){var x=+(a.pts||{})[k]||0,y=+(b.pts||{})[k]||0;if(x!==y)out.pts.push({k:k,a:x,b:y});});
 return out.fields.length||out.movesOut.length||out.movesIn.length||out.pts.length?out:null;}
/* from version a to version b. Pokémon are matched by species, wherever they are in the team; the order of the moves
   does not count. order: nothing differs but the places of the Pokémon */
function diff(a,b){a=snapshot(a);b=snapshot(b);var left=b.slice(),res={added:[],removed:[],changed:[],order:false};
 a.forEach(function(x){for(var i=0;i<left.length;i++)if(left[i].sp===x.sp){var c=compareSet(x,left[i]);if(c)res.changed.push(c);left.splice(i,1);return;}res.removed.push(x);});
 res.added=left;
 if(!res.added.length&&!res.removed.length&&!res.changed.length)res.order=!same(a,b);
 return res;}
/* team = {slots, hist: [{n, at, slots, note, back, auto}], next}. Numbers are never used twice. Past the limit the
   oldest version goes, but never the first one */
function add(team,at,extra){var v={n:team.next||1,at:at,slots:snapshot(team.slots)};
 if(extra)Object.keys(extra).forEach(function(k){if(extra[k])v[k]=extra[k];});
 team.next=v.n+1;team.hist=(team.hist||[]).concat(v);while(team.hist.length>MAX)team.hist.splice(1,1);return v;}
function last(team){var h=team.hist||[];return h[h.length-1]||null;}
function find(team,n){return (team.hist||[]).filter(function(v){return v.n===n})[0]||null;}
/* a new version only when the team differs from the last one; null when there is nothing to save */
function save(team,at,note){var l=last(team);if(!snapshot(team.slots).length||l&&same(l.slots,team.slots))return null;return add(team,at,{note:note});}
/* version n becomes the team again and is added after the others. A current team that is not the last version is saved
   first (auto), so nothing is lost. Returns null when the team already is that version */
function restore(team,n,at){var v=find(team,n);if(!v||same(v.slots,team.slots))return null;
 var slots=snapshot(v.slots),kept=save(team,at);if(kept)kept.auto=n;
 team.slots=slots;return{added:add(team,at,{back:n}),kept:kept};}
G.TEAMLOG={MAX:MAX,snapshot:snapshot,same:same,diff:diff,add:add,last:last,find:find,save:save,restore:restore};
})(typeof window!=='undefined'?window:this);
