// Local visual QA harness; never linked from the product UI.
import { useEffect, useState, type ComponentType } from 'react';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { useLocalSearchParams } from 'expo-router';
import { AppProvider, useApp } from '../lib/app';
import { startDemo, demoSession } from '../lib/demo/mode';
import TabBar from '../components/TabBar';
import ReceiptCamera from '../components/ReceiptCamera';
import Inventory from '../screens/InventoryScreen';
import Meals from '../screens/MealsScreen';
import Grocery from '../screens/GroceryScreen';
import Scan from '../screens/ScanScreen';
import Profile from '../screens/ProfileScreen';
import Circle from '../screens/CircleScreen';
import Settings from '../screens/SettingsScreen';
import CheckIn from '../screens/CheckInScreen';
import Recipe from '../screens/RecipeScreen';
import Cooking from '../screens/CookingScreen';
import EditProfile from '../screens/EditProfileScreen';
import Review from '../screens/ReviewScreen';
import Suggestions from '../screens/SuggestionsScreen';
import RecipeEditor from '../screens/RecipeEditorScreen';
const screens: Record<string, ComponentType<any>> = {ReceiptCamera,Inventory,Meals,Grocery,Scan,Profile,Circle,Settings,CheckIn,Recipe,Cooking,EditProfile,Review,Suggestions,RecipeEditor};
export default function DesignPreview() {
const { screen = 'Inventory' } = useLocalSearchParams<{ screen: string }>();
const [ready,setReady]=useState(false);
useEffect(()=>{startDemo();setReady(true);},[]);
  const [fontsLoaded] = useFonts({
    PlaypenSans_600SemiBold: require('../assets/fonts/PlaypenSans-SemiBold.ttf'),
    CaveatBrush_400Regular: require('@expo-google-fonts/caveat-brush/400Regular/CaveatBrush_400Regular.ttf'),
    Nunito_400Regular: require('@expo-google-fonts/nunito/400Regular/Nunito_400Regular.ttf'),
    Nunito_600SemiBold: require('@expo-google-fonts/nunito/600SemiBold/Nunito_600SemiBold.ttf'),
    Nunito_700Bold: require('@expo-google-fonts/nunito/700Bold/Nunito_700Bold.ttf'),
    Nunito_800ExtraBold: require('@expo-google-fonts/nunito/800ExtraBold/Nunito_800ExtraBold.ttf'),
  });
if(!__DEV__ || !ready || !fontsLoaded)return null;
const Component=screens[screen]??Inventory;
return <AppProvider session={demoSession} push={()=>{}} pop={()=>{}} goTab={()=>{}} params={{id:screen==='RecipeEditor'?'demo-omelet':'demo-salad',servings:2}}><Ready><View style={{flex:1}}><Component onSaved={()=>{}} onPhoto={()=>{}} onClose={()=>{}} onLibrary={()=>{}} />{!['CheckIn','Recipe','Cooking','Review','RecipeEditor','ReceiptCamera'].includes(screen) && <TabBar active={screen==='Meals'?'meals':screen==='Profile'?'profile':screen==='Grocery'?'grocery':'pantry'} onChange={()=>{}} />}</View></Ready></AppProvider>;
}

function Ready({ children }: { children: import('react').ReactNode }) { const { loaded } = useApp(); return loaded ? children : null; }
