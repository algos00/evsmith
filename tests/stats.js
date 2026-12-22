'use strict';
/* Usage statistics: reading team lists, events and ladder statistics (tools/update-stats.js), the whole collection run
   with made-up answers instead of the network, and how the app turns the files into its tables (src/stats.js). */
const assert = require('assert'), fs = require('fs'), os = require('os'), vm = require('vm'), path = require('path');
const U = require('../tools/update-stats.js');
const htmlPath = process.env.EVSMITH_HTML || path.join(__dirname, '..', 'dist', 'EVSmith.html');
const scripts = [...fs.readFileSync(htmlPath, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const game = U.loadGame(), R = U.makeResolver(game), REGS = U.loadRegs();
let n = 0; const tests = []; const ok = (name, f) => tests.push([name, f]);
const plain = x => JSON.parse(JSON.stringify(x));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'evsmith-stats-'));

/* ---------- reading ---------- */
ok('species names from team lists', () => {
  const cases = [
    ['charizard', 'Charizard', 'Charizardite Y', 'Mega Charizard Y'], ['garchomp', 'Garchomp', 'Garchompite Z', 'Mega Garchomp Z'],
    ['floette', 'Floette', 'Floettite', 'Mega Floette'], [null, 'Floette [Eternal Flower]', '', 'Floette-Eternal'],
    [null, 'Indeedee [Female]', '', 'Indeedee-F'], [null, 'Basculegion [Male]', '', 'Basculegion'], ['basculegion', 'Basculegion ♀', '', 'Basculegion-F'],
    [null, 'Rotom [Wash Rotom]', '', 'Rotom-Wash'], [null, 'Rotom (Heat Rotom)', '', 'Rotom-Heat'], [null, 'Ninetales [Alolan Form]', '', 'Ninetales-Alola'], [null, 'Hisuian Arcanine', '', 'Arcanine-Hisui'],
    [null, 'Paldean Tauros Aqua Breed', '', 'Tauros-Paldea-Aqua'], ['aegislash-blade', 'Aegislash', '', 'Aegislash'], ['meowstic-f', 'Meowstic-F', 'Meowsticite', 'Mega Meowstic-F'],
    ['kommo-o', 'Kommo-o', '', 'Kommo-o'], ['incineroar', 'Incineroar', 'Charizardite Y', 'Incineroar'], ['notamon', 'Notamon', '', null],
    ['rotom', 'Wash Rotom', '', 'Rotom-Wash'], ['indeedee', 'Indeedee ♀', '', 'Indeedee-F'], [null, "Sirfetch'd", '', "Sirfetch'd"], [null, 'Sirfetch’d', '', "Sirfetch'd"], [null, "Farfetch'd", '', "Farfetch'd"],
    [null, 'Lycanroc [Midday Form]', '', 'Lycanroc'], [null, 'Lycanroc [Dusk Form]', '', 'Lycanroc-Dusk'], [null, 'Toxtricity [Amped Form]', '', 'Toxtricity'], [null, 'Toxtricity [Low Key Form]', '', 'Toxtricity-Low-Key'],
    [null, 'Maushold [Family of Four]', '', 'Maushold-Four'], [null, 'Sinistcha [Masterpiece Form]', '', 'Sinistcha']];
  cases.forEach(([id, name, item, want]) => assert.strictEqual(R.species(id, name, item), want, `${name} + ${item}`));
});

const mon = (name, o) => Object.assign({ id: name.toLowerCase(), name, item: 'Sitrus Berry', ability: 'Intimidate', attacks: ['Protect', 'protect', 'Nope'], nature: 'Naïve' }, o);
const SIX = ['Incineroar', 'Rillaboom', 'Sneasler', 'Pelipper', 'Archaludon', 'Sinistcha'];
const sixList = () => SIX.map(x => mon(x));

