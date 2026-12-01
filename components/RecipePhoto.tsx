import { Image, View } from 'react-native';
import { recipePhoto } from '../lib/recipePhotos';
import { categorize } from '../lib/categories';
import { colors } from '../lib/theme';
import { CategoryIcon } from './ui';

export default function RecipePhoto({ name, height = 180 }: { name: string; height?: number }) {
  const source = recipePhoto(name);
  return source ? <Image source={source} accessibilityLabel={name} style={{ width: '100%', height }} resizeMode="cover" /> : <View style={{ height, backgroundColor: colors.sageTint, alignItems: 'center', justifyContent: 'center' }}><CategoryIcon category={categorize(name)} size={Math.min(height * 0.7, 90)} /></View>;
}
