import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { colors } from '../lib/theme';
import { T } from './ui';

const stops = [1, 0.75, 0.5, 0.25, 0.1];
const labels = ['Full', '3/4', '1/2', '1/4', 'Almost out'];

export default function AmountSlider({ value, disabled, onChange }: { value: number; disabled?: boolean; onChange: (value: number) => void }) {
  const [width, setWidth] = useState(1);
  const [drag, setDrag] = useState<{ origin: number; value: number } | null>(null);
  const clamp = (amount: number) => Math.max(0.1, Math.min(1, amount));
  const current = drag?.value ?? value;
  const fromX = (x: number) => clamp(1 - (x / Math.max(width, 1)) * 0.9);
  return (
    <View style={{ gap: 3 }}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel="Amount left" accessibilityState={{ disabled: !!disabled }} accessibilityValue={{ min: 10, max: 100, now: Math.round(value * 100) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(event) => { if (!disabled) onChange(clamp(value + (event.nativeEvent.actionName === 'increment' ? 0.25 : -0.25))); }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(event) => setDrag({ origin: event.nativeEvent.pageX - event.nativeEvent.locationX, value: fromX(event.nativeEvent.locationX) })}
        onResponderMove={(event) => setDrag((previous) => previous ? { ...previous, value: fromX(event.nativeEvent.pageX - previous.origin) } : null)}
        onResponderRelease={(event) => { if (drag) onChange(Math.round(fromX(event.nativeEvent.pageX - drag.origin) * 100) / 100); setDrag(null); }}
        onResponderTerminate={() => setDrag(null)} style={{ height: 40, justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}>
        <View pointerEvents="none" style={{ height: 7, borderRadius: 4, backgroundColor: colors.panel }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: `${(1 - clamp(current)) / 0.9 * 100}%`, marginLeft: -8, width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.input }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {labels.map((label, index) => <Pressable key={label} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${label} remaining`} onPress={() => onChange(stops[index])} hitSlop={8}><T size={10} weight="regular" color={colors.brownLight}>{label}</T></Pressable>)}
      </View>
    </View>
  );
}
