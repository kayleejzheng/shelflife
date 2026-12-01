// Scan tab: entry card -> camera/photos -> "Reading your receipt..." -> Review items (+ edit sheet) -> save.
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Image as ExpoImage } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ItemEditSheet from '../components/ItemEditSheet';
import ReceiptCamera from '../components/ReceiptCamera';
import RestingBuddy from '../components/RestingBuddy';
import {
  Button, Card, CategoryIcon, CategoryPill, DashedButton, Header, Screen, Segmented, SwipeRow, T, Tag, TextLink, Title, Toast,
} from '../components/ui';
import { useApp } from '../lib/app';
import { categorize, groupBy } from '../lib/categories';
import { qtyLabel } from '../lib/items';
import { estimateExpiry } from '../lib/shelfLife';
import { colors, plural, daysLeft } from '../lib/theme';
import { isDemoMode } from '../lib/demo/mode';
import { validPurchaseDate } from '../lib/monthlyReminder';

type ScannedItem = { key: string; name: string; rawName: string | null; quantity: number; unit: string | null; expires_at: string | null; category: string; is_food?: boolean };
type Skipped = { name: string; reason: 'Non-food' | 'Not sure'; suggestion?: string };
type Mode = 'idle' | 'camera' | 'reading' | 'review';
type ScanFilter = 'food' | 'all';
function todayLocalDate() { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }

let keyCounter = 0;
function makeItem(name: string, rawName: string | null = null): ScannedItem {
  return { key: String(keyCounter++), name, rawName, quantity: 1, unit: null, expires_at: estimateExpiry(name), category: categorize(name) };
}

