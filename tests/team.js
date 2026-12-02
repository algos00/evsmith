'use strict';
/* Teambuilding: the partner suggestions and the resistance finder (src/teamlogic.js). The team lists used here are made up. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const U = require('../tools/update-stats.js');
const htmlPath = process.env.EVSMITH_HTML || path.join(__dirname, '..', 'dist', 'EVSmith.html');
const scripts = [...fs.readFileSync(htmlPath, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = {}; ctx.globalThis = ctx; ctx.window = ctx; vm.createContext(ctx);
['POKEDEX_CHAMPIONS=', 'var STATS_DATA=', 'G.STATS=', 'EVSmith damage engine', 'G.TEAM='].forEach(marker => {
  const s = scripts.find(x => x.includes(marker)); assert(s, 'script block not found: ' + marker); vm.runInContext(s, ctx);
});
const T = ctx.TEAM;
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.stack); process.exit(1); } };
const mon = (name, o) => Object.assign({ sp: name, it: '', ab: '', na: '', mv: ['', '', '', ''], pts: {} }, o);
const team = slots => ({ slots });
const P = (name, mv, ab, item) => ({ n: name, ab: ab || null, it: item || null, na: null, mv: mv || [] });
const fake = () => {
  const teams = [];
  for (let i = 0; i < 30; i++) teams.push([P('Pelipper', ['Tailwind'], 'Drizzle'), P('Archaludon'), P('Incineroar', ['Fake Out']), P('Sinistcha')]);
  for (let i = 0; i < 20; i++) teams.push([P('Farigiraf', ['Trick Room']), P('Mega Camerupt'), P('Incineroar', ['Fake Out']), P('Sneasler')]);
  return teams;
};
/* the teammate table as the app builds it from the counts of a statistics file */
const table = teams => JSON.parse(JSON.stringify(ctx.STATS.derive(Object.assign({ info: { teams: teams.length } }, U.aggregate(teams))).TEAM));

const names = list => list.map(s => s.name);
const plain = x => JSON.parse(JSON.stringify(x));
const check = list => list.forEach(s => {
  assert(s.score >= 0 && s.score <= 100, 'score ' + s.score); assert(s.reasons.length >= 1 && s.reasons.length <= 4, s.name + ' reasons');
  s.reasons.forEach(r => { assert(r.k && typeof r.k === 'string'); const used = (r.k.match(/\{\d+\}/g) || []).length; assert(r.a.length >= used, r.k); });
});

ok('suggestions without teammate data', () => {
  T.setData(null);
  const empty = T.suggest(team([]), 8); assert.strictEqual(empty.length, 8); check(empty);
  const s = T.suggest(team([mon('Incineroar', { mv: ['Fake Out', '', '', ''] }), mon('Mega Floette')]), 400); check(s);
  assert(!names(s).includes('Incineroar') && !names(s).includes('Floette-Eternal') && !names(s).includes('Mega Floette'), 'species clause');
  const keys = names(s).map(x => T.baseKey(x)); assert.strictEqual(new Set(keys).size, keys.length, 'one form per species');
  assert(!s.some(x => x.reasons.some(r => r.a[0] === 'Fake Out' && /does not have/.test(r.k))), 'Fake Out is already on the team');
});

ok('shared weaknesses and immunities', () => {
  T.setData(null);
  const t = [mon('Incineroar'), mon('Archaludon'), mon('Mega Camerupt')], a = T.analyse(T.members(t));
  assert(a.need.Ground >= 2, 'Ground need ' + a.need.Ground);
  assert.strictEqual(T.mult('Ground', ['Electric'], 'Levitate'), 0);
  const all = T.suggest(team(t), 400), flyer = all.find(x => x.name === 'Corviknight');
  assert(flyer.reasons.some(r => /^Immune to/.test(r.k) && r.a[0].types.includes('Ground')) || flyer.parts.type > .5);
});

ok('teammate data raises the usual partners and explains it', () => {
  T.setData(null);
  const t = team([mon('Pelipper')]), before = T.suggest(t, 400).find(x => x.name === 'Archaludon').parts.meta;
  T.setData(table(fake()));
  const after = T.suggest(t, 400).find(x => x.name === 'Archaludon');
  assert(after.parts.meta > before, `${after.parts.meta} > ${before}`);
  const r = after.reasons.find(x => /of the teams with/.test(x.k)); assert(r && r.a[0] === 100 && r.a[1] === 'Pelipper');
  T.setData(null);
});

