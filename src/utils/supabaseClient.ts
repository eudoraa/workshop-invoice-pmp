import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null | undefined;

export function getSupabaseConfig(): { url: string; publishableKey: string } {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
    const url = typeof env?.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
    const publishableKey =
      typeof env?.VITE_SUPABASE_PUBLISHABLE_KEY === 'string'
        ? env.VITE_SUPABASE_PUBLISHABLE_KEY.trim()
        : typeof env?.VITE_SUPABASE_ANON_KEY === 'string'
        ? env.VITE_SUPABASE_ANON_KEY.trim()
        : '';
    return { url, publishableKey };
  } catch {
    return { url: '', publishableKey: '' };
  }
}

export function isSupabaseConfigured(): boolean {
  const { url, publishableKey } = getSupabaseConfig();
  return Boolean(url && publishableKey);
}

/**
 * Returns the browser Supabase client (publishable key only).
 * Returns null in Node test environments where Vite env vars are absent.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) return cachedClient;
  const { url, publishableKey } = getSupabaseConfig();
  if (!url || !publishableKey) {
    cachedClient = null;
    return null;
  }
  cachedClient = createClient(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return cachedClient;
}

export function requireSupabaseClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Konfigurasi Supabase belum lengkap. Pastikan VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY sudah diatur.'
    );
  }
  return client;
}
