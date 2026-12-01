const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, requireLocal) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve(file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, require: requireLocal, Date });
  return exports;
}
const { colors } = load('../lib/theme.ts');
const { foodSymbol, foodTone } = load('../lib/foodIcons.ts', () => ({ colors }));

test('catalog and demo recipes have dish photos, and custom recipes have a cover', () => {
  const { createFixtures } = load('../lib/demo/fixtures.ts');
  const { defaultRecipePhoto, recipePhoto } = load('../lib/recipePhotos.ts', path => path);
  const catalog = fs.readFileSync(require.resolve('../supabase/migrations/20261108000000_v2.sql'), 'utf8');
  const catalogNames = Array.from(catalog.matchAll(/^\('([^']+)',\r?\n\s*array/gm), match => match[1]);
  const demoNames = createFixtures().recipes.map(recipe => recipe.name);
  assert.ok(catalogNames.length > 0, 'Expected recipe names from the catalog migration');

  for (const name of [...catalogNames, ...demoNames]) {
    const photo = recipePhoto(name);
    assert.notEqual(photo, defaultRecipePhoto, name);
    assertBundledJpeg(photo, name);
  }
  assert.equal(new Set(catalogNames.map(recipePhoto)).size, catalogNames.length);
  assert.equal(recipePhoto('My family dinner'), defaultRecipePhoto);
  assertBundledJpeg(defaultRecipePhoto, 'Custom recipe cover');
});

function assertBundledJpeg(photo, name) {
  const bytes = fs.readFileSync(require('node:path').resolve(__dirname, '../lib', photo));
  assert.equal(bytes.readUInt16BE(0), 0xffd8, name);
}

test('Jar eco score averages active members and compares the correct month', () => {
  const { averageEcoScore } = load('../lib/stats.ts', name => name === './categories' ? { categorize: () => 'Other' } : {});
  const row = (owner_id, status, finished_at = '2026-10-15T12:00:00Z') => ({ owner_id, status, finished_at });
  const rows = [row('a', 'used'), row('a', 'used'), row('a', 'used'), row('a', 'wasted'), row('b', 'used'), row('b', 'wasted'), row('other', 'wasted'), row('a', 'wasted', '2026-09-15T12:00:00Z')];
  assert.equal(averageEcoScore(rows, ['a', 'b', 'no-logs', 'a'], new Date(2026, 9, 20)), 63);
  assert.equal(averageEcoScore(rows, ['a', 'b'], new Date(2026, 8, 20)), 0);
  assert.equal(averageEcoScore([], ['a'], new Date()), null);
});
test('foods in the same database category receive their distinct supplied artwork', () => {
  assert.equal(foodSymbol('Strawberries', 'Produce'), 'strawberry');
  assert.equal(foodSymbol('Baby spinach', 'Produce'), 'leaf');
  assert.equal(foodSymbol('Bananas', 'Produce'), 'banana');
  assert.equal(foodSymbol('Cheddar block', 'Dairy'), 'cheese');
  assert.equal(foodSymbol('Greek yogurt', 'Dairy'), 'yogurt');
  assert.equal(foodSymbol('Butter', 'Dairy'), 'butter');
  assert.equal(foodSymbol('Unrecognized purchase', 'Produce'), 'produce');
});
test('freshness tiles distinguish no date, urgent, soon and fresh food', () => {
  assert.equal(foodTone(null).bg, '#F3EADB');
  assert.equal(foodTone(0).bg, '#F4D6C2');
  assert.equal(foodTone(-1).fg, '#A8431F');
  assert.equal(foodTone(5).bg, '#F3DDA3');
  assert.equal(foodTone(14).bg, '#D8E6CF');
});
test('every extracted symbol has actual paths and the bundled heading font is a TTF', () => {
  const symbols = require('../assets/design/food-symbols.json');
  assert.equal(Object.keys(symbols).length, 25);
  for (const [name, paths] of Object.entries(symbols)) assert.ok(paths.length && paths.every(path => path.d.includes('M')), name);
  const font = fs.readFileSync(require.resolve('../assets/fonts/PlaypenSans-SemiBold.ttf'));
  assert.equal(font.readUInt32BE(0), 0x00010000);
});
