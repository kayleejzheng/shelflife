// Meals tab: "Suggested for you" from your pantry + all recipes with filters.
import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/app';
import { colors } from '../lib/theme';
import { cap, loadPantryLite, PantryLite, Recipe, RECIPE_COLUMNS, score, Scored } from '../lib/recipes';
import RecipePhoto from '../components/RecipePhoto';
import RestingBuddy from '../components/RestingBuddy';
import {
  Button, Card, Chip, ChipRow, EmptyText, IconButton, ProgressBar, Screen, SearchBar, SectionLabel, Sheet, T, Tag, Title,
} from '../components/ui';

type Source = 'all' | 'favorites' | 'mine' | 'circle' | 'app';

export function RecipeCard({ r, fav, onFav, onPress, featured = false }: { r: Scored; fav: boolean; onFav: () => void; onPress: () => void; featured?: boolean }) {
  const total = r.ingredients.length || 1;
  return (
    <View style={{ flexDirection: featured ? 'column' : 'row', gap: featured ? 0 : 10, backgroundColor: colors.field, borderWidth: 1, borderColor: colors.linePaper, borderRadius: 24, overflow: 'hidden', padding: featured ? 0 : 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={r.name} onPress={onPress} style={{ width: featured ? '100%' : 88, borderRadius: featured ? 0 : 16, overflow: 'hidden' }}><RecipePhoto name={r.name} height={featured ? 150 : 88} /></Pressable>
      <View style={{ flex: featured ? undefined : 1, gap: 8, justifyContent: 'center', padding: featured ? 14 : 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={r.name} onPress={onPress} style={{ flex: 1 }}><T size={16} weight="heavy">{r.name}</T></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={(fav ? 'Unfavorite ' : 'Favorite ') + r.name} onPress={(event) => { event.stopPropagation(); onFav(); }} hitSlop={10}>
            <Ionicons name={fav ? 'star' : 'star-outline'} size={18} color={fav ? colors.amber : colors.walnut} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 54 }}><ProgressBar value={r.have.length / total} color={colors.sage} height={6} /></View>
          <T size={14} weight="semibold" color={colors.brownLight}>
            {r.missing.length === 0 ? `All ${total} in your pantry` : `${r.have.length} of ${total} in your pantry`}
          </T>
        </View>
        {r.usesSoon ? <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderRadius: 18, borderColor: colors.terra, backgroundColor: colors.terraTint }}><T size={13} weight="heavy" color={colors.terra}>● Uses an expiring item</T></View> : null}
      </View>
    </View>
  );
}