ok('offensive coverage only counts own-type attacks', () => {
  const mine = [P('Incineroar'), P('Rillaboom', ['High Horsepower', 'Wood Hammer', 'U-turn'], 'Grassy Surge'), P('Sylveon', ['Hyper Voice'], 'Pixilate')];
  T.setData(table(Array.from({ length: 20 }, () => mine)));
  const claim = (slots, name) => T.suggest(team(slots), 400).find(x => x.name === name).reasons.find(r => /attacks can hit/.test(r.k));
  const rilla = claim([mon('Incineroar')], 'Rillaboom');
  assert.deepStrictEqual(plain(rilla.a[0].types), ['Grass']);
  assert(rilla.a[1].types.every(d => ctx.ENG.te('Grass', d) > 1), String(rilla.a[1].types));
  const sylveon = claim([mon('Incineroar')], 'Sylveon');
  assert.deepStrictEqual(plain(sylveon.a[0].types), ['Fairy'], 'Pixilate turns Hyper Voice into a Fairy attack');
  T.setData(null);
  [[mon('Incineroar')], [mon('Pelipper'), mon('Mega Camerupt')]].forEach(slots => T.suggest(team(slots), 400).forEach(s => {
    s.reasons.filter(r => /attacks can hit/.test(r.k)).forEach(r => {
      const d = ctx.POKEDEX_CHAMPIONS[s.name];
      r.a[0].types.forEach(a => assert(a === d.t1 || a === d.t2, s.name + ' claims ' + a));
      r.a[1].types.forEach(t => assert(r.a[0].types.some(a => ctx.ENG.te(a, t) > 1), s.name + ' ' + t));
    });
  }));
});

ok('Dry Skin and Fluffy: a Fire weakness in the team and in the finder alike', () => {
  const fire = T.attacks([{ sp: 'Incineroar', ab: 'Intimidate', mv: ['Fire Blast'] }]).list[0], D = ctx.POKEDEX_CHAMPIONS;
  [['Toxicroak', 'Dry Skin', 1.25], ['Heliolisk', 'Dry Skin', 1.25], ['Houndstone', 'Fluffy', 2]].forEach(([name, ab, x]) => {
    const types = [D[name].t1, D[name].t2].filter(Boolean);
    assert.strictEqual(T.mult('Fire', types, ab), x, name); assert.strictEqual(T.against(fire, types, ab), x, name);
    assert.strictEqual(T.analyse(T.members([mon(name, { ab })])).weak.Fire, 1, name);
  });
  assert.strictEqual(T.mult('Water', ['Poison', 'Fighting'], 'Dry Skin'), 0);
  assert.strictEqual(T.mult('Fire', ['Grass', 'Poison'], 'Thick Fat'), 1);
});

ok('contact moves against Fluffy and Aura Guard', () => {
  const D = ctx.POKEDEX_CHAMPIONS, types = n => [D[n].t1, D[n].t2].filter(Boolean);
  const hit = (move, sp, ab, target, targetAb) => T.against(T.attacks([{ sp, ab, mv: [move] }]).list[0], types(target), targetAb);
  /* Houndstone is a Ghost: Fire contact stays neutral, other contact moves are halved */
  [['Flare Blitz', 1], ['Fire Blast', 2], ['Knock Off', 1], ['Dark Pulse', 2], ['Brave Bird', .5], ['Surf', 1]]
    .forEach(([move, x]) => assert.strictEqual(hit(move, 'Incineroar', 'Intimidate', 'Houndstone', 'Fluffy'), x, move));
  assert.strictEqual(hit('Brave Bird', 'Staraptor', 'Intimidate', 'Houndstone', 'Sand Rush'), 1);
  assert.strictEqual(hit('Brave Bird', 'Staraptor', 'Mold Breaker', 'Houndstone', 'Fluffy'), 1);
  assert.strictEqual(hit('Brave Bird', 'Decidueye', 'Long Reach', 'Houndstone', 'Fluffy'), 1);
  assert.strictEqual(T.mult('Fire', types('Houndstone'), 'Fluffy'), 2); assert.strictEqual(T.mult('Dark', types('Houndstone'), 'Fluffy'), 2);
});

