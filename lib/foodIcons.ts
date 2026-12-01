import { colors } from './theme';

// Keyword-specific shapes from icons.pdf; categories remain database values.
const keywords: [RegExp, string][] = [
  [/strawberr/i, 'strawberry'], [/banana/i, 'banana'], [/watermelon|melon|\b(?:lemon|lime)s?\b/i, 'watermelon'],
  [/grape/i, 'grapes'], [/spinach|lettuce|kale|basil|herb|salad/i, 'leaf'],
  [/carrot/i, 'carrot'], [/apple/i, 'apple'], [/milk|cream/i, 'milk'], [/egg/i, 'egg'],
  [/yogurt/i, 'yogurt'], [/butter/i, 'butter'], [/cheese|cheddar|feta|parmesan/i, 'cheese'],
  [/croissant/i, 'croissant'], [/bread|sourdough|toast|bagel/i, 'bread'], [/pasta|noodle|spaghetti/i, 'pasta'],
  [/rice|quinoa/i, 'rice'], [/wheat|flour|oat|cereal/i, 'wheat'], [/oil|vinegar/i, 'oil'],
  [/canned|soup|broth/i, 'can'], [/bean|lentil/i, 'bean'], [/nut|almond|walnut/i, 'nut'],
];
export function foodSymbol(name: string | undefined, category: string): string {
  const match = name && keywords.find(([pattern]) => pattern.test(name));
  if (match) return match[1];
  if (category === 'Produce') return 'produce';
  if (category === 'Dairy') return 'dairy';
  if (category === 'Bakery' || category === 'Grains') return 'bakery';
  return 'pantry';
}

export function hasFoodSymbol(name: string | undefined) {
  return !!name && keywords.some(([pattern]) => pattern.test(name));
}

// The PDF's fallback tiles use a fixed status color by food group.
export function foodFallbackTone(category: string) {
  if (category === 'Produce') return foodTone(30);
  if (category === 'Dairy') return foodTone(5);
  if (category === 'Bakery' || category === 'Grains') return foodTone(null);
  return foodTone(0);
}

export function foodTone(days: number | null | undefined) {
  if (days === undefined) return { bg: colors.kraft, fg: colors.walnut };
  if (days === null) return { bg: colors.cream, fg: colors.placeholder };
  if (days <= 2) return { bg: colors.terraTint, fg: colors.terra };
  if (days <= 7) return { bg: colors.amberTint, fg: colors.bronze };
  return { bg: colors.sageTint, fg: colors.forest };
}