export default function MealsScreen() {
  const { supabase, userId, profile, push } = useApp();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [pantry, setPantry] = useState<PantryLite[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [source, setSource] = useState<Source>('all');
  const { width } = useWindowDimensions();
  const cardWidth = Math.max(220, width - 48);
  const carousel = useRef<ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [match, setMatch] = useState('any');
  const [sort, setSort] = useState('match');
  const [diet, setDiet] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const [r, p, f] = await Promise.all([
      supabase.from('recipes').select(RECIPE_COLUMNS).order('name'),
      loadPantryLite(supabase),
      supabase.from('recipe_favorites').select('recipe_id'),
    ]);
    setRefreshing(false);
    if (r.error) return Alert.alert('Load failed', r.error.message);
    setRecipes((r.data ?? []) as Recipe[]);
    setPantry(p);
    setFavorites(new Set((f.data ?? []).map((x) => x.recipe_id)));
  }, [supabase]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return load(); });
    return () => { active = false; };
  }, [load]);

  const scored = useMemo(() => recipes.map((r) => score(r, pantry)), [recipes, pantry]);
  const diets = (profile?.dietary ?? []).map((d) => d.toLowerCase()).filter((d) => !['halal', 'kosher'].includes(d));
  const avoid = (profile?.avoid ?? '').toLowerCase().split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  const fits = (r: Recipe) =>
    diets.every((d) => r.diet_tags.includes(d)) && !avoid.some((a) => r.ingredients.some((i) => i.toLowerCase().includes(a)));

  const suggested = scored
    .filter(fits)
    .filter((r) => r.have.length > 0)
    .sort((a, b) => Number(!!b.usesSoon) - Number(!!a.usesSoon) || b.have.length / b.ingredients.length - a.have.length / a.ingredients.length)
    .slice(0, 6);

  const q = search.trim().toLowerCase();
  const all = scored
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.toLowerCase().includes(q)))
    .filter((r) => {
      if (source === 'favorites') return favorites.has(r.id);
      if (source === 'mine') return r.owner_id === userId;
      if (source === 'circle') return r.owner_id !== null && r.owner_id !== userId;
      if (source === 'app') return r.owner_id === null;
      return true;
    })
    .filter((r) => match === 'all' ? !r.missing.length : match === 'soon' ? !!r.usesSoon : true)
    .filter((r) => diet.every((tag) => r.diet_tags.includes(tag.toLowerCase())))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : b.have.length / Math.max(b.ingredients.length, 1) - a.have.length / Math.max(a.ingredients.length, 1));

  async function toggleFavorite(id: string) {
    const isFav = favorites.has(id);
    setFavorites((prev) => {
      const next = new Set(prev);
      if (isFav) next.delete(id);
      else next.add(id);
      return next;
    });
    if (isFav) await supabase.from('recipe_favorites').delete().eq('recipe_id', id).eq('user_id', userId);
    else await supabase.from('recipe_favorites').insert({ recipe_id: id });
  }

  const dietLabel = profile?.dietary?.length ? profile.dietary[0] + (profile.dietary.length > 1 ? ` +${profile.dietary.length - 1}` : '') : null;
  const open = (r: Scored) => push('recipe', { id: r.id });

  return (
    <>
      <Screen onRefresh={load} refreshing={refreshing}>
        <View style={{ paddingRight: 60, marginBottom: 8 }}>
          <Title size={32}>Meals</Title>
          <T size={14} weight="semibold" color={colors.brownLight} style={{ maxWidth: width < 360 ? 100 : undefined }}>Cook from your pantry</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <View style={{ flex: 1, height: 44 }}>
            <RestingBuddy chef width={72} right={8} />
            <SearchBar placeholder="Search recipes" value={search} onChangeText={setSearch} />
          </View>
          <IconButton icon="options-outline" variant="brown" label="Filter recipes" onPress={() => setShowFilters(true)} />
          <IconButton icon="add" variant="brown" onPress={() => setAdding(true)} />
        </View>

        {!q ? (
          <>
            <SectionLabel right={dietLabel ? <Tag label={dietLabel} tone="kraft" /> : undefined}>Suggested for you</SectionLabel>
            {suggested.length ? (
              <ScrollView ref={carousel} horizontal snapToInterval={cardWidth + 12} decelerationRate="fast" showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / (cardWidth + 12)))} contentContainerStyle={{ gap: 12 }}>{suggested.map((r) => <View key={r.id} style={{ width: cardWidth }}><RecipeCard featured r={r} fav={favorites.has(r.id)} onFav={() => toggleFavorite(r.id)} onPress={() => open(r)} /></View>)}</ScrollView>
            ) : (
              <EmptyText>Add food to your pantry to get suggestions.</EmptyText>
            )}
            {suggested.length >= 2 ? <View style={{ flexDirection: 'row', gap: 5, justifyContent: 'center' }}>{suggested.map((recipe, index) => <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={'Show suggestion ' + (index + 1)} accessibilityState={{ selected: index === page }} hitSlop={10} onPress={() => { setPage(index); carousel.current?.scrollTo({ x: index * (cardWidth + 12), animated: true }); }} style={{ width: index === page ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: index === page ? colors.brown : colors.linePaper }} />)}</View> : null}
          </>
        ) : null}

        <SectionLabel>{`All recipes  ${all.length}`}</SectionLabel>
        <ChipRow>
          {(['all', 'favorites', 'mine', 'circle', 'app'] as Source[]).map((s) => (
            <Chip key={s} label={s === 'circle' ? 'Jar' : cap(s)} selectedTone="sage" selected={source === s} onPress={() => setSource(s)} />
          ))}
        </ChipRow>
        {all.length ? (
          all.map((r) => <RecipeCard key={r.id} r={r} fav={favorites.has(r.id)} onFav={() => toggleFavorite(r.id)} onPress={() => open(r)} />)
        ) : (
          <EmptyText>No recipes here yet.</EmptyText>
        )}
      </Screen>

      <Sheet visible={adding} onClose={() => setAdding(false)}><Title size={30}>Add a recipe</Title><Card><T weight="heavy">Type it in</T><T size={12} color={colors.brownLight}>Write the ingredients and steps.</T><Button label="Type it in" onPress={() => { setAdding(false); push('recipeEdit'); }} /></Card></Sheet>
      <Sheet visible={showFilters} onClose={() => setShowFilters(false)}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Title size={30}>Filter & sort</Title><Button small variant="secondary" label="Reset" onPress={() => { setMatch('any'); setSort('match'); setDiet([]); }} /></View>
        <T weight="heavy">Pantry match</T><ChipRow>{[{ key: 'any', label: 'Any' }, { key: 'all', label: 'Have everything' }, { key: 'soon', label: 'Uses an expiring item' }].map((option) => <Chip key={option.key} label={option.label} selected={match === option.key} onPress={() => setMatch(option.key)} />)}</ChipRow>
        <T weight="heavy">Dietary</T><ChipRow>{['Vegetarian', 'Vegan', 'Gluten-free', 'Dairy-free'].map((tag) => <Chip key={tag} label={tag} selected={diet.includes(tag)} onPress={() => setDiet((all) => all.includes(tag) ? all.filter((value) => value !== tag) : [...all, tag])} />)}</ChipRow>
        <T weight="heavy">Sort by</T><ChipRow><Chip label="Best match" selected={sort === 'match'} onPress={() => setSort('match')} /><Chip label="A to Z" selected={sort === 'name'} onPress={() => setSort('name')} /></ChipRow>
        <Button label={'Show ' + all.length + ' recipes'} onPress={() => setShowFilters(false)} />
      </Sheet>
    </>
  );
}
