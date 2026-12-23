'use strict';
/* Backup and restore (src/backup.js): what a backup holds, what is refused, and that one unreadable part never
   takes the others with it. The page is replaced by a stand-in that accepts every call; the parts are small fakes
   with the same shape as the real ones ({id, get, clean, describe, set}). Also checks that saved teams never share an id
   (the Analyzer finds a team by it), using the real `clean` cut out of src/teamui.js. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.stack); process.exit(1); } };

/* a stand-in element: any property can be set, any method can be called, nothing happens */
const el = () => new Proxy(function () {}, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : (t[k] = el())), set: (t, k, v) => { t[k] = v; return true; }, apply: () => el() });
function load() {
  const els = {}, ctx = { console, setTimeout };
  ctx.window = ctx; ctx.globalThis = ctx;
  ctx.document = { getElementById: id => els[id] || (els[id] = el()), addEventListener() {}, createElement: () => el(), body: el() };
  ctx.EVUI = { tr: (s, a) => (a ? s.replace(/\{(\d+)\}/g, (m, i) => a[i]) : s), backup: [], onLang: [], copy() {} };
  vm.createContext(ctx);
  vm.runInContext(src('backup.js'), ctx);
  return ctx;
}
/* a part that keeps a value, accepts what `ok` says and counts how often it was set */
const part = (id, value, accepts) => { const p = { id, value, sets: 0, get: () => p.value, clean: raw => (accepts ? accepts(raw) : raw), describe: x => id + ' ' + JSON.stringify(x), set: x => { p.value = x; p.sets++; } }; return p; };
const plain = x => JSON.parse(JSON.stringify(x));
const ids = r => plain(r.list.map(x => x.part.id));
const text = o => JSON.stringify(o);
const backupOf = (data, extra) => Object.assign({ app: 'EVSmith', kind: 'backup', v: 1, saved: '2026-12-22T10:00:00.000Z', data }, extra);

ok('parts come out in a fixed order, the Analyzer\'s games right after the teams', () => {
  const c = load(), B = c.BACKUP;
  ['lang', 'calc', 'games', 'team', 'stats', 'ev', 'finder'].forEach(id => c.EVUI.backup.push(part(id, 1)));
  assert.deepStrictEqual(Object.keys(B.make().data), ['team', 'games', 'finder', 'ev', 'calc', 'stats', 'lang']);
});

ok('every part is saved and read back as it was', () => {
  const c = load(), B = c.BACKUP;
  c.EVUI.backup.push(part('team', { v: 2, teams: [{ id: 't1' }] }), part('lang', 'it'));
  const made = plain(B.make());
  assert.strictEqual(made.app, 'EVSmith'); assert.strictEqual(made.kind, 'backup'); assert.strictEqual(made.v, 1);
  assert(/^\d{4}-\d\d-\d\d/.test(made.saved));
  const r = B.read(text(made));
  assert(!r.error); assert.strictEqual(r.unread, 0); assert.strictEqual(r.saved, made.saved.slice(0, 10));
  assert.deepStrictEqual(plain(r.list.map(x => [x.part.id, x.data])), [['team', { v: 2, teams: [{ id: 't1' }] }], ['lang', 'it']]);
});

ok('text that is not a backup is refused with a reason', () => {
  const c = load(), B = c.BACKUP; c.EVUI.backup.push(part('lang', 'en'));
  const bad = ['', '   ', 'not json', '[]', 'null', '42', text({ app: 'Other', kind: 'backup', v: 1, data: {} }), text(backupOf({}, { kind: 'export' })), text(backupOf(null)), text(backupOf('x'))];
  bad.forEach(t => { const r = B.read(t); assert(r.error, 'accepted: ' + t); assert(!r.list); });
  assert(B.read(text(backupOf({ lang: 'en' }, { v: 2 }))).error.includes('newer'));
  assert(B.read(undefined).error);
});