ok('team lists: unknown names, natures and short teams', () => {
  const team = U.readTeam(sixList().slice(0, 5).concat([{ id: 'zzz', name: 'Zzz' }]), R);
  assert.strictEqual(team.length, 5); assert.deepStrictEqual([...team[0].mv], ['Protect']); assert.strictEqual(team[0].na, 'Naive');
  const mega = U.readTeam([mon('Charizard', { item: 'Charizardite Y', ability: 'Blaze' })].concat(sixList().slice(0, 3)), R);
  assert.deepStrictEqual([mega[0].n, mega[0].ab, mega[1].ab], ['Mega Charizard Y', 'Drought', 'Intimidate'], 'a Mega has its own ability');
  assert.strictEqual(U.readTeam(sixList().slice(0, 3), R), null); assert.strictEqual(U.readTeam(null, R), null); assert.strictEqual(U.readTeam('oops', R), null);
});

ok('an event with something outside the game data is flagged, with too much of it left out', () => {
  const clean = Array.from({ length: 10 }, sixList);
  let j = U.judgeEvent(clean, R); assert.deepStrictEqual([j.excluded, j.flagged, j.teams.length], [false, false, 10]);
  const one = clean.map((l, i) => (i ? l : [mon('Notamon')].concat(l.slice(1))));
  j = U.judgeEvent(one, R); assert.deepStrictEqual([j.excluded, j.flagged, j.teams.length], [false, true, 10]); assert.strictEqual(j.unknown.species.get('Notamon'), 1);
  const many = clean.map(l => [mon('Notamon')].concat(l.slice(1)));
  assert.strictEqual(U.judgeEvent(many, R).excluded, true);
  const items = clean.map(l => l.map((m, k) => (k ? m : Object.assign({}, m, { item: 'Nothing Stone' }))));
  assert.strictEqual(U.judgeEvent(items, R).excluded, true);
  const none = clean.map(l => l.map(m => Object.assign({}, m, { item: 'No item' })));
  assert.deepStrictEqual([U.judgeEvent(none, R).excluded, U.judgeEvent(none, R).flagged], [false, false]);
});

ok('counts', () => {
  const P = (name, o) => Object.assign({ n: name, ab: null, it: null, na: null, mv: [] }, o);
  const teams = Array.from({ length: 12 }, (_, i) => [P('Incineroar', { mv: ['Fake Out'], na: i < 9 ? 'Careful' : 'Impish' }), P('Pelipper'), P(i < 2 ? 'Sneasler' : 'Rillaboom')]);
  const d = U.aggregate(teams);
  assert.deepStrictEqual(d.mons, ['Incineroar', 'Pelipper', 'Rillaboom', 'Sneasler']); assert.deepStrictEqual(d.n, [12, 12, 10, 2]);
  assert.strictEqual(d.sets.length, 3, 'a Pokémon on fewer than ten teams has no set');
  assert.deepStrictEqual(d.sets[0].na, [['Careful', 9], ['Impish', 3]]); assert.deepStrictEqual(d.sets[0].mv, [['Fake Out', 12]]);
  assert.deepStrictEqual(d.pair[0], [[1, 12], [2, 10]]);
});

ok('files', () => {
  const part = Object.assign({ info: { source: '</script>', date: '2026-01-01', teams: 1 } }, U.aggregate([]));
  const text = U.render({ reg: 'M-C', updated: '2026-01-01', final: true, online: part });
  assert(!text.includes('</script>'));
  const dir = tmp(), f = path.join(dir, U.fileName('M-C')); fs.writeFileSync(f, text);
  assert.strictEqual(U.fileName('M-C'), 'm-c.js');
  const back = U.readFile(f); assert.strictEqual(back.final, true); assert.strictEqual(back.online.info.source, '</script>'); assert.strictEqual(back.ladder, undefined);
});

/* ---------- regulations ---------- */
ok('regulations follow each other without gaps or overlaps', () => {
  REGS.forEach((r, i) => { assert(r.from < r.to, r.id); if (i) assert.strictEqual(new Date(Date.parse(REGS[i - 1].to) + 86400e3).toISOString().slice(0, 10), r.from, r.id); });
  assert.strictEqual(U.regOf(REGS, '2026-09-09').id, 'M-C'); assert.strictEqual(U.regOf(REGS, '2026-12-01').id, 'M-C'); assert.strictEqual(U.regOf(REGS, '2026-12-02').id, 'M-D');
  assert.strictEqual(U.regOf(REGS, '2025-01-01'), null);
});

