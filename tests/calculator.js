'use strict';
/* Calculator: the knock out chance (src/kochance.js) and the damage engine options only the Calculator uses.
   Expected values are worked out by hand or compared with the same attack without the option. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const htmlPath = process.env.EVSMITH_HTML || path.join(__dirname, '..', 'dist', 'EVSmith.html');
const scripts = [...fs.readFileSync(htmlPath, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = {}; ctx.globalThis = ctx; ctx.window = ctx; vm.createContext(ctx);
['POKEDEX_CHAMPIONS=', 'EVSmith damage engine', 'G.KO={chance:chance}'].forEach(marker => {
  const s = scripts.find(x => x.includes(marker)); assert(s, 'script block not found: ' + marker); vm.runInContext(s, ctx);
});
const A = ctx.ENG, K = ctx.KO;
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.stack); process.exit(1); } };

/* ---------- chance to knock out ---------- */
const flat = d => Array(16).fill(d), split = (low, high, k) => Array(16 - k).fill(low).concat(Array(k).fill(high));
const ko = (o) => K.chance(Object.assign({ hits: [flat(10)], later: null, hp: 100, max: 100, move: 'Tackle', toxic: 1, attacker: {},
  def: { types: ['Normal'], ability: '', item: '', status: 'Healthy', grounded: true }, field: {} }, o));
const def = o => Object.assign({ types: ['Normal'], ability: '', item: '', status: 'Healthy', grounded: true }, o);
const is = (r, turn, p, sure) => { assert.strictEqual(r.n, turn, 'turn'); assert(Math.abs(r.p - p) < 1e-12, `chance ${r.p} instead of ${p}`); assert.strictEqual(r.sure, sure, 'sure'); };

ok('one, two and no turns', () => {
  is(ko({ hits: [flat(100)] }), 1, 1, true);
  is(ko({ hits: [split(99, 100, 4)] }), 1, 0.25, false);
  is(ko({ hits: [split(49, 50, 8)] }), 2, 0.25, false);
  is(ko({ hits: [flat(50)] }), 2, 1, true);
  is(ko({ hits: [flat(1)] }), 0, 0, false);
});
ok('several hits and later turns', () => {
  is(ko({ hits: [split(49, 50, 8), split(49, 50, 8)] }), 1, 0.25, false);
  is(ko({ hits: [flat(40)], later: [flat(60)] }), 2, 1, true);
});
ok('entry hazards', () => {
  const r = ko({ hits: [flat(63)], field: { sr: true, spikes: 3 } });
  is(r, 1, 1, true); assert.deepStrictEqual([...r.hazards], ['Stealth Rock', '3 layers of Spikes']);
  is(ko({ hits: [flat(63)], field: { sr: true, spikes: 3 }, def: def({ ability: 'Magic Guard' }) }), 2, 1, true);
  is(ko({ hits: [flat(75)], field: { spikes: 3 }, def: def({ grounded: false }) }), 2, 1, true);
});
ok('healing berry', () => {
  const sitrus = def({ item: 'Sitrus Berry' });
  is(ko({ hits: [flat(50)], def: sitrus }), 3, 1, true);
  /* already below half and still holding it: it is eaten only after the next hit that leaves the holder standing */
  is(ko({ hits: [flat(10)], hp: 10, def: sitrus }), 1, 1, true);
  /* 20 → 10, berry → 35, then 25, 15, 5 and the knock out on turn 5 */
  is(ko({ hits: [flat(10)], hp: 20, def: sitrus }), 5, 1, true);
  /* the hazards that bring it below half make it eat the berry before the hit */
  is(ko({ hits: [flat(60)], hp: 60, def: sitrus, field: { sr: true } }), 2, 1, true);
  is(ko({ hits: [flat(50)], def: sitrus, move: 'Knock Off' }), 2, 1, true);
  is(ko({ hits: [flat(50)], def: sitrus, attacker: { ability: 'Unnerve' } }), 2, 1, true);
});
ok('end of turn effects', () => {
  const sand = ko({ hits: [flat(45)], field: { weather: 'Sand' } });
  is(sand, 2, 1, true); assert.deepStrictEqual([...sand.effects].map(e => e.k), ['sandstorm damage']);
  is(ko({ hits: [flat(50)], def: def({ item: 'Leftovers' }) }), 3, 1, true);
  /* the sandstorm comes before the Grassy Terrain heal */
  is(ko({ hits: [flat(94)], field: { weather: 'Sand', terrain: 'Grassy' } }), 1, 1, true);
  /* toxic damage grows every turn: 6, 12, 18 of 100 */
  const toxic = def({ status: 'Badly Poisoned' });
  is(ko({ hits: [flat(22)], def: toxic }), 3, 1, true);
  is(ko({ hits: [flat(21)], def: toxic }), 4, 1, true);
});

