'use strict';
/* Analyzer: reading battle logs and summing up games (src/replay.js). The log below is written by hand after the
   Showdown protocol; it is not a real replay. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'replay.js'), 'utf8'), ctx);
const R = ctx.REPLAY;
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.stack); process.exit(1); } };
const plain = x => JSON.parse(JSON.stringify(x));
const LOG = ['|player|p1|Alice|1|', '|player|p2|Bob|2|', '|tier|Test format', '|clearpoke',
  '|poke|p1|Incineroar, L50, F|', '|poke|p1|Charizard, L50|', '|poke|p1|Garchomp, L50|', '|poke|p2|Rillaboom, L50|', '|poke|p2|Urshifu-*, L50|',
  '|teampreview', '|start', '|switch|p1a: Cat|Incineroar, L50, F|100/100', '|switch|p1b: Charizard|Charizard, L50|100/100',
  '|switch|p2a: Rillaboom|Rillaboom, L50|100/100', '|switch|p2b: Urshifu|Urshifu-Rapid-Strike, L50|100/100', '|turn|1',
  '|detailschange|p1b: Charizard|Charizard-Mega-Y, L50', '|-mega|p1b: Charizard|Charizard|Charizardite Y',
  '|switch|p1a: Garchomp|Garchomp, L50|100/100', '|turn|2', '|switch|p1a: Cat|Incineroar, L50, F|50/100', '|win|Alice'].join('\n');
const game = (me, o) => Object.assign(R.parse(LOG), { me }, o);

ok('teams, brought, leads, Mega, result', () => {
  const g = plain(R.parse(LOG));
  assert.deepStrictEqual(g.p1.preview, ['Incineroar', 'Charizard', 'Garchomp']);
  assert.deepStrictEqual(g.p1.brought, ['Incineroar', 'Charizard', 'Garchomp']);
  assert.deepStrictEqual(g.p1.leads, ['Incineroar', 'Charizard']);
  assert.deepStrictEqual(g.p1.mega, ['Charizard']);
  assert.deepStrictEqual(g.p2.preview, ['Rillaboom', 'Urshifu']);
  assert.deepStrictEqual([g.winner, g.turns, g.done, g.format], ['p1', 2, true, 'Test format']);
});
ok('JSON, saved page and plain log give the same game', () => {
  const json = JSON.stringify({ id: 'x-1', uploadtime: 7, log: LOG });
  const html = '<input type="hidden" name="replayid" value="x-1" /><script type="text/plain" class="battle-log-data">' + LOG.replace(/\//g, '\\/') + '</script>';
  const a = R.parse(json), b = R.parse(html);
  assert.deepStrictEqual([a.id, a.time, b.id], ['x-1', 7, 'x-1']);
  assert.deepStrictEqual(plain(b.p1), plain(R.parse(LOG).p1));
  assert.strictEqual(R.parse(LOG).id, R.parse(LOG + '\n|c|Alice|gg').id);
});
ok('other text is refused', () => {
  assert.strictEqual(R.parse('hello'), null);
  assert.strictEqual(R.parse('{"a":1}'), null);
  assert.strictEqual(R.parse(''), null);
});
ok('my side from the team, whatever the form is called', () => {
  assert.strictEqual(R.sideOf(R.parse(LOG), ['Mega Charizard Y', 'Garchomp']), 'p1');
  assert.strictEqual(R.sideOf(R.parse(LOG), ['Urshifu-Rapid-Strike']), 'p2');
  assert.strictEqual(R.sideOf(R.parse(LOG), ['Dondozo']), '');
});
ok('figures count finished games only', () => {
  const s = R.stats([game('p1'), game('p1', { winner: 'p2' }), game('p1', { winner: '' }), game('p1', { done: false }), game('')]);
  assert.deepStrictEqual([s.games, s.wins, s.losses, s.ties], [3, 1, 1, 1]);
  assert.deepStrictEqual(plain(s.lead), [{ key: 'Charizard + Incineroar', games: 3, wins: 1 }]);
  assert.strictEqual(s.foe.length, 2);
});
ok('observations need enough games and a real difference', () => {
  assert.strictEqual(R.observations(R.stats([game('p1'), game('p1')])).length, 0);
  const lost = { winner: 'p2', p1: Object.assign(plain(R.parse(LOG).p1), { leads: ['Garchomp', 'Incineroar'] }) };
  const o = plain(R.observations(R.stats([game('p1'), game('p1'), game('p1'), game('p1', lost), game('p1', lost), game('p1', lost)])));
  assert.deepStrictEqual(o.map(x => [x.kind, x.rate]), [['goodLead', 100], ['badLead', 0]]);
});
ok('games of a best-of are read and grouped', () => {
  const bo = no => R.parse(LOG + `\n|uhtml|bestof|<h2><strong>Game ${no}</strong> of <a href="/game-bestof3-testformat-123-abcpw">a best-of-3</a></h2>`);
  const a = bo(1), b = bo(2);
  assert.deepStrictEqual([a.set, a.bo, a.no, b.no], ['bestof3-testformat-123', 3, 1, 2]);
  const s = plain(R.sets([Object.assign(b, { me: 'p1', id: 'b' }), game('p1'), Object.assign(a, { me: 'p1', id: 'a' })]));
  assert.deepStrictEqual(s.map(e => [e.games.length, e.wins, e.result]), [[2, 2, 'won'], [1, 1, '']]);
  assert.deepStrictEqual(s[0].games.map(g => g.no), [1, 2]);
  assert.strictEqual(R.sets([Object.assign(bo(1), { me: 'p1' })])[0].result, '');
});
ok('events: knock out with its cause, block, Sash, field', () => {
  const g = R.parse(['|player|p1|A|', '|player|p2|B|', '|start', '|switch|p1a: Z|Mamoswine, L50|100/100', '|switch|p2a: R|Rillaboom, L50|100/100', '|turn|1',
    '|move|p2a: R|Fake Out||[still]', '|cant|p1a: Z|ability: Armor Tail|Fake Out|[of] p2a: R', '|move|p2a: R|Grassy Glide|p1a: Z', '|-enditem|p1a: Z|Focus Sash', '|-damage|p1a: Z|1/100',
    '|-sidestart|p2: B|move: Tailwind', '|move|p1a: Z|Icicle Crash|p2a: R', '|-crit|p2a: R', '|-damage|p2a: R|0 fnt', '|faint|p2a: R', '|upkeep', '|-damage|p1a: Z|0 fnt|[from] psn', '|faint|p1a: Z', '|win|A'].join('\n'));
  assert.deepStrictEqual(plain(g.events).map(e => [e.k, e.s, e.m, e.o, e.x]), [['blocked', 'p1', 'Mamoswine', 'Rillaboom', 'Armor Tail|Fake Out'], ['sash', 'p1', 'Mamoswine', '', ''],
    ['tailwind', 'p2', '', '', ''], ['crit', 'p1', 'Mamoswine', 'Rillaboom', 'Icicle Crash'], ['ko', 'p2', 'Rillaboom', 'Mamoswine', 'Icicle Crash'], ['ko', 'p1', 'Mamoswine', '', 'psn']].map(x => x));
});
ok('my side from the Showdown name', () => {
  const g = R.parse(LOG);
  assert.deepStrictEqual(['alice', 'B ob', 'x, ALICE', 'carl', '', 'Alice, Bob'].map(x => R.sideByName(g, x)), ['p1', 'p2', 'p1', '', '', '']);
});
console.log(`analyzer: ${n} checks passed`);
