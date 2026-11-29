'use strict';
/* Collects tournament statistics, one file per regulation (src/stats/<reg>.js), with online and official events kept apart:
     online   - Limitless TCG's public tournament API (play.limitlesstcg.com/api)
     official - the team lists of official events published by Pokedata (pokedata.ovh/standings2)
   Usage: node tools/update-stats.js [options]
     --reg M-C           only this regulation, even if its file is already final (default: every one still open)
     --players 25        smallest online tournament to count
     --min-online 200    refuse to write the online part with fewer teams
     --min-official 50   the same for the official part
     --force             accept a result much smaller than the one already in the file
     --no-limitless      leave the online part as it is
     --no-pokedata       leave the official part as it is
     --cached            rebuild from tools/.cache without any request
     --out src/stats     folder of the files
   Which regulation an event belongs to: online events say it themselves (their Limitless format), official events by their
   date (src/regs.js). Manual corrections are in tools/online-events.json and tools/official-events.json. A regulation is updated while it is played; its file
   becomes final with the first complete run five days after its end (or after its last official event, when one is played
   later) and is not touched again.
   Only counts are written: no player names, and the cache keeps team lists without them.
   Set LIMITLESS_API_KEY to send an API key (not needed for tournament data). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');

/* limits that keep the generated files small */
const LIMITS = { sets: 150, minMon: 10, minPair: 3, partners: 40, moves: 12, abilities: 3, items: 6, natures: 4 };
/* an event with a larger share of unknown Pokémon or items does not follow the regulation: it is left out */
const MAX_UNKNOWN = 0.05;
const FINAL_AFTER_DAYS = 5;
/* the log points out online events whose teams look unlike the others (own rules written only in their description): fewer
   than UNUSUAL times the usual number of Pokémon among the COMMON most used, or a title that says so */
const COMMON = 30, UNUSUAL = 0.6;
const RULES_IN_TITLE = /off.?meta|mono|ban(ned|list)|random|randbat|draft|little cup|metronome|no (mega|reg)/i;

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

function load(...files) {
  const ctx = {}; vm.createContext(ctx);
  files.forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), ctx));
  return ctx;
}
const loadGame = () => load('data.js');
const loadRegs = () => load('regs.js').REGS;

/* ---------- names ---------- */
const WORDS = { alolan: 'alola', hisuian: 'hisui', galarian: 'galar', paldean: 'paldea', female: 'f' };
const DROP = ['male', 'm', 'form', 'forme', 'flower', 'breed', 'style', 'mask', 'of', 'the', 'kind', 'variety', 'size', 'average', 'family', 'midday', 'amped'];
/* species whose other forms are only cosmetic or appear during battle: extra words can be ignored */
const COSMETIC = ['aegislash', 'palafin', 'vivillon', 'maushold', 'sinistcha', 'polteageist', 'tatsugiri', 'squawkabilly', 'alcremie', 'florges', 'furfrou', 'gastrodon', 'gourgeist', 'mimikyu', 'morpeko'];

/* forms that only appear during battle */
const FORMS = { 'Aegislash-Blade': 'Aegislash', 'Palafin-Hero': 'Palafin' };

