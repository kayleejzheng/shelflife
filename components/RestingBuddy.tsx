import { Image, View } from 'react-native';

// The hands sit at y=560 in the original 726x926 artwork. Align that line
// with the field's top edge so its surface conceals the lower half of the bag.
export default function RestingBuddy({ chef = false, width = 72, right, left }: { chef?: boolean; width?: number; right?: number; left?: number }) {
  const height = width * 926 / 726;
  const restingLine = height * 560 / 926;
  return <View pointerEvents="none" style={{ position: 'absolute', width, height: restingLine + 2, top: -restingLine, right, left, overflow: 'hidden' }}>
    <Image accessible={false} source={chef ? require('../assets/design/chef.png') : require('../assets/design/bag-scan.png')} resizeMode="contain" style={{ width, height }} />
  </View>;
}
