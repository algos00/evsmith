'use strict';
/* Collects usage statistics, one file per regulation (src/stats/<reg>.js), with two sources kept apart:
     online - team lists of the larger online tournaments, from Limitless TCG's public API (play.limitlesstcg.com/api)
     ladder - the monthly statistics of the Pokémon Showdown ladder that Smogon publishes (smogon.com/stats)
   Usage: node tools/update-stats.js [options]
     --reg M-C            only this regulation, even if its file is already final (default: every one still open)
     --players 50         smallest online tournament to count
     --min-online 200     refuse to write the online part with fewer teams
     --min-battles 10000  refuse to write the ladder part with fewer battles
     --force              accept a result much smaller than the one already in the file
     --no-limitless       leave the online part as it is
     --no-smogon          leave the ladder part as it is
     --cached             rebuild from tools/.cache without any request
     --out src/stats      folder of the files
   Which regulation the data belong to is said by the source: online events by their Limitless format, ladder statistics
   by the name of the Showdown format. Manual corrections to the online events are in tools/online-events.json. A
   regulation is updated while it is played; its file becomes final with the first complete run, five days or more after
   its end, that has every month of ladder statistics, and is not touched again.
   Only counts are written: no player names, and the cache keeps team lists without them.
   Set LIMITLESS_API_KEY to send an API key (not needed for tournament data). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const { appName } = require('./build-data.js');

/* limits that keep the generated files small */
const LIMITS = { sets: 150, minMon: 10, minPair: 3, partners: 40, moves: 12, abilities: 3, items: 6, natures: 4 };
/* an event with a larger share of unknown Pokémon or items does not follow the regulation: it is left out */
const MAX_UNKNOWN = 0.05;
const FINAL_AFTER_DAYS = 5;
/* ladder statistics: Smogon's weighting at 1630 (players rated higher count more). Its 1760 weighting rests on so few
   players that a handful of teams moves the numbers. The last month of a regulation is read only if the regulation was
   played for at least this many of its days */
const SMOGON_CUTOFF = 1630, MIN_LAST_MONTH_DAYS = 7;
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
    /* team lists give a Mega Pokémon the ability it has before Mega Evolution: it is counted with its own, the only one */
    const mega = /^Mega /.test(n) && R.DEX[n].abs.length === 1;
    team.push({ n, ab: mega ? R.DEX[n].abs[0] : R.ability(raw.ability), it: item, mv, na: R.nature(raw.nature) });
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
  const total = new Map(), sets = new Map(), pairs = new Map();
  for (const team of teams) {
    for (const p of team) {
      bump(total, p.n);
      const s = entry(sets, p.n, newSet);
      p.mv.forEach(m => bump(s.mv, m)); if (p.ab) bump(s.ab, p.ab); if (p.it) bump(s.it, p.it); if (p.na) bump(s.na, p.na);
      for (const q of team) if (q.n !== p.n) bump(entry(pairs, p.n, () => new Map()), q.n);
    }
  }
  return tables(total, sets, pairs, limits);
}
const entry = (map, key, make) => { let v = map.get(key); if (!v) map.set(key, v = make()); return v; };
const newSet = () => ({ mv: new Map(), ab: new Map(), it: new Map(), na: new Map() });
/* counts by name (whole or weighted) into the tables of a file: rounded, the largest first, cut to the limits */
function tables(total, setsBy, pairsBy, limits) {
  const L = Object.assign({}, LIMITS, limits || {});
  const order = [...total.entries()].map(([k, v]) => [k, Math.round(v)]).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const mons = order.map(e => e[0]), n = order.map(e => e[1]);
  const detailed = Math.min(L.sets, n.filter(c => c >= L.minMon).length);
  const ix = new Map(mons.slice(0, detailed).map((x, i) => [x, i]));
  /* a weighted count can be a little above that of the Pokémon it belongs to */
  const top = (m, k, most) => [...m.entries()].map(([x, c]) => [x, Math.min(most, Math.round(c))]).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, k);
  const sets = [], pair = [];
  mons.slice(0, detailed).forEach((name, i) => {
    const s = setsBy.get(name) || newSet();
    sets.push({ mv: top(s.mv, L.moves, n[i]), ab: top(s.ab, L.abilities, n[i]), it: top(s.it, L.items, n[i]), na: top(s.na, L.natures, n[i]) });
    pair.push([...(pairsBy.get(name) || new Map())].filter(e => ix.has(e[0])).map(([x, c]) => { const j = ix.get(x); return [j, Math.min(n[i], n[j], Math.round(c))]; })
      .filter(e => e[1] >= L.minPair).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, L.partners));
  });
  return { mons, n, sets, pair };
}

