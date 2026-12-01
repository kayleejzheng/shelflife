// Server-side maintenance only. Never import this into the mobile app.
const fs = require('node:fs');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const ts = require('typescript');
const { createClient } = require('@supabase/supabase-js');

const tables = ['recipe_favorites', 'circle_activity', 'circle_requests', 'circle_join_requests', 'grocery_items', 'items', 'recipes', 'circle_members', 'circles', 'profiles'];
const host = 'tqqosimzrhyfizjqaxnh.supabase.co';
async function main() {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../lib/demo/fixtures.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, Date });
  const fixtures = exports.createFixtures();
  console.log(JSON.stringify({ project: host, action: 'Replace ALL application data and auth accounts with the sample household', tables: Object.fromEntries(Object.entries(fixtures).map(([table, rows]) => [table, rows.length])), primaryEmail: 'testing@gmail.com' }, null, 2));
  if (!process.argv.includes('--apply')) return;
  if (!process.argv.includes('--reset-all-accounts')) throw Error('Applying requires --reset-all-accounts.');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw Error('Missing SUPABASE_SERVICE_ROLE_KEY. No data was changed.');
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url || new URL(url).host !== host) throw Error('Project URL does not match the reviewed ShelfLife project.');
  const client = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const check = ({ data, error }) => { if (error) throw error; return data; };
  // Read the entire account list before deleting anything; do not skip pages as users disappear.
  const users = [];
  for (let page = 1; ; page++) {
    const data = check(await client.auth.admin.listUsers({ page, perPage: 1000 }));
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const primaryKey = table => table === 'recipe_favorites' ? 'user_id' : table === 'circle_members' ? 'circle_id' : 'id';
  // Validate the expected schema before the first destructive operation.
  for (const table of tables) check(await client.from(table).select(primaryKey(table)).limit(0));
  // Auth users that own stored avatars cannot be deleted until those objects go.
  for (const user of users) {
    const paths = [];
    for (let offset = 0; ; offset += 1000) {
      const files = check(await client.storage.from('avatars').list(user.id, { limit: 1000, offset }));
      paths.push(...files.filter(file => file.id).map(file => `${user.id}/${file.name}`));
      if (files.length < 1000) break;
    }
    if (paths.length) check(await client.storage.from('avatars').remove(paths));
  }
  for (const table of tables) check(await client.from(table).delete().not(primaryKey(table), 'is', null));
  for (const user of users) check(await client.auth.admin.deleteUser(user.id));
  const ids = new Map();
  const people = ['demo-alex', 'demo-maya', 'demo-jordan', 'demo-sam'];
  for (const [index, person] of people.entries()) {
    const email = index ? `testing+${person.slice(5)}@gmail.com` : 'testing@gmail.com';
    const data = check(await client.auth.admin.createUser({ email, password: process.env.SHELFLIFE_SAMPLE_PASSWORD || 'password', email_confirm: true }));
    ids.set(person, data.user.id);
  }
  const uuid = value => { if (!ids.has(value)) ids.set(value, randomUUID()); return ids.get(value); };
  const fields = new Set(['id', 'owner_id', 'user_id', 'created_by', 'added_by', 'actor_id', 'requester_id', 'fulfilled_by', 'checked_by', 'circle_id', 'recipe_id']);
  for (const table of ['profiles', 'circles', 'circle_members', 'items', 'grocery_items', 'recipes', 'recipe_favorites', 'circle_join_requests', 'circle_requests', 'circle_activity']) {
    const rows = fixtures[table].map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, fields.has(key) && typeof value === 'string' ? uuid(value) : value])));
    if (table === 'profiles') check(await client.from(table).upsert(rows));
    else if (table === 'circle_members') check(await client.from(table).upsert(rows, { onConflict: 'circle_id,user_id' }));
    else check(await client.from(table).insert(rows));
  }
  console.log('Sample household saved to the real backend.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
