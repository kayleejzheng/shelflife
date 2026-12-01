import type { ImageSourcePropType } from 'react-native';

// Photography embedded in Mockup 3. Unknown dishes retain the existing category-icon fallback.
export function recipePhoto(name: string): ImageSourcePropType | null {
  if (/spinach salad|strawberry salad/i.test(name)) return require('../assets/recipes/strawberry-spinach-salad.jpg');
  if (/tomato soup/i.test(name)) return require('../assets/recipes/tomato-soup.jpg');
  if (/stir.?fry/i.test(name)) return require('../assets/recipes/veggie-stir-fry.jpg');
  if (/omelet/i.test(name)) return require('../assets/recipes/cheddar-omelet.jpg');
  return null;
}
