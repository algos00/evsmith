'use strict';
/* Tournament statistics: reading team lists and events (tools/update-stats.js), the whole collection run with made-up
   answers instead of the network, and how the app turns the files into its tables (src/stats.js). */
const assert = require('assert'), fs = require('fs'), os = require('os'), vm = require('vm'), path = require('path');
const U = require('../tools/update-stats.js');
const htmlPath = process.env.EVSMITH_HTML || path.join(__dirname, '..', 'dist', 'EVSmith.html');
const scripts = [...fs.readFileSync(htmlPath, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const game = U.loadGame(), R = U.makeResolver(game), REGS = U.loadRegs();
let n = 0; const tests = []; const ok = (name, f) => tests.push([name, f]);
const plain = x => JSON.parse(JSON.stringify(x));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'evsmith-stats-'));

/* ---------- reading ---------- */
ok('species names from Limitless and Pokedata', () => {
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
  const back = U.readFile(f); assert.strictEqual(back.final, true); assert.strictEqual(back.online.info.source, '</script>'); assert.strictEqual(back.official, undefined);
});

/* ---------- regulations and official events ---------- */
ok('regulations follow each other without gaps or overlaps', () => {
  REGS.forEach((r, i) => { assert(r.from < r.to, r.id); if (i) assert.strictEqual(new Date(Date.parse(REGS[i - 1].to) + 86400e3).toISOString().slice(0, 10), r.from, r.id); });
  assert.strictEqual(U.regOf(REGS, '2026-09-09').id, 'M-C'); assert.strictEqual(U.regOf(REGS, '2026-12-01').id, 'M-C'); assert.strictEqual(U.regOf(REGS, '2026-12-02').id, 'M-D');
  assert.strictEqual(U.regOf(REGS, '2025-01-01'), null);
});

ok('which regulations are collected', () => {
  const none = () => null, ids = list => plain(list.map(r => r.id));
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-11-29', none)), ['M-C']);
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-12-14', none)), ['M-C'], 'without a file it is still collected');
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-12-14', () => ({ final: true }))), []);
  assert.deepStrictEqual(ids(U.targets(REGS, '2026-09-01', none)), []);
  assert.deepStrictEqual(ids(U.targets(REGS, '2027-05-01', () => ({ final: true }), 'M-C')), ['M-C']);
  assert.throws(() => U.targets(REGS, '2026-12-14', none, 'M-D'), /collect/); assert.throws(() => U.targets(REGS, '2026-12-14', none, 'Z'), /unknown/);
});

ok('dates and list of official events', () => {
  const d = (t, start, end) => assert.deepStrictEqual(U.parseDates(t), { start, end }, t);
  d('November 28-29, 2026', '2026-11-28', '2026-11-29'); d('October 31-November 1, 2026', '2026-10-31', '2026-11-01'); d('November 14, 2026', '2026-11-14', '2026-11-14');
  d('December 31-January 1, 2027', '2026-12-31', '2027-01-01'); d('December 31, 2026-January 1, 2027', '2026-12-31', '2027-01-01');
  assert.strictEqual(U.parseDates('soon'), null);
  const card = (cls, title, dates, id) => `<div class="tournament ${cls}" onclick="this.querySelector('form').submit()"><div class="title">${title}</div><div class="dates">${dates}</div><div class="logo"><img src="x" alt=""></div><form method="POST" action="" style="display:none"><input type="hidden" name="id" value="${id}"></form></div>`;
  const list = U.parseEvents(card('tcg', 'A TCG Regional', 'October 3-4, 2026', '1') + card('vg', '2027 Nice Pokémon VGC Regional Championships', 'October 17-18, 2026', '1000076'));
  assert.deepStrictEqual(list, [{ id: '1000076', name: '2027 Nice Pokémon VGC Regional Championships', start: '2026-10-17', end: '2026-10-18' }]);
  assert(U.isMajor(list[0].name)); assert(U.isMajor('2027 Buenos Aires Pokémon VG Special Championships')); assert(!U.isMajor('2027 Fall Pokémon Professor VGC Online Cup'));
});

