const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file) {
  const exports = {};
  const output = ts.transpileModule(fs.readFileSync(require.resolve(file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(output, { exports, Date });
  return exports;
}
const { selectBuddyStatus } = load('../lib/buddy.ts');
const { jarMessage } = load('../lib/jarTerminology.ts');
const now = new Date(2026, 10, 30, 12);
const item = (patch = {}) => ({ id: 'item', name: 'Milk', expires_at: null, owner_id: 'me', quantity: 1, unit: 'carton', created_at: now.toISOString(), checked_at: now.toISOString(), amount_left: 1, category: 'Dairy', ...patch });
const state = (items, loaded = true) => selectBuddyStatus(items, 'me', loaded, now);

test('loading cannot announce an empty pantry or expired items', () => {
  assert.equal(state([], false).state, 'happy');
  assert.equal(state([item({ expires_at: '2026-11-01' })], false).state, 'happy');
});
test('expiry has priority over cooking, check-in, and shopping prompts', () => {
  const result = state([item({ expires_at: '2026-11-29' }), item({ expires_at: '2026-12-01', checked_at: '2026-11-01T12:00:00Z' })]);
  assert.equal(result.state, 'expired');
  assert.equal(result.action, 'suggestions');
});
test('larger expired stock gets the distinct clean-out illustration', () => {
  const items = Array.from({ length: 5 }, (_, index) => item({ id: String(index), expires_at: '2026-11-29' }));
  assert.equal(state(items).state, 'cleanout');
  assert.equal(state(items.slice(1)).state, 'expired');
});
test('today is use-today, rather than already expired', () => {
  const result = state([item({ expires_at: '2026-11-30' })]);
  assert.equal(result.state, 'soon');
  assert.match(result.detail, /Use today/);
});
test('check-in is driven by the current user and last confirmation', () => {
  const old = '2026-11-01T12:00:00Z';
  assert.equal(state([item({ checked_at: old })]).action, 'checkin');
  assert.equal(state([item({ owner_id: 'someone-else', checked_at: old })]).action, 'grocery');
  assert.equal(state([item({ created_at: old })]).state, 'low');
});
test('confirming overdue stock changes the check-in prompt into cooking advice', () => {
  const milk = item({ expires_at: '2026-12-01', checked_at: '2026-11-01T12:00:00Z' });
  assert.equal(state([milk]).action, 'checkin');
  assert.equal(state([{ ...milk, checked_at: now.toISOString() }]).action, 'meals');
});
test('zero stock is excluded and removing an expired item recomputes the state', () => {
  assert.equal(state([item({ amount_left: 0, expires_at: '2026-11-29' })]).action, 'scan');
  assert.equal(state([item({ expires_at: '2026-11-29' }), item({ expires_at: '2026-12-01' })]).state, 'expired');
  assert.equal(state([item({ expires_at: '2026-12-01' })]).state, 'soon');
});
test('missing and invalid expiry dates do not produce false expiry warnings', () => {
  assert.equal(state([item({ expires_at: '2026-02-31' })]).state, 'low');
  assert.equal(state([item({ expires_at: 'unknown' })]).state, 'low');
  assert.equal(state([]).action, 'scan');
});
test('terminology conversion preserves arbitrary names and changes known system errors', () => {
  assert.equal(jarMessage('No circle with that code'), 'No jar with that code');
  assert.equal(jarMessage('You are already in this circle'), 'You are already in this jar');
  assert.equal(jarMessage('Our circle of friends'), 'Our circle of friends');
});
