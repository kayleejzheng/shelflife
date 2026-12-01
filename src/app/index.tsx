import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { useFonts } from 'expo-font';
import { liveAuth } from '../../lib/supabase';
import { AppProvider, Route, RouteName, Tab, useApp } from '../../lib/app';
import { onReminderTap } from '../../lib/notifications';
import type { ReminderTarget } from '../../lib/monthlyReminder';
import { useReminders } from '../../lib/useReminders';
import { colors } from '../../lib/theme';
import TabBar from '../../components/TabBar';
import LoginScreen from '../../screens/LoginScreen';
import OnboardingScreen from '../../screens/OnboardingScreen';
import InventoryScreen from '../../screens/InventoryScreen';
import CheckInScreen from '../../screens/CheckInScreen';
import ScanScreen from '../../screens/ScanScreen';
import MealsScreen from '../../screens/MealsScreen';
import RecipeEditorScreen from '../../screens/RecipeEditorScreen';
import RecipeScreen from '../../screens/RecipeScreen';
import CookingScreen from '../../screens/CookingScreen';
import GroceryScreen from '../../screens/GroceryScreen';
import ProfileScreen from '../../screens/ProfileScreen';
import ReviewScreen from '../../screens/ReviewScreen';
import SuggestionsScreen from '../../screens/SuggestionsScreen';
import CircleScreen from '../../screens/CircleScreen';
import SettingsScreen from '../../screens/SettingsScreen';
import EditProfileScreen from '../../screens/EditProfileScreen';

// Screens that cover the tab bar (matches the Figma frames)
const FULL_SCREEN: RouteName[] = ['checkin', 'review', 'recipe', 'cooking', 'recipeEdit'];

function Loading() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.green} />
    </View>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [tab, setTab] = useState<Tab>('pantry');
  const [stack, setStack] = useState<Route[]>([]);
  const [monthlyMonth, setMonthlyMonth] = useState<string | undefined>();
  useEffect(() => { const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (stack.length) { setStack((previous) => previous.slice(0, -1)); return true; } if (tab !== 'pantry') { setTab('pantry'); return true; } return false; }); return () => subscription.remove(); }, [stack.length, tab]);
  const [fontsLoaded] = useFonts({
    PlaypenSans_600SemiBold: require('../../assets/fonts/PlaypenSans-SemiBold.ttf'),
    CaveatBrush_400Regular: require('@expo-google-fonts/caveat-brush/400Regular/CaveatBrush_400Regular.ttf'),
    Nunito_400Regular: require('@expo-google-fonts/nunito/400Regular/Nunito_400Regular.ttf'),
    Nunito_600SemiBold: require('@expo-google-fonts/nunito/600SemiBold/Nunito_600SemiBold.ttf'),
    Nunito_700Bold: require('@expo-google-fonts/nunito/700Bold/Nunito_700Bold.ttf'),
    Nunito_800ExtraBold: require('@expo-google-fonts/nunito/800ExtraBold/Nunito_800ExtraBold.ttf'),
  });

  useEffect(() => {
    liveAuth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: listener } = liveAuth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (!newSession) {
        setMonthlyMonth(undefined);
        setStack([]);
        setTab('pantry');
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const push = useCallback((name: RouteName, params?: unknown) => setStack((s) => [...s, { name, params }]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const goTab = useCallback((t: Tab) => {
    setMonthlyMonth(undefined);
    setStack([]);
    setTab(t);
  }, []);

  const openReminder = useCallback((target: ReminderTarget) => {
    if (target.userId && target.userId !== session?.user.id) return;
    goTab('pantry');
    if (target.screen === 'checkin') setStack([{ name: 'checkin' }]);
    else if (target.month) setMonthlyMonth(target.month);
  }, [goTab, session?.user.id]);

  if (!fontsLoaded || !authReady) return <Loading />;
  const activeSession = session;
  if (!activeSession) return <LoginScreen />;

  const top = stack[stack.length - 1];
  return (
    <AppProvider key={activeSession.user.id} session={activeSession} push={push} pop={pop} goTab={goTab} params={top?.params}>
      <Main tab={tab} top={top} goTab={goTab} monthlyMonth={monthlyMonth} openReminder={openReminder} />
    </AppProvider>
  );
}

function Main({ tab, top, goTab, monthlyMonth, openReminder }: { tab: Tab; top?: Route; goTab: (t: Tab) => void; monthlyMonth?: string; openReminder: (target: ReminderTarget) => void }) {
  const { loaded, profile } = useApp();
  const [immersiveScan, setImmersiveScan] = useState(false);
  useReminders();
  useEffect(() => onReminderTap(openReminder), [openReminder]);
  if (!loaded) return <Loading />;
  if (profile && !profile.onboarded) return <OnboardingScreen />;

  let content;
  if (top?.name === 'circle') content = <CircleScreen />;
  else if (top?.name === 'settings') content = <SettingsScreen />;
  else if (top?.name === 'editProfile') content = <EditProfileScreen />;
  else if (top?.name === 'checkin') content = <CheckInScreen />;
  else if (top?.name === 'review') content = <ReviewScreen />;
  else if (top?.name === 'suggestions') content = <SuggestionsScreen />;
  else if (top?.name === 'recipeEdit') content = <RecipeEditorScreen />;
  else if (top?.name === 'recipe') content = <RecipeScreen key={JSON.stringify(top.params)} />;
  else if (top?.name === 'cooking') content = <CookingScreen />;
  else if (tab === 'scan') content = <ScanScreen onSaved={() => goTab('pantry')} onImmersiveChange={setImmersiveScan} />;
  else if (tab === 'meals') content = <MealsScreen />;
  else if (tab === 'grocery') content = <GroceryScreen />;
  else if (tab === 'profile') content = <ProfileScreen />;
  else content = <InventoryScreen key={monthlyMonth ?? 'all'} monthlyMonth={monthlyMonth} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ flex: 1 }}>{content}</View>
      {!(top && FULL_SCREEN.includes(top.name)) && !(tab === 'scan' && immersiveScan) && <TabBar active={tab} onChange={goTab} />}
    </View>
  );
}