/* ---------- a whole run ---------- */
function fakeNet(state) {
  const card = (title, dates, id) => `<div class="tournament vg"><div class="title">${title}</div><div class="dates">${dates}</div><form><input type="hidden" name="id" value="${id}"></form></div>`;
  const row = (id, format, date, players) => ({ id, format, date: date + 'T10:00:00.000Z', players, name: 'Cup ' + id });
  return async url => {
    state.calls.push(url);
    let body;
    if (state.down && url.includes(state.down)) return { ok: false, status: 403, headers: new Map() };
    if (/tournaments\?/.test(url)) body = /page=1$/.test(url) ? [row('good', 'M-C', '2026-10-10', 60), row('custom', 'CUSTOM', '2026-10-11', 60), row('banned', 'M-C', '2026-10-12', 60), row('local', 'M-C', '2026-10-13', 60), row('small', 'M-C', '2026-10-14', 8), row('early', 'M-C', '2026-08-01', 60)] : [];
    else if (/details/.test(url)) body = { isOnline: !/local/.test(url), decklists: true, bannedCards: /banned/.test(url) ? ['x'] : undefined, organizer: { name: 'secret' } };
    else if (/standings$/.test(url)) body = Array.from({ length: state.players }, () => ({ name: 'secret', player: 'secret', decklist: sixList() }));
    else if (/RosterData/.test(url)) body = Array.from({ length: 80 }, (_, i) => ({ n: 'secret', d: i < 70 ? 'M' : 'J', tl: sixList().map(m => ['1', '0', 'Timid', null, m.ability, m.name, m.item, m.attacks]) }));
    else body = card('2027 Nice Pokémon VGC Regional Championships', 'October 17-18, 2026', '1000076') + card('2027 Fall Pokémon Professor VGC Online Cup', 'November 7, 2026', '1000081') + card('2027 Late Pokémon VGC Regional Championships', 'November 28-29, 2026', '1000090') + card('2026 Old Pokémon VGC World Championships', 'August 28-30, 2026', '1000070');
    return { ok: true, status: 200, headers: new Map([['ratelimit', '"x"; r=40; t=100']]), json: async () => body, text: async () => body };
  };
}

