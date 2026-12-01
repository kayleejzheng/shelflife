// Monthly review stories, measured against the four Mockup 3 review frames.
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import JarGauge from '../components/JarGauge';
import { Button, CategoryIcon, Pattern, T, Title } from '../components/ui';
import { useApp } from '../lib/app';
import { colors, initial, plural } from '../lib/theme';
import { useEcoStats } from '../lib/useEcoStats';

const PANEL = 'rgba(243,234,219,0.10)';
const PANEL_BORDER = 'rgba(243,234,219,0.22)';
const MUTED = '#BAC8B8';
const MEMBER_TONES = ['amber', 'terra', 'sage'] as const;

function Ring({ score, scale }: { score: number | null; scale: number }) {
  const size = 210 * scale;
  const stroke = 15 * scale;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const fraction = Math.max(0, Math.min(100, score ?? 0)) / 100;
  return <View accessible accessibilityLabel={`Eco score: ${score ?? 'not available'}`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <Circle cx={size / 2} cy={size / 2} r={radius} stroke="rgba(243,234,219,0.18)" strokeWidth={stroke} fill="none" />
      {fraction > 0 && <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.cream} strokeWidth={stroke} fill="none" strokeDasharray={`${circumference * fraction} ${circumference}`} strokeLinecap="butt" transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
    </Svg>
    <T size={75 * scale} weight="regular" color={colors.cream} style={{ lineHeight: 98 * scale }}>{score === null ? '–' : String(score)}</T>
    <T size={14} weight="bold" color={MUTED}>eco score</T>
  </View>;
}

function unusedAmount(name: string, count: number) {
  if (/spinach|lettuce|kale/i.test(name)) return plural(count, 'bag');
  if (/bread|sourdough/i.test(name)) return plural(count, 'loaf', 'loaves');
  if (/yogurt/i.test(name)) return plural(count, 'tub');
  return plural(count, 'item');
}

export default function ReviewScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { pop, push, userId, nameOf, circle, members } = useApp();
  const { stats } = useEcoStats();
  const [page, setPage] = useState(0);
  const pages = circle ? 4 : 3;
  const active = Math.min(page, pages - 1);
  const padding = width < 360 ? 24 : 32;
  const scale = Math.min(1, (width - padding * 2) / 326);
  const titleSize = 35 * scale;
  const card = { backgroundColor: PANEL, borderWidth: 1, borderColor: PANEL_BORDER, borderRadius: 20, padding: 14, minHeight: 76 };
  const household = stats?.circle.slice().sort((a, b) => {
    if (a.id === userId) return -1;
    if (b.id === userId) return 1;
    return members.findIndex(m => m.id === a.id) - members.findIndex(m => m.id === b.id);
  }) ?? [];

  function suggestions() { pop(); push('suggestions'); }

  return <View style={{ flex: 1, backgroundColor: colors.green }}>
    <StatusBar style="light" />
    <Pattern tint="#657564" opacity={0.6} />
    <View style={{ paddingHorizontal: padding, paddingTop: insets.top + 16 }}>
      <View accessibilityLabel={`Review slide ${active + 1} of ${pages}`} style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: pages }, (_, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Review slide ${i + 1}`} onPress={() => setPage(i)} hitSlop={{ top: 10, bottom: 10 }} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= active ? colors.cream : 'rgba(243,234,219,0.3)' }} />)}
      </View>
      <View style={{ alignItems: 'flex-end', marginTop: 16, height: 20 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close monthly review" onPress={pop} hitSlop={12}><Ionicons name="close" size={24} color={colors.cream} /></Pressable>
      </View>
      <T size={16} weight="bold" color={MUTED} style={{ marginTop: 12, lineHeight: 20 }}>{stats?.current.name ?? ''}</T>
    </View>
    <ScrollView key={active} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
      <Pressable onPress={event => {
        if (event.nativeEvent.pageX < width * 0.3) setPage(Math.max(0, active - 1));
        else if (active < pages - 1) setPage(active + 1);
      }} style={{ flex: 1, paddingHorizontal: padding, paddingTop: 16, paddingBottom: 24 }}>
        {!stats ? <ActivityIndicator color={colors.cream} style={{ marginTop: 80 }} /> : active === 0 ? <View>
          <View style={{ marginTop: 52 * scale }}><Ring score={stats.current.score} scale={scale} /></View>
          <Title size={titleSize} color={colors.cream} style={{ marginTop: 46 * scale, lineHeight: 53 * scale }}>{stats.headline}</Title>
          <T size={17} weight="regular" color={colors.sageTint} style={{ marginTop: 10, lineHeight: 23 }}>{stats.detail}</T>
        </View> : active === 1 ? <View>
          <Title size={titleSize} color={colors.cream}>What went unused</Title>
          <T size={16} weight="regular" color={colors.sageTint} style={{ lineHeight: 22, marginTop: 2 }}>{stats.unused.length ? `${stats.unused.length === 3 ? 'Three things' : stats.unused.length === 1 ? 'One thing' : `${stats.unused.length} things`} didn’t get used up this month.` : 'Nothing went to waste this month.'}</T>
          <View style={{ gap: 16, marginTop: 30 }}>
            {stats.unused.map(item => <View key={item.name} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 14 * scale }]}>
              <CategoryIcon category={item.category} name={item.name} days={item.category === 'Produce' ? 0 : item.category === 'Dairy' ? 5 : null} size={48 * scale} />
              <View style={{ flex: 1, gap: 3 }}><T size={18 * scale} weight="heavy" color={colors.cream}>{item.name}</T><T size={14} weight="regular" color={colors.sageTint}>{unusedAmount(item.name, item.count)} went unused</T></View>
              <View style={{ minWidth: 48 * scale, minHeight: 32, borderRadius: 18, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream }}><T size={16} weight="heavy" color={colors.forest}>{`${item.count}×`}</T></View>
            </View>)}
          </View>
          {stats.unused.length > 0 && <T size={15} weight="regular" color={colors.sageTint} style={{ marginTop: 28 }}>Suggestions has ideas for each of these.</T>}
        </View> : active === 2 ? <View>
          <Title size={titleSize} color={colors.cream}>What went right</Title>
          <Title size={132 * scale} color={colors.cream} style={{ marginTop: 8, lineHeight: 165 * scale }}>{String(stats.usedBeforeExpiry)}</Title>
          <T size={20 * scale} weight="bold" color={colors.cream} style={{ lineHeight: 27 * scale, maxWidth: 285 }}>{`${stats.usedBeforeExpiry === 1 ? 'item' : 'items'} used up before ${stats.usedBeforeExpiry === 1 ? 'it' : 'they'} expired.`}</T>
          <View style={[card, { padding: 20, gap: 6, marginTop: 32 }]}>
            <Title size={30 * scale} color={colors.cream}>{`${stats.streak}-day streak`}</Title>
            <T size={14} weight="regular" color={colors.sageTint}>{stats.streak ? `Nothing tossed.${stats.streakIsBest ? ' Your longest yet.' : ''}` : 'Your streak starts the next day nothing gets tossed.'}</T>
            <View accessible accessibilityLabel={`${stats.streak} days without tossing food`} style={{ flexDirection: 'row', gap: 5 * scale, marginTop: 12 }}>
              {Array.from({ length: 14 }, (_, i) => <View key={i} style={{ flex: 1, aspectRatio: 1, borderRadius: 20, borderWidth: 1.5, borderColor: i < stats.streak ? colors.cream : 'rgba(243,234,219,0.35)', backgroundColor: i < stats.streak ? colors.cream : 'transparent' }} />)}
            </View>
          </View>
        </View> : <View>
          <Title size={titleSize} color={colors.cream}>Your jar, together</Title>
          <T size={16} weight="regular" color={colors.sageTint} style={{ lineHeight: 22, marginTop: 2 }}>{`${circle?.name ?? 'Your jar'} handled ${plural(stats.circleTotal, 'item')}.`}</T>
          <View style={{ gap: 16, marginTop: 30 }}>
            {household.map((member, index) => {
              const profile = members.find(m => m.id === member.id);
              const tone = MEMBER_TONES[index % MEMBER_TONES.length];
              return <View key={member.id} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                <JarGauge width={36} height={42} fill={tone === 'sage' ? 0.65 : 0.85} tone={tone} lidColor={tone === 'amber' ? colors.bronze : tone === 'terra' ? colors.terra : colors.forest}>
                  {profile?.avatar_url ? <Image accessible={false} source={{ uri: profile.avatar_url }} style={{ width: 23, height: 28, borderRadius: 5 }} /> : <Title size={23} color={tone === 'amber' ? colors.bronze : tone === 'terra' ? colors.terra : colors.forest}>{initial(nameOf(member.id))}</Title>}
                </JarGauge>
                <T size={16 * scale} weight="heavy" color={colors.cream} style={{ flex: 1 }}>{`${nameOf(member.id)}${member.id === userId ? ' (you)' : ''}`}</T>
                <T size={15} weight="bold" color={colors.cream}>{plural(member.items, 'item')}</T>
              </View>;
            })}
          </View>
          <View style={{ marginTop: 136 * scale, marginBottom: 80 }}><Button variant="cream" label="See suggestions" onPress={suggestions} style={{ minHeight: 56, borderRadius: 30 }} /></View>
        </View>}
      </Pressable>
    </ScrollView>
    {active !== pages - 1 && <T size={15} weight="regular" color="rgba(243,234,219,0.6)" center style={{ paddingBottom: Math.max(insets.bottom + 28, 44), paddingTop: 8 }}>Tap to continue</T>}
    {active === pages - 1 && pages === 3 && <View style={{ paddingHorizontal: padding, paddingBottom: Math.max(insets.bottom, 20) }}><Button variant="cream" label="See suggestions" onPress={suggestions} /></View>}
  </View>;
}
