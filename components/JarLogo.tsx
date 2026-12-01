import { useState } from 'react';
import { Image, View } from 'react-native';
import { colors, fonts } from '../lib/theme';
import { T } from './ui';

export default function JarLogo({ name, photoUrl, size }: { name: string; photoUrl?: string | null; size: number }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initials = name.match(/\b\d+[a-z]\b/i)?.[0]
    ?? name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join('');

  return (
    <View accessibilityLabel={`${name} Jar logo`} accessible style={{ width: size, height: size, borderRadius: size * 0.24, overflow: 'hidden', borderWidth: 1, borderColor: colors.sage, backgroundColor: colors.sageTint, alignItems: 'center', justifyContent: 'center' }}>
      {photoUrl && photoUrl !== failedUrl ? (
        <Image source={{ uri: photoUrl }} onError={() => setFailedUrl(photoUrl)} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
      ) : (
        <T size={size * 0.46} color={colors.forest} style={{ fontFamily: fonts.brand }} numberOfLines={1}>{initials.toUpperCase()}</T>
      )}
    </View>
  );
}
