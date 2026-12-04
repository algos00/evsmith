'use strict';
/* Teambuilding: saved versions of a team, what changed between two of them and restoring one (src/teamhistory.js). */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'teamhistory.js'), 'utf8'), ctx);
const H = ctx.TEAMLOG;
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.stack); process.exit(1); } };
const mon = (sp, o) => Object.assign({ sp, it: '', ab: '', na: '', mv: ['', '', '', ''], pts: { hp: 0, at: 0, df: 0, sa: 0, sd: 0, sp: 0 } }, o);
const plain = x => JSON.parse(JSON.stringify(x));
const names = list => plain(list).map(s => s.sp);
const team = (...slots) => ({ slots });

ok('added and removed Pokémon', () => {
  const d = H.diff([mon('Incineroar'), mon('Rillaboom')], [mon('Incineroar'), mon('Garchomp')]);
  assert.deepStrictEqual([names(d.added), names(d.removed), d.changed.length], [['Garchomp'], ['Rillaboom'], 0]);
});
ok('changes of one Pokémon', () => {
  const a = mon('Incineroar', { it: 'Sitrus Berry', mv: ['Fake Out', 'Flare Blitz', '', ''] });
  const b = mon('Incineroar', { it: 'Leftovers', na: 'Careful', mv: ['Parting Shot', 'Fake Out', '', ''], pts: { hp: 32 } });
  const c = plain(H.diff([a], [b]).changed[0]);
  assert.deepStrictEqual(c.fields, [{ k: 'it', a: 'Sitrus Berry', b: 'Leftovers' }, { k: 'na', a: '', b: 'Careful' }]);
  assert.deepStrictEqual([c.movesOut, c.movesIn, c.pts], [['Flare Blitz'], ['Parting Shot'], [{ k: 'hp', a: 0, b: 32 }]]);
});
ok('places, move order and empty slots', () => {
  const a = [mon('Incineroar', { mv: ['Fake Out', 'Flare Blitz'] }), mon('Rillaboom')];
  const d = H.diff(a, [a[1], mon(''), mon('Incineroar', { mv: ['Flare Blitz', 'Fake Out'] })]);
  assert(!d.added.length && !d.removed.length && !d.changed.length && d.order);
  assert(!H.diff(a, a.concat(mon(''))).order);
});
ok('a version is a copy, saved only when something differs', () => {
  const t = team(mon('Incineroar'), mon(''));
  assert.strictEqual(H.save(t, 1, 'first').n, 1);
  assert.strictEqual(H.save(t, 2), null);
  t.slots[0].it = 'Leftovers';
  assert.strictEqual(t.hist[0].slots[0].it, '');
  assert.strictEqual(t.hist[0].slots.length, 1);
  assert.strictEqual(H.save(t, 3).n, 2);
  assert.strictEqual(H.save(team(mon('')), 4), null);
});
ok('restoring adds the old version after the others', () => {
  const t = team(mon('Incineroar'));
  H.save(t, 1);
  t.slots = [mon('Rillaboom')]; H.save(t, 2);
  const r = H.restore(t, 1, 3);
  assert.deepStrictEqual([r.added.n, r.added.back, r.kept, names(t.slots)], [3, 1, null, ['Incineroar']]);
  assert.strictEqual(H.restore(t, 1, 4), null);
});
ok('unsaved changes are kept before restoring', () => {
  const t = team(mon('Incineroar'));
  H.save(t, 1);
  t.slots = [mon('Garchomp')];
  const r = H.restore(t, 1, 2);
  assert.deepStrictEqual([r.kept.n, r.kept.auto, names(r.kept.slots), r.added.n], [2, 1, ['Garchomp'], 3]);
});
ok('the limit keeps the first version and never reuses a number', () => {
  const t = team(mon('Incineroar'));
  for (let i = 0; i < H.MAX + 5; i++) { t.slots[0].pts.hp = i % 32; t.slots[0].pts.at = Math.floor(i / 32); H.save(t, i); }
  assert.deepStrictEqual([t.hist.length, t.hist[0].n, t.hist[1].n, H.last(t).n], [H.MAX, 1, 7, H.MAX + 5]);
});
console.log(`team history: ${n} checks passed`);
