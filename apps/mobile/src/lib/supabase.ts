// The app's Supabase client. The session is kept on the phone so the anonymous diary reopens.
// Only the publishable key is used here; no secret or service key ever ships in the app (rule 7).
import { sealedStorage } from '@/lib/vault';
import { createClient } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';
import { configureDiaryApi } from '@core/diaryApi.ts';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

export const supabase = url && key
  ? createClient(url, key, {
    // The login session is sealed on the phone like the diary copy.
    auth: { storage: sealedStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  })
  : null;

export const newId = () => Crypto.randomUUID();

configureDiaryApi(supabase, newId);
