const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const modules = new Map();
function load(filename) {
  filename = path.resolve(__dirname, filename);
  if (!filename.endsWith('.ts')) filename += '.ts';
  if (modules.has(filename)) return modules.get(filename);
  const exports = {};
  modules.set(filename, exports);
  const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const requireLocal = (name) => name === './supabase' ? { supabase: {} } : load(path.resolve(path.dirname(filename), name));
  vm.runInNewContext(source, { exports, require: requireLocal, Date, Promise, Set, Map, Proxy, Reflect }, { filename });
  return exports;
}
const { createDemoStore } = load('../lib/demo/store');
const { DEMO_USER, DEMO_JAR } = load('../lib/demo/fixtures');
const { captureClient } = load('../lib/demo/facade');
const mode = load('../lib/demo/mode');
const { computeStats } = load('../lib/stats');
afterEach(() => mode.exitDemo());

test('demo follow-up writes stay local after exit, including a delayed activity log', async () => {
  let liveCalls = 0;
  const live = { from() { liveCalls++; throw Error('Live network reached'); } };
  mode.startDemo();
  const client = captureClient(live, mode.isDemoMode, mode.getDemoClient);
  const workflow = (async () => {
    await client.from('items').insert({ name: 'Local only' });
    await client.from('circle_activity').insert({ circle_id: DEMO_JAR, message: 'Demo follow-up' });
  })();
  mode.exitDemo();
  await workflow;
  assert.equal(liveCalls, 0);
  assert.equal((await client.from('items').select().eq('name', 'Local only')).data.length, 1);
  assert.equal((await client.from('circle_activity').select().eq('message', 'Demo follow-up')).data.length, 1);
});

test('reset creates a new demo store without redirecting unfinished writes into it', async () => {
  mode.startDemo();
  const old = captureClient({}, mode.isDemoMode, mode.getDemoClient);
  mode.resetDemo();
  const fresh = captureClient({}, mode.isDemoMode, mode.getDemoClient);
  await old.from('items').insert({ name: 'Old session' });
  assert.equal((await fresh.from('items').select().eq('name', 'Old session')).data.length, 0);
});

test('live continuations stay live when demo mode starts', async () => {
  const calls = [];
  const live = { from(name) { calls.push(name); return Promise.resolve(); } };
  const client = captureClient(live, mode.isDemoMode, mode.getDemoClient);
  const workflow = (async () => { await client.from('items'); await client.from('circle_activity'); })();
  mode.startDemo();
  await workflow;
  assert.deepEqual(calls, ['items', 'circle_activity']);
});