/* ---------- files ---------- */
const SOURCES = ['online', 'ladder'];
function render(file) {
  const json = x => JSON.stringify(x).replace(/</g, '\\u003c');
  const parts = [`"reg":${json(file.reg)}`, `"updated":${json(file.updated)}`, `"final":${!!file.final}`].concat(SOURCES.filter(s => file[s]).map(s => `"${s}":${json(file[s])}`));
  return `/* Usage statistics, Pokémon Champions VGC, Regulation ${file.reg}. GENERATED by tools/update-stats.js: do not edit by hand.
   online: Limitless TCG tournaments. ladder: Pokémon Showdown ladder, from the monthly statistics Smogon publishes. Counts only. */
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
      const wait = Math.max((last[host] || 0) + (limitless ? opts.delayLimitless : opts.delaySmogon) - io.now(), (blocked[host] || 0) - io.now());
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

const API = 'https://play.limitlesstcg.com/api', SMOGON = 'https://www.smogon.com/stats';
const safe = x => String(x).replace(/[^A-Za-z0-9_-]/g, '');
const present = x => (Array.isArray(x) ? x.length > 0 : x && typeof x === 'object' ? Object.keys(x).length > 0 : !!x && String(x).trim() !== '');
/* only the team lists are kept: nothing about who played them */
const listsOfStandings = rows => { if (!Array.isArray(rows)) throw new Error('unexpected standings'); return rows.map(p => p && p.decklist).filter(l => Array.isArray(l) && l.length).map(l => l.map(m => m && { id: m.id, name: m.name, item: m.item, ability: m.ability, attacks: m.attacks, nature: m.nature })); };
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

/* Limitless can keep giving a new regulation's tournaments the format of the one before (seen with M-D in December 2026).
   Such a tournament counts for the newer regulation from the day after it starts, unless its title names only the older one. */
const names = (title, id) => new RegExp('(^|[^a-z0-9])' + id.replace('-', '[\\s/-]?') + '($|[^a-z0-9])', 'i').test(String(title).normalize('NFKC'));
function carried(t, reg) {
  const d = day(t.date);
  return !!reg.previous && t.format === reg.previous && d > reg.from && d <= addDays(reg.to, 1) && !(names(t.name, reg.previous) && !names(t.name, reg.id));
}
const declares = (t, reg) => t.format === reg.limitless || carried(t, reg);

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
    const forced = added.get(String(t.id)), mine = forced ? forced === reg.id : declares(t, reg);
    const skip = (over.skip || {})[t.id];
    if (skip) { if (mine) { report.excluded.push(`${label}: ${skip}`); if (inside) skipped++; } }
    else if (mine) { if (inside) found.push(forced ? Object.assign({ added: true }, t) : t); else if (!regs.some(r => carried(t, r))) report.excluded.push(`${label}: dated outside ${reg.id}`); }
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

/* how many tournaments each minimum size would keep, to choose --players with the numbers in sight */
function sizes(reg, rows, today) {
  const mine = rows.filter(t => declares(t, reg) && day(t.date) >= reg.from && day(t.date) <= reg.to && day(t.date) <= today);
  return [25, 50, 64, 100].map(k => { const l = mine.filter(t => +t.players >= k); return `${k}+: ${l.length} (${l.reduce((s, t) => s + +t.players, 0)} players)`; }).join(', ');
}

/* ---------- the ladder ---------- */
/* the months of a regulation that have, or will have, statistics worth reading: 'YYYY-MM' */
function ladderMonths(reg) {
  const out = [], end = reg.to.slice(0, 7);
  for (let m = reg.from.slice(0, 7); m <= end; m = addDays(m + '-28', 7).slice(0, 7)) {
    if (m === end && +reg.to.slice(8) < MIN_LAST_MONTH_DAYS) continue;
    out.push(m);
  }
  return out;
}
/* the name of the VGC format of a regulation in the list of a month ('' when it is not there): best of one, not best of three */
const formatIn = (html, reg) => (new RegExp(`href="(gen9championsvgc\\d{4}reg${norm(reg.id)})-${SMOGON_CUTOFF}\\.txt`).exec(String(html)) || [])[1] || '';
/* Smogon's detailed statistics ("chaos"), with only what is used: for every Pokémon its share of the teams (usage) and the
   weighted counts of what it carries and who is with it */
function reduceChaos(json) {
  if (!json || !json.info || !json.data) throw new Error('unexpected statistics');
  const species = Object.entries(json.data).map(([name, x]) => {
    const na = {};
    Object.entries(x.Spreads || {}).forEach(([k, v]) => { const nature = k.split(':')[0]; na[nature] = (na[nature] || 0) + v; });
    return { name, usage: x.usage, weight: Object.values(x.Abilities || {}).reduce((a, b) => a + b, 0), ab: x.Abilities || {}, it: x.Items || {}, mv: x.Moves || {}, na, with: x.Teammates || {} };
  });
  return { battles: json.info['number of battles'], species };
}
/* adds one month to the totals, in weighted teams. Returns what could not be matched to the game data */
function addMonth(total, month, R) {
  const used = month.species.filter(x => x.usage > 0 && x.weight > 0);
  const all = used.reduce((a, x) => a + x.weight, 0), shares = used.reduce((a, x) => a + x.usage, 0);
  if (!(all > 0 && shares > 0)) throw new Error('empty statistics');
  /* usage is the share of the teams with the Pokémon: all weights over all shares is the weighted number of teams */
  const teams = all / shares;
  const own = name => { const n = appName({ name }); return R.DEX[n] ? n : R.species(null, name, ''); };
  const unknown = new Map(); let missed = 0;
  for (const x of used) {
    const name = own(x.name);
    if (!name) { missed += x.weight; bump(unknown, x.name, Math.round(x.usage * teams)); continue; }
    const count = x.usage * teams, scale = count / x.weight, s = entry(total.sets, name, newSet);
    bump(total.mons, name, count);
    const add = (into, from, known) => Object.entries(from).forEach(([k, v]) => { const n = known(k); if (n && v > 0) bump(into, n, v * scale); });
    add(s.ab, x.ab, R.ability); add(s.it, x.it, R.item); add(s.mv, x.mv, R.move); add(s.na, x.na, R.nature);
    const p = entry(total.pairs, name, () => new Map());
    Object.entries(x.with).forEach(([k, v]) => { const n = own(k); if (n && n !== name && v > 0) bump(p, n, v); });
  }
  total.teams += teams; total.battles += +month.battles || 0;
  return { unknown, share: missed / all };
}

async function collectLadder(reg, ctx) {
  const { get, R, today, log, report } = ctx;
  const total = { mons: new Map(), sets: new Map(), pairs: new Map(), teams: 0, battles: 0 };
  const out = { total, months: [], failed: 0 };
  for (const month of ladderMonths(reg)) {
    /* the statistics of a month are published after it ends */
    if (month >= today.slice(0, 7)) continue;
    try {
      const format = await get(`${SMOGON}/${month}/`, `smogon_${month}_${norm(reg.id)}_${SMOGON_CUTOFF}_index.json`, 3 * 3600e3, html => formatIn(html, reg), true);
      if (!format) { report.excluded.push(`ladder ${month}: no ${reg.id} VGC format in Smogon's statistics`); continue; }
      const data = await get(`${SMOGON}/${month}/chaos/${format}-${SMOGON_CUTOFF}.json`, `smogon_${month}_${safe(format)}_${SMOGON_CUTOFF}.json`, Infinity, reduceChaos);
      /* a month is added only if it can be read whole */
      const found = addMonth({ mons: new Map(), sets: new Map(), pairs: new Map(), teams: 0, battles: 0 }, data, R);
      if (found.share > MAX_UNKNOWN) { out.failed++; report.failed.push(`ladder ${month}: ${(found.share * 100).toFixed(1)}% of the Pokémon are not in the game data`); continue; }
      addMonth(total, data, R);
      /* a few published numbers, to be compared with Smogon's own tables */
      const first = data.species.slice().sort((a, b) => b.usage - a.usage).slice(0, 6), share = x => (x * 100).toFixed(1) + '%';
      log(`${reg.id} ladder ${month}: most used ${first.map(x => { const best = Object.entries(x.with).sort((a, b) => b[1] - a[1])[0]; return `${x.name} ${share(x.usage)}${best ? ` (with ${best[0]} ${share(best[1] / x.weight)})` : ''}`; }).join(', ')}`);
      found.unknown.forEach((v, k) => bump(report.species, k, v));
      out.months.push(month);
      log(`${reg.id} ladder ${month}: ${format}, ${data.battles} battles`);
    } catch (e) {
      if (e.status === 404) { log(`${reg.id} ladder ${month}: not published yet`); }
      else { out.failed++; report.failed.push(`ladder ${month}: ${e.message}`); }
    }
  }
  return out;
}

/* the new part of the file, or null with the reason why the old one must stay */
function section(got, old, today, opts) {
  const teams = got.teams.length;
  const before = old ? old.info.teams : 0;
  if (teams < opts.minOnline) return { why: `only ${teams} teams (minimum ${opts.minOnline})`, broken: got.failed > 0 || before > 0 };
  if (before && !opts.force && (teams < before * 0.8 || (got.failed && teams < before))) return { why: `${teams} teams, fewer than the ${before} already stored`, broken: true };
  if (!before && got.failed > Math.max(3, got.found * 0.1)) return { why: `${got.failed} of ${got.found} events could not be read`, broken: true };
  if (before && got.failed > Math.max(3, got.found * 0.03)) return { why: `${got.failed} of ${got.found} events could not be read`, broken: true };
  const dates = got.dates.slice().sort();
  const info = { source: 'Limitless TCG', date: today, from: dates[0], to: dates[dates.length - 1], events: got.events, teams, flagged: got.flagged, excluded: got.excluded, minPlayers: opts.players };
  return { data: Object.assign({ info }, aggregate(got.teams)), broken: false };
}
/* the same for the ladder: a month that is not published yet is not an error, one that cannot be read is */
function ladderSection(got, old, today, opts) {
  const battles = got.total.battles, before = old ? old.info.battles : 0;
  if (!got.months.length && !got.failed && !before) return { why: '', broken: false };
  if (battles < opts.minBattles) return { why: `only ${battles} battles (minimum ${opts.minBattles})`, broken: got.failed > 0 || before > 0 };
  const lost = old ? old.info.months.filter(m => !got.months.includes(m)) : [];
  if (lost.length && !opts.force) return { why: `without ${lost.join(', ')}, which is already stored`, broken: true };
  if (before && !opts.force && battles < before * 0.8) return { why: `${battles} battles, fewer than the ${before} already stored`, broken: true };
  if (got.failed) return { why: 'a month could not be read', broken: true };
  const info = { source: 'Smogon', date: today, from: got.months[0], to: got.months[got.months.length - 1], months: got.months, battles, teams: Math.round(got.total.teams), cutoff: SMOGON_CUTOFF };
  return { data: Object.assign({ info }, tables(got.total.mons, got.total.sets, got.total.pairs)), broken: false };
}
const withoutDate = s => (s ? JSON.stringify(Object.assign({}, s, { info: Object.assign({}, s.info, { date: '' }) })) : '');

const DEFAULTS = { reg: '', players: 50, minOnline: 200, minBattles: 10000, force: false, limitless: true, smogon: true, cached: false, delayLimitless: 6500, delaySmogon: 2000 };

/* io: {fetch, sleep, now, log}. Returns {written, problems, report} */
async function run(options, io) {
  const opts = Object.assign({}, DEFAULTS, { out: path.join(ROOT, 'src', 'stats'), cache: path.join(__dirname, '.cache') }, options);
  opts.online = opts.online || JSON.parse(fs.readFileSync(path.join(__dirname, 'online-events.json'), 'utf8'));
  const regs = opts.regs || loadRegs(), today = opts.today || new Date(io.now()).toISOString().slice(0, 10), log = io.log;
  const stored = id => readFile(path.join(opts.out, fileName(id)));
  const list = targets(regs, today, stored, opts.reg);
  const written = [], problems = [];
  const report = { excluded: [], flagged: [], failed: [], added: [], unusual: [], species: new Map() };
  regs.filter(r => today >= r.from && today <= r.to && !r.collect).forEach(r => problems.push(`Regulation ${r.id} is being played but src/data.js does not cover it yet: no statistics are collected for it.`));
  if (!list.length) { log('Nothing to collect: every covered regulation is final.'); return { written, problems, report }; }
  const get = makeGet(opts, io), R = makeResolver(opts.game || loadGame()), ctx = { get, R, opts, today, log, report };

  let rows = null;
  if (opts.limitless) { try { rows = await limitlessList(get, addDays(list[0].from, -1)); } catch (e) { problems.push('Limitless: ' + e.message); } }

  for (const reg of list) {
    const old = stored(reg.id), file = { reg: reg.id, updated: today };
    let complete = !!rows && opts.smogon, changed = false;
    for (const kind of SOURCES) {
      const before = old && old[kind];
      if (before) file[kind] = before;
      if (kind === 'online' ? !rows : !opts.smogon) continue;
      let s;
      if (kind === 'online') {
        log(`${reg.id} tournaments by size: ${sizes(reg, rows, today)}`);
        s = section(await collectOnline(reg, rows, regs, ctx), before, today, opts);
      } else s = ladderSection(await collectLadder(reg, ctx), before, today, opts);
      if (s.broken) complete = false;
      if (!s.data) { if (s.why) problems.push(`${reg.id} ${kind}: ${s.why}${before ? ': the stored part is kept' : ': not written'}`); continue; }
      if (withoutDate(s.data) !== withoutDate(before)) { file[kind] = s.data; changed = true; }
      const i = s.data.info;
      log(kind === 'online' ? `${reg.id} online: ${i.teams} teams from ${i.events} events (${i.from} to ${i.to}), ${i.flagged} flagged, ${i.excluded} left out`
        : `${reg.id} ladder: ${i.battles} battles, ${i.teams} weighted teams (${i.months.join(', ')})`);
    }
    file.final = complete && today >= addDays(reg.to, FINAL_AFTER_DAYS) && SOURCES.every(s => file[s]) && ladderMonths(reg).every(m => file.ladder.info.months.includes(m));
    if (!SOURCES.some(s => file[s])) continue;
    if (!changed && !(file.final && !(old && old.final))) { log(`${reg.id}: no change`); continue; }
    fs.mkdirSync(opts.out, { recursive: true });
    const target = path.join(opts.out, fileName(reg.id)), out = render(file);
    fs.writeFileSync(target, out); written.push(target);
    log(`wrote ${target} (${(out.length / 1024).toFixed(0)} KB${file.final ? ', final' : ''})`);
  }
  return { written, problems, report };
}

module.exports = { loadGame, loadRegs, makeResolver, readTeam, judgeEvent, aggregate, render, readFile, fileName, regOf, targets, ladderMonths, formatIn, reduceChaos, run, overdue };

/* a regulation that started a few days ago has too few tournaments and no monthly ladder yet: that is not a failure, and it must not stop the other regulations from being saved */
const NEW_REG_DAYS = 21;
function overdue(list, today, hasFile) { return list.filter(x => !hasFile(x.id) && today > addDays(x.from, NEW_REG_DAYS)); }

async function main() {
  const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
  const opts = {
    reg: typeof arg('reg') === 'string' ? arg('reg') : '', players: +arg('players', DEFAULTS.players), minOnline: +arg('min-online', DEFAULTS.minOnline), minBattles: +arg('min-battles', DEFAULTS.minBattles),
    force: !!arg('force', false), limitless: !arg('no-limitless', false), smogon: !arg('no-smogon', false), cached: !!arg('cached', false)
  };
  if (typeof arg('out') === 'string') opts.out = path.resolve(arg('out'));
  const io = { fetch: (u, o) => fetch(u, Object.assign({ signal: AbortSignal.timeout(180000) }, o)), sleep: ms => new Promise(r => setTimeout(r, ms)), now: () => Date.now(), log: m => console.log(m) };
  const r = await run(opts, io);
  const show = (title, list) => { if (!list.length) return; console.log(`\n${title} (${list.length}):`); list.forEach(x => console.log('  ' + x)); };
  show('Left out', r.report.excluded); show('Counted but flagged', r.report.flagged); show('Could not be read', r.report.failed);
  show('Counted because listed in online-events.json', r.report.added); show('Counted, worth a look (unusual teams or title)', r.report.unusual);
  if (r.report.species.size) console.log(`\nNames not in the app's game data: ${[...r.report.species].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ×${v}`).join(', ')}`);
  r.problems.forEach(p => console.log(`::warning::${p}`));
  /* fail only when a regulation still has no data because something went wrong */
  const today = new Date().toISOString().slice(0, 10), dir = opts.out || path.join(ROOT, 'src', 'stats');
  const missing = overdue(targets(loadRegs(), today, () => null, opts.reg), today, id => fs.existsSync(path.join(dir, fileName(id))));
  if (missing.length && r.problems.length) throw new Error('no statistics for ' + missing.map(x => x.id).join(', '));
}

if (require.main === module) main().catch(e => { console.error('update-stats failed:', e.message); process.exit(1); });