ok('a whole run: both parts, nothing about players, final after the end', async () => {
  const dir = tmp(), state = { calls: [], players: 60 }; let now = Date.parse('2026-11-29T00:00:00Z');
  const io = { now: () => now, sleep: async ms => { now += ms; }, log: () => {}, fetch: fakeNet(state) };
  const opts = { out: path.join(dir, 'out'), cache: path.join(dir, 'cache'), minOnline: 10, today: '2026-11-29' };
  const first = await U.run(opts, io), f = path.join(opts.out, 'm-c.js');
  assert.deepStrictEqual(first.written, [f]); assert.deepStrictEqual(first.problems, []);
  const file = U.readFile(f);
  assert.deepStrictEqual([file.reg, file.final], ['M-C', false]);
  assert.deepStrictEqual([file.online.info.teams, file.online.info.events, file.online.info.excluded], [60, 1, 2]);
  assert.deepStrictEqual([file.official.info.teams, file.official.info.events], [70, 1], 'Masters only');
  assert.strictEqual(file.official.sets[0].na[0][0], 'Timid');
  const left = first.report.excluded.join('\n');
  ['format CUSTOM): regulation not recognised', 'has banned', 'played in person', 'dated outside M-C', 'not a regional', 'not finished yet'].forEach(t => assert(left.includes(t), t));
  assert(!state.calls.some(u => /small|custom|1000070/.test(u)));
  assert(!fs.readdirSync(opts.cache).some(x => /secret/.test(fs.readFileSync(path.join(opts.cache, x), 'utf8'))), 'no names in the cache');
  assert(!fs.readFileSync(f, 'utf8').includes('secret'));
  assert.deepStrictEqual((await U.run(opts, io)).written, [], 'unchanged');
  /* a source that fails, or suddenly gives much less, does not replace what is stored */
  now += 86400e3 * 4; state.down = 'pokedata'; state.players = 20;
  const bad = await U.run(Object.assign({}, opts, { today: '2026-12-03', cache: path.join(dir, 'cache2') }), io);
  assert.deepStrictEqual(bad.written, []);
  ['Pokedata: HTTP 403', 'M-C online: 20 teams, fewer than the 60 already stored'].forEach(t => assert(bad.problems.some(p => p.startsWith(t)), t + ' in ' + bad.problems.join(' | ')));
  assert.strictEqual(U.readFile(f).online.info.teams, 60); assert.strictEqual(U.readFile(f).official.info.teams, 70);
  now += 86400e3 * 4; state.down = ''; state.players = 61;
  const open = await U.run(Object.assign({}, opts, { today: '2026-12-07', cache: path.join(dir, 'cache4') }), io);
  assert.deepStrictEqual([open.written, U.readFile(f).final], [[f], false], 'an official event is played with M-C after its end');
  const last = await U.run(Object.assign({}, opts, { today: '2026-12-14', cache: path.join(dir, 'cache3') }), io);
  assert.deepStrictEqual(last.written, [f]); assert.strictEqual(U.readFile(f).final, true); assert.strictEqual(U.readFile(f).online.info.teams, 61); assert.strictEqual(U.readFile(f).official.info.teams, 140, 'the late event is finished now');
  const calls = state.calls.length, after = await U.run(Object.assign({}, opts, { today: '2026-12-21' }), io);
  assert.strictEqual(state.calls.length, calls, 'a final regulation is not read again'); assert(after.problems.some(p => /M-D/.test(p)));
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

ok('an official event listed by name counts for the regulation written there, not for the one of its date', async () => {
  const over = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'official-events.json'), 'utf8'));
  assert(over.byName.every(x => REGS.some(r => r.id === x.reg && (r.lastEvent || r.to) >= x.to)), 'lastEvent covers the listed events');
  const dir = tmp(), state = { calls: [], players: 60 }; let now = Date.parse('2026-12-14T00:00:00Z');
  const net = fakeNet(state), vegas = '<div class="tournament vg"><div class="title">2027 Las Vegas Pokémon VGC Regional Championships</div><div class="dates">December 5-6, 2026</div><form><input type="hidden" name="id" value="1000095"></form></div>';
  const fetch = async url => { const r = await net(url); if (!/standings2\/$/.test(url)) return r; const html = await r.text(); return Object.assign({}, r, { text: async () => html + vegas }); };
  const io = { now: () => now, sleep: async ms => { now += ms; }, log: () => {}, fetch };
  const opts = { out: path.join(dir, 'out'), cache: path.join(dir, 'cache'), minOnline: 10, today: '2026-12-14' };
  await U.run(opts, io); const file = U.readFile(path.join(opts.out, 'm-c.js'));
  assert.deepStrictEqual([file.official.info.events, file.official.info.to, file.final], [3, '2026-12-05', true]);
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
const file = (reg, online, official) => ({ reg, updated: '2026-11-01', final: false, online, official });
const twenty = Array(20).fill(0);

ok('the newest regulation is the default; online and official are separate', () => {
  const c = app([file('M-C', part(twenty, ['Incineroar', 'Pelipper']), part(twenty, ['Rillaboom'])), file('M-B', part(twenty, ['Sneasler']))]);
  const S = c.STATS;
  assert.deepStrictEqual(plain(S.regs()), ['M-C', 'M-B']);
  assert.deepStrictEqual(plain([S.current().reg, S.current().src]), ['M-C', 'online']);
  assert.deepStrictEqual(plain(c.TDATA.Incineroar), { u: 100, r: 1 }); assert.strictEqual(c.META[0].na[0][0], 'Careful'); assert.strictEqual(c.META[0].pc.mv['Fake Out'], 100);
  assert.strictEqual(c.TEAMDATA.pair[0][0][1], 20); assert.strictEqual(c.TMETA.reg, 'M-C');
  S.select('M-C', 'official'); assert(c.TDATA.Rillaboom && !c.TDATA.Incineroar); assert.strictEqual(c.TMETA.src, 'official');
  S.select('M-B'); assert.deepStrictEqual(plain([S.current().src, S.current().want]), ['online', 'official'], 'no official data: online, the preference stays');
  S.select(''); assert.deepStrictEqual(plain([S.current().reg, S.current().src]), ['M-C', 'official']);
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
    ['online', 'official'].filter(s => d[s]).forEach(s => {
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