test('the seeded household supports pantry, shared groceries and five months of computed stats', async () => {
  const store = createDemoStore();
  const stock = await store.from('items').select().eq('status', 'in_stock');
  assert.equal(stock.data.length, 20);
  assert.equal(new Set(stock.data.map((row) => row.owner_id)).size, 3);
  const finished = await store.from('items').select().in('status', ['used', 'wasted']);
  const stats = computeStats(finished.data, DEMO_USER, [DEMO_USER, 'demo-maya', 'demo-jordan']);
  assert.equal(stats.months.map((month) => month.score).join(','), '64,68,72,78,84');
  assert.ok(stats.unused.length && stats.suggestions.length);
  const list = await store.from('grocery_items').select();
  assert.ok(list.data.some((row) => row.checked) && list.data.some((row) => !row.checked));
});
test('marking an item used survives rereading without changing unrelated stock', async () => {
  const store = createDemoStore();
  const before = await store.from('items').select().eq('status', 'in_stock');
  const id = before.data[0].id;
  await store.from('items').update({ status: 'used', finished_at: new Date().toISOString() }).eq('id', id);
  const after = await store.from('items').select().eq('status', 'in_stock');
  assert.equal(after.data.length, before.data.length - 1);
  assert.ok(!after.data.some((row) => row.id === id));
});
test('receipt saves get pantry defaults and remain in the local store', async () => {
  const store = createDemoStore();
  const insert = store.from('items').insert({ name: 'Avocados', quantity: 2, expires_at: '2026-12-10' }).select().single();
  const first = await insert;
  await insert; // A second await must not duplicate the purchase.
  const saved = await store.from('items').select().eq('name', 'Avocados');
  assert.equal(saved.data.length, 1);
  assert.equal(first.data.owner_id, DEMO_USER);
  assert.equal(first.data.amount_left, 1);
  assert.equal(first.data.status, 'in_stock');
  assert.equal(first.data.quantity, 2);
});
test('grocery additions, checkbox changes and undo-style deletes persist', async () => {
  const store = createDemoStore();
  const { data: row } = await store.from('grocery_items').insert({ name: 'Bananas', quantity: '6' }).select().single();
  assert.equal(row.added_by, DEMO_USER);
  await store.from('grocery_items').update({ checked: true }).eq('id', row.id);
  assert.equal((await store.from('grocery_items').select().eq('id', row.id).single()).data.checked, true);
  await store.from('grocery_items').delete().in('id', [row.id]);
  assert.equal((await store.from('grocery_items').select().eq('id', row.id).maybeSingle()).data, null);
});
test('approving a join request updates membership and a second approval cannot duplicate it', async () => {
  const store = createDemoStore();
  assert.equal((await store.rpc('approve_join', { request_id: 'join-sam' })).error, null);
  assert.ok((await store.rpc('approve_join', { request_id: 'join-sam' })).error);
  const members = await store.from('circle_members').select().eq('circle_id', DEMO_JAR);
  assert.equal(members.data.length, 4);
  assert.equal((await store.rpc('circle_preview', { code: 'MAPLE4' })).data[0].member_count, 4);
});
test('query results cannot mutate stored recipe arrays and profile upserts preserve fields', async () => {
  const store = createDemoStore();
  const recipe = await store.from('recipes').select().eq('id', 'demo-salad').single();
  recipe.data.ingredients.pop();
  assert.equal((await store.from('recipes').select().eq('id', 'demo-salad').single()).data.ingredients.length, 7);
  await store.from('profiles').upsert({ id: DEMO_USER, display_name: 'Alex' });
  const profile = await store.from('profiles').select().eq('id', DEMO_USER).single();
  assert.equal(profile.data.onboarded, true);
  assert.equal(profile.data.display_name, 'Alex');
});
test('active demo operations cannot touch the live client, including unsupported services', async () => {
  let calls = 0;
  const live = { from() { calls++; throw Error('Live network reached'); }, storage: { from() { calls++; } } };
  mode.startDemo();
  const client = captureClient(live, mode.isDemoMode, mode.getDemoClient);
  const query = client.from('items').insert({ name: 'Local only' });
  assert.ok((await client.storage.from('avatars').upload()).error);
  assert.throws(() => client.channel('realtime'), /does not support/);
  mode.exitDemo();
  await query;
  assert.equal(calls, 0);
  const nextSession = captureClient(live, mode.isDemoMode, mode.getDemoClient);
  assert.throws(() => nextSession.from('items'), /Live network reached/);
  assert.equal(calls, 1);
});
test('sample scans use local results and reset restores all edited fixture data', async () => {
  mode.startDemo();
  const client = mode.getDemoClient();
  const scan = await client.functions.invoke('scan-receipt');
  assert.equal(scan.data.items.length, 4);
  assert.ok(scan.data.skipped.some((row) => row.reason === 'Non-food'));
  assert.ok(scan.data.skipped.some((row) => row.reason === 'Not sure'));
  await client.from('items').delete().eq('status', 'in_stock');
  mode.resetDemo();
  assert.equal((await mode.getDemoClient().from('items').select().eq('status', 'in_stock')).data.length, 20);
  assert.ok((await mode.getDemoClient().auth.updateUser({ email: 'example@example.com' })).error);
});
