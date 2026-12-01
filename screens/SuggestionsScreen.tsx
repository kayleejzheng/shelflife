// Suggestions: ideas to waste less, based on what went unused this month.
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, View } from 'react-native';
import { useApp } from '../lib/app';
import { useEcoStats } from '../lib/useEcoStats';
import { categorize } from '../lib/categories';
import { colors } from '../lib/theme';
import { Button, Card, CategoryIcon, EmptyText, Header, Screen, T } from '../components/ui';

export default function SuggestionsScreen() {
  const { supabase, pop, push, circle, goTab } = useApp();
  const { stats } = useEcoStats();
  const [added, setAdded] = useState<string[]>([]);

  async function addToList(name: string) {
    const { error } = await supabase.from('grocery_items').insert({ name, quantity: '1', category: categorize(name), circle_id: circle?.id ?? null });
    if (error) return Alert.alert('Could not add', error.message);
    setAdded((a) => [...a, name]);
  }

  return (
    <Screen>
      <Header title="Suggestions" onBack={pop} />
      {stats ? <Card tone="kraft" style={{ flexDirection: 'row', gap: 14, alignItems: 'center', marginTop: 4, minHeight: 142 }}>
        <Image source={require('../assets/design/bag-expired.png')} accessibilityLabel="ShelfLife grocery bag" style={{ width: 72, height: 106 }} resizeMode="contain" />
        <View style={{ flex: 1, gap: 6 }}><T size={20} weight="heavy" style={{ lineHeight: 30 }}>{stats.current.wasted} {stats.current.wasted === 1 ? 'item went' : 'items went'} unused in {stats.current.name}</T><T size={14} weight="regular" color={colors.brownLight} style={{ lineHeight: 19 }}>Here&apos;s how to waste less next month.</T></View>
      </Card> : null}
      {!stats ? <ActivityIndicator color={colors.green} style={{ marginTop: 30 }} /> : null}
      {stats && !stats.suggestions.length ? <EmptyText>No suggestions yet. Keep logging what you use and toss.</EmptyText> : null}
      {stats?.suggestions.length ? <Card tone="field" style={{ padding: 0, gap: 0, overflow: 'hidden', marginTop: 6 }}>
        {stats.suggestions.map((s, index) => <View key={s.title} style={{ flexDirection: 'row', gap: 14, padding: 18, borderTopWidth: index ? 1 : 0, borderColor: colors.linePaper }}>
          <View style={{ width: 64, height: 64, borderRadius: 16, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.kraft }}>
            <CategoryIcon bare name={s.itemName} category={s.category} size={64} glyphColor={colors.brownLight} />
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            {s.count ? <T size={11} weight="heavy" color={colors.terra} style={{ letterSpacing: 1 }}>{s.count} {s.count === 1 ? 'ITEM' : 'ITEMS'} {s.category === 'Bakery' ? 'TOSSED' : 'UNUSED'}</T> : null}
            <T size={16} weight="heavy" style={{ lineHeight: 22 }}>{s.title}</T>
            <T size={13} weight="regular" color={colors.brownLight}>{s.body}</T>
            {s.listItem ? <Button small textSize={13} label={added.includes(s.listItem) ? 'Added' : '+ Add to list'} disabled={added.includes(s.listItem)} onPress={() => addToList(s.listItem)} style={{ alignSelf: 'flex-start', marginTop: 2, minHeight: 28, paddingHorizontal: 13 }} />
              : s.title.startsWith('Do a weekly') ? <Button small label="Start a check-in" onPress={() => push('checkin')} style={{ alignSelf: 'flex-start' }} />
              : s.title.startsWith('Cook') ? <Button small label="Open Meals" onPress={() => goTab('meals')} style={{ alignSelf: 'flex-start' }} /> : null}
          </View>
        </View>)}
      </Card> : null}
    </Screen>
  );
}
