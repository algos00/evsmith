'use strict';
/* TEMPORARY: prints how species are written by the data sources and what the app makes of them. No player names are printed. */
const U = require('./update-teams.js');
const R = U.makeResolver(U.loadGame());
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'EVSmith-stats-updater/2.0 (open-source hobby tool; https://github.com/algos00/evsmith)';
async function get(url, wait) {
  await sleep(wait);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) { console.log(url, res.status); return null; }
  return res.json();
}
const items = new Map(), abil = new Map(), moves = new Map(), nat = new Map();
const count = (m, k) => m.set(k, (m.get(k) || 0) + 1);
function show(title, map) {
  console.log(`\n== ${title}: ${map.size} distinct`);
  [...map].sort().forEach(([k, v]) => console.log(`${k} x${v}`));
}
function check(item, ability, mv, nature) {
  if (item && !R.item(item)) count(items, String(item));
  if (ability && !R.ability(ability)) count(abil, String(ability));
  (mv || []).forEach(m => { if (m && !R.move(m)) count(moves, String(m)); });
  count(nat, String(nature));
}
(async () => {
  const pd = new Map();
  for (const id of ['1000072', '1000074', '1000076', '1000078', '1000080', '1000081', '1000084', '1000088', '1000070', '1000068']) {
    const r = await get(`https://www.pokedata.ovh/standings2/RosterData/${id}.json`, 2000);
    if (!r) continue;
    console.log(id, 'entries', r.length, 'masters', r.filter(p => p.d === 'M').length, 'divisions', [...new Set(r.map(p => p.d))].join('|'));
    r.forEach(p => (p.tl || []).forEach(m => { count(pd, `${m[0]}/${m[1]} "${m[5]}" ${/ite( [XYZ])?$/.test(m[6]) ? '@stone ' : ''}-> ${R.species(null, m[5], m[6])}`); check(m[6], m[4], m[7], m[2]); }));
  }
  show('pokedata species', pd);
  show('pokedata unknown items', items); show('pokedata unknown abilities', abil); show('pokedata unknown moves', moves); show('pokedata natures', nat);
  items.clear(); abil.clear(); moves.clear(); nat.clear();
  const API = 'https://play.limitlesstcg.com/api', li = new Map();
  const rows = await get(`${API}/tournaments?game=VGC&format=M-C&limit=100&page=1`, 6500);
  for (const t of rows.filter(x => x.players >= 25).slice(0, 25)) {
    const s = await get(`${API}/tournaments/${t.id}/standings`, 6500);
    if (!Array.isArray(s)) continue;
    s.forEach(p => (Array.isArray(p.decklist) ? p.decklist : []).forEach(m => { count(li, `${m.id} "${m.name}" ${/ite( [XYZ])?$/.test(m.item) ? '@stone ' : ''}-> ${R.species(m.id, m.name, m.item)}`); check(m.item, m.ability, m.attacks, m.nature); }));
  }
  show('limitless species', li);
  show('limitless unknown items', items); show('limitless unknown abilities', abil); show('limitless unknown moves', moves); show('limitless natures', nat);
})().catch(e => { console.error(e); process.exit(1); });
