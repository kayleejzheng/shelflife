import { Pressable, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import tabSymbols from '../assets/design/tab-symbols.json';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Tab } from '../lib/app';
import { colors } from '../lib/theme';

const tabs = [
  { key: 'pantry', label: 'Pantry' },
  { key: 'meals', label: 'Meals' },
  { key: 'scan', label: 'Scan receipt' },
  { key: 'grocery', label: 'Grocery list' },
  { key: 'profile', label: 'Profile' },
] as const;

export default function TabBar({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.tabBar, paddingBottom: Math.max(bottom, 8), paddingTop: 8, paddingHorizontal: 0, borderTopWidth: 1, borderColor: colors.walnut }}>
      {tabs.map((tab) => {
        const selected = active === tab.key;
        const scan = tab.key === 'scan';
        return (
          <Pressable key={tab.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected }} onPress={() => onChange(tab.key)} style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: scan ? colors.sage : selected ? colors.cream : 'transparent', borderWidth: scan ? 1 : 0, borderColor: colors.cream }}>
              <SvgXml xml={tabSymbols[tab.key]} width={34} height={34} color={scan ? colors.cream : selected ? colors.walnut : colors.panel} pointerEvents="none" />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