ok('which regulations are collected', () => {
  const none = () => null, ids = list => plain(list.map(r => r.id));
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-11-29', none)), ['M-C']);
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-12-14', f => f === 'M-C' ? { final: true } : null)), ['M-D']);
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-12-14', none)), ['M-C', 'M-D'], 'without a file it is still collected');
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-12-14', () => ({ final: true }))), []);
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-09-01', none)), []);
  assert.deepStrictEqual(ids(U.targets(REGS, '2027-05-01', () => ({ final: true }), 'M-C')), ['M-C']);
  assert.throws(() => U.targets(REGS, '2026-12-14', none, 'M-B'), /collect/); assert.throws(() => U.targets(REGS, '2026-12-14', none, 'Z'), /unknown/);
});

ok('a regulation that has just started does not make the run fail', () => {
  const none = () => false, ids = list => plain(list.map(r => r.id));
  assert.deepStrictEqual(ids(U.overdue(U.targets(REGS, '2026-12-03', () => null), '2026-12-03', id => id === 'M-C')), []);
  assert.deepStrictEqual(ids(U.overdue(U.targets(REGS, '2026-12-23', () => null), '2026-12-23', id => id === 'M-C')), []);
  assert.deepStrictEqual(ids(U.overdue(U.targets(REGS, '2026-12-24', () => null), '2026-12-24', id => id === 'M-C')), ['M-D'], 'three weeks later a missing file is a failure');
});

ok('the months and the format name read for the ladder', () => {
  const months = id => plain(U.ladderMonths(REGS.find(r => r.id === id)));
  assert.deepStrictEqual(months('M-C'), ['2026-09', '2026-10', '2026-11'], 'one day of December is not read');
  assert.deepStrictEqual(months('M-B'), ['2026-06', '2026-07', '2026-08', '2026-09']);
  assert.deepStrictEqual(months('M-D'), ['2026-12', '2027-01', '2027-02']);
  const index = ['regmcbo3-1630', 'regmc-0', 'regmc-1630'].map(x => `<a href="gen9championsvgc2026${x}.txt">x</a>`).join('\n') + '<a href="gen9championsbssregmc-1630.txt">y</a>';
  const mc = REGS.find(r => r.id === 'M-C');
  assert.strictEqual(U.formatIn(index, mc), 'gen9championsvgc2026regmc'); assert.strictEqual(U.formatIn(index, REGS.find(r => r.id === 'M-D')), '');
});

/* ---------- a whole run ---------- */
/* one month of Smogon's detailed statistics, with T weighted teams */
function chaos(battles, extra) {
  const T = 1000, w = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * T]));
  const species = (usage, ability, more) => Object.assign({ 'Raw count': 1, usage, Abilities: w({ [ability]: usage }), Items: w({ sitrusberry: usage }), Moves: w({ protect: usage }), Spreads: w({ 'Timid:0/0/0/32/2/32': usage }), Teammates: {} }, more);
  return {
    info: { metagame: 'gen9championsvgc2026regmc', cutoff: 1630, 'number of battles': battles },
    data: Object.assign({
      Incineroar: species(1, 'intimidate', {
        Items: w({ sitrusberry: 0.75, nothing: 0.25 }), Moves: w({ fakeout: 1, '': 0.1 }),
        Spreads: w({ 'Careful:32/0/0/0/32/2': 0.5, 'Careful:32/0/32/0/2/0': 0.25, 'Impish:32/0/32/0/0/2': 0.25 }), Teammates: w({ 'Charizard-Mega-Y': 0.5, Pelipper: 0.4, Notamon: 0.01 })
      }),
      'Charizard-Mega-Y': species(0.5, 'drought', { Items: w({ charizarditey: 0.5 }), Teammates: w({ Incineroar: 0.5 }) }),
      Pelipper: species(0.4, 'drizzle', { Teammates: w({ Incineroar: 0.4 }) }),
      Notamon: species(0.01, 'illuminate')
    }, extra)
  };
}