function makeResolver(game) {
  const DEX = game.POKEDEX_CHAMPIONS, LOCK = game.LOCK_ITEM_LOOKUP, MV = game.MOVES_CHAMPIONS;
  const tokens = s => {
    const t = String(s || '').toLowerCase().replace(/♀/g, ' female ').replace(/♂/g, ' male ').replace(/[’'.]/g, '').split(/[^a-z0-9]+/).filter(Boolean).map(w => WORDS[w] || w);
    return [...new Set(t)];
  };
  const key = t => t.slice().sort().join(' ');
  const dex = new Map(); Object.keys(DEX).forEach(n => dex.set(key(n.toLowerCase().replace(/[’'.]/g, '').split(/[^a-z0-9]+/).filter(Boolean)), n));
  const stones = new Map(); Object.keys(LOCK).forEach(n => { if (!DEX[n]) return; const k = norm(LOCK[n]); if (!stones.has(k)) stones.set(k, []); stones.get(k).push(n); });
  const byNorm = list => new Map(list.map(a => [norm(a), a]));
  const moves = byNorm(Object.keys(MV)), abilities = byNorm(game.ABILITIES_CHAMPIONS), items = byNorm(game.ITEMS_CHAMPIONS), natures = byNorm(Object.keys(game.NATURES));
  Object.keys(LOCK).forEach(n => items.set(norm(LOCK[n]), LOCK[n]));

  function lookup(text) {
    let t = tokens(text); if (!t.length) return null;
    if (dex.has(key(t))) return dex.get(key(t));
    t = t.filter(w => !DROP.includes(w));
    if (dex.has(key(t))) return dex.get(key(t));
    if (t.includes('rotom')) t = t.filter((w, i) => w !== 'rotom' || i === t.indexOf('rotom'));
    if (t.includes('tauros') && t.includes('paldea')) {
      const breed = ['blaze', 'aqua'].find(b => t.includes(b)) || 'combat';
      return dex.get(key(['tauros', 'paldea', breed])) || null;
    }
    const base = t.find(w => COSMETIC.includes(w));
    if (base) return dex.get(base) || null;
    return null;
  }
  const baseOf = mega => mega.replace(/^Mega /, '').replace(/ [XYZ]$/, '');
  /* species name as the app writes it; a Mega Stone turns the species into its Mega form */
  function species(id, name, item) {
    /* the id and the name can differ in detail ("rotom" / "Wash Rotom"): keep the more precise one */
    const a = lookup(id), b = lookup(name);
    let n = b && (!a || b.startsWith(a + '-')) ? b : a;
    const megas = stones.get(norm(item)) || [];
    /* some lists write the Eternal Flower Floette as plain Floette */
    if (!n && norm(id || name) === 'floette' && megas.includes('Mega Floette')) n = 'Floette-Eternal';
    if (!n) return null;
    if (FORMS[n]) n = FORMS[n];
    for (const m of megas) {
      const b = baseOf(m);
      if (n === b || (m === 'Mega Floette' && n === 'Floette-Eternal')) return m;
      if (/^Meowstic/.test(b) && /^Meowstic/.test(n)) return n === 'Meowstic-F' ? 'Mega Meowstic-F' : 'Mega Meowstic-M';
    }
    return n;
  }
  const get = map => x => map.get(norm(x)) || null;
  return { species, lookup, move: get(moves), ability: get(abilities), item: get(items), nature: get(natures), DEX };
}

/* ---------- one team list ---------- */
const newUnknown = () => ({ slots: 0, missed: 0, badItems: 0, species: new Map(), items: new Map() });
const bump = (m, k, n) => m.set(k, (m.get(k) || 0) + (n || 1));
/* list: [{id,name,item,ability,attacks[],nature}]; a team needs at least four Pokémon the app knows */
function readTeam(list, R, unknown) {
  if (!Array.isArray(list)) return null;
  const team = [], seen = new Set();
  for (const raw of list.slice(0, 6)) {
    if (!raw || typeof raw !== 'object') continue;
    const item = R.item(raw.item), n = R.species(raw.id, raw.name, raw.item);
    if (unknown) {
      unknown.slots++;
      if (!item && raw.item && !/^(no item|none)$/i.test(String(raw.item).trim())) { unknown.badItems++; bump(unknown.items, String(raw.item).slice(0, 40)); }
    }
    if (!n) { if (unknown) { unknown.missed++; bump(unknown.species, String(raw.name || raw.id || '?').slice(0, 40)); } continue; }
    if (seen.has(n)) continue; seen.add(n);
    const mv = [...new Set((Array.isArray(raw.attacks) ? raw.attacks : []).map(R.move).filter(Boolean))].slice(0, 4);
    team.push({ n, ab: R.ability(raw.ability), it: item, mv, na: R.nature(raw.nature) });
  }
  return team.length >= 4 ? team : null;
}
/* the team lists of one event: counted, flagged (something unknown in it) or left out (too much of it) */
function judgeEvent(lists, R) {
  const unknown = newUnknown(), teams = lists.map(l => readTeam(l, R, unknown)).filter(Boolean);
  const share = n => (unknown.slots ? n / unknown.slots : 0);
  const excluded = share(unknown.missed) > MAX_UNKNOWN || share(unknown.badItems) > MAX_UNKNOWN;
  return { teams, unknown, excluded, flagged: !excluded && !!(unknown.missed || unknown.badItems) };
}
const describe = u => [[u.species, 'Pokémon'], [u.items, 'items']].filter(x => x[0].size)
  .map(([m, label]) => `unknown ${label}: ${[...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ×${v}`).join(', ')}`).join('; ');

/* ---------- counts ---------- */
/* mons: every Pokémon, most used first, with its number of teams in n. sets and pair describe the first sets.length of them */
function aggregate(teams, limits) {
  const L = Object.assign({}, LIMITS, limits || {});
  const total = new Map();
  teams.forEach(t => t.forEach(p => bump(total, p.n)));
  const order = [...total.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const mons = order.map(e => e[0]), n = order.map(e => e[1]);
  const detailed = Math.min(L.sets, n.filter(c => c >= L.minMon).length);
  const ix = new Map(mons.slice(0, detailed).map((x, i) => [x, i]));
  const pairs = Array.from({ length: detailed }, () => new Map());
  const sets = Array.from({ length: detailed }, () => ({ mv: new Map(), ab: new Map(), it: new Map(), na: new Map() }));
  const add = (m, k) => { if (k) bump(m, k); };
  for (const team of teams) {
    const ids = team.map(p => ix.get(p.n)).filter(i => i !== undefined);
    for (const a of ids) for (const b of ids) if (a !== b) bump(pairs[a], b);
    team.forEach(p => { const i = ix.get(p.n); if (i === undefined) return; const s = sets[i]; p.mv.forEach(m => add(s.mv, m)); add(s.ab, p.ab); add(s.it, p.it); add(s.na, p.na); });
  }
  const top = (m, k) => [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, k);
  return {
    mons, n,
    sets: sets.map(s => ({ mv: top(s.mv, L.moves), ab: top(s.ab, L.abilities), it: top(s.it, L.items), na: top(s.na, L.natures) })),
    pair: pairs.map(m => [...m.entries()].filter(e => e[1] >= L.minPair).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, L.partners))
  };
}

/* ---------- files ---------- */
const SOURCES = ['online', 'official'];
function render(file) {
  const json = x => JSON.stringify(x).replace(/</g, '\\u003c');
  const parts = [`"reg":${json(file.reg)}`, `"updated":${json(file.updated)}`, `"final":${!!file.final}`].concat(SOURCES.filter(s => file[s]).map(s => `"${s}":${json(file[s])}`));
  return `/* Tournament statistics, Pokémon Champions VGC, Regulation ${file.reg}. GENERATED by tools/update-stats.js: do not edit by hand.
   online: Limitless TCG tournaments. official: official events, team lists published by Pokedata. Counts only. */
STATS_DATA.push({
${parts.join(',\n')}
});
`;
}
function readFile(f) {
  if (!fs.existsSync(f)) return null;
  const ctx = { STATS_DATA: [] }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
  return ctx.STATS_DATA[0] ? JSON.parse(JSON.stringify(ctx.STATS_DATA[0])) : null;
}
const fileName = reg => reg.toLowerCase().replace(/[^a-z0-9-]/g, '') + '.js';

/* ---------- dates ---------- */
const day = x => String(x || '').slice(0, 10);
const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400e3).toISOString().slice(0, 10);
const regOf = (regs, date) => regs.find(r => date >= r.from && date <= r.to) || null;
/* the regulations to collect today: covered by the game data, already started and not final */
function targets(regs, today, existing, only) {
  if (only) {
    const r = regs.find(x => x.id === only);
    if (!r) throw new Error(`unknown regulation ${only}: add it to src/regs.js`);
    if (!r.collect) throw new Error(`${only} is not marked "collect" in src/regs.js: src/data.js must cover its Pokémon and items first`);
    return [r];
  }
  return regs.filter(r => r.collect && today >= r.from && !(existing(r.id) || {}).final);
}

/* ---------- the list of official events ---------- */
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/* "November 28-29, 2026", "October 31-November 1, 2026", "November 14, 2026", "December 28, 2026-January 1, 2027" */
function parseDates(text) {
  const m = /^\s*([A-Za-z]+) (\d{1,2})(?:, (\d{4}))?(?:\s*[-–]\s*(?:([A-Za-z]+) )?(\d{1,2}))?, (\d{4})\s*$/.exec(text || '');
  if (!m) return null;
  const m1 = MONTHS.indexOf(m[1].toLowerCase()), m2 = m[4] ? MONTHS.indexOf(m[4].toLowerCase()) : m1;
  if (m1 < 0 || m2 < 0) return null;
  const year = +m[6], year1 = m[3] ? +m[3] : m1 > m2 ? year - 1 : year;
  const iso = (y, mo, d) => `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { start: iso(year1, m1, +m[2]), end: iso(year, m2, +(m[5] || m[2])) };
}
const plainText = s => String(s || '').replace(/&eacute;/g, 'é').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').trim();
/* the video game events of pokedata.ovh/standings2/ */
function parseEvents(html) {
  const out = [];
  for (const m of String(html).matchAll(/<div class="tournament vg"[^>]*>([\s\S]*?)<\/form>/g)) {
    const id = (/name="id" value="(\d{1,12})"/.exec(m[1]) || [])[1], name = plainText((/class="title">([^<]*)</.exec(m[1]) || [])[1]);
    const dates = parseDates((/class="dates">([^<]*)</.exec(m[1]) || [])[1]);
    if (id && name && dates) out.push({ id, name, start: dates.start, end: dates.end });
  }
  return out;
}
/* regionals, internationals, special championships and worlds; not the online cups for professors */
const isMajor = name => /regional|international|special|world/i.test(name) && !/online cup|professor/i.test(name);

/* ---------- download ---------- */
function makeGet(opts, io) {
  const last = {}, blocked = {};
  fs.mkdirSync(opts.cache, { recursive: true });
  /* keep: how long a cached answer stays valid in ms (Infinity: for ever). Only reduce(answer) is stored. */
  return async function get(url, file, keep, reduce, text) {
    const f = path.join(opts.cache, file);
    if (fs.existsSync(f) && (opts.cached || io.now() - fs.statSync(f).mtimeMs < keep)) return JSON.parse(fs.readFileSync(f, 'utf8'));
    if (opts.cached) throw new Error('no cached answer for ' + url);
    const host = new URL(url).hostname, limitless = /limitlesstcg/.test(host);
    const headers = { 'User-Agent': 'EVSmith-stats-updater/2.0 (open-source hobby tool; https://github.com/algos00/evsmith)', Accept: text ? 'text/html' : 'application/json' };
    if (limitless && process.env.LIMITLESS_API_KEY) headers['X-Access-Key'] = process.env.LIMITLESS_API_KEY;
    for (let attempt = 1; ; attempt++) {
      const wait = Math.max((last[host] || 0) + (limitless ? opts.delayLimitless : opts.delayPokedata) - io.now(), (blocked[host] || 0) - io.now());
      if (wait > 0) await io.sleep(wait);
      last[host] = io.now();
      let res, body;
      try {
        res = await io.fetch(url, { headers });
        if (res.ok) body = text ? await res.text() : await res.json();
      } catch (e) { if (attempt <= 3) { await io.sleep(20000); continue; } throw new Error(`${e.message} for ${url}`); }
      /* Limitless says how many requests are left in the current window */
      const rate = (res.headers && res.headers.get('ratelimit')) || '', left = /\br=(\d+)/.exec(rate), reset = /\bt=(\d+)/.exec(rate);
      if (left && reset && +left[1] <= 2) blocked[host] = io.now() + (Math.min(600, +reset[1]) + 1) * 1000;
      if ((res.status === 429 || res.status >= 500) && attempt <= 4) { const s = Math.min(600, +(res.headers && res.headers.get('retry-after')) || 60); io.log(`HTTP ${res.status}: waiting ${s} s`); await io.sleep(s * 1000); continue; }
      if (!res.ok) { const e = new Error(`HTTP ${res.status} for ${url}`); e.status = res.status; throw e; }
      const value = reduce(body);
      fs.writeFileSync(f, JSON.stringify(value));
      return value;
    }
  };
}

const API = 'https://play.limitlesstcg.com/api', POKEDATA = 'https://www.pokedata.ovh/standings2';
const safe = x => String(x).replace(/[^A-Za-z0-9_-]/g, '');
const present = x => (Array.isArray(x) ? x.length > 0 : x && typeof x === 'object' ? Object.keys(x).length > 0 : !!x && String(x).trim() !== '');
/* only the team lists are kept: nothing about who played them */
const listsOfStandings = rows => { if (!Array.isArray(rows)) throw new Error('unexpected standings'); return rows.map(p => p && p.decklist).filter(l => Array.isArray(l) && l.length).map(l => l.map(m => m && { id: m.id, name: m.name, item: m.item, ability: m.ability, attacks: m.attacks, nature: m.nature })); };
/* Pokedata roster: one entry per player, tl = [[dex, form, nature, tera, ability, name, item, [moves]] x6]; Masters division only */
const listsOfRoster = rows => {
  if (!Array.isArray(rows)) throw new Error('unexpected roster');
  const divisions = rows.some(p => p && p.d);
  return rows.filter(p => p && Array.isArray(p.tl) && p.tl.length && (!divisions || /^m/i.test(p.d)))
    .map(p => p.tl.filter(Array.isArray).map(m => ({ name: m[5], item: m[6], ability: m[4], attacks: m[7], nature: m[2] })));
};

/* every VGC tournament since a date, newest first */
async function limitlessList(get, since) {
  const rows = [], seen = new Set();
  for (let page = 1; page <= 60; page++) {
    const r = await get(`${API}/tournaments?game=VGC&limit=500&page=${page}`, `limitless_list_${page}.json`, 3 * 3600e3,
      x => { if (!Array.isArray(x)) throw new Error('unexpected tournament list'); return x.map(t => ({ id: t.id, name: t.name, format: t.format, date: t.date, players: t.players })); });
    const fresh = r.filter(t => !seen.has(t.id));
    fresh.forEach(t => { seen.add(t.id); rows.push(t); });
    /* an empty, repeated or too old page ends the search */
    if (!fresh.length || r.every(t => day(t.date) < since)) break;
  }
  return rows;
}

async function collectOnline(reg, rows, regs, ctx) {
  const { get, R, opts, today, log, report } = ctx;
  const from = addDays(reg.from, -1), to = addDays(reg.to, 1), known = new Set(regs.map(r => r.limitless));
  const found = [];
  const over = opts.online || {}, added = new Map((over.add || []).map(e => [String(e.id), e.reg]));
  let skipped = 0;
  for (const t of rows) {
    const d = day(t.date);
    if (!(+t.players >= opts.players) || d > today) continue;
    const inside = d >= from && d <= to, label = `${t.id} ${d} "${String(t.name).slice(0, 60)}" (${t.players} players, format ${t.format})`;
    /* a tournament listed by hand belongs to the regulation written there, whatever its format says */
    const forced = added.get(String(t.id)), mine = forced ? forced === reg.id : t.format === reg.limitless;
    const skip = (over.skip || {})[t.id];
    if (skip) { if (mine) { report.excluded.push(`${label}: ${skip}`); if (inside) skipped++; } }
    else if (mine) { if (inside) found.push(forced ? Object.assign({ added: true }, t) : t); else report.excluded.push(`${label}: dated outside ${reg.id}`); }
    else if (!forced && inside && !known.has(t.format)) report.excluded.push(`${label}: regulation not recognised`);
  }
  log(`${reg.id} online: ${found.length} Limitless tournaments with ${opts.players}+ players`);
  const out = { teams: [], events: 0, flagged: 0, excluded: skipped, failed: 0, found: found.length, dates: [] }, seen = [];
  for (let i = 0; i < found.length; i++) {
    const t = found[i], id = safe(t.id), label = `${id} ${day(t.date)} "${String(t.name).slice(0, 60)}"`;
    if (i % 25 === 0) log(`${reg.id} online: ${i}/${found.length}`);
    try {
      /* a tournament of the last three days may still change */
      const keep = day(t.date) < addDays(today, -3) ? Infinity : 3600e3;
      const d = await get(`${API}/tournaments/${id}/details`, `limitless_${id}_details.json`, keep,
        x => ({ isOnline: x.isOnline, decklists: x.decklists, bannedCards: x.bannedCards, specialRules: x.specialRules }));
      const why = d.isOnline === false ? 'played in person' : d.decklists === false ? 'no team lists' : present(d.bannedCards) ? 'has banned Pokémon or items: ' + JSON.stringify(d.bannedCards).slice(0, 120) : present(d.specialRules) ? 'has special rules: ' + JSON.stringify(d.specialRules).slice(0, 120) : '';
      if (why) { out.excluded++; report.excluded.push(`${label}: ${why}`); continue; }
      const lists = await get(`${API}/tournaments/${id}/standings`, `limitless_${id}_lists.json`, keep, listsOfStandings);
      const j = judgeEvent(lists, R);
      addEvent(out, j, day(t.date), label, report);
      if (!j.excluded && j.teams.length) seen.push({ label, name: String(t.name), added: !!t.added, teams: j.teams });
    } catch (e) { out.failed++; report.failed.push(`${label}: ${e.message}`); }
  }
  reviewEvents(seen, report);
  return out;
}

/* compares the teams of every event with those of the tournaments that declare the regulation, to be read by a person */
function reviewEvents(events, report) {
  const declared = events.filter(e => !e.added), count = new Map();
  declared.forEach(e => e.teams.forEach(t => t.forEach(m => bump(count, m.n))));
  const common = new Set([...count].sort((a, b) => b[1] - a[1]).slice(0, COMMON).map(x => x[0]));
  const perTeam = list => { let teams = 0, mons = 0; list.forEach(e => e.teams.forEach(t => { teams++; mons += t.filter(m => common.has(m.n)).length; })); return teams ? mons / teams : 0; };
  const usual = perTeam(declared);
  events.forEach(e => {
    const own = perTeam([e]), odd = own < usual * UNUSUAL;
    const line = `${e.label}: ${e.teams.length} teams, ${own.toFixed(1)} of their Pokémon among the ${COMMON} most used (usual: ${usual.toFixed(1)})`;
    if (e.added) report.added.push(line + (odd ? ' UNUSUAL' : ''));
    else if (odd || RULES_IN_TITLE.test(e.name)) report.unusual.push(line);
  });
}

function addEvent(out, j, date, label, report) {
  if (j.excluded) { out.excluded++; report.excluded.push(`${label}: too much outside the game data (${describe(j.unknown)})`); return; }
  if (!j.teams.length) return;
  out.events++; out.dates.push(date); j.teams.forEach(t => out.teams.push(t));
  if (j.flagged) { out.flagged++; report.flagged.push(`${label}: counted without them (${describe(j.unknown)})`); }
  j.unknown.species.forEach((v, k) => bump(report.species, k, v));
}

async function officialEvents(get, overrides) {
  const listed = await get(`${POKEDATA}/`, 'pokedata_events.json', 3 * 3600e3, parseEvents, true);
  if (!listed.length) throw new Error('no video game event found on the Pokedata page: its layout may have changed');
  const all = new Map(listed.map(e => [e.id, e]));
  (overrides.add || []).forEach(e => all.set(String(e.id), { id: safe(e.id), name: e.name, start: e.start, end: e.end || e.start, added: true }));
  return [...all.values()].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
}

async function collectOfficial(reg, events, regs, ctx) {
  const { get, R, opts, today, log, report } = ctx, over = opts.overrides;
  const out = { teams: [], events: 0, flagged: 0, excluded: 0, failed: 0, found: 0, dates: [] };
  for (const e of events) {
    const named = (over.byName || []).find(x => e.name.toLowerCase().includes(x.name.toLowerCase()) && e.start >= x.from && e.start <= x.to);
    const forced = (over.reg || {})[e.id] || (named && named.reg), r = forced || (regOf(regs, e.start) || {}).id;
    const label = `${e.id} ${e.start} "${e.name.slice(0, 70)}"`;
    if (r !== reg.id) { if (!r && e.start >= reg.from) report.excluded.push(`${label}: regulation not recognised for this date`); continue; }
    const skip = (over.skip || {})[e.id] || (!e.added && !(over.reg || {})[e.id] && !isMajor(e.name) ? 'not a regional, international, special or world championship' : '') || (e.end >= today ? 'not finished yet' : '');
    if (skip) { report.excluded.push(`${label}: ${skip}`); continue; }
    out.found++;
    try {
      const keep = e.end < addDays(today, -7) ? Infinity : 3 * 3600e3;
      const lists = await get(`${POKEDATA}/RosterData/${safe(e.id)}.json`, `pokedata_${safe(e.id)}_lists.json`, keep, listsOfRoster);
      const j = judgeEvent(lists, R);
      log(`${reg.id} official: ${label}: ${j.teams.length} teams`);
      addEvent(out, j, e.start, label, report);
    } catch (err) {
      if (err.status === 404) report.excluded.push(`${label}: no team lists published`);
      else { out.failed++; report.failed.push(`${label}: ${err.message}`); }
    }
  }
  return out;
}

/* the new part of the file, or null with the reason why the old one must stay */
function section(kind, got, old, today, opts) {
  const min = kind === 'online' ? opts.minOnline : opts.minOfficial, teams = got.teams.length;
  const before = old ? old.info.teams : 0;
  if (teams < min) return { why: `only ${teams} teams (minimum ${min})`, broken: got.failed > 0 || before > 0 };
  if (before && !opts.force && (teams < before * 0.8 || (got.failed && teams < before))) return { why: `${teams} teams, fewer than the ${before} already stored`, broken: true };
  if (!before && got.failed > Math.max(3, got.found * 0.1)) return { why: `${got.failed} of ${got.found} events could not be read`, broken: true };
  if (before && got.failed > Math.max(3, got.found * 0.03)) return { why: `${got.failed} of ${got.found} events could not be read`, broken: true };
  const dates = got.dates.slice().sort();
  const info = { source: kind === 'online' ? 'Limitless TCG' : 'Pokedata', date: today, from: dates[0], to: dates[dates.length - 1], events: got.events, teams, flagged: got.flagged, excluded: got.excluded };
  if (kind === 'online') info.minPlayers = opts.players;
  return { data: Object.assign({ info }, aggregate(got.teams)), broken: false };
}
const withoutDate = s => (s ? JSON.stringify(Object.assign({}, s, { info: Object.assign({}, s.info, { date: '' }) })) : '');

const DEFAULTS = { reg: '', players: 25, minOnline: 200, minOfficial: 50, force: false, limitless: true, pokedata: true, cached: false, delayLimitless: 6500, delayPokedata: 3000 };

/* io: {fetch, sleep, now, log}. Returns {written, problems, report} */
async function run(options, io) {
  const opts = Object.assign({}, DEFAULTS, { out: path.join(ROOT, 'src', 'stats'), cache: path.join(__dirname, '.cache') }, options);
  const corrections = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  opts.overrides = opts.overrides || corrections('official-events.json');
  opts.online = opts.online || corrections('online-events.json');
  const regs = opts.regs || loadRegs(), today = opts.today || new Date(io.now()).toISOString().slice(0, 10), log = io.log;
  const stored = id => readFile(path.join(opts.out, fileName(id)));
  const list = targets(regs, today, stored, opts.reg);
  const written = [], problems = [];
  const report = { excluded: [], flagged: [], failed: [], added: [], unusual: [], species: new Map() };
  regs.filter(r => today >= r.from && today <= r.to && !r.collect).forEach(r => problems.push(`Regulation ${r.id} is being played but src/data.js does not cover it yet: no statistics are collected for it.`));
  if (!list.length) { log('Nothing to collect: every covered regulation is final.'); return { written, problems, report }; }
  const get = makeGet(opts, io), R = makeResolver(opts.game || loadGame()), ctx = { get, R, opts, today, log, report };

  let rows = null, events = null;
  if (opts.limitless) { try { rows = await limitlessList(get, addDays(list[0].from, -1)); } catch (e) { problems.push('Limitless: ' + e.message); } }
  if (opts.pokedata) { try { events = await officialEvents(get, opts.overrides); } catch (e) { problems.push('Pokedata: ' + e.message); } }

  for (const reg of list) {
    const old = stored(reg.id), file = { reg: reg.id, updated: today };
    let complete = !!(rows && events), changed = false;
    for (const kind of SOURCES) {
      const input = kind === 'online' ? rows : events, before = old && old[kind];
      if (before) file[kind] = before;
      if (!input) continue;
      const got = await (kind === 'online' ? collectOnline : collectOfficial)(reg, input, regs, ctx);
      const s = section(kind, got, before, today, opts);
      if (s.broken) complete = false;
      if (!s.data) { problems.push(`${reg.id} ${kind}: ${s.why}${before ? ': the stored part is kept' : ': not written'}`); continue; }
      if (withoutDate(s.data) !== withoutDate(before)) { file[kind] = s.data; changed = true; }
      log(`${reg.id} ${kind}: ${s.data.info.teams} teams from ${s.data.info.events} events (${s.data.info.from} to ${s.data.info.to}), ${s.data.info.flagged} flagged, ${s.data.info.excluded} left out`);
    }
    file.final = complete && today >= addDays(reg.lastEvent || reg.to, FINAL_AFTER_DAYS) && SOURCES.every(s => file[s]);
    if (!SOURCES.some(s => file[s])) continue;
    if (!changed && !(file.final && !(old && old.final))) { log(`${reg.id}: no change`); continue; }
    fs.mkdirSync(opts.out, { recursive: true });
    const target = path.join(opts.out, fileName(reg.id)), out = render(file);
    fs.writeFileSync(target, out); written.push(target);
    log(`wrote ${target} (${(out.length / 1024).toFixed(0)} KB${file.final ? ', final' : ''})`);
  }
  return { written, problems, report };
}

module.exports = { loadGame, loadRegs, makeResolver, readTeam, judgeEvent, aggregate, render, readFile, fileName, regOf, targets, parseDates, parseEvents, isMajor, run };

async function main() {
  const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
  const opts = {
    reg: typeof arg('reg') === 'string' ? arg('reg') : '', players: +arg('players', DEFAULTS.players), minOnline: +arg('min-online', DEFAULTS.minOnline), minOfficial: +arg('min-official', DEFAULTS.minOfficial),
    force: !!arg('force', false), limitless: !arg('no-limitless', false), pokedata: !arg('no-pokedata', false), cached: !!arg('cached', false)
  };
  if (typeof arg('out') === 'string') opts.out = path.resolve(arg('out'));
  const io = { fetch: (u, o) => fetch(u, Object.assign({ signal: AbortSignal.timeout(60000) }, o)), sleep: ms => new Promise(r => setTimeout(r, ms)), now: () => Date.now(), log: m => console.log(m) };
  const r = await run(opts, io);
  const show = (title, list) => { if (!list.length) return; console.log(`\n${title} (${list.length}):`); list.forEach(x => console.log('  ' + x)); };
  show('Left out', r.report.excluded); show('Counted but flagged', r.report.flagged); show('Could not be read', r.report.failed);
  show('Counted because listed in online-events.json', r.report.added); show('Counted, worth a look (unusual teams or title)', r.report.unusual);
  if (r.report.species.size) console.log(`\nNames not in the app's game data: ${[...r.report.species].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ×${v}`).join(', ')}`);
  r.problems.forEach(p => console.log(`::warning::${p}`));
  /* fail only when a regulation still has no data because something went wrong */
  const missing = targets(loadRegs(), new Date().toISOString().slice(0, 10), () => null, opts.reg).filter(x => !fs.existsSync(path.join(opts.out || path.join(ROOT, 'src', 'stats'), fileName(x.id))));
  if (missing.length && r.problems.length) throw new Error('no statistics for ' + missing.map(x => x.id).join(', '));
}

if (require.main === module) main().catch(e => { console.error('update-stats failed:', e.message); process.exit(1); });