ok('resistance finder agrees with the damage engine on Fluffy, Aura Guard and Long Reach', () => {
  const D = ctx.POKEDEX_CHAMPIONS, A = ctx.ENG;
  const poke = (name, ability, move) => A.mkPoke({ name, ability, item: '', nature: 'Serious', status: 'Healthy', sp: { at: 32, sa: 32, df: 0, sd: 0, hp: 0 }, boosts: {}, moves: [move, '', '', ''] });
  let compared = 0;
  ['Garchomp', 'Decidueye'].forEach(sp => {
    const ab = sp === 'Decidueye' ? 'Long Reach' : 'Rough Skin';
    [['Houndstone', 'Fluffy'], ['Mega Lucario Z', 'Aura Guard']].forEach(([target, guard]) => {
      Object.keys(ctx.MOVES_CHAMPIONS).forEach(move => {
        const attack = T.attacks([{ sp, ab, mv: [move] }]).list[0];
        /* Shell Side Arm makes contact only when it hits physically, which depends on stats the finder does not ask for */
        if (!attack || attack.flat || move === 'Shell Side Arm') return;
        const damage = targetAb => { A.mkField({ weather: '', terrain: '' }); const o = A.calc(poke(sp, ab, move), poke(target, targetAb, 'Surf'), true).mine[0]; return o.why ? 0 : Math.max(...o.damage); };
        const plain = damage('None'), guarded = damage(guard);
        if (plain < 20 || !guarded) return;
        const types = [D[target].t1, D[target].t2].filter(Boolean), expected = T.against(attack, types, guard) / T.against(attack, types, 'None');
        assert(Math.abs(guarded / plain - expected) < expected * .12, `${sp} ${move} on ${target}: engine ${(guarded / plain).toFixed(2)}, finder ${expected}`);
        compared++;
      });
    });
  });
  assert(compared > 500, 'compared only ' + compared);
});

ok('Punk Rock halves sound moves in the finder', () => {
  const D = ctx.POKEDEX_CHAMPIONS, ty = [D.Toxtricity.t1, D.Toxtricity.t2].filter(Boolean);
  const hit = (move, ab) => T.against(T.attacks([{ sp: 'Incineroar', ab: 'Intimidate', mv: [move] }]).list[0], ty, ab);
  assert.strictEqual(hit('Hyper Voice', 'Punk Rock') * 2, hit('Hyper Voice', 'Plus'));
  assert.strictEqual(hit('Flamethrower', 'Punk Rock'), hit('Flamethrower', 'Plus'));
});

ok('Mega forms and rule checks', () => {
  assert.strictEqual(T.effName('Charizard', 'Charizardite Y'), 'Mega Charizard Y');
  assert.strictEqual(T.effName('Charizard', 'Sitrus Berry'), 'Charizard');
  const p = T.problems([mon('Incineroar', { it: 'Sitrus Berry', mv: ['Fake Out', 'Fake Out', 'Spore', ''], pts: { hp: 32, at: 32, df: 32 } }), mon('Incineroar', { it: 'Sitrus Berry' })]).map(x => x.k);
  ['{0} is on the team twice.', 'Two Pokémon hold {0}.', '{0} has {1} twice.', '{0} cannot learn {1}.', '{0} uses {1} Stat Points (the limit is 66).'].forEach(k => assert(p.includes(k), k));
  assert.deepStrictEqual(plain(T.problems([mon('Incineroar', { mv: ['Fake Out', 'Flare Blitz', '', ''] }), mon('')])), []);
  const two = team([mon('Mega Floette'), mon('Mega Camerupt')]);
  assert(T.suggest(two, 400).find(x => x.name === 'Mega Staraptor').reasons.some(r => r.warn && /Mega/.test(r.k)));
});

const atk = (sp, mv, ab) => ({ sp, ab: ab || '', mv });
const find = (list, o) => T.resist(list, o);
const row = (r, name) => r.results.find(x => x.name === name);
const PAIR = [atk('Staraptor', ['Brave Bird', 'Close Combat', 'Protect']), atk('Raichu', ['Thunderbolt', 'Grass Knot'])];