function fakeNet(state) {
  const row = (id, format, date, players) => ({ id, format, date: date + 'T10:00:00.000Z', players, name: 'Cup ' + id });
  return async url => {
    state.calls.push(url);
    const no = status => ({ ok: false, status, headers: new Map() });
    if (state.down && url.includes(state.down)) return no(403);
    let body, month;
    if ((month = /smogon\.com\/stats\/(\d{4}-\d{2})\/$/.exec(url))) {
      if ((state.unpublished || []).includes(month[1])) return no(404);
      body = (state.noFormat === month[1] ? [] : ['gen9championsvgc2026regmc']).concat('gen9championsou').map(x => `<a href="${x}-1630.txt">x</a>`).join('\n');
    } else if (/chaos/.test(url)) body = chaos(20000, state.extra);
    else if (/tournaments\?/.test(url)) body = /page=1$/.test(url) ? [row('good', 'M-C', '2026-10-10', 60), row('custom', 'CUSTOM', '2026-10-11', 60), row('banned', 'M-C', '2026-10-12', 60), row('local', 'M-C', '2026-10-13', 60), row('small', 'M-C', '2026-10-14', 40), row('early', 'M-C', '2026-08-01', 60)] : [];
    else if (/details/.test(url)) body = { isOnline: !/local/.test(url), decklists: true, bannedCards: /banned/.test(url) ? ['x'] : undefined, organizer: { name: 'secret' } };
    else if (/standings$/.test(url)) body = Array.from({ length: state.players }, () => ({ name: 'secret', player: 'secret', decklist: sixList() }));
    else return no(404);
    return { ok: true, status: 200, headers: new Map([['ratelimit', '"x"; r=40; t=100']]), json: async () => body, text: async () => body };
  };
}
const setup = (today, state) => {
  const dir = tmp(); let now = Date.parse(today + 'T00:00:00Z'), caches = 0;
  const io = { now: () => now, sleep: async ms => { now += ms; }, log: () => {}, fetch: fakeNet(state) };
  const base = { out: path.join(dir, 'out'), cache: path.join(dir, 'cache'), minOnline: 10, today };
  /* a later day, with nothing kept from the requests before */
  const later = (day, more) => { now = Date.parse(day + 'T00:00:00Z'); return U.run(Object.assign({}, base, { today: day, cache: path.join(dir, 'cache' + ++caches) }, more), io); };
  return { dir, io, base, later, file: () => U.readFile(path.join(base.out, 'm-c.js')) };
};

