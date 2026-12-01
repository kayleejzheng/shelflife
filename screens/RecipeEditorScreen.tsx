import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useApp } from '../lib/app';
import { Recipe, RECIPE_COLUMNS } from '../lib/recipes';
import { colors } from '../lib/theme';
import { BuddyArt } from '../components/Buddy';
import RecipePhoto from '../components/RecipePhoto';
import { Button, Card, DashedButton, Field, Header, IconButton, Screen, Stepper, T, Title } from '../components/ui';

type Ingredient = { key: number; name: string; amount: string };
let key = 0;
const ingredient = (name = '', amount = ''): Ingredient => ({ key: key++, name, amount });

export default function RecipeEditorScreen() {
  const { supabase, params, userId, pop } = useApp();
  const id = typeof params?.id === 'string' ? params.id : null;
  const [name, setName] = useState('');
  const [servings, setServings] = useState(2);
  const [ingredients, setIngredients] = useState<Ingredient[]>(() => [ingredient()]);
  const [steps, setSteps] = useState<{ key: number; text: string }[]>([]);
  const [dietTags, setDietTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    supabase.from('recipes').select(RECIPE_COLUMNS).eq('id', id).eq('owner_id', userId).single().then(({ data, error }) => {
      if (!active) return;
      setLoading(false);
      if (error) { Alert.alert('Could not open recipe', error.message); pop(); return; }
      const recipe = data as Recipe;
      setName(recipe.name); setServings(recipe.servings ?? 2); setDietTags(recipe.diet_tags);
      setIngredients(recipe.ingredients.map((value, index) => ingredient(value, recipe.amounts?.[index] ?? '')));
      setSteps((recipe.steps ?? []).map((text) => ({ key: key++, text })));
    });
    return () => { active = false; };
  }, [id, userId, pop, supabase]);

  async function save() {
    const rows = ingredients.filter((row) => row.name.trim());
    if (!name.trim() || !rows.length) return Alert.alert('Add a name and at least one ingredient');
    setSaving(true);
    const draft = { name: name.trim(), servings, ingredients: rows.map((row) => row.name.trim()), amounts: rows.map((row) => row.amount.trim()), steps: steps.map((step) => step.text.trim()).filter(Boolean), diet_tags: dietTags };
    const result = id ? await supabase.from('recipes').update(draft).eq('id', id).eq('owner_id', userId) : await supabase.from('recipes').insert(draft);
    setSaving(false);
    if (result.error) return Alert.alert('Could not save recipe', result.error.message);
    setSaved(true);
  }

  if (saved) return <Screen footerBackground={colors.brown} footer={<Button label="Done" onPress={pop} />}><View style={{ alignItems: 'center', gap: 8, marginTop: 40 }}><BuddyArt size={82} /><Title size={40} color={colors.forest}>Recipe saved!</Title><T size={13} color={colors.brownLight}>Find it in your meals.</T></View><Card style={{ padding: 0, overflow: 'hidden', marginTop: 20 }}><RecipePhoto name={name} height={240} /><View style={{ padding: 14 }}><T weight="heavy">{name}</T><T size={12} color={colors.brownLight}>{ingredients.filter((row) => row.name.trim()).length} {ingredients.filter((row) => row.name.trim()).length === 1 ? 'ingredient' : 'ingredients'} · Serves {servings}</T></View></Card></Screen>;

  return (
    <Screen footerBackground={colors.brown} footer={<Button label={saving ? 'Saving…' : id ? 'Save changes' : 'Save recipe'} disabled={saving || loading} onPress={save} />}>
      <Header title={id ? 'Edit recipe' : 'Type it in'} onBack={pop} subtitle="Add the details, then save." />
      {loading ? <ActivityIndicator color={colors.green} /> : <>
        {id && <View style={{ borderRadius: 18, overflow: 'hidden' }}><RecipePhoto name={name} /></View>}
        <Field label="Recipe name" value={name} onChangeText={setName} placeholder="e.g. Tomato soup" />
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T weight="heavy">Servings</T><Stepper value={servings} onChange={setServings} /></Card>
        <T size={13} weight="heavy">Ingredients</T>
        {ingredients.map((row) => <View key={row.key} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <View style={{ flex: 1 }}><Field value={row.name} placeholder="Ingredient" accessibilityLabel="Ingredient name" onChangeText={(value) => setIngredients((all) => all.map((item) => item.key === row.key ? { ...item, name: value } : item))} /></View>
          <View style={{ width: 94 }}><Field value={row.amount} placeholder="Amount" accessibilityLabel={`Amount of ${row.name || 'ingredient'}`} onChangeText={(value) => setIngredients((all) => all.map((item) => item.key === row.key ? { ...item, amount: value } : item))} /></View>
          <IconButton icon="close" size={30} label={`Remove ${row.name || 'ingredient'}`} onPress={() => setIngredients((all) => all.filter((item) => item.key !== row.key))} />
        </View>)}
        <DashedButton label="Add an ingredient" onPress={() => setIngredients((all) => [...all, ingredient()])} />
        <T size={13} weight="heavy">Steps</T>
        {steps.map((step, index) => <View key={step.key} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><View style={{ flex: 1 }}><Field label={`Step ${index + 1}`} value={step.text} multiline onChangeText={(text) => setSteps((all) => all.map((item) => item.key === step.key ? { ...item, text } : item))} /></View><IconButton icon="close" size={30} label={`Remove step ${index + 1}`} onPress={() => setSteps((all) => all.filter((item) => item.key !== step.key))} /></View>)}
        <DashedButton label="Add a step" onPress={() => setSteps((all) => [...all, { key: key++, text: '' }])} />
      </>}
    </Screen>
  );
}
