const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the screen's actual handlers with controlled network completion.
// Hooks and native views are replaced so this runs without a phone or backend.
function screenHarness() {
  const slots = [];
  let cursor = 0;
  const waiting = [];
  const alerts = [];
  const updates = [];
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
    '../lib/app': { useApp: () => ({ supabase: { functions: { invoke: () => new Promise((resolve, reject) => waiting.push({ resolve, reject })) } } }) },
    '../components/ReceiptCamera': { __esModule: true, default: 'ReceiptCamera' },
    '../lib/demo/mode': { isDemoMode: () => false },
    '../lib/categories': { groupBy: () => [] },
    '../lib/theme': { colors: {}, plural: (count, noun) => `${count} ${noun}` },
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(require.resolve('../screens/ScanScreen.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const components = new Proxy({}, { get: (_, name) => String(name) });
  vm.runInNewContext(source, { exports, require: name => services[name] ?? components, setTimeout: () => 1, clearTimeout() {} });
  return {
    waiting, alerts, updates,
    render() { cursor = 0; return exports.default({ onSaved() {} }); },
  };
}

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