ok('a whole run: both parts, nothing about players, final once the last month is published', async () => {
  const state = { calls: [], players: 60, unpublished: [] }, t = setup('2026-11-29', state), f = path.join(t.base.out, 'm-c.js');
  const first = await U.run(t.base, t.io);
  assert.deepStrictEqual(first.written, [f]); assert.deepStrictEqual(first.problems, []);
  let file = t.file();
  assert.deepStrictEqual([file.reg, file.final], ['M-C', false]);
  assert.deepStrictEqual([file.online.info.teams, file.online.info.events, file.online.info.excluded, file.online.info.minPlayers], [60, 1, 2, 50]);
  const L = file.ladder;
  assert.deepStrictEqual([L.info.source, L.info.months, L.info.battles, L.info.teams, L.info.cutoff], ['Smogon', ['2026-09', '2026-10'], 40000, 2000, 1630]);
  assert.deepStrictEqual([L.mons, L.n], [['Incineroar', 'Mega Charizard Y', 'Pelipper'], [2000, 1000, 800]]);
  assert.deepStrictEqual(L.sets[0], { mv: [['Fake Out', 2000]], ab: [['Intimidate', 2000]], it: [['Sitrus Berry', 1500]], na: [['Careful', 1500], ['Impish', 500]] });
  assert.deepStrictEqual(L.sets[1].it, [['Charizardite Y', 1000]]);
  assert.deepStrictEqual(L.pair, [[[1, 1000], [2, 800]], [[0, 1000]], [[0, 800]]]);
  assert(first.report.species.has('Notamon'));
  const left = first.report.excluded.join('\n');
  ['format CUSTOM): regulation not recognised', 'has banned', 'played in person', 'dated outside M-C'].forEach(x => assert(left.includes(x), x));
  assert(!state.calls.some(u => /small|custom|2026-11\/|2026-12\//.test(u)), 'small tournaments and unfinished months are not asked for');
  assert(!fs.readdirSync(t.base.cache).some(x => /secret/.test(fs.readFileSync(path.join(t.base.cache, x), 'utf8'))), 'no names in the cache');
  assert(!fs.readFileSync(f, 'utf8').includes('secret'));
  assert.deepStrictEqual((await U.run(t.base, t.io)).written, [], 'unchanged');
  /* a source that fails, suddenly gives much less or loses a month does not replace what is stored */
  state.down = 'smogon.com'; state.players = 20;
  const bad = await t.later('2026-11-30');
  assert.deepStrictEqual(bad.written, []);
  ['M-C ladder: only 0 battles', 'M-C online: 20 teams, fewer than the 60 already stored'].forEach(x => assert(bad.problems.some(p => p.startsWith(x)), x + ' in ' + bad.problems.join(' | ')));
  state.down = ''; state.players = 60; state.noFormat = '2026-10';
  const lost = await t.later('2026-11-30');
  assert(lost.problems.some(p => p.startsWith('M-C ladder: without 2026-10')), lost.problems.join(' | '));
  assert.deepStrictEqual(t.file().ladder.info.months, ['2026-09', '2026-10']);
  /* the regulation is over, the last month is not out yet */
  state.noFormat = ''; state.unpublished = ['2026-11']; state.players = 61;
  const open = await t.later('2026-12-07');
  assert.deepStrictEqual([open.written, open.problems.filter(p => /M-C/.test(p)), t.file().final], [[f], [], false]);
  state.unpublished = [];
  const last = await t.later('2026-12-08');
  file = t.file();
  assert.deepStrictEqual([last.written, file.final, file.online.info.teams, file.ladder.info.months.length, file.ladder.info.battles], [[f], true, 61, 3, 60000]);
  const calls = state.calls.length, after = await t.later('2026-12-21');
  /* only M-D is collected now: one look at the list of tournaments, no ladder and nothing else of M-C */
  assert(state.calls.slice(calls).every(u => /api\/tournaments\?game=VGC/.test(u)), 'a final regulation is not read again: ' + state.calls.slice(calls).join(' '));
});

ok('a ladder month with too much outside the game data is not counted', async () => {
  const state = { calls: [], players: 60, extra: { Othermon: { usage: 0.5, Abilities: { illuminate: 500 } } } }, t = setup('2026-11-29', state);
  const r = await U.run(t.base, t.io);
  assert.strictEqual(t.file().ladder, undefined); assert(r.report.failed.some(x => /not in the game data/.test(x)), r.report.failed.join());
  assert(r.problems.some(p => p.startsWith('M-C ladder')), r.problems.join(' | '));
});

ok('the minimum size of an online tournament can be changed', async () => {
  const state = { calls: [], players: 60 }, t = setup('2026-11-29', state);
  await U.run(Object.assign({}, t.base, { players: 25, smogon: false }), t.io);
  assert.deepStrictEqual([t.file().online.info.events, t.file().online.info.minPlayers, t.file().ladder], [2, 25, undefined]);
  assert(!state.calls.some(u => /smogon/.test(u)));
});

ok('online tournaments listed by hand are counted, checked and reported; skipped ones are not', async () => {
  const dir = tmp(), state = { calls: [], players: 60 }; let now = Date.parse('2026-11-29T00:00:00Z');
  const io = { now: () => now, sleep: async ms => { now += ms; }, log: () => {}, fetch: fakeNet(state) };
  const online = { add: [{ id: 'custom', reg: 'M-C' }, { id: 'banned', reg: 'M-C' }], skip: {} };
  const opts = { out: path.join(dir, 'out'), cache: path.join(dir, 'cache'), minOnline: 10, today: '2026-11-29', online };
  const r = await U.run(opts, io), file = U.readFile(path.join(opts.out, 'm-c.js'));
  assert.deepStrictEqual([file.online.info.teams, file.online.info.events, file.online.info.excluded], [120, 2, 2], 'a listed tournament with a ban list stays out');
  assert.strictEqual(r.report.added.length, 1); assert(/custom .*60 teams, 6\.0 of their Pokémon among the 30 most used \(usual: 6\.0\)$/.test(r.report.added[0]), r.report.added[0]);
  assert(!r.report.excluded.join('\n').includes('regulation not recognised')); assert.deepStrictEqual(r.report.unusual, []);
  const skipped = await U.run(Object.assign({}, opts, { cache: path.join(dir, 'cache2'), out: path.join(dir, 'out2'), online: { add: online.add, skip: { custom: 'own rules', good: 'own rules' } } }), io);
  assert(skipped.report.excluded.join('\n').includes('own rules')); assert.deepStrictEqual(skipped.written.map(x => U.readFile(x).online), [undefined]);
  const one = await U.run(Object.assign({}, opts, { cache: path.join(dir, 'cache4'), out: path.join(dir, 'out4'), online: { add: online.add, skip: { custom: 'own rules' } } }), io);
  assert.deepStrictEqual([one.written.map(x => U.readFile(x).online.info)[0].events, one.written.map(x => U.readFile(x).online.info)[0].excluded], [1, 3], 'a skipped tournament counts as left out');
  /* a tournament listed for another regulation is not counted here */
  const other = await U.run(Object.assign({}, opts, { cache: path.join(dir, 'cache3'), out: path.join(dir, 'out3'), online: { add: [{ id: 'good', reg: 'M-B' }] } }), io);
  assert.deepStrictEqual(other.written.map(x => U.readFile(x).online), [undefined]);
});

ok('tournaments still given the previous format count for the new regulation', async () => {
  const state = { calls: [], players: 60 }, t = setup('2026-12-20', state), net = t.io.fetch;
  const row = (id, format, date, name) => ({ id, format, date: date + 'T10:00:00.000Z', players: 60, name });
  t.io.fetch = async url => /tournaments\?/.test(url)
    ? { ok: true, status: 200, headers: new Map(), json: async () => (/page=1$/.test(url) ? [row('dee', 'M-C', '2026-12-10', 'Cup Reg M-D'), row('slash', 'M-C', '2026-12-11', 'champions M/D'), row('plain', 'M-C', '2026-12-12', 'Weekly'), row('cee', 'M-C', '2026-12-13', 'Throwback Reg M-C'), row('first', 'M-C', '2026-12-02', 'Weekly')] : []) }
    : net(url);
  await U.run(Object.assign({}, t.base, { reg: 'M-D', smogon: false }), t.io);
  const file = U.readFile(path.join(t.base.out, 'm-d.js'));
  assert.deepStrictEqual([file.reg, file.online.info.events, file.online.info.from, file.online.info.to], ['M-D', 3, '2026-12-10', '2026-12-12']);
});

ok('the list of online tournaments added by hand', () => {
  const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'online-events.json'), 'utf8'));
  assert.strictEqual(new Set(list.add.map(e => e.id)).size, list.add.length, 'no id twice');
  list.add.forEach(e => { assert(/^[0-9a-f]{24}$/.test(e.id), e.id); const reg = REGS.find(x => x.id === e.reg); assert(reg, e.reg); const d = e.name.slice(0, 10); assert(d >= reg.from && d <= reg.to, e.name); });
});

