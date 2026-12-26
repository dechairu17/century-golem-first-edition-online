import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';

// Prefer modern publishable key (sb_publishable_...); fall back to legacy anon key for compatibility.
// NEVER put a secret (sb_secret_...) or service_role key in client-side env vars.
const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() || '';
const SUPABASE_LEGACY_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

const SUPABASE_CLIENT_KEY = SUPABASE_PUBLISHABLE_KEY || SUPABASE_LEGACY_ANON_KEY;

let client: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_CLIENT_KEY);
}

export function getSupabaseKeyType(): 'publishable' | 'anon' | 'none' {
  if (!SUPABASE_URL) return 'none';
  if (SUPABASE_PUBLISHABLE_KEY) return 'publishable';
  if (SUPABASE_LEGACY_ANON_KEY) return 'anon';
  return 'none';
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_CLIENT_KEY, {
      auth: {
        // Client-only Vite SPA: implicit flow handles email confirmation & recovery links directly.
        flowType: 'implicit',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 15,
        },
      },
    });
  }
  return client;
}