/* ---------- engine options ---------- */
const mon = (name, o) => A.mkPoke(Object.assign({ name, nature: 'Hardy', sp: {}, moves: [] }, o));
const run = (a, d, field, aOpts, dOpts) => {
  A.mkField(field || {});
  return A.calc(mon(a, aOpts), mon(d, dOpts), true);
};
const dmg = (a, d, move, field, aOpts, dOpts) => run(a, d, field, Object.assign({ moves: [typeof move === 'string' ? { name: move } : move] }, aOpts), dOpts).mine[0];
const max = o => o.damage[o.damage.length - 1];

ok('four moves at once', () => {
  const r = run('Garchomp', 'Incineroar', {}, { moves: [{ name: 'Earthquake' }, { name: 'Dragon Claw' }, { name: 'Swords Dance' }, { name: 'Rock Slide' }] });
  assert.strictEqual(r.mine.length, 4); assert.strictEqual(r.mine[2].why, 'status'); assert(max(r.mine[0]) > 0);
});
ok('Protect', () => {
  const p = { protectR: true };
  assert.strictEqual(dmg('Garchomp', 'Incineroar', 'Dragon Claw', p).why, 'protect');
  const open = dmg('Garchomp', 'Incineroar', 'Dragon Claw', {}, { ability: 'Piercing Drill' }), through = dmg('Garchomp', 'Incineroar', 'Dragon Claw', p, { ability: 'Piercing Drill' });
  assert(!through.why && Math.abs(max(through) - max(open) / 4) <= 1);
  assert(max(dmg('Garchomp', 'Incineroar', 'Feint', p)) > 0);
});
ok('screens in singles and in doubles', () => {
  const none = max(dmg('Garchomp', 'Incineroar', 'Dragon Claw'));
  const doubles = max(dmg('Garchomp', 'Incineroar', 'Dragon Claw', { reflectR: true }));
  const singles = max(dmg('Garchomp', 'Incineroar', 'Dragon Claw', { reflectR: true, singles: true }));
  assert(singles < doubles && doubles < none); assert(Math.abs(singles - none / 2) <= 1);
});
ok('Gravity grounds', () => {
  assert.strictEqual(dmg('Garchomp', 'Pelipper', 'Earthquake').why, 'immune');
  assert(max(dmg('Garchomp', 'Pelipper', 'Earthquake', { gravity: true })) > 0);
  assert(max(dmg('Garchomp', 'Rotom-Wash', 'Earthquake', { gravity: true }, {}, { ability: 'Levitate' })) > 0);
});
ok('current HP', () => {
  const full = max(dmg('Torkoal', 'Incineroar', 'Eruption')), hurt = max(dmg('Torkoal', 'Incineroar', 'Eruption', {}, { curHP: 30 }));
  assert(hurt < full / 2);
  const blaze = o => max(dmg('Typhlosion', 'Incineroar', 'Flamethrower', {}, Object.assign({ ability: 'Blaze' }, o)));
  assert(blaze({ curHP: 20 }) > blaze({}));
});
ok('move overrides', () => {
  const base = max(dmg('Garchomp', 'Incineroar', 'Dragon Claw'));
  assert(max(dmg('Garchomp', 'Incineroar', { name: 'Dragon Claw', bp: 160 })) > base * 1.8);
  assert.strictEqual(dmg('Garchomp', 'Gardevoir', { name: 'Dragon Claw', type: 'Ground' }).why, undefined);
});
ok('Intimidate can be switched off', () => {
  const on = max(dmg('Garchomp', 'Incineroar', 'Dragon Claw', {}, {}, { ability: 'Intimidate' }));
  const off = max(dmg('Garchomp', 'Incineroar', 'Dragon Claw', {}, {}, { ability: 'Intimidate', noInti: true }));
  assert(on < off);
});
ok('later turns lose Multiscale', () => {
  const o = dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, {}, { ability: 'Multiscale' });
  assert(Math.abs(o.later[0][15] - o.parts[0][15] * 2) <= 1);
});