export default function ScanScreen({ onSaved, onImmersiveChange }: { onSaved: () => void; onImmersiveChange?: (value: boolean) => void }) {
  const { supabase, userId, nameOf, logActivity } = useApp();
  const { width, height } = useWindowDimensions();
  const backgroundScale = Math.max(width / 390, height / 844);
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('idle');
  useEffect(() => { onImmersiveChange?.(mode !== 'idle'); return () => onImmersiveChange?.(false); }, [mode, onImmersiveChange]);
  const run = useRef(0);
  const [selecting, setSelecting] = useState(false);
  const [step, setStep] = useState(0); // 0 reading text, 1 finding items, 2 matching
  const [items, setItems] = useState<ScannedItem[]>([]);
  const [purchasedAt, setPurchasedAt] = useState<string | null>(null);
  const [receiptScanned, setReceiptScanned] = useState(false);
  const [purchaseDateAssumed, setPurchaseDateAssumed] = useState(false);
  const [found, setFound] = useState<ScannedItem[]>([]); // revealed one by one while "reading"
  const [skipped, setSkipped] = useState<Skipped[]>([]);
  const [showSkipped, setShowSkipped] = useState(true);
  const [scanFilter, setScanFilter] = useState<ScanFilter>('food');
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState<ScannedItem | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [removed, setRemoved] = useState<{ item: ScannedItem; index: number } | null>(null);
  const [scanLine] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (mode !== 'reading') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLine, { toValue: 1, duration: 1400, useNativeDriver: true }),
        Animated.timing(scanLine, { toValue: 0, duration: 1400, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [mode, scanLine]);

  function cancelScan() {
    setPurchasedAt(null);
    setPurchaseDateAssumed(false);
    setReceiptScanned(false);
    run.current++;
    setSelecting(false);
    setMode('idle');
    setFound([]);
  }

  useEffect(() => () => { run.current++; }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode === 'idle') return false;
      if (!saving) cancelScan();
      return true;
    });
    return () => subscription.remove();
  }, [mode, saving]);

  async function pickImage(source: 'camera' | 'library' | 'sample', capturedUri?: string) {
    if (selecting) return;
    if (source === 'camera' && !capturedUri) { setMode('camera'); return; }
    if (source === 'sample' && !isDemoMode()) return;
    const request = ++run.current;
    setSelecting(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = source === 'sample' ? null : source === 'camera'
        ? { canceled: false, assets: [{ uri: capturedUri! }] }
        : await ImagePicker.launchImageLibraryAsync({ quality: 1, mediaTypes: ['images'] });
      if (result?.canceled || request !== run.current) return;
      setMode('reading'); setStep(0); setFound([]); setPurchasedAt(null); setReceiptScanned(false); setPurchaseDateAssumed(false);
      setScanFilter('food');
      const small = result ? await ImageManipulator.manipulateAsync(result.assets![0].uri, [{ resize: { width: 1200 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true }) : { base64: 'local-sample-receipt' };
      if (request !== run.current) return;
      if (!small.base64) throw new Error('Could not prepare this photo. Try another image.');
      timer = setTimeout(() => { if (request === run.current) setStep(1); }, 1200);
      const { data, error } = await supabase.functions.invoke('scan-receipt', { body: { imageBase64: small.base64 } });
      clearTimeout(timer);
      if (request !== run.current) return;
      if (error) {
        let details = error.message;
        try { const body = await error.context.json(); details = body.error ?? details; } catch {}
        throw new Error(details);
      }
      if (!data || !Array.isArray(data.items)) throw new Error('Could not read the scan results. Try a clearer receipt photo.');
      const scannedDate = validPurchaseDate(data.purchased_at) ? data.purchased_at : null;
      setPurchasedAt(scannedDate ?? todayLocalDate());
      setPurchaseDateAssumed(!scannedDate);
      setReceiptScanned(true);
      const scanned: ScannedItem[] = data.items.filter((item: { name?: unknown }) => typeof item.name === 'string' && item.name.trim()).map((item: { name: string; rawName?: string; is_food?: boolean; category?: string }) => ({ ...makeItem(item.name, item.rawName ?? null), category: typeof item.category === 'string' ? item.category : categorize(item.name), ...(item.is_food === true ? { is_food: true } : {}) }));
      setStep(1);
      for (let index = 0; index < scanned.length; index++) {
        await new Promise((resolve) => setTimeout(resolve, 160));
        if (request !== run.current) return;
        setFound(scanned.slice(0, index + 1));
      }
      setStep(2); setItems(scanned); setSkipped(Array.isArray(data.skipped) ? data.skipped : []);
      setTimeout(() => { if (request === run.current) setMode('review'); }, 400);
    } catch (error) {
      if (request === run.current) { setMode('idle'); Alert.alert('Scan failed', error instanceof Error ? error.message : String(error)); }
    } finally {
      clearTimeout(timer);
      if (request === run.current) setSelecting(false);
    }
  }

  function addSkipped(s: Skipped) {
    setItems((prev) => [...prev, makeItem(s.suggestion || s.name, s.name)]);
    setSkipped((prev) => prev.filter((item) => item !== s));
  }

  function includeNonConsumable(s: Skipped) {
    const item = makeItem(s.suggestion || s.name, s.name);
    setItems((prev) => [...prev, { ...item, category: 'Other', is_food: false }]);
    setSkipped((prev) => prev.filter((entry) => entry !== s));
  }

  function openNew() {
    setIsNew(true);
    setEdit(makeItem(''));
  }

  function saveEdit() {
    if (!edit) return;
    if (!edit.name.trim()) return Alert.alert('Give the item a name');
    const clean = { ...edit, name: edit.name.trim() };
    setItems((prev) => (isNew ? [...prev, clean] : prev.map((p) => (p.key === clean.key ? clean : p))));
    setEdit(null);
    setIsNew(false);
  }

  // Swipe right on a review row to remove a wrongly scanned item (with Undo)
  function removeItem(key: string) {
    const index = items.findIndex((x) => x.key === key);
    if (index < 0) return;
    setRemoved({ item: items[index], index });
    setItems((prev) => prev.filter((x) => x.key !== key));
    setTimeout(() => setRemoved((r) => (r?.item.key === key ? null : r)), 4000);
  }

  function undoRemove() {
    if (!removed) return;
    const { item, index } = removed;
    setItems((prev) => [...prev.slice(0, index), item, ...prev.slice(index)]);
    setRemoved(null);
  }

  async function saveAll() {
    if (!items.length) return;
    setSaving(true);
    const { error } = await supabase.from('items').insert(
      items.map((it) => ({ name: it.name, quantity: it.quantity, unit: it.unit, expires_at: it.expires_at, category: it.category,
        ...(typeof it.is_food === 'boolean' ? { is_food: it.is_food } : {}),
        ...(receiptScanned && purchasedAt ? { purchased_at: purchasedAt, purchase_date_source: purchaseDateAssumed ? 'receipt_assumed_today' : 'receipt' } : {}) }))
    );
    setSaving(false);
    if (error) return Alert.alert('Save failed', error.message);
    logActivity(`${nameOf(userId)} added ${plural(items.length, 'item')}`);
    setItems([]);
    setSkipped([]);
    setPurchasedAt(null);
    setPurchaseDateAssumed(false);
    setReceiptScanned(false);
    setMode('idle');
    onSaved();
  }

  if (mode === 'camera') return <ReceiptCamera onClose={cancelScan} onPhoto={uri => { void pickImage('camera', uri); }} onLibrary={() => { setMode('idle'); void pickImage('library'); }} />;

  // ---------- Entry ----------
  if (mode === 'idle') {
    return (
      <View testID="receipt-screen" style={{ flex: 1, overflow: 'hidden', backgroundColor: colors.background }}>
        {/* Fill an unpadded screen layer. The exported photo already contains the
            Figma blur; applying native blur again changes its crop and edges. */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <ExpoImage source={require('../assets/design/scan-background.jpg')} contentFit="cover" style={{ position: 'absolute', width: 676 * backgroundScale, height: 892 * backgroundScale, left: (width - 676 * backgroundScale) / 2 + 18 * backgroundScale, top: (height - 892 * backgroundScale) / 2 }} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(241,225,188,0.62)' }]} />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: Math.max(insets.top + 16, height * 0.235), paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <View style={{ marginTop: 136 }}>
          <RestingBuddy width={180.12} left={3} />
          <Card tone="field" style={{ padding: 14, gap: 12, borderRadius: 24, borderWidth: 1.5 }}>
            <Title size={22} color={colors.walnut}>Add a receipt</Title>
            <T size={14} weight="regular" color={colors.brownLight}>{'We’ll read the items and add them to your\npantry.'}</T>
            <Button label="Scan receipt" disabled={selecting} icon="scan-outline" onPress={() => pickImage('camera')} />
            <Button label="Upload from photos" disabled={selecting} icon="image-outline" variant="secondary" style={{ backgroundColor: colors.panel }} onPress={() => pickImage('library')} />
          </Card>
          </View>
          <View style={{ alignItems: 'center', marginTop: 14 }}><TextLink label="Or add items by hand" onPress={() => { setItems([]); setSkipped([]); setMode('review'); openNew(); }} color={colors.walnut} /></View>
          {isDemoMode() && <View style={{ alignItems: 'center', gap: 4, marginTop: 16 }}>
            <TextLink label="Try sample receipt" onPress={() => pickImage('sample')} color={colors.forest} />
            <T size={11} color={colors.brownLight} center>Demo scans use a sample receipt.</T>
          </View>}
        </ScrollView>
      </View>
    );
  }

  // ---------- Reading ----------
  if (mode === 'reading') {
    const steps = ['Reading text', 'Finding items', 'Matching to your pantry'];
    const panelWidth = Math.max(224, width - 48);
    const receiptWidth = Math.min(150, Math.max(112, panelWidth * 0.43));
    const calloutItems = found.slice(-6);
    return (
      <Screen>
        <Header title="" onBack={() => { if (!saving) cancelScan(); }} />
        <Title size={29} color={colors.green} center>Reading your receipt...</Title>
        <View style={{ width: panelWidth, height: 250, alignSelf: 'center', flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <View style={{ width: receiptWidth, height: 250, backgroundColor: colors.cream, borderRadius: 9, borderWidth: 1, borderColor: colors.linePaper, padding: 10, overflow: 'hidden', shadowColor: colors.walnut, shadowOpacity: 0.12, shadowRadius: 7, shadowOffset: { width: 0, height: 3 }, elevation: 2 }}>
            <View style={{ alignItems: 'center', paddingBottom: 7, borderBottomWidth: 1, borderBottomColor: colors.linePaper }}>
              <T size={8} weight="heavy" color={colors.walnut} style={{ letterSpacing: 1 }}>RECEIPT SCAN</T>
              <T size={7} weight="regular" color={colors.brownLight}>Finding your groceries</T>
            </View>
            <View style={{ gap: 4, marginTop: 8 }}>
              {Array.from({ length: 9 }, (_, index) => {
                const item = calloutItems[index];
                return (
                  <View key={item?.key ?? `receipt-line-${index}`} style={{ height: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 4, borderRadius: 4, backgroundColor: item ? 'rgba(143,176,143,0.24)' : 'transparent' }}>
                    {item ? (
                      <>
                        <T size={8} weight="semibold" color={colors.ink} numberOfLines={1} style={{ flex: 1 }}>{item.rawName || item.name}</T>
                        <Ionicons name="checkmark" size={10} color={colors.forest} />
                      </>
                    ) : (
                      <>
                        <View style={{ width: `${45 + ((index * 17) % 35)}%`, height: 4, borderRadius: 2, backgroundColor: colors.linePaper }} />
                        <View style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: colors.linePaper }} />
                      </>
                    )}
                  </View>
                );
              })}
            </View>
            <Animated.View
              style={{
                position: 'absolute', left: 0, right: 0, top: 28, height: 17, backgroundColor: 'rgba(143,176,143,0.25)',
                borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(38,70,46,0.45)',
                transform: [{ translateY: scanLine.interpolate({ inputRange: [0, 1], outputRange: [0, 206] }) }],
              }}
            />
          </View>
          <Svg pointerEvents="none" width={panelWidth} height={250} style={{ position: 'absolute', top: 0, left: 0 }}>
            {calloutItems.map((item, index) => {
              const sourceY = 45 + index * 22;
              const targetY = 18 + index * 41;
              const color = index % 2 ? colors.amber : colors.forest;
              return (
                <G key={item.key}>
                  <Path key={`trace-${item.key}`} d={`M ${receiptWidth} ${sourceY} C ${receiptWidth + 5} ${sourceY}, ${receiptWidth + 7} ${targetY}, ${receiptWidth + 12} ${targetY}`} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="2 2" strokeLinecap="round" />
                  <Circle key={`receipt-dot-${item.key}`} cx={receiptWidth} cy={sourceY} r={2.5} fill={color} />
                  <Circle key={`item-dot-${item.key}`} cx={receiptWidth + 12} cy={targetY} r={2.5} fill={color} />
                </G>
              );
            })}
          </Svg>
          <View style={{ flex: 1, gap: 5 }}>
            {calloutItems.map((item) => (
              <View key={item.key} style={{ height: 36, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.kraft, borderRadius: 10, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 5 }}>
                <CategoryIcon days={daysLeft(item.expires_at)} name={item.name} category={item.category} size={22} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={10} weight="bold" numberOfLines={1}>{item.name}</T>
                  <T size={8} weight="semibold" numberOfLines={1} color={colors.brownLight}>{item.category}</T>
                </View>
              </View>
            ))}
          </View>
        </View>
        <View style={{ alignSelf: 'center' }}>
          <Tag label={`${plural(found.length, 'item')} found so far`} tone="amber" dot />
        </View>
        <Card style={{ gap: 0 }}>
          {steps.map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: colors.linePaper }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: i <= step ? colors.green : colors.line, backgroundColor: i < step ? colors.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {i < step ? <Ionicons name="checkmark" size={12} color={colors.cream} /> : null}
              </View>
              <T size={13} weight={i <= step ? 'heavy' : 'semibold'} color={i <= step ? colors.ink : colors.brownLight}>{s}</T>
            </View>
          ))}
        </Card>
      </Screen>
    );
  }

  // ---------- Review ----------
  const groups = groupBy(items, (i) => i.category);
  const nonConsumables = skipped.filter((s) => s.reason === 'Non-food');
  const uncertain = skipped.filter((s) => s.reason === 'Not sure');
  return (
    <View style={{ flex: 1 }}>
    <Screen
      footerBackground={colors.brown}
      footer={
        <Button
          label={saving ? 'Saving...' : items.length ? `Add ${plural(items.length, 'item')} to pantry` : 'Add items to pantry'}
          onPress={saveAll}
          disabled={saving || !items.length}
        />
      }
    >
      <Header title="Review items" onBack={() => { if (!saving) cancelScan(); }} subtitle="Tap an item to edit it. Swipe right to remove it." />
      <Segmented options={[{ key: 'food', label: 'Food only' }, { key: 'all', label: 'All scanned items' }]} value={scanFilter} onChange={setScanFilter} />
      {items.length ? (
        <Card style={{ gap: 4 }}>
          {groups.map((g) => (
            <View key={g.category} style={{ gap: 2 }}>
              <CategoryPill label={g.category} />
              {g.rows.map((it, idx) => (
                <SwipeRow key={it.key} direction="right" label="Remove" onAction={() => removeItem(it.key)}>
                <Pressable
                  onPress={() => { setIsNew(false); setEdit(it); }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 2, borderTopWidth: idx ? 1 : 0, borderColor: colors.linePaper }}
                >
                  <CategoryIcon days={daysLeft(it.expires_at)} name={it.name} category={it.category} size={25} />
                  <T size={13} weight="bold" style={{ flex: 1 }} numberOfLines={1}>{it.name}</T>
                  <T size={11} weight="regular" color={colors.brownLight}>{qtyLabel(it.quantity, it.unit)}</T>
                  <Ionicons name="chevron-forward" size={15} color={colors.walnut} />
                </Pressable>
                </SwipeRow>
              ))}
            </View>
          ))}
        </Card>
      ) : (
        <Card tone="input"><T size={13} weight="regular" color={colors.brownLight}>No food found yet. Add items by hand below.</T></Card>
      )}
      <DashedButton label="Add a missing item" onPress={openNew} />

      {scanFilter === 'food' && skipped.length ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <T size={13} weight="heavy">{`Skipped (${skipped.length})`}</T>
            <T size={11} weight="regular" color={colors.brownLight}>Non-food and unclear lines are outside the food list.</T>
          </View>
          <TextLink label="Review all" onPress={() => setScanFilter('all')} />
        </Card>
      ) : null}

      {scanFilter === 'all' && nonConsumables.length ? (
        <Card style={{ gap: 6 }}>
          <Pressable onPress={() => setShowSkipped((s) => !s)} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <T size={13} weight="heavy">{`Not consumables (${nonConsumables.length})`}</T>
              <T size={11} weight="regular" color={colors.brownLight}>Left out of your pantry unless you include them</T>
            </View>
            <Ionicons name={showSkipped ? 'chevron-up' : 'chevron-down'} size={17} color={colors.walnut} />
          </Pressable>
          {showSkipped
            ? nonConsumables.map((s, i) => (
                <View key={`${s.name}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
                  <T size={13} weight="bold" style={{ flex: 1 }} numberOfLines={1}>{s.name}</T>
                  <TextLink label="Include" onPress={() => includeNonConsumable(s)} />
                  <Tag label="Not consumable" tone="kraft" />
                </View>
              ))
            : null}
        </Card>
      ) : null}

      {scanFilter === 'all' && uncertain.length ? (
        <Card style={{ gap: 6 }}>
          <T size={13} weight="heavy">{`Not sure (${uncertain.length})`}</T>
          <T size={11} weight="regular" color={colors.brownLight}>Unclear receipt lines are left out unless you add them.</T>
          {uncertain.map((s, i) => (
            <View key={`${s.name}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
              <T size={13} weight="bold" style={{ flex: 1 }} numberOfLines={1}>{s.name}</T>
              <TextLink label="Add" onPress={() => addSkipped(s)} />
              <Tag label="Not sure" tone="amber" />
            </View>
          ))}
        </Card>
      ) : null}

      <ItemEditSheet
        visible={!!edit}
        draft={edit}
        rawName={edit?.rawName}
        isNew={isNew}
        onChange={(d) => setEdit((e) => (e ? { ...e, ...d } : e))}
        onDone={saveEdit}
        onClose={() => { setEdit(null); setIsNew(false); }}
        onRemove={!isNew && edit ? () => { removeItem(edit.key); setEdit(null); } : undefined}
      />
    </Screen>
    <Toast message={removed ? `${removed.item.name} removed` : null} actionLabel="Undo" onAction={undoRemove} bottom={100} />
    </View>
  );
}