ok('resistance finder: counted attacks and STAB', () => {
  const r = find(PAIR, { among: 'all' });
  assert.deepStrictEqual(plain(r.attacks.map(a => [a.mv, a.type, a.stab])), [['Brave Bird', 'Flying', true], ['Close Combat', 'Fighting', false], ['Thunderbolt', 'Electric', true], ['Grass Knot', 'Grass', false]]);
  assert.deepStrictEqual(plain(r.skipped), ['Protect']);
  assert.strictEqual(r.results.length, Object.keys(ctx.POKEDEX_CHAMPIONS).length);
  const g = row(r, 'Gengar');
  assert.deepStrictEqual(plain(g.n), { imm: 1, immStab: 0, res: 1, resStab: 0, weak: 0, weakStab: 0 });
  const used = find(PAIR);
  assert(used.results.length === T.pool().length && used.results.length > 20);
});

ok('resistance finder: the most used, every Pokémon in the data, every Pokémon of the game', () => {
  const D = ctx.POKEDEX_CHAMPIONS;
  /* made-up usage: one common Pokémon with its sets, one seen so rarely that its share rounds to 0 */
  const d = ctx.STATS.derive({ info: { teams: 20000 }, mons: ['Incineroar', 'Runerigus'], n: [9000, 5], sets: [{ mv: [], ab: [], it: [], na: [] }], pair: [] });
  const keep = [ctx.TDATA, ctx.META, ctx.TEAMDATA];
  ctx.TDATA = d.TDATA; ctx.META = d.META; ctx.TEAMDATA = d.TEAM; T.reload();
  const q = [atk('Raichu', ['Thunderbolt'])], names = a => find(q, { among: a }).results.map(x => x.name).sort();
  assert.deepStrictEqual(plain(names('used')), ['Incineroar']);
  assert.deepStrictEqual(plain(names('seen')), ['Incineroar', 'Runerigus']);
  assert.strictEqual(names('all').length, Object.keys(D).length);
  const all = find(q, { among: 'all' });
  assert.deepStrictEqual([row(all, 'Incineroar').usage, row(all, 'Runerigus').usage, row(all, 'Pelipper').usage], [45, 0, null]);
  [ctx.TDATA, ctx.META, ctx.TEAMDATA] = keep; T.reload();
});

ok('resistance finder: ranking order and the count chosen first', () => {
  const keys = ['imm', 'immStab', 'res', 'resStab', 'weak', 'weakStab'];
  ['imm', 'immStab', 'res', 'resStab', 'weak'].forEach(first => {
    const order = [first].concat(keys.filter(k => k !== first)), list = find(PAIR, { sort: first, among: 'all' }).results;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1].n, b = list[i].n, k = order.find(x => a[x] !== b[x]);
      if (k) assert(/^weak/.test(k) ? a[k] < b[k] : a[k] > b[k], `${first}: ${list[i - 1].name} before ${list[i].name} on ${k}`);
    }
  });
});

ok('resistance finder: the ability that does best is counted, and named when it matters', () => {
  const r = find([atk('Raichu', ['Thunderbolt'])], { among: 'all' }), rai = row(r, 'Raichu'), pel = row(r, 'Pelipper'), gar = row(r, 'Garchomp');
  assert.strictEqual(rai.ab, 'Lightning Rod'); assert.strictEqual(rai.n.imm, 1); assert(rai.needsAb);
  assert.strictEqual(pel.n.weak, 1); assert(!pel.needsAb);
  assert.strictEqual(gar.n.immStab, 1); assert(!gar.needsAb);
  assert.strictEqual(row(find([atk('Garchomp', ['Earthquake'])], { among: 'all' }), 'Mega Eelektross').n.imm, 1);
  assert.strictEqual(T.mult('Ground', ['Electric'], 'Eelevate'), 0);
});