/* ---------- Commander (Dondozo with Tatsugiri in its mouth) and the Mirror-D items ---------- */
const top = x => x.parts[0][15];
ok('Commander: +2 Defence / Sp. Def, and no spread cut', () => {
  const f = { spread: true }, boosted = { boosts: { df: 2, sd: 2 } };
  for (const mvn of ['Muddy Water', 'Earthquake']) {
    const plain = top(dmg('Garchomp', 'Dondozo', mvn, f, {}, boosted)), cmd = top(dmg('Garchomp', 'Dondozo', mvn, f, {}, { commander: true }));
    assert(Math.abs(cmd - plain / 0.75) <= 2, `${mvn}: ${cmd} vs ${plain}/0.75`);
    assert(cmd > plain);
  }
  assert.strictEqual(top(dmg('Garchomp', 'Dondozo', 'Crunch', f, {}, { commander: true })), top(dmg('Garchomp', 'Dondozo', 'Crunch', f, {}, boosted)), 'single target moves only get the +2');
});
ok('Commander only counts for Dondozo', () => {
  const f = { spread: true }, a = dmg('Garchomp', 'Gengar', 'Earthquake', f, {}, {}), b = dmg('Garchomp', 'Gengar', 'Earthquake', f, {}, { commander: true });
  assert.deepStrictEqual(a, b);
});
ok('Choice Band / Specs / Assault Vest change the damage as expected', () => {
    const n = top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, {}, {})), b = top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, { item: 'Choice Band' }, {}));
  assert(b > n * 1.45 && b < n * 1.55, `Choice Band ${b} vs ${n}`);
  const v = top(dmg('Gengar', 'Dragonite', 'Shadow Ball', {}, {}, {})), w = top(dmg('Gengar', 'Dragonite', 'Shadow Ball', {}, {}, { item: 'Assault Vest' }));
  assert(w < v * 0.7, `Assault Vest ${w} vs ${v}`);
});

ok('Toxic Orb / Flame Orb count only with Guts (and Toxic Orb with Toxic Boost)', () => {
  const base = top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, { ability: 'Guts' }, {}));
  assert(Math.abs(top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, { ability: 'Guts', item: 'Flame Orb' }, {})) / base - 1.5) < 0.03);
  assert(Math.abs(top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, { ability: 'Guts', item: 'Toxic Orb' }, {})) / base - 1.5) < 0.03);
  assert(Math.abs(top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, { ability: 'Toxic Boost', item: 'Toxic Orb' }, {})) / base - 2) < 0.04);
  const t = top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, { ability: 'Toxic Boost', item: 'Flame Orb' }, {}));
  assert.strictEqual(t, base);
  assert.strictEqual(top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, { ability: 'Rough Skin', item: 'Toxic Orb' }, {})), top(dmg('Garchomp', 'Dragonite', 'Dragon Claw', {}, { ability: 'Rough Skin' }, {})));
});

console.log(`calculator: ${n} groups of checks passed`);
