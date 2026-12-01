// My profile: photo, monthly eco-score jars, Suggestions, My Jars.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { Avatar, Button, Card, IconButton, Screen, SectionLabel, T, Title } from '../components/ui';
import { useApp } from '../lib/app';
import JarGauge from '../components/JarGauge';
import { MonthStat } from '../lib/stats';
import { colors, plural } from '../lib/theme';
import { useEcoStats } from '../lib/useEcoStats';
import suggestionBulb from '../assets/design/suggestion-bulb.json';

function jarMark(name: string) {
  return name.match(/\b\d+[a-z]\b/i)?.[0].toUpperCase()
    ?? name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
}

function SuggestionsIcon() {
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, overflow: 'hidden' }}>
      <Svg width={36} height={36} viewBox={suggestionBulb.viewBox}>
        <Circle cx={18} cy={18} r={18} fill={suggestionBulb.background} />
        <G transform="translate(0 36) scale(1 -1)">
          {suggestionBulb.parts.map((part, index) => (
            <Path key={index} d={part.d} transform={`translate(${part.x} ${part.y})`} fill={suggestionBulb.color} />
          ))}
        </G>
      </Svg>
    </View>
  );
}

// A jar filled to the month's eco score
function Jar({ m, current }: { m: MonthStat; current: boolean }) {
  const fill = (m.score ?? 0) / 100;
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <JarGauge width={36.6} height={46} fill={fill} />
      <T size={13} weight="heavy" color={current ? colors.forest : colors.ink}>{m.score === null ? '-' : String(m.score)}</T>
      <T size={12} weight={current ? 'heavy' : 'semibold'} color={current ? colors.forest : colors.brownLight}>{m.label}</T>
    </View>
  );
}

export default function ProfileScreen() {
  const { userId, profile, email, circle, members, push } = useApp();
  const { stats, reload } = useEcoStats();
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }

  const ideas = stats?.suggestions.length ?? 0;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Title size={32}>My profile</Title>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <IconButton icon="settings-outline" onPress={() => push('settings')} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14, marginBottom: 14 }}>
        <Avatar id={userId} name={profile?.display_name} url={profile?.avatar_url} size={80} />
        <View style={{ flex: 1, gap: 4 }}>
          <T size={28} weight="heavy" color={colors.ink}>{profile?.display_name ?? 'You'}</T>
          <T size={14} weight="regular" color={colors.brownLight} numberOfLines={1}>{email}</T>
          <Button small variant="secondary" label="Edit profile" onPress={() => push('editProfile')} style={{ alignSelf: 'flex-start', minHeight: 28 }} />
        </View>
      </View>

      <SectionLabel>Monthly review</SectionLabel>
      <Pressable accessibilityRole="button" accessibilityLabel="Monthly review" onPress={() => push('review')}>
        <Card style={{ gap: 10, paddingVertical: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Title size={24} color={colors.ink}>{`${stats?.current.name ?? 'This month'} review`}</Title>
              <T size={11} weight="regular" color={colors.brownLight}>Eco score · How well you avoided food waste</T>
            </View>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="chevron-forward" size={15} color={colors.forest} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
            {(stats?.months ?? []).map((m, i) => <Jar key={m.label + i} m={m} current={i === 4} />)}
          </View>
          {stats && !stats.current.total ? (
            <T size={10} weight="regular" color={colors.brownLight} center>Mark food used or tossed to fill this month&apos;s jar.</T>
          ) : null}
        </Card>
      </Pressable>

      <Pressable onPress={() => push('suggestions')} style={{ marginTop: 14, marginBottom: 4 }}>
        <Card tone="amber" style={{ minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <SuggestionsIcon />
          <View style={{ flex: 1 }}>
            <T size={16} weight="heavy">Suggestions</T>
            <T size={14} weight="regular" color={colors.brownLight}>{`${plural(ideas, 'idea')} for next month`}</T>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.walnut} />
        </Card>
      </Pressable>

      <SectionLabel>My Jars</SectionLabel>
      <Pressable accessibilityRole="button" accessibilityLabel="Open jar" onPress={() => push('circle')}>
        <Card tone="input" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderColor: colors.sage }}>
          <JarGauge width={24} height={28} fill={0}>
            {circle ? (
              <View style={{ minWidth: 15, height: 11, paddingHorizontal: 2, borderRadius: 3, borderWidth: 0.5, borderColor: colors.forest, backgroundColor: colors.sageTint, alignItems: 'center', justifyContent: 'center' }}>
                <T size={6.5} weight="heavy" color={colors.forest}>{jarMark(circle.name)}</T>
              </View>
            ) : null}
          </JarGauge>
          <T size={13} weight="heavy" style={{ flex: 1 }}>{circle ? circle.name : 'Join or create a jar'}</T>
          <T size={12} weight="regular" color={colors.forest}>{circle ? plural(members.length, 'person', 'people') : ''}</T>
          {!circle ? <Ionicons name="add" size={17} color={colors.walnut} /> : null}
        </Card>
      </Pressable>
    </Screen>
  );
}