/* ---------- the app ---------- */
function app(files, regs) {
  const ctx = {}; ctx.globalThis = ctx; ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'data.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'regs.js'), 'utf8'), ctx);
  if (regs) ctx.REGS = regs;
  files.forEach(f => vm.runInContext(U.render(f), ctx));
  vm.runInContext(scripts.find(x => x.includes('G.STATS=')), ctx);
  return ctx;
}
const part = (teams, names) => Object.assign({ info: { date: '2026-11-01', teams: teams.length * 1, events: 1 } }, U.aggregate(teams.map(() => names.map(x => ({ n: x, ab: 'Intimidate', it: 'Sitrus Berry', na: 'Careful', mv: ['Fake Out'] })))));
const file = (reg, online, ladder) => ({ reg, updated: '2026-11-01', final: false, online, ladder });
const twenty = Array(20).fill(0);

ok('the newest regulation is the default; tournaments and ladder are separate', () => {
  const c = app([file('M-C', part(twenty, ['Incineroar', 'Pelipper']), part(twenty, ['Rillaboom'])), file('M-B', part(twenty, ['Sneasler']))]);
  const S = c.STATS;
  assert.deepStrictEqual(plain(S.regs()), ['M-C', 'M-B']);
  assert.deepStrictEqual(plain([S.current().reg, S.current().src]), ['M-C', 'online']);
  assert.deepStrictEqual(plain(c.TDATA.Incineroar), { u: 100, r: 1 }); assert.strictEqual(c.META[0].na[0][0], 'Careful'); assert.strictEqual(c.META[0].pc.mv['Fake Out'], 100);
  assert.strictEqual(c.TEAMDATA.pair[0][0][1], 20); assert.strictEqual(c.TMETA.reg, 'M-C');
  S.select('M-C', 'ladder'); assert(c.TDATA.Rillaboom && !c.TDATA.Incineroar); assert.strictEqual(c.TMETA.src, 'ladder');
  S.select('M-B'); assert.deepStrictEqual(plain([S.current().src, S.current().want]), ['online', 'ladder'], 'no ladder data: tournaments, the preference stays');
  S.select(''); assert.deepStrictEqual(plain([S.current().reg, S.current().src]), ['M-C', 'ladder']);
  S.select('', 'official'); assert.strictEqual(S.current().want, 'ladder', 'a source that no longer exists changes nothing');
  assert.strictEqual(S.pending('2026-11-29'), ''); assert.strictEqual(S.pending('2026-12-02'), 'M-D');
});

