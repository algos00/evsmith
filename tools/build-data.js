'use strict';
/* Regenerates src/data.js (Pokémon, moves, abilities, items, learnsets) from a copy of Pokémon Showdown.
   Usage:
     git clone --depth 1 https://github.com/smogon/pokemon-showdown <dir>
     node tools/build-data.js --ps <dir> [--mod champions] [--out src/data.js] [--write]
   Without --write nothing is saved: the script only lists what differs from the current src/data.js.
   The Showdown files are not run as modules: their types are removed and each table is evaluated on its own, in a
   context with nothing to reach (no require, process or network). Needs Node 22.13 or later. */
const fs = require('fs'), path = require('path'), vm = require('vm'), { stripTypeScriptTypes } = require('module');
/* Node announces on every run that removing types is experimental */
process.removeAllListeners('warning');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'src', 'data.js');

/* what Showdown's tables do not say */
const UNSUPPORTED = ['Beat Up', 'Comeuppance', 'Counter', 'Endeavor', 'Final Gambit', 'Fissure', 'Flail', 'Fling', 'Guillotine', 'Hard Press', 'Horn Drill', 'Metal Burst', 'Mirror Coat', 'Reversal', 'Sheer Cold', 'Spit Up', 'Struggle', 'Upper Hand']; /* damage the calculator cannot work out */
const IGNORES_SCREENS = ['Brick Break', 'Psychic Fangs', 'Raging Bull'];
const IGNORES_BURN = ['Facade'];
/* forms the app lists although they are not entries of their own in formats-data (they appear in battle or differ in play) */
const EXTRA_FORMS = ['meowsticf', 'mausholdfour', 'palafinhero'];
/* forms that are listed there but are the same Pokémon for the app */
const SKIP_FORMS = ['castformsunny', 'castformrainy', 'castformsnowy', 'squawkabillyblue'];
const NATURES = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'];
const STAT = { atk: 'at', def: 'df', spa: 'sa', spd: 'sd', spe: 'sp' };

const toID = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const plain = s => String(s).replace(/’/g, "'");

function loadTable(dir, file, name) {
  const src = stripTypeScriptTypes(fs.readFileSync(path.join(dir, 'data', file), 'utf8')).replace(/^export const (\w+)/m, 'var $1');
  const ctx = {}; vm.createContext(ctx); vm.runInContext(src, ctx, { timeout: 20000 });
  if (!ctx[name]) throw new Error(`no ${name} table in data/${file}`);
  return ctx[name];
}
/* a mod table changes its parent: "inherit" entries add to it, the others replace it */
function inherit(parent, child) {
  const out = Object.assign({}, parent);
  for (const k of Object.keys(child)) out[k] = child[k].inherit ? Object.assign({}, parent[k], child[k]) : child[k];
  return out;
}
/* a mod without a table of its own uses the one of the mod it is based on */
function loadShowdown(dir, mod) {
  const chain = mod === 'champions' ? ['champions'] : ['champions', mod];
  const table = (file, name) => chain.reduce((t, m) => (fs.existsSync(path.join(dir, 'data', 'mods', m, file)) ? inherit(t, loadTable(dir, `mods/${m}/${file}`, name)) : t), loadTable(dir, file, name));
  return {
    dex: loadTable(dir, 'pokedex.ts', 'Pokedex'), formats: table('formats-data.ts', 'FormatsData'), moves: table('moves.ts', 'Moves'),
    abilities: table('abilities.ts', 'Abilities'), items: table('items.ts', 'Items'), learnsets: table('learnsets.ts', 'Learnsets'), natures: loadTable(dir, 'natures.ts', 'Natures')
  };
}

/* "Charizard-Mega-Y" is "Mega Charizard Y" in the app, "Meowstic-F-Mega" is "Mega Meowstic-F" */
function appName(s) {
  const name = plain(s.name);
  if (s.name === 'Meowstic-Mega' || s.name === 'Meowstic-M-Mega') return 'Mega Meowstic-M';
  const m = /^(.+?)(-F)?-Mega(?:-([XYZ]))?$/.exec(name);
  return m ? `Mega ${m[1]}${m[2] || ''}${m[3] ? ' ' + m[3] : ''}` : name;
}

