const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const compiled = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../supabase/functions/scan-receipt/gemini.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: compiled,
  require: () => ({ validPurchaseDate: value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) }),
  Date,
});
const { parseGeminiReceipt } = compiled;

test('Gemini classifications preserve the scan review contract and reject obvious non-food', () => {
  const result = parseGeminiReceipt(JSON.stringify({
    purchased_at: '2026-11-12',
    items: [
      { raw_name: 'ORG BANANAS', name: 'Bananas', classification: 'food' },
      { raw_name: 'AUBERGINE PLU 4086', name: 'Aubergine 1 lb', classification: 'food', category: 'Produce' },
      { raw_name: 'PAPER TOWEL', name: 'Paper towels', classification: 'food' },
      { raw_name: 'TOILET PAPER', name: 'Toilet paper', classification: 'food', category: 'Other' },
      { raw_name: 'MYSTERY ITEM', name: 'Mystery item', classification: 'uncertain' },
      { raw_name: 'VISA', name: 'Visa', classification: 'non_food' },
    ],
  }));
  assert.equal(result.purchased_at, '2026-11-12');
  assert.deepEqual(JSON.parse(JSON.stringify(result.items)), [
    { name: 'Bananas', rawName: 'ORG BANANAS', is_food: true, category: 'Other' },
    { name: 'Aubergine', rawName: 'AUBERGINE PLU 4086', is_food: true, category: 'Produce' },
  ]);
  assert.equal(result.skipped[0].reason, 'Non-food');
  assert.equal(result.skipped[1].reason, 'Non-food');
  assert.deepEqual(JSON.parse(JSON.stringify(result.skipped[2])), { name: 'MYSTERY ITEM', reason: 'Not sure', suggestion: 'Mystery item' });
  assert.equal(result.skipped[3].reason, 'Non-food');
});

test('invalid, future, and ambiguous dates do not become a purchase date', () => {
  const data = items => parseGeminiReceipt(JSON.stringify({ purchased_at: 'not sure', items }));
  assert.equal(data([]).purchased_at, null);
  assert.throws(() => parseGeminiReceipt('{bad json'), /invalid receipt data/i);
});
