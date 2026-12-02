// Scan tab: entry card -> camera/photos -> "Reading your receipt..." -> Review items (+ edit sheet) -> save.
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Image as ExpoImage } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ItemEditSheet from '../components/ItemEditSheet';
import ReceiptCamera from '../components/ReceiptCamera';
import ReceiptReading from '../components/ReceiptReading';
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

function ReceiptActionIcon({ photo = false }: { photo?: boolean }) {
  return (
    <Svg pointerEvents="none" width={22} height={22} viewBox="0 0 24 24">
      <Path
        d={photo
          ? 'M5 3.5h14A2.5 2.5 0 0 1 21.5 6v12a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 18V6A2.5 2.5 0 0 1 5 3.5ZM5.8 9.6a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0ZM7 20.5l9-9 5.5 5.5'
          : 'M7.5 3H5a3 3 0 0 0-3 3v2.5M16.5 3H19a3 3 0 0 1 3 3v2.5M2 15.5V18a3 3 0 0 0 3 3h2.5M22 15.5V18a3 3 0 0 1-3 3h-2.5M7 8.5h10M7 12.5h10M7 16.5h5.5'}
        fill="none" stroke={photo ? colors.brownLight : colors.forest} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"
      />
    </Svg>
  );
}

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
      setShowSkipped(true);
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
    const optionalColumns = new Set(['is_food', 'purchased_at', 'purchase_date_source']);
    const rows = items.map((it) => ({ name: it.name, quantity: it.quantity, unit: it.unit, expires_at: it.expires_at, category: it.category,
        ...(typeof it.is_food === 'boolean' ? { is_food: it.is_food } : {}),
        ...(receiptScanned && purchasedAt ? { purchased_at: purchasedAt, purchase_date_source: purchaseDateAssumed ? 'receipt_assumed_today' : 'receipt' } : {}) }));
    let rowsToSave = rows;
    let result = await supabase.from('items').insert(rowsToSave);
    while (result.error) {
      const missingColumn = result.error.message.match(/Could not find the '([^']+)' column of 'items' in the schema cache/i)?.[1];
      if (!missingColumn || !optionalColumns.has(missingColumn)) break;
      rowsToSave = rowsToSave.map((row) => {
        const compatibleRow = { ...row };
        delete compatibleRow[missingColumn as keyof typeof compatibleRow];
        return compatibleRow;
      });
      result = await supabase.from('items').insert(rowsToSave);
    }
    setSaving(false);
    if (result.error) return Alert.alert('Save failed', result.error.message);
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
          <Card tone="field" style={{ padding: 15, gap: 10, borderRadius: 24, borderWidth: 1.5, borderColor: colors.line }}>
            <Title size={24}>Add a receipt</Title>
            <T size={14} weight="regular" color={colors.brownLight} style={{ marginBottom: 2 }}>We’ll read the items and add them to your pantry.</T>
            <Button label="Scan receipt" disabled={selecting} leadingIcon={<ReceiptActionIcon />} onPress={() => pickImage('camera')} textSize={18} style={{ minHeight: 64, borderRadius: 18, gap: 16 }} />
            <Button label="Upload from photos" disabled={selecting} leadingIcon={<ReceiptActionIcon photo />} variant="secondary" textSize={17} style={{ minHeight: 63, borderRadius: 18, gap: 14, borderColor: colors.line, borderWidth: 1.5, backgroundColor: colors.kraft }} onPress={() => pickImage('library')} />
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
    return (
      <Screen contentStyle={{ gap: 10 }}>
        <Header title="" onBack={cancelScan} />
        <Title size={Math.min(31, (width - 48) / 11.25)} style={{ marginBottom: 6 }}>Reading your receipt...</Title>
        <ReceiptReading found={found} step={step} width={width - 48} />
      </Screen>
    );
  }

  // ---------- Review ----------
  const groups = groupBy(items, (i) => i.category);
  return (
    <View style={{ flex: 1 }}>
    <Screen
      footerBackground={colors.brown}
      footer={
        <Button
          label={saving ? 'Saving...' : items.length ? `Add ${plural(items.length, 'item')} to pantry` : 'Add items to pantry'}
          onPress={saveAll}
          disabled={saving || !items.length}
          textSize={17}
          style={{ minHeight: 56, borderRadius: 18 }}
        />
      }
    >
      <Header title="Review items" onBack={() => { if (!saving) cancelScan(); }} subtitle="Tap an item to edit it." />
      <Segmented options={[{ key: 'food', label: 'Food only' }, { key: 'all', label: 'All scanned items' }]} value={scanFilter} onChange={setScanFilter} />
      {items.length ? (
        <Card tone="field" style={{ gap: 9, padding: 15, paddingBottom: 11, borderWidth: 1.5, borderRadius: 18 }}>
          {groups.map((g) => (
            <View key={g.category} style={{ gap: 0 }}>
              <CategoryPill label={g.category} />
              {g.rows.map((it) => (
                <SwipeRow key={it.key} direction="right" label="Remove" bg={colors.field} onAction={() => removeItem(it.key)}>
                <Pressable
                  onPress={() => { setIsNew(false); setEdit(it); }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingVertical: 6, backgroundColor: colors.field, borderBottomWidth: 1, borderColor: colors.sand }}
                >
                  <CategoryIcon days={daysLeft(it.expires_at)} name={it.name} category={it.category} size={32} palette="receipt" />
                  <T size={16} weight="bold" style={{ flex: 1 }} numberOfLines={2}>{it.name}</T>
                  <T size={13} weight="regular" color={colors.brownLight}>{qtyLabel(it.quantity, it.unit)}</T>
                  <Ionicons name="chevron-forward" size={16} color={colors.brownLight} />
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
        <Card tone="kraft" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: 18 }}>
          <View style={{ flex: 1 }}>
            <T size={16} weight="heavy">{`Skipped (${skipped.length})`}</T>
            <T size={13} weight="regular" color={colors.brownLight}>Non-food or unclear lines on the receipt</T>
          </View>
          <TextLink label="Review all" color={colors.forest} onPress={() => { setShowSkipped(true); setScanFilter('all'); }} />
        </Card>
      ) : null}

      {scanFilter === 'all' && skipped.length ? (
        <Card tone="kraft" style={{ gap: 10, borderWidth: 1.5, borderRadius: 18 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showSkipped }} onPress={() => setShowSkipped((s) => !s)} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <T size={16} weight="heavy">{`Skipped (${skipped.length})`}</T>
              <T size={13} weight="regular" color={colors.brownLight}>Non-food or unclear lines on the receipt</T>
            </View>
            <Ionicons name={showSkipped ? 'chevron-up' : 'chevron-down'} size={18} color={colors.brownLight} />
          </Pressable>
          {showSkipped ? skipped.map((entry, index) => {
            const nonFood = entry.reason === 'Non-food';
            return (
              <View key={`${entry.name}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3 }}>
                <T size={14} weight="bold" style={{ flex: 1 }} numberOfLines={2}>{entry.name}</T>
                <TextLink label={nonFood ? 'Include' : 'Add'} color={colors.forest} onPress={() => nonFood ? includeNonConsumable(entry) : addSkipped(entry)} />
                <Tag label={nonFood ? 'Non-food' : 'Not sure'} tone={nonFood ? 'sand' : 'amber'} />
              </View>
            );
          }) : null}
        </Card>
      ) : null}

      <ItemEditSheet
        receipt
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