function build(ps) {
  const legal = x => x && !x.isNonstandard;
  const ids = Object.keys(ps.dex).filter(k => !SKIP_FORMS.includes(k) && (legal(ps.formats[k]) || EXTRA_FORMS.includes(k) && legal(ps.formats[toID(ps.dex[k].baseSpecies)])));
  const dex = {}, lock = {}, learn = {}, abilitySet = new Set();
  const moveList = Object.values(ps.moves).filter(legal);
  const moveNames = moveList.map(m => m.name).sort();
  const moveIndex = new Map(moveNames.map((n, i) => [toID(n), i]));
  for (const k of ids) {
    const s = ps.dex[k], n = appName(s), abs = [...new Set(Object.values(s.abilities).map(plain))];
    const b = s.baseStats;
    dex[n] = { t1: s.types[0], t2: s.types[1] || '', bs: { hp: b.hp, at: b.atk, df: b.def, sa: b.spa, sd: b.spd, sp: b.spe }, w: s.weightkg, ab: abs[0], abs };
    abs.forEach(a => abilitySet.add(a));
    const stone = s.requiredItem || (s.requiredItems || [])[0];
    if (stone && /Mega/.test(s.forme || '')) lock[n] = stone;
    /* a form learns what it lists itself plus what the form it comes from learns */
    const moves = new Set(), done = new Set();
    for (let id = k; id && !done.has(id);) {
      done.add(id);
      const own = ps.learnsets[id] && ps.learnsets[id].learnset, d = ps.dex[id];
      Object.keys(own || {}).forEach(m => { if (moveIndex.has(m)) moves.add(moveIndex.get(m)); });
      const from = d.battleOnly ? [].concat(d.battleOnly)[0] : d.changesFrom || d.baseSpecies;
      id = from ? toID(from) : '';
    }
    learn[n] = [...moves].sort((x, y) => x - y);
  }
  const moves = {};
  for (const m of moveList.slice().sort((x, y) => x.name.localeCompare(y.name))) {
    const f = m.flags || {}, o = { type: m.type, category: m.category, bp: m.basePower, acc: m.accuracy === true ? 100 : m.accuracy };
    const flag = (key, yes) => { if (yes) o[key] = true; };
    flag('hasSecondaryEffect', m.secondary || (m.secondaries && m.secondaries.length) || m.hasSheerForce);
    flag('isPriority', m.priority > 0);
    flag('isBullet', f.bullet);
    if (m.multihit) o.hitRange = Array.isArray(m.multihit) ? [...m.multihit] : m.multihit;
    flag('isSound', f.sound);
    flag('isSpread', m.target === 'allAdjacent' || m.target === 'allAdjacentFoes');
    flag('makesContact', f.contact);
    flag('isSlice', f.slicing); flag('isPunch', f.punch); flag('isPulse', f.pulse); flag('isBite', f.bite);
    flag('recoilHP', m.recoil);
    flag('alwaysCrit', m.willCrit);
    flag('unsupported', UNSUPPORTED.includes(m.name));
    flag('ignoresScreens', IGNORES_SCREENS.includes(m.name));
    flag('ignoresDefenseBoosts', m.ignoreDefensive);
    flag('ignoresBurn', IGNORES_BURN.includes(m.name));
    flag('dealsPhysicalDamage', m.category === 'Special' && m.overrideDefensiveStat === 'def');
    moves[m.name] = o;
  }
  const items = Object.values(ps.items).filter(i => legal(i) && !i.megaStone).map(i => i.name).sort();
  const natures = {};
  NATURES.forEach(n => { const x = ps.natures[toID(n)]; natures[n] = [STAT[x.plus] || '', STAT[x.minus] || '']; });
  return { POKEDEX_CHAMPIONS: dex, MOVES_CHAMPIONS: moves, ABILITIES_CHAMPIONS: [...abilitySet].sort(), ITEMS_CHAMPIONS: items, LOCK_ITEM_LOOKUP: lock, NATURES: natures, MOVE_NAMES: moveNames, LEARNSETS: learn };
}

