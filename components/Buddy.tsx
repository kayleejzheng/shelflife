import { useState } from 'react';
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, SvgXml } from 'react-native-svg';
import checkinSymbol from '../assets/design/checkin-symbol.json';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { BuddyStatus } from '../lib/buddy';
import { colors } from '../lib/theme';
import { T } from './ui';

const art = {
  happy: require('../assets/design/bag-happy.png'),
  soon: require('../assets/design/bag-soon.png'),
  expired: require('../assets/design/bag-expired.png'),
  cleanout: require('../assets/design/bag-cleanout.png'),
  low: require('../assets/design/bag-low.png'),
};
const tones = { happy: '#8FB08F', soon: '#F3DDA3', expired: '#F4D6C2', cleanout: '#99CBFF', low: '#F6E8C8' };

// Artwork exported from Mockup 3; live text and actions remain native and accessible.
export default function Buddy({ status, onAction, loading = false }: { status: BuddyStatus; onAction: () => void; loading?: boolean }) {
  const { width: viewport, fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(viewport - 48);
  const scale = Math.max(1, width) / 342;
  const bannerHeight = Math.max(50 * scale, 36 * scale * fontScale + 12 * scale);
  const height = 272 * scale + bannerHeight - 50 * scale;
  const icons = { happy: 'checkbox-outline', soon: 'time-outline', expired: 'warning-outline', cleanout: 'trash-outline', low: 'basket-outline' } as const;
  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={{ height, borderRadius: 36 * scale, borderWidth: 2, borderColor: colors.brown, overflow: 'hidden', backgroundColor: tones[status.state] }}>
      <Svg pointerEvents="none" width={width} height={272 * scale} viewBox="0 0 342 272" style={{ position: 'absolute', top: -2, left: -2 }}>
        <Circle cx={171} cy={118} r={125} fill="#FFFBF2" opacity={0.14} />
        <Circle cx={171} cy={118} r={98} fill="#FFFBF2" opacity={0.22} />
      </Svg>
      <Image source={art[status.state]} accessible={false} resizeMode="contain" style={{ position: 'absolute', left: 110.514648 * scale - 2, top: 20 * scale - 2, width: 120.971573 * scale, height: 176 * scale }} />
      <View style={{ position: 'absolute', left: 13 * scale, right: 15 * scale, top: 198 * scale, height: bannerHeight, flexDirection: 'row', alignItems: 'center', gap: 4 * scale, paddingHorizontal: 4 * scale, borderWidth: 1.5, borderColor: status.state === 'expired' ? colors.terra : status.state === 'happy' ? colors.amber : colors.line, borderRadius: 16 * scale, backgroundColor: status.state === 'happy' ? colors.amberTint : colors.input }}>
        <View style={{ width: 44 * scale, alignItems: 'center' }}>{status.state === 'happy' ? <SvgXml xml={checkinSymbol} width={48 * scale} height={44 * scale} pointerEvents="none" /> : <Ionicons name={icons[status.state]} size={26 * scale} color={status.state === 'expired' ? colors.terra : colors.walnut} />}</View>
        <View style={{ flex: 1, gap: 2 }} accessibilityLiveRegion="polite">
          <T size={(status.state === 'happy' ? 14 : 12) * scale} numberOfLines={1} weight="heavy" color={status.state === 'expired' ? colors.terra : status.state === 'happy' ? colors.forest : colors.walnut}>{status.title}</T>
          <T size={12 * scale} numberOfLines={1} weight="regular" color={status.state === 'happy' ? colors.forest : colors.brownLight}>{status.detail}</T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`${status.label}: ${status.title}`} disabled={loading} onPress={onAction} style={{ width: (status.state === 'happy' ? 66 : 70) * scale, minHeight: Math.max(35 * scale, 36), borderRadius: 18 * scale, alignItems: 'center', justifyContent: 'center', backgroundColor: status.state === 'happy' ? colors.background : tones[status.state], borderWidth: 1, borderColor: colors.line, opacity: loading ? 0.5 : 1 }}>
          <T size={14 * scale} weight="heavy">{status.label}</T>
        </Pressable>
      </View>
    </View>
  );
}

export function BuddyArt({ chef = false, size = 64 }: { chef?: boolean; size?: number }) {
  return <Image source={chef ? require('../assets/design/chef.png') : require('../assets/design/celebrate.png')} accessibilityLabel={chef ? 'ShelfLife chef' : 'ShelfLife grocery bag'} style={{ width: size, height: size * 926 / 726 }} resizeMode="contain" />;
}