ok('resistance finder: moves and abilities that change type or effectiveness', () => {
  const a = (sp, mv, ab, extra) => T.attacks([atk(sp, [mv], ab), ...(extra || [])]).list[0];
  assert.deepStrictEqual([a('Sylveon', 'Hyper Voice', 'Pixilate').type, a('Sylveon', 'Hyper Voice', 'Pixilate').stab], ['Fairy', true]);
  assert.strictEqual(a('Pelipper', 'Weather Ball', 'Drizzle').type, 'Water');
  assert.strictEqual(a('Raichu', 'Weather Ball', '', [atk('Pelipper', [], 'Drizzle')]).type, 'Water');
  assert.strictEqual(a('Raichu', 'Weather Ball').type, 'Normal');
  const x = (att, ty, ab) => T.against(att, ty, ab || '');
  assert.strictEqual(x(a('Raichu', 'Thunderbolt'), ['Water', 'Flying']), 4);
  assert.strictEqual(x(a('Pelipper', 'Surf'), ['Water', 'Dragon']), .25);
  assert.strictEqual(x(a('Charizard', 'Flamethrower'), ['Normal'], 'Thick Fat'), .5);
  assert.strictEqual(x(a('Charizard', 'Flamethrower'), ['Normal'], 'Fluffy'), 2);
  assert.strictEqual(x(a('Charizard', 'Flare Blitz'), ['Normal'], 'Fluffy'), 1);
  assert.strictEqual(x(a('Raichu', 'Seismic Toss'), ['Steel']), 1);
  assert.strictEqual(x(a('Raichu', 'Seismic Toss'), ['Ghost']), 0);
  assert.strictEqual(x(a('Raichu', 'Fake Out'), ['Normal'], 'Armor Tail'), 0);
  assert.strictEqual(x(a('Garchomp', 'Earthquake', 'Mold Breaker'), ['Fire'], 'Levitate'), 2);
});

ok('resistance finder agrees with the damage engine on every immunity', () => {
  const D = ctx.POKEDEX_CHAMPIONS, MV = ctx.MOVES_CHAMPIONS, A = ctx.ENG;
  const defs = {}; Object.keys(D).forEach(n => D[n].abs.forEach(ab => { const k = [D[n].t1, D[n].t2, ab].join(); if (!defs[k]) defs[k] = [n, ab]; }));
  /* moves that can only differ by name are checked once for each type and set of flags */
  const kinds = {}; Object.keys(MV).filter(m => MV[m].category !== 'Status' && !MV[m].unsupported).forEach(m => {
    const v = MV[m], special = /^(Self-Destruct|Explosion|Mind Blown|Misty Explosion|Freeze-Dry|Flying Press|Future Sight|Seismic Toss|Night Shade|Super Fang)$/.test(m);
    kinds[special ? m : [v.type, v.isSound, v.isBullet, v.isPriority].join()] = m;
  });
  const moves = Object.values(kinds);
  let cases = 0;
  ['', 'Scrappy', 'Mold Breaker', 'Pixilate', 'Liquid Voice'].forEach(aab => moves.forEach(m => {
    const att = T.attacks([atk('Incineroar', [m], aab || 'None')]).list[0];
    Object.values(defs).forEach(([n, ab]) => {
      A.mkField({ weather: '', terrain: '' });
      const mk = (name, a, mv) => A.mkPoke({ name, ability: a, nature: 'Hardy', sp: {}, moves: mv });
      const out = A.calc(mk('Incineroar', aab || 'None', [m]), mk(n, ab, []), true).mine[0];
      assert.strictEqual(T.against(att, [D[n].t1, D[n].t2].filter(Boolean), ab) === 0, out.why === 'immune', `${aab} ${m} vs ${n} (${ab})`); cases++;
    });
  }));
  assert(cases > 20000, 'cases ' + cases);
});

ok('resistance finder: odd input', () => {
  const r = find([atk('constructor', ['Surf']), atk('Raichu', ['constructor', '', 'toString']), null], { sort: '__proto__' });
  assert.strictEqual(r.attacks.length, 0); assert.strictEqual(r.results.length, 0);
  assert.strictEqual(find([]).results.length, 0);
});

ok('odd input', () => {
  T.setData(null);
  const slots = [mon('constructor'), mon('__proto__'), mon('Incineroar', { mv: ['constructor', 'toString', '', ''] })];
  check(T.suggest(team(slots), 8)); T.problems(slots);
  const stored = [mon('Incineroar', { ab: 'constructor', it: 'toString' })];
  check(T.suggest(team(stored), 8)); assert.strictEqual(T.analyse(T.members(stored)).weak.Water, 1);
  assert.strictEqual(T.mult('Fire', ['Normal'], '__proto__'), 1);
});

console.log(`team: ${n} checks passed`);