ok('no statistics at all', () => {
  const c = app([]);
  assert.deepStrictEqual(plain([c.STATS.regs(), c.TDATA, c.META, c.TEAMDATA, c.TMETA]), [[], {}, [], null, null]);
});

ok('the statistics in the repository fit the app', () => {
  const dir = path.join(__dirname, '..', 'src', 'stats'), files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
  assert(files.length, 'no statistics file');
  files.forEach(f => {
    const d = U.readFile(path.join(dir, f)); assert.strictEqual(U.fileName(d.reg), f); assert(REGS.some(r => r.id === d.reg), d.reg);
    ['online', 'ladder'].filter(s => d[s]).forEach(s => {
      const x = d[s];
      assert.strictEqual(x.mons.length, x.n.length); assert.strictEqual(x.sets.length, x.pair.length); assert(x.info.teams > 0 && x.info.date, f);
      x.mons.forEach(m => assert(game.POKEDEX_CHAMPIONS[m], m)); x.n.forEach(c => assert(c >= 1 && c <= x.info.teams));
      x.sets.forEach((set, i) => { set.mv.forEach(v => assert(game.MOVES_CHAMPIONS[v[0]] && v[1] <= x.n[i])); set.na.forEach(v => assert(game.NATURES[v[0]])); });
      x.pair.forEach((l, i) => l.forEach(e => assert(e[0] !== i && e[0] < x.sets.length && e[1] <= x.n[i])));
    });
  });
});

(async () => {
  for (const [name, f] of tests) { try { await f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.stack); process.exit(1); } }
  console.log(`stats: ${n} checks passed`);
})();
