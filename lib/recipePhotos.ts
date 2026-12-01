import type { ImageSourcePropType } from 'react-native';

const catalogPhotos: Readonly<Partial<Record<string, ImageSourcePropType>>> = {
  'strawberry spinach salad': require('../assets/recipes/strawberry-spinach-salad.jpg'),
  'cheddar omelet': require('../assets/recipes/cheddar-omelet.jpg'),
  'tomato soup': require('../assets/recipes/tomato-soup.jpg'),
  'veggie stir fry': require('../assets/recipes/veggie-stir-fry.jpg'),
  'banana oat smoothie': require('../assets/recipes/banana-oat-smoothie.jpg'),
  'greek yogurt parfait': require('../assets/recipes/greek-yogurt-parfait.jpg'),
  'chicken burrito bowl': require('../assets/recipes/chicken-burrito-bowl.jpg'),
  'pasta primavera': require('../assets/recipes/pasta-primavera.jpg'),
  'avocado toast': require('../assets/recipes/avocado-toast.jpg'),
  'black bean tacos': require('../assets/recipes/black-bean-tacos.jpg'),
  'lemon garlic salmon': require('../assets/recipes/lemon-garlic-salmon.jpg'),
  'grilled cheese': require('../assets/recipes/grilled-cheese.jpg'),
  'fried rice': require('../assets/recipes/fried-rice.jpg'),
  'peanut butter banana toast': require('../assets/recipes/peanut-butter-banana-toast.jpg'),
};

export const defaultRecipePhoto: ImageSourcePropType = require('../assets/recipes/recipe-cover.jpg');

export function recipePhoto(name: string): ImageSourcePropType {
  const title = name.toLowerCase().trim().replace(/[-–—]+/g, ' ').replace(/\s+/g, ' ');
  if (Object.hasOwn(catalogPhotos, title)) return catalogPhotos[title] ?? defaultRecipePhoto;

  // Keep the matching artwork for related titles, such as the sample Jar's tomato soup.
  if (/spinach salad|strawberry salad/.test(title)) return catalogPhotos['strawberry spinach salad']!;
  if (/tomato soup/.test(title)) return catalogPhotos['tomato soup']!;
  if (/stir ?fry/.test(title)) return catalogPhotos['veggie stir fry']!;
  if (/omelet/.test(title)) return catalogPhotos['cheddar omelet']!;
  return defaultRecipePhoto;
}
