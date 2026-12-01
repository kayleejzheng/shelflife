import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import { captureClient } from './demo/facade';
import { getDemoClient, isDemoMode } from './demo/mode';

// Expo Router also evaluates modules while rendering web pages on the server.
const server = Platform.OS === 'web' && typeof window === 'undefined';

const liveClient = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_KEY!,
  {
    auth: {
      storage: server ? undefined : AsyncStorage,
      autoRefreshToken: !server,
      persistSession: !server,
      detectSessionInUrl: false,
    },
  }
);

// Session restoration always uses real auth; demo mode never signs that account out.
export const liveAuth = liveClient.auth;
export const getSupabaseClient = () => captureClient(liveClient, isDemoMode, getDemoClient);
