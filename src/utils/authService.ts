import {
  AdminManagedUser,
  AdminUserOperation,
  LoginResult,
  RegisterResult,
  SupabaseSessionPayload,
  UserProfile,
  UserRole,
} from '../types/auth';
import { getSupabaseConfig, requireSupabaseClient } from './supabaseClient';

const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;

export function validateUsername(username: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = (username || '').trim();
  if (!normalized) {
    return { valid: false, normalized, error: 'Username wajib diisi.' };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Username harus 3-32 karakter (huruf, angka, titik, garis bawah, atau tanda hubung).',
    };
  }
  return { valid: true, normalized };
}

export function validateFullName(fullName: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = (fullName || '').trim();
  if (normalized.length < 2) {
    return { valid: false, normalized, error: 'Nama lengkap minimal 2 karakter.' };
  }
  if (normalized.length > 80) {
    return { valid: false, normalized, error: 'Nama lengkap maksimal 80 karakter.' };
  }
  return { valid: true, normalized };
}

export function validatePassword(password: string): { valid: boolean; error?: string } {
  if (!password || password.length < 6) {
    return { valid: false, error: 'Password minimal 6 karakter.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password maksimal 128 karakter.' };
  }
  return { valid: true };
}

function getAuthGatewayUrl(): string {
  const { url } = getSupabaseConfig();
  if (!url) {
    throw new Error('Konfigurasi VITE_SUPABASE_URL belum diatur.');
  }
  return `${url.replace(/\/+$/, '')}/functions/v1/auth-gateway`;
}

async function callAuthGateway<T>(
  payload: Record<string, unknown>,
  accessToken?: string
): Promise<{ status: number; data: T }> {
  const { publishableKey } = getSupabaseConfig();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: publishableKey,
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(getAuthGatewayUrl(), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let data: unknown = {};
  if (text.trim()) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: 'Respons server autentikasi tidak valid.' };
    }
  }
  return { status: res.status, data: data as T };
}

async function applySession(session?: SupabaseSessionPayload | null): Promise<void> {
  if (!session?.access_token || !session?.refresh_token) return;
  const supabase = requireSupabaseClient();
  await supabase.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
}

export async function getCurrentAccessToken(): Promise<string> {
  const supabase = requireSupabaseClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || '';
}

export function mapDbProfileRow(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id ?? ''),
    username: String(row.username ?? ''),
    fullName: String(row.full_name ?? row.fullName ?? ''),
    role: row.role === 'admin' ? 'admin' : 'user',
    status:
      row.status === 'approved' ||
      row.status === 'rejected' ||
      row.status === 'disabled'
        ? row.status
        : 'pending',
    failedLoginAttempts: Number(row.failed_login_attempts ?? row.failedLoginAttempts ?? 0) || 0,
    isLocked: Boolean(row.is_locked ?? row.isLocked),
    lockedAt: typeof (row.locked_at ?? row.lockedAt) === 'string' ? String(row.locked_at ?? row.lockedAt) : null,
    mustChangePassword: Boolean(row.must_change_password ?? row.mustChangePassword),
    approvedAt: typeof (row.approved_at ?? row.approvedAt) === 'string' ? String(row.approved_at ?? row.approvedAt) : null,
    approvedBy: typeof (row.approved_by ?? row.approvedBy) === 'string' ? String(row.approved_by ?? row.approvedBy) : null,
    createdAt: String(row.created_at ?? row.createdAt ?? ''),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? ''),
  };
}

export async function fetchCurrentProfile(userId?: string): Promise<UserProfile | null> {
  const supabase = requireSupabaseClient();
  let targetId = userId;
  if (!targetId) {
    const { data: userData } = await supabase.auth.getUser();
    targetId = userData.user?.id;
  }
  if (!targetId) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', targetId)
    .maybeSingle();

  if (error || !data) return null;
  return mapDbProfileRow(data as Record<string, unknown>);
}

export async function registerUser(
  username: string,
  fullName: string,
  password: string
): Promise<RegisterResult> {
  const { data } = await callAuthGateway<RegisterResult>({
    action: 'register',
    username,
    fullName,
    password,
  });

  if (data.ok && data.autoApproved && data.session) {
    await applySession(data.session);
  }
  return data;
}

