'use strict';
/* tools/build-data.js on a tiny made-up copy of Pokémon Showdown: inherited entries, forms, mega stones, learnsets
   and the list of differences */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { stripTypeScriptTypes } = require('module');
if (!stripTypeScriptTypes) { console.log('build-data: skipped, needs Node 22.13 or later'); process.exit(0); }
const B = require('../tools/build-data.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evsmith-ps-'));
const table = (file, name, value) => { const f = path.join(dir, 'data', file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `export const ${name}: import('../sim/x').Table = ${JSON.stringify(value)};\n`); };
const stats = { hp: 1, atk: 2, def: 3, spa: 4, spd: 5, spe: 6 };
const species = (name, extra) => Object.assign({ name, types: ['Fire'], baseStats: stats, weightkg: 10, abilities: { 0: 'Blaze', H: 'Drought' } }, extra);
table('pokedex.ts', 'Pokedex', {
  heatran: species('Heatran'), heatranmega: species('Heatran-Mega', { baseSpecies: 'Heatran', forme: 'Mega', requiredItem: 'Heatranite', abilities: { 0: 'Flash Fire' } }),
  rotom: species('Rotom'), rotomwash: species('Rotom-Wash', { baseSpecies: 'Rotom', forme: 'Wash', changesFrom: 'Rotom' }), sirfetchd: species('Sirfetch’d'), missing: species('Missing')
});
table('formats-data.ts', 'FormatsData', { heatran: { isNonstandard: 'Past' }, heatranmega: { isNonstandard: 'Future' }, rotom: {}, rotomwash: {}, sirfetchd: {}, missing: { isNonstandard: 'Past' } });
table('mods/champions/formats-data.ts', 'FormatsData', { heatran: { inherit: true, isNonstandard: null }, heatranmega: { inherit: true, isNonstandard: null } });
const move = (name, extra) => Object.assign({ name, type: 'Fire', category: 'Special', basePower: 50, accuracy: true, flags: {}, priority: 0, target: 'normal' }, extra);
table('moves.ts', 'Moves', { surf: move('Surf', { target: 'allAdjacent' }), ember: move('Ember', { secondary: { chance: 10 } }), gone: move('Gone') });
table('mods/champions/moves.ts', 'Moves', { gone: { inherit: true, isNonstandard: 'Past' }, ember: { inherit: true, basePower: 60 } });
table('abilities.ts', 'Abilities', {});
table('items.ts', 'Items', { heatranite: { name: 'Heatranite', megaStone: {} }, leftovers: { name: 'Leftovers' }, old: { name: 'Old', isNonstandard: 'Past' } });
table('learnsets.ts', 'Learnsets', {});
table('mods/champions/learnsets.ts', 'Learnsets', { heatran: { learnset: { ember: [], gone: [] } }, rotom: { learnset: { ember: [] } }, rotomwash: { learnset: { surf: [] } } });
const natures = {}; 'Hardy Lonely Brave Adamant Naughty Bold Docile Relaxed Impish Lax Timid Hasty Serious Jolly Naive Modest Mild Quiet Bashful Rash Calm Gentle Sassy Careful Quirky'.split(' ').forEach(n => { natures[n.toLowerCase()] = n === 'Brave' ? { plus: 'atk', minus: 'spe' } : {}; });
table('natures.ts', 'Natures', natures);

const data = B.build(B.loadShowdown(dir, 'champions'));
assert.deepStrictEqual(Object.keys(data.POKEDEX_CHAMPIONS), ['Heatran', 'Mega Heatran', 'Rotom', 'Rotom-Wash', "Sirfetch'd"]);
assert.deepStrictEqual(data.POKEDEX_CHAMPIONS.Heatran.abs, ['Blaze', 'Drought']);
assert.deepStrictEqual(data.LOCK_ITEM_LOOKUP, { 'Mega Heatran': 'Heatranite' });
assert.deepStrictEqual(data.ITEMS_CHAMPIONS, ['Leftovers']);
assert.deepStrictEqual(data.MOVE_NAMES, ['Ember', 'Surf']);
assert.deepStrictEqual(data.MOVES_CHAMPIONS.Ember, { type: 'Fire', category: 'Special', bp: 60, acc: 100, hasSecondaryEffect: true });
assert.strictEqual(data.MOVES_CHAMPIONS.Surf.isSpread, true);
assert.deepStrictEqual([data.LEARNSETS['Mega Heatran'], data.LEARNSETS['Rotom-Wash']], [[0], [0, 1]], 'forms learn what their base form learns');
assert.deepStrictEqual(data.NATURES.Brave, ['at', 'sp']);
/* the written file reads back the same, and the differences name what changed */
const file = path.join(dir, 'data.js'); fs.writeFileSync(file, B.render(data));
assert.deepStrictEqual(B.compare(B.readData(file), data), []);
const old = B.readData(file); delete old.POKEDEX_CHAMPIONS['Mega Heatran']; old.LEARNSETS['Rotom-Wash'] = [0];
assert.deepStrictEqual(B.compare(old, data), ['POKEDEX_CHAMPIONS: new Mega Heatran', 'LEARNSETS Rotom-Wash: +Surf']);
console.log('build-data: 12 checks passed');