function readData(file) {
  const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  return JSON.parse(JSON.stringify(ctx));
}
/* the new tables with the entries in the order of the current file, new ones at the end: small diffs when the file changes */
function inOrderOf(data, old) {
  const out = {};
  for (const [name, table] of Object.entries(data)) {
    if (Array.isArray(table) || !old || !old[name]) { out[name] = table; continue; }
    const keys = Object.keys(old[name]).filter(k => k in table).concat(Object.keys(table).filter(k => !(k in old[name])));
    out[name] = Object.fromEntries(keys.map(k => [k, table[k]]));
  }
  return out;
}
const render = data => '\n/* Game data for Pokémon Champions, generated from the public Pokémon Showdown data (champions mod). */\n' +
  Object.entries(data).map(([k, v]) => `var ${k}=${JSON.stringify(v)};\n`).join('');

/* what a person needs to read before accepting new data. The learnsets are compared by move name, not by number */
function compare(old, data) {
  const lines = [], view = d => Object.assign({}, d, { LEARNSETS: Object.fromEntries(Object.entries(d.LEARNSETS).map(([n, l]) => [n, l.map(i => d.MOVE_NAMES[i])])), MOVE_NAMES: d.MOVE_NAMES.slice() });
  /* the order of the keys inside an entry means nothing */
  const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(y => [y, x[y]])) : x));
  const a = view(old), b = view(data), same = (x, y) => canon(x) === canon(y);
  for (const name of Object.keys(b)) {
    if (Array.isArray(b[name])) {
      const added = b[name].filter(x => !a[name].includes(x)), gone = a[name].filter(x => !b[name].includes(x));
      if (added.length) lines.push(`${name}: new ${added.join(', ')}`);
      if (gone.length) lines.push(`${name}: removed ${gone.join(', ')}`);
      continue;
    }
    const added = Object.keys(b[name]).filter(k => !(k in a[name])), gone = Object.keys(a[name]).filter(k => !(k in b[name]));
    if (added.length) lines.push(`${name}: new ${added.join(', ')}`);
    if (gone.length) lines.push(`${name}: removed ${gone.join(', ')}`);
    for (const k of Object.keys(b[name]).filter(k => k in a[name] && !same(a[name][k], b[name][k]))) {
      const x = a[name][k], y = b[name][k];
      if (name === 'LEARNSETS') { const plus = y.filter(m => !x.includes(m)), minus = x.filter(m => !y.includes(m)); lines.push(`${name} ${k}:${plus.length ? ' +' + plus.join(', ') : ''}${minus.length ? ' -' + minus.join(', ') : ''}`); }
      else lines.push(`${name} ${k}: ${JSON.stringify(x)} -> ${JSON.stringify(y)}`);
    }
  }
  return lines;
}

/* new moves whose damage the tables alone do not describe */
function ownDamage(ps, old, data) {
  const byName = new Map(Object.values(ps.moves).map(m => [m.name, m]));
  return Object.keys(data.MOVES_CHAMPIONS).filter(n => {
    const m = byName.get(n);
    return !(n in old.MOVES_CHAMPIONS) && !UNSUPPORTED.includes(n) && m.category !== 'Status' && (m.basePowerCallback || m.damageCallback || m.onBasePower || m.onModifyMove || m.onModifyType || m.damage || m.ohko);
  });
}

module.exports = { build, loadShowdown, compare, ownDamage, render, readData, inOrderOf, appName };

function main() {
  const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : process.argv[i + 1]; };
  const dir = arg('ps'); if (!dir) throw new Error('say where Pokémon Showdown is: --ps <folder>');
  const out = path.resolve(arg('out', OUT)), old = readData(OUT), ps = loadShowdown(path.resolve(dir), arg('mod', 'champions')), data = inOrderOf(build(ps), old);
  const lines = compare(old, data);
  console.log(lines.length ? lines.join('\n') : 'No difference from src/data.js.');
  const check = ownDamage(ps, old, data);
  if (check.length) console.log(`\nCheck by hand, new moves with their own damage rule: ${check.join(', ')}`);
  console.log(`\n${Object.keys(data.POKEDEX_CHAMPIONS).length} Pokémon, ${data.MOVE_NAMES.length} moves, ${data.ABILITIES_CHAMPIONS.length} abilities, ${data.ITEMS_CHAMPIONS.length} items; ${lines.length} difference lines`);
  if (process.argv.includes('--write')) { fs.writeFileSync(out, render(data)); console.log('wrote ' + out); }
}
if (require.main === module) try { main(); } catch (e) { console.error('build-data failed:', e.message); process.exit(1); }