ok('a backup with nothing readable says so', () => {
  const c = load(), B = c.BACKUP; c.EVUI.backup.push(part('lang', 'en', raw => (raw === 'en' || raw === 'it' ? raw : null)));
  assert(B.read(text(backupOf({}))).error.includes('nothing'));
  assert(B.read(text(backupOf({ lang: 'xx' }))).error.includes('nothing'));
  assert(B.read(text(backupOf({ unknownPart: 1 }))).error.includes('nothing'));
});

ok('a part that cannot be read is counted and the others still come through', () => {
  const c = load(), B = c.BACKUP;
  c.EVUI.backup.push(part('team', [], raw => { if (!Array.isArray(raw)) throw new Error('boom'); return raw; }), part('calc', {}, raw => (raw && raw.v === 1 ? raw : null)), part('lang', 'en'));
  const r = B.read(text(backupOf({ team: 'garbage', calc: { v: 7 }, lang: 'it' })));
  assert(!r.error); assert.strictEqual(r.unread, 2); assert.deepStrictEqual(ids(r), ['lang']);
  const r2 = B.read(text(backupOf({ team: [1], calc: { v: 1 } })));
  assert.strictEqual(r2.unread, 0); assert.deepStrictEqual(ids(r2), ['team', 'calc']);
});

ok('a part missing from the backup is left alone', () => {
  const c = load(), B = c.BACKUP; const team = part('team', 1), lang = part('lang', 'en');
  c.EVUI.backup.push(team, lang);
  const r = B.read(text(backupOf({ lang: 'it' })));
  assert.deepStrictEqual(ids(r), ['lang']); assert.strictEqual(team.sets, 0);
});

ok('a byte-order mark is ignored and names like __proto__ do no harm', () => {
  const c = load(), B = c.BACKUP; c.EVUI.backup.push(part('lang', 'en'));
  assert(!B.read('\ufeff' + text(backupOf({ lang: 'it' }))).error);
  const r = B.read('{"app":"EVSmith","kind":"backup","v":1,"data":{"__proto__":{"lang":"it"},"constructor":1}}');
  assert(r.error, 'a prototype key must not count as a part');
  assert.strictEqual(({}).lang, undefined);
});

ok('a text over the size limit is refused without being parsed', () => {
  const c = load(), B = c.BACKUP; c.EVUI.backup.push(part('lang', 'en'));
  const big = text(backupOf({ lang: 'x'.repeat(5e6 + 10) }));
  assert(B.read(big).error);
  assert(!B.read(text(backupOf({ lang: 'x'.repeat(1000) }))).error);
});

/* the real `clean` of the saved teams, with the helpers it needs replaced */
function teamClean() {
  const s = src('teamui.js'), i = s.indexOf('function clean(raw)'); assert(i >= 0, 'clean() of teamui.js not found');
  let d = 0, j = s.indexOf('{', i), k = j;
  for (; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}' && --d === 0) break; }
  const ctx = { MAXTEAMS: 30, n: 0 };
  vm.createContext(ctx);
  vm.runInContext('function uid(){return "new"+(++n);}function cleanTeam(r){return r&&typeof r==="object"&&Array.isArray(r.slots)?{id:String(r.id||"x"),name:r.name||""}:null;}\n' + s.slice(i, k + 1), ctx);
  return raw => plain(vm.runInContext('clean', ctx)(raw));
}
ok('saved teams never share an id', () => {
  const clean = teamClean();
  const t = (id, name) => ({ id, name, slots: [{}] });
  const r = clean({ v: 2, teams: [t('a', 'one'), t('b', 'two'), t('a', 'three'), t('a', 'four'), t('__proto__', 'five'), t('__proto__', 'six')] });
  const ids = r.teams.map(x => x.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'ids repeat: ' + ids);
  assert.deepStrictEqual(r.teams.map(x => x.name), ['one', 'two', 'three', 'four', 'five', 'six']);
  assert.deepStrictEqual(ids.slice(0, 2), ['a', 'b']);
  assert.deepStrictEqual(clean({ v: 2, teams: [t('a', 'x'), t('b', 'y')] }).teams.map(x => x.id), ['a', 'b']);
  assert.strictEqual(clean({ v: 2, teams: [] }), null);
});

console.log('backup: ' + n + ' checks passed');
