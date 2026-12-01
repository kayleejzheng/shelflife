const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, requireLocal = () => ({})) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve(file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: requireLocal, Date, console });
  return exports;
}
const logic = load('../lib/monthlyReminder.ts');
const { receiptPurchaseDate } = load('../supabase/functions/scan-receipt/receipt-date.ts');
const now = new Date(2026, 11, 1, 11);
const user = 'owner';
function deps(overrides = {}) {
  const cache = new Map(), scheduled = [], complete = [];
  let claims = 0;
  return { cache, scheduled, complete, get claims() { return claims; }, api: {
    current: () => true, permitted: async () => true,
    read: async (key) => cache.get(key) ?? null,
    write: async (key, value) => cache.set(key, value),
    claim: async () => { claims++; return { outcome: 'claimed', month: '2026-11', count: 3, notificationId: `shelflife.monthly-unused.${user}.2026-11` }; },
    schedule: async (id, content) => scheduled.push({ id, content }),
    complete: async (...args) => complete.push(args), ...overrides,
  } };
}
test('month boundaries use calendar months including January rollover', () => {
  assert.equal(logic.previousMonth(now), '2026-11');
  assert.equal(logic.previousMonth(new Date(2027, 0, 1)), '2026-12');
  assert.equal(logic.previousMonth(new Date(2024, 2, 31)), '2024-02');
});
test('receipt dates are validated and uncertain headers never become purchase dates', () => {
  assert.equal(receiptPurchaseDate('SPROUTS\n11/13/26 13:44', now), '2026-11-13');
  assert.equal(receiptPurchaseDate('Date: 2026-11-13', now), '2026-11-13');
  assert.equal(receiptPurchaseDate('11/13/2026\nRefund from 11/01/2026', now), null);
  assert.equal(receiptPurchaseDate('02/30/2026', now), null);
  assert.equal(receiptPurchaseDate('12/20/2026', now), null);
  assert.equal(receiptPurchaseDate('No date', now), null);
  assert.equal(logic.validPurchaseDate('2024-02-29'), true);
  assert.equal(logic.validPurchaseDate('2026-02-29'), false);
});
test('duplicate open/resume checks schedule once and use the actual month and count', async () => {
  const d = deps();
  await Promise.all([logic.processMonthlyReminder(user, d.api, now), logic.processMonthlyReminder(user, d.api, now)]);
  await logic.processMonthlyReminder(user, d.api, now);
  assert.equal(d.claims, 1);
  assert.equal(d.scheduled.length, 1);
  assert.equal(d.scheduled[0].content.title, 'Your November groceries');
  assert.match(d.scheduled[0].content.body, /3 groceries/);
  assert.equal(d.complete[0][1], true);
});
test('zero-item and already-processed months never notify', async () => {
  for (const outcome of ['empty', 'already_processed']) {
    const d = deps({ claim: async () => ({ outcome }) });
    await logic.processMonthlyReminder(user, d.api, now);
    assert.equal(d.scheduled.length, 0);
    assert.equal(d.cache.size, 1);
  }
});
test('permission denial and disabled preferences do not consume the month', async () => {
  const d = deps({ permitted: async () => false });
  await logic.processMonthlyReminder(user, d.api, now);
  assert.equal(d.claims, 0);
  assert.equal(d.cache.size, 0);
  const disabled = deps({ claim: async () => ({ outcome: 'disabled' }) });
  await logic.processMonthlyReminder(user, disabled.api, now);
  assert.equal(disabled.cache.size, 0);
  assert.equal(disabled.scheduled.length, 0);
});
test('network errors before claiming retry; ambiguous OS failures do not duplicate', async () => {
  const offline = deps({ claim: async () => { throw Error('offline'); } });
  await assert.rejects(logic.processMonthlyReminder(user, offline.api, now), /offline/);
  assert.equal(offline.cache.size, 0);
  const failed = deps({ schedule: async () => { throw Error('OS rejected'); } });
  await assert.rejects(logic.processMonthlyReminder(user, failed.api, now), /OS rejected/);
  assert.equal(failed.complete[0][1], false);
  assert.equal(await logic.processMonthlyReminder(user, failed.api, now), 'already_processed');
});
test('logout during a claim prevents scheduling and malformed cross-user claims are rejected', async () => {
  let active = true;
  const d = deps({ current: () => active, claim: async () => { active = false; return { outcome: 'claimed', month: '2026-11', count: 2, notificationId: `shelflife.monthly-unused.${user}.2026-11` }; } });
  await logic.processMonthlyReminder(user, d.api, now);
  assert.equal(d.scheduled.length, 0);
  assert.equal(d.complete[0][1], false);
  const bad = deps({ claim: async () => ({ outcome: 'claimed', month: '2026-11', count: 3, notificationId: 'another-user' }) });
  await assert.rejects(logic.processMonthlyReminder(user, bad.api, now), /Invalid monthly reminder claim/);
});
test('monthly tap targets require owner and month; daily and weekly targets still work', () => {
  assert.equal(logic.reminderTarget({ feature: 'monthly-unused', screen: 'pantry', month: '2026-13', userId: user }), null);
  assert.equal(logic.reminderTarget({ feature: 'monthly-unused', screen: 'pantry', month: '2026-11' }), null);
  assert.equal(logic.reminderTarget({ screen: 'checkin' }).screen, 'checkin');
  assert.equal(logic.reminderTarget({ screen: 'pantry' }).screen, 'pantry');
  const target = logic.reminderTarget(logic.monthlyContent(user, '2026-11', 1).data);
  assert.equal(target.userId, user);
  assert.equal(target.month, '2026-11');
  assert.match(logic.monthlyContent(user, '2026-11', 1).body, /1 grocery.*hasn't/);
});

function nativeHarness() {
  let granted = true;
  const scheduled = new Map(), canceled = [], requests = [];
  let responseListener;
  const notifications = {
    setNotificationHandler() {}, AndroidImportance: { DEFAULT: 3 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
    SchedulableTriggerInputTypes: { DAILY: 'daily', WEEKLY: 'weekly' }, DEFAULT_ACTION_IDENTIFIER: 'tap',
    setNotificationChannelAsync: async () => {},
    getPermissionsAsync: async () => ({ granted, canAskAgain: true }),
    requestPermissionsAsync: async () => ({ granted, canAskAgain: true }),
    getAllScheduledNotificationsAsync: async () => [...scheduled.values()],
    getPresentedNotificationsAsync: async () => [],
    cancelScheduledNotificationAsync: async (id) => { canceled.push(id); scheduled.delete(id); },
    scheduleNotificationAsync: async (request) => { requests.push(request); scheduled.set(request.identifier, request); return request.identifier; },
    addNotificationResponseReceivedListener: (handler) => { responseListener = handler; return { remove() {} }; },
    getLastNotificationResponseAsync: async () => null,
  };
  const module = load('../lib/notifications.ts', (name) => name === 'expo-notifications' ? notifications : name === 'react-native' ? { Platform: { OS: 'android' } } : name === './monthlyReminder' ? logic : name === './demo/mode' ? { isDemoMode: () => false } : {});
  return { module, scheduled, canceled, requests, deny: () => { granted = false; }, tap: (response) => responseListener(response) };
}
test('daily/weekly reconciliation preserves monthly and unrelated notifications and times', async () => {
  const h = nativeHarness();
  h.scheduled.set('other', { identifier: 'other', content: { title: 'An unrelated reminder', data: {} } });
  h.scheduled.set('shelflife.monthly-unused.owner.2026-11', { identifier: 'shelflife.monthly-unused.owner.2026-11', content: { data: { userId: user } } });
  await h.module.setReminders(true, user);
  await h.module.setReminders(true, user);
  assert.equal(h.canceled.length, 0);
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[0].trigger.hour, 17);
  assert.equal(h.requests[0].trigger.minute, 30);
  assert.equal(h.requests[1].trigger.weekday, 1);
  assert.equal(h.requests[1].trigger.hour, 11);
  await h.module.setReminders(false, user);
  assert.equal(h.scheduled.size, 1);
  assert.ok(h.scheduled.has('other'));
});
test('legacy reminders are migrated narrowly and denied permissions schedule nothing', async () => {
  const h = nativeHarness();
  h.scheduled.set('legacy', { identifier: 'legacy', content: { title: 'ShelfLife', body: "Check what's expiring in your pantry before dinner.", data: { screen: 'pantry' } } });
  await h.module.setReminders(true, user);
  assert.equal(h.canceled.join(','), 'legacy');
  const denied = nativeHarness(); denied.deny();
  assert.equal(await denied.module.setReminders(true, user), false);
  assert.equal(denied.requests.length, 0);
});