export async function loginUser(username: string, password: string): Promise<LoginResult> {
  const { data } = await callAuthGateway<LoginResult>({
    action: 'login',
    username,
    password,
  });

  if (data.ok && data.session) {
    await applySession(data.session);
  }
  return data;
}

export async function requestPasswordReset(username: string): Promise<{ ok: boolean; message?: string; error?: string }> {
  const { data } = await callAuthGateway<{ ok: boolean; message?: string; error?: string }>({
    action: 'forgot_password',
    username,
  });
  return data;
}

export async function completeTempPasswordChange(
  newPassword: string
): Promise<{ ok: boolean; profile?: UserProfile; error?: string }> {
  const token = await getCurrentAccessToken();
  if (!token) {
    return { ok: false, error: 'Sesi login tidak ditemukan. Silakan masuk ulang.' };
  }
  const { data } = await callAuthGateway<{
    ok: boolean;
    session?: SupabaseSessionPayload | null;
    profile?: UserProfile;
    error?: string;
  }>(
    {
      action: 'complete_temp_password_change',
      newPassword,
    },
    token
  );
  if (data.ok && data.session) {
    await applySession(data.session);
  }
  return data;
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; profile?: UserProfile; error?: string }> {
  const token = await getCurrentAccessToken();
  if (!token) {
    return { ok: false, error: 'Sesi login tidak ditemukan. Silakan masuk ulang.' };
  }
  const { data } = await callAuthGateway<{
    ok: boolean;
    session?: SupabaseSessionPayload | null;
    profile?: UserProfile;
    error?: string;
  }>(
    {
      action: 'change_own_password',
      currentPassword,
      newPassword,
    },
    token
  );
  if (data.ok && data.session) {
    await applySession(data.session);
  }
  return data;
}

export async function updateOwnFullName(fullName: string): Promise<UserProfile> {
  const check = validateFullName(fullName);
  if (!check.valid) {
    throw new Error(check.error || 'Nama lengkap tidak valid.');
  }
  const supabase = requireSupabaseClient();
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: check.normalized,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userData.user.id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Gagal memperbarui nama lengkap.');
  }
  return mapDbProfileRow(data as Record<string, unknown>);
}

export async function signOutUser(): Promise<void> {
  try {
    const supabase = requireSupabaseClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore errors during sign-out cleanup
  }
}

export async function adminListUsers(): Promise<AdminManagedUser[]> {
  const token = await getCurrentAccessToken();
  if (!token) {
    throw new Error('Sesi login tidak ditemukan.');
  }
  const { data } = await callAuthGateway<{
    ok: boolean;
    users?: AdminManagedUser[];
    error?: string;
  }>({ action: 'admin_list_users' }, token);

  if (!data.ok || !Array.isArray(data.users)) {
    throw new Error(data.error || 'Gagal memuat daftar pengguna.');
  }
  return data.users;
}

export async function adminUpdateUser(
  targetUserId: string,
  operation: AdminUserOperation,
  role?: UserRole
): Promise<{
  user?: AdminManagedUser;
  tempPassword?: string;
  tempPasswordExpiresAt?: string;
}> {
  const token = await getCurrentAccessToken();
  if (!token) {
    throw new Error('Sesi login tidak ditemukan.');
  }
  const { data } = await callAuthGateway<{
    ok: boolean;
    user?: AdminManagedUser;
    tempPassword?: string;
    tempPasswordExpiresAt?: string;
    error?: string;
  }>(
    {
      action: 'admin_update_user',
      targetUserId,
      operation,
      ...(role ? { role } : {}),
    },
    token
  );
  if (!data.ok) {
    throw new Error(data.error || 'Gagal memperbarui data pengguna.');
  }
  return {
    user: data.user,
    tempPassword: data.tempPassword,
    tempPasswordExpiresAt: data.tempPasswordExpiresAt,
  };
}

export async function adminDeleteUser(targetUserId: string): Promise<void> {
  const token = await getCurrentAccessToken();
  if (!token) {
    throw new Error('Sesi login tidak ditemukan.');
  }
  const { data } = await callAuthGateway<{
    ok: boolean;
    error?: string;
  }>(
    {
      action: 'admin_delete_user',
      targetUserId,
    },
    token
  );
  if (!data.ok) {
    throw new Error(data.error || 'Gagal menghapus akun pengguna.');
  }
}
