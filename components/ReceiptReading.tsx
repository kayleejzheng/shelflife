import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors, daysLeft, plural } from '../lib/theme';
import { Card, CategoryIcon, T } from './ui';

const steps = ['Reading text', 'Finding items', 'Matching to your pantry'];
const lineWidths = [80, 60, 100, 70, 90, 50, 104, 76, 80, 60, 100, 70, 90, 50, 104, 76];
const highlightedLines = [2, 5, 9, 12];
const paper = 'M 4 8 H 174 V 299 L 164.56 306 L 155.11 299 L 145.67 306 L 136.22 299 L 126.78 306 L 117.33 299 L 107.89 306 L 98.44 299 L 89 306 L 79.56 299 L 70.11 306 L 60.67 299 L 51.22 306 L 41.78 299 L 32.33 306 L 22.89 299 L 13.44 306 L 4 299 Z';

type FoundItem = { key: string; name: string; category: string; expires_at: string | null };

export default function ReceiptReading({ found, step, width }: { found: FoundItem[]; step: number; width: number }) {
  const [scanLine] = useState(() => new Animated.Value(0));
  const scale = Math.min(width / 342, 1);
  const matches = found.slice(-highlightedLines.length);

  useEffect(() => {
    const options = { duration: 1400, useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(scanLine, { ...options, toValue: 1 }),
      Animated.timing(scanLine, { ...options, toValue: 0 }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [scanLine]);

  return (
    <>
      <View style={{ width: 342 * scale, height: 308 * scale, alignSelf: 'center' }}>
        <Svg pointerEvents="none" width={350 * scale} height={308 * scale} viewBox="-8 0 350 308" style={{ position: 'absolute', left: -8 * scale, top: 0 }}>
          <Rect x={-7} y={1} width={193} height={17} rx={8.5} fill={colors.walnut} stroke={colors.ink} strokeWidth={1.5} />
          <Rect x={2} y={7} width={174} height={5} rx={2.5} fill={colors.ink} />
          <Path d={paper} fill={colors.field} stroke={colors.linePaper} />
          {lineWidths.map((lineWidth, index) => {
            const y = 20 + index * 17;
            const matched = highlightedLines.slice(0, matches.length).includes(index);
            return (
              <Fragment key={index}>
                {matched ? <Rect x={12} y={y - 5.5} width={154} height={16} rx={4} fill={colors.sage} opacity={0.45} /> : null}
                <Rect x={18} y={y} width={lineWidth} height={5} rx={2} fill={colors.brownLight} />
                <Rect x={136} y={y} width={24} height={5} rx={2} fill={colors.brownLight} opacity={matched ? 0.6 : 0.32} />
              </Fragment>
            );
          })}
          {matches.map((item, index) => {
            const start = 22.5 + 17 * highlightedLines[index];
            const end = 52 + 60 * index;
            return <Path key={item.key} d={`M174 ${start} C182 ${start} 186 ${end} 195 ${end}`} fill="none" stroke={colors.brownLight} strokeWidth={1.5} strokeDasharray="2 4" strokeLinecap="round" />;
          })}
        </Svg>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 5 * scale, right: 169 * scale, top: 12 * scale, height: 12 * scale, backgroundColor: 'rgba(143,176,143,0.24)', transform: [{ translateY: scanLine.interpolate({ inputRange: [0, 1], outputRange: [0, 267 * scale] }) }] }} />
        {matches.map((item, index) => (
          <View key={item.key} style={{ position: 'absolute', left: 195 * scale, right: 0, top: (28 + 60 * index) * scale, minHeight: 48 * scale, flexDirection: 'row', alignItems: 'center', gap: 4 * scale, paddingHorizontal: 6 * scale, backgroundColor: colors.field, borderRadius: 14 * scale, borderWidth: 1.5, borderColor: colors.line }}>
            <CategoryIcon days={daysLeft(item.expires_at)} name={item.name} category={item.category} size={30 * scale} palette="receipt" />
            <T size={Math.max(11, 12 * scale)} weight="bold" style={{ flex: 1 }} numberOfLines={2}>{item.name}</T>
          </View>
        ))}
      </View>
      <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.amberTint, borderWidth: 1.5, borderColor: colors.amber, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.sage }} />
        <T size={14} weight="bold" color={colors.brownLight}>{`${plural(found.length, 'item')} found so far`}</T>
      </View>
      <Card tone="kraft" style={{ gap: 0, marginTop: 4, paddingHorizontal: 18, paddingVertical: 13, borderWidth: 1.5, borderRadius: 20 }}>
        {steps.map((label, index) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, borderTopWidth: index ? 1 : 0, borderColor: colors.linePaper }}>
            <View style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
              {index < step ? (
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="checkmark" size={15} color={colors.forest} />
                </View>
              ) : (
                <Svg width={26} height={26} viewBox="0 0 26 26">
                  <Circle cx={13} cy={13} r={11.5} stroke={colors.line} strokeWidth={3} fill="none" />
                  {index === step ? <Path d="M13 1.5 A11.5 11.5 0 1 1 6 22.1" stroke={colors.sage} strokeWidth={3} fill="none" /> : null}
                </Svg>
              )}
            </View>
            <T size={16} weight={index <= step ? 'bold' : 'semibold'} color={index <= step ? colors.ink : colors.brownLight} style={{ flex: 1 }}>{label}</T>
          </View>
        ))}
      </Card>
    </>
  );
}
