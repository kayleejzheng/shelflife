import { View } from 'react-native';
import { colors } from '../lib/theme';
import { T } from './ui';

export default function MemberBadge({ owner }: { owner: boolean }) {
  return <View style={{ alignSelf: 'center', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, borderWidth: 1, borderColor: owner ? colors.sage : colors.line, backgroundColor: owner ? colors.sage : colors.input }}>
    <T size={9} weight="bold" color={owner ? colors.forest : colors.brownLight}>{owner ? 'Owner' : 'Member'}</T>
  </View>;
}
