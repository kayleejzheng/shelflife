const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the screen's actual handlers with controlled network completion.
// Hooks and native views are replaced so this runs without a phone or backend.
function screenHarness(runScanTimers = false) {
  const slots = [];
  let cursor = 0;
  const waiting = [];
  const alerts = [];
  const updates = [];
  const inserted = [];
  const calendar = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../lib/monthlyReminder.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports: calendar, Date });
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => { updates.push(index); slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect() {},
  };
  const jsx = (type, props) => ({ type, props });
  const native = {
    useWindowDimensions: () => ({ width: 390, height: 844 }),
    StyleSheet: { absoluteFill: {} },
    Alert: { alert: (...args) => alerts.push(args) },
    Animated: { Value: class { interpolate() { return 0; } }, View: 'AnimatedView' },
  };
  const services = {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': native,
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    'expo-image-picker': { launchImageLibraryAsync: async () => ({ assets: [{ uri: 'photo' }] }) },
    'expo-image-manipulator': { SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: async () => ({ base64: 'image' }) },
    '../lib/app': { useApp: () => ({ userId: 'me', nameOf: () => 'Me', logActivity: async () => {}, supabase: {
      functions: { invoke: () => new Promise((resolve, reject) => waiting.push({ resolve, reject })) },
      from: () => ({ insert: async (rows) => { inserted.push(...rows); return { error: null }; } }),
    } }) },
    '../components/ReceiptCamera': { __esModule: true, default: 'ReceiptCamera' },
    '../lib/demo/mode': { isDemoMode: () => false },
    '../lib/categories': { groupBy: () => [], categorize: () => 'Produce' },
    '../lib/shelfLife': { estimateExpiry: () => null },
    '../lib/monthlyReminder': calendar,
    '../lib/theme': { colors: {}, plural: (count, noun) => `${count} ${noun}` },
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(require.resolve('../screens/ScanScreen.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const components = new Proxy({}, { get: (_, name) => String(name) });
  vm.runInNewContext(source, { exports, require: name => services[name] ?? components, setTimeout: (fn, ms) => { if (runScanTimers && (ms === 160 || ms === 400)) fn(); return 1; }, clearTimeout() {} });
  return {
    waiting, alerts, updates, inserted,
    render() { cursor = 0; return exports.default({ onSaved() {} }); },
  };
}

for (const purchased_at of ['2026-11-12', undefined]) {
  test(`receipt save preserves ${purchased_at ? 'the actual purchase date' : 'unknown dates without using creation time'}`, async () => {
    const screen = screenHarness(true);
    const scan = find(screen.render(), 'Button', 'Upload from photos').props.onPress();
    for (let i = 0; i < 10; i++) await Promise.resolve();
    screen.waiting[0].resolve({ data: { items: [{ name: 'Apples' }], purchased_at }, error: null });
    await scan;
    assert.equal(screen.alerts.length, 0, JSON.stringify(screen.alerts));
    await find(screen.render(), 'Screen').props.footer.props.onPress();
    assert.equal(screen.inserted.length, 1);
    const localToday = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
    assert.equal(screen.inserted[0].purchased_at, purchased_at ?? localToday);
    assert.equal(screen.inserted[0].purchase_date_source, purchased_at ? 'receipt' : 'receipt_assumed_today');
  });
}

test('non-consumables stay out of pantry data unless the user explicitly includes them', async () => {
  const screen = screenHarness(true);
  const scan = find(screen.render(), 'Button', 'Upload from photos').props.onPress();
  for (let i = 0; i < 10; i++) await Promise.resolve();
  screen.waiting[0].resolve({ data: {
    items: [{ name: 'Apples', is_food: true }],
    skipped: [{ name: 'Paper towels', reason: 'Non-food' }],
  }, error: null });
  await scan;
  assert.equal(find(screen.render(), 'Screen').props.footer.props.label, 'Add 1 item to pantry');
  assert.equal(find(screen.render(), 'Segmented').props.value, 'food');
  find(screen.render(), 'Segmented').props.onChange('all');
  const include = find(screen.render(), 'TextLink', 'Include');
  assert.ok(include);
  include.props.onPress();
  assert.equal(find(screen.render(), 'Screen').props.footer.props.label, 'Add 2 item to pantry');
  await find(screen.render(), 'Screen').props.footer.props.onPress();
  assert.equal(screen.inserted.length, 2);
  const towels = screen.inserted.find((item) => item.name === 'Paper towels');
  assert.equal(towels.is_food, false);
  assert.equal(towels.category, 'Other');
});

function find(node, type, label) {
  if (!node || typeof node !== 'object') return undefined;
  if (node.type === type && (label === undefined || node.props.label === label)) return node;
  const children = [node.props?.children].flat(Infinity);
  for (const child of children) { const match = find(child, type, label); if (match) return match; }
}

test('custom camera closes without scanning and sends captured photos through the existing OCR flow', async () => {
  const screen = screenHarness();
  await find(screen.render(), 'Button', 'Scan receipt').props.onPress();
  assert.equal(screen.waiting.length, 0);
  find(screen.render(), 'ReceiptCamera').props.onClose();
  assert.equal(find(screen.render(), 'Button', 'Scan receipt').props.disabled, false);
  await find(screen.render(), 'Button', 'Scan receipt').props.onPress();
  find(screen.render(), 'ReceiptCamera').props.onPhoto('file:///captured-receipt.jpg');
  for (let i = 0; i < 10; i++) await Promise.resolve();
  assert.equal(screen.waiting.length, 1);
  assert.ok(find(screen.render(), 'Header'));
  screen.waiting[0].resolve({ data: { items: [] }, error: null });
  for (let i = 0; i < 10; i++) await Promise.resolve();
  assert.equal(screen.alerts.length, 0);
});

for (const outcome of ['success', 'failure']) {
  test(`cancel allows retry immediately and ignores the old request's ${outcome}`, async () => {
    const screen = screenHarness();
    const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
    const first = find(screen.render(), 'Button', 'Upload from photos').props.onPress();
    await flush();
    assert.equal(screen.waiting.length, 1);
    find(screen.render(), 'Header').props.onBack();
    const retry = find(screen.render(), 'Button', 'Upload from photos');
    assert.equal(retry.props.disabled, false);
    const second = retry.props.onPress();
    await flush();
    assert.equal(screen.waiting.length, 2);
    const updatesBefore = screen.updates.length;
    if (outcome === 'success') screen.waiting[0].resolve({ data: { items: [] }, error: null });
    else screen.waiting[0].reject(new Error('Old request failed'));
    await first;
    assert.equal(screen.updates.length, updatesBefore, 'Canceled requests must not update any screen state');
    // The newer scan is still reading, and the old completion did not unlock it.
    const header = find(screen.render(), 'Header');
    assert.ok(header);
    assert.equal(screen.alerts.length, 0);
    screen.waiting[1].reject(new Error('Current request failed'));
    await second;
    assert.equal(find(screen.render(), 'Button', 'Upload from photos').props.disabled, false);
    assert.equal(screen.alerts.length, 1);
  });
}
