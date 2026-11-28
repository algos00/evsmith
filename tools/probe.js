'use strict';
/* TEMPORARY: prints the shape of the answers of the data sources. No player names are printed. Removed before merging. */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'EVSmith-stats-updater/2.0 (open-source hobby tool; https://github.com/algos00/evsmith)';
async function get(url, text) {
  await sleep(2000);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  const rate = [...res.headers].filter(h => /ratelimit|retry/i.test(h[0])).map(h => h.join('=')).join(' ');
  console.log(`\n### GET ${url} -> ${res.status} ${res.headers.get('content-type')} last-modified=${res.headers.get('last-modified')} ${rate}`);
  if (!res.ok) return null;
  return text ? res.text() : res.json();
}
const cut = (x, n = 600) => String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, n);
(async () => {
  const API = 'https://play.limitlesstcg.com/api';
  const all = await get(`${API}/tournaments?game=VGC&limit=500`);
  if (all) {
    const f = {}; all.forEach(t => { f[t.format] = (f[t.format] || 0) + 1; });
    console.log('rows', all.length, 'oldest', all[all.length - 1] && all[all.length - 1].date, 'formats', cut(f, 2000));
    console.log('row keys', Object.keys(all[0] || {}));
  }
  let mc = [];
  for (let page = 1; page <= 3; page++) {
    const rows = await get(`${API}/tournaments?game=VGC&format=M-C&limit=500&page=${page}`);
    if (!rows || !rows.length) break;
    console.log('page', page, 'rows', rows.length, 'newest', rows[0].date, 'oldest', rows[rows.length - 1].date, '25+ players', rows.filter(t => t.players >= 25).length);
    mc = mc.concat(rows);
  }
  const big = mc.filter(t => t.players >= 25).slice(2, 14);
  const rules = [];
  for (const t of big) {
    const d = await get(`${API}/tournaments/${t.id}/details`);
    if (!d) continue;
    if (!rules.length) console.log('detail keys', Object.keys(d));
    rules.push({ format: d.format, players: d.players, isOnline: d.isOnline, decklists: d.decklists, bannedCards: d.bannedCards, specialRules: d.specialRules, platform: d.platform });
  }
  rules.forEach(r => console.log(cut(r, 500)));
  for (const t of big.slice(0, 3)) {
    const s = await get(`${API}/tournaments/${t.id}/standings`);
    if (!s) continue;
    const lists = s.filter(p => Array.isArray(p.decklist) && p.decklist.length);
    console.log('entries', s.length, 'with list', lists.length, 'entry keys', Object.keys(s[0] || {}), 'decklist type', typeof (s[0] || {}).decklist);
    const mons = lists.flatMap(p => p.decklist);
    const keys = {}; mons.forEach(m => Object.keys(m).forEach(k => { keys[k] = (keys[k] || 0) + 1; }));
    console.log('mons', mons.length, 'keys', keys, 'with nature', mons.filter(m => m.nature).length);
    console.log('sample', cut(mons.slice(0, 3), 900));
  }

  const html = await get('https://www.pokedata.ovh/standings2/', true);
  if (html) {
    console.log('length', html.length);
    console.log(html.slice(0, 5000));
    console.log('--- hrefs', cut([...new Set([...html.matchAll(/href\s*=\s*["']?([^"' >]+)/gi)].map(m => m[1]))].slice(0, 120), 6000));
    console.log('--- 7 digit ids', cut([...new Set(html.match(/\b\d{7}\b/g) || [])], 2000));
    [...html.matchAll(/1000088/g)].slice(0, 3).forEach(m => console.log('--- context\n' + html.slice(Math.max(0, m.index - 600), m.index + 600)));
    console.log('--- tail\n' + html.slice(-3000));
  }
  for (const id of ['1000088', '1000090', '1000072']) {
    const r = await get(`https://www.pokedata.ovh/standings2/RosterData/${id}.json`);
    if (!r) continue;
    console.log('type', Array.isArray(r) ? 'array' : typeof r, 'length', r.length);
    const div = {}; (r || []).forEach(p => { div[p.d] = (div[p.d] || 0) + 1; });
    console.log('divisions', div, 'with tl', r.filter(p => Array.isArray(p.tl) && p.tl.length).length, 'entry keys', Object.keys(r[0] || {}));
    const with_ = r.find(p => Array.isArray(p.tl) && p.tl.length);
    if (with_) console.log('tl sample', cut(with_.tl.slice(0, 3), 900));
  }
})().catch(e => { console.error(e); process.exit(1); });
