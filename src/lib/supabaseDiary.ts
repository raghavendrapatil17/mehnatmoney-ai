// The web app's Supabase client. Data calls live in the shared core (@core/diaryApi).
import { createClient } from '@supabase/supabase-js';
import { configureDiaryApi } from '@core/diaryApi';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
export const supabase = url && supabasePublishableKey ? createClient(url, supabasePublishableKey) : null;

configureDiaryApi(supabase, () => crypto.randomUUID());

export * from '@core/diaryApi';
