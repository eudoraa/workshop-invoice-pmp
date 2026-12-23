import { createClient } from '@supabase/supabase-js';

export interface VerifiedApiCaller {
  userId: string;
  username: string;
  role: 'admin' | 'user';
}

export type AuthGuardResult =
  | { ok: true; caller: VerifiedApiCaller }
  | { ok: false; status: number; error: string };

/**
 * Verifies Supabase Bearer JWT and checks live profile approval/lock status.
 * Used by both Vercel serverless (/api/extract-spo) and local Express server.
 */
export async function verifySupabaseRequestAuth(
  authorizationHeader?: string | string[]
): Promise<AuthGuardResult> {
  const rawHeader = Array.isArray(authorizationHeader)
    ? authorizationHeader[0] || ''
    : authorizationHeader || '';

  const token = rawHeader.startsWith('Bearer ') ? rawHeader.slice(7).trim() : '';
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Sesi login tidak ditemukan. Silakan masuk terlebih dahulu.',
    };
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim();
  const supabaseKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !supabaseKey) {
    return {
      ok: false,
      status: 500,
      error: 'Konfigurasi autentikasi Supabase pada server belum lengkap.',
    };
  }

  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const { data: userData, error: userError } = await client.auth.getUser(token);
  if (userError || !userData.user) {
    return {
      ok: false,
      status: 401,
      error: 'Sesi login tidak valid atau telah berakhir. Silakan login kembali.',
    };
  }

  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('id, username, role, status, is_locked')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return {
      ok: false,
      status: 403,
      error: 'Profil akun tidak ditemukan atau tidak memiliki izin akses.',
    };
  }

  if (profile.is_locked) {
    return {
      ok: false,
      status: 423,
      error: 'Akun Anda sedang terkunci. Hubungi Admin untuk membuka kunci.',
    };
  }

  if (profile.status !== 'approved') {
    return {
      ok: false,
      status: 403,
      error: 'Akun Anda belum aktif atau belum disetujui Admin.',
    };
  }

  return {
    ok: true,
    caller: {
      userId: profile.id,
      username: profile.username,
      role: profile.role === 'admin' ? 'admin' : 'user',
    },
  };
}
