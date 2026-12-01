import { Image } from 'react-native';
import { defaultRecipePhoto, recipePhoto } from '../lib/recipePhotos';

export default function RecipePhoto({ name, height = 180 }: { name: string; height?: number }) {
  const source = recipePhoto(name);
  return (
    <Image
      source={source}
      accessibilityLabel={source === defaultRecipePhoto ? undefined : name}
      style={{ width: '100%', height }}
      resizeMode="cover"
    />
  );
}
