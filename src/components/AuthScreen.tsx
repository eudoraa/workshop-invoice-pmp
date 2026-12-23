import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { UserProfile } from '../types/auth';
import {
  completeTempPasswordChange,
  loginUser,
  registerUser,
  requestPasswordReset,
  validateFullName,
  validatePassword,
  validateUsername,
} from '../utils/authService';

type AuthMode = 'LOGIN' | 'REGISTER' | 'FORGOT' | 'FORCE_CHANGE_PASSWORD';

interface AuthScreenProps {
  initialMode?: 'LOGIN' | 'FORCE_CHANGE_PASSWORD';
  forcedProfile?: UserProfile | null;
  statusBanner?: string;
  onAuthenticated: (profile: UserProfile, requiresPasswordChange: boolean) => void;
  onPasswordChangeComplete?: (profile: UserProfile) => void;
  onSignOut?: () => void;
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  testId?: string;
}

const PasswordField: React.FC<PasswordFieldProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder = 'Masukkan password',
  autoComplete = 'current-password',
  disabled = false,
  testId,
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          data-testid={testId}
          className="w-full pl-3.5 pr-11 py-2.5 min-h-[44px] text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none transition-colors disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Sembunyikan password' : 'Lihat password'}
          data-testid={testId ? `${testId}-toggle` : undefined}
          disabled={disabled}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors cursor-pointer"
        >
          {visible ? (
            <EyeOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Eye className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
};

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode = 'LOGIN',
  forcedProfile = null,
  statusBanner = '',
  onAuthenticated,
  onPasswordChangeComplete,
  onSignOut,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [errorCode, setErrorCode] = useState<string>('');
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [successMessage, setSuccessMessage] = useState<string>('');

  const resetMessages = () => {
    setErrorMessage('');
    setErrorCode('');
    setRemainingAttempts(null);
    setSuccessMessage('');
  };

  const switchMode = (next: AuthMode) => {
    resetMessages();
    setPassword('');
    setConfirmPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setMode(next);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMessage('Password atau username tidak sesuai');
      setErrorCode('INVALID_CREDENTIALS');
      setPassword('');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await loginUser(cleanUser, password);
      if (!result.ok || !result.profile) {
        // Exact rule: clear password field, keep username populated
        setPassword('');
        setErrorCode(result.code || 'INVALID_CREDENTIALS');
        setErrorMessage(result.error || 'Password atau username tidak sesuai');
        setRemainingAttempts(
          typeof result.remainingAttempts === 'number' ? result.remainingAttempts : null
        );
        return;
      }

      if (result.requiresPasswordChange) {
        setPassword('');
        onAuthenticated(result.profile, true);
        setMode('FORCE_CHANGE_PASSWORD');
        return;
      }

      onAuthenticated(result.profile, false);
    } catch (err: unknown) {
      setPassword('');
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghubungi server autentikasi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const userCheck = validateUsername(username);
    if (!userCheck.valid) {
      setErrorMessage(userCheck.error || 'Username tidak valid.');
      return;
    }
    const nameCheck = validateFullName(fullName);
    if (!nameCheck.valid) {
      setErrorMessage(nameCheck.error || 'Nama lengkap tidak valid.');
      return;
    }
    const passCheck = validatePassword(password);
    if (!passCheck.valid) {
      setErrorMessage(passCheck.error || 'Password tidak valid.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Konfirmasi password tidak sama.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await registerUser(userCheck.normalized, nameCheck.normalized, password);
      if (!result.ok || !result.profile) {
        setErrorMessage(result.error || 'Gagal mendaftarkan akun baru.');
        return;
      }

      if (result.autoApproved) {
        onAuthenticated(result.profile, false);
        return;
      }

      setPassword('');
      setConfirmPassword('');
      setFullName('');
      setSuccessMessage(
        `Pendaftaran berhasil untuk username "${result.profile.username}". Akun Anda menunggu persetujuan Admin sebelum dapat masuk.`
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghubungi server autentikasi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const cleanUser = username.trim();
    if (!cleanUser) {
      setErrorMessage('Masukkan username Anda terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await requestPasswordReset(cleanUser);
      if (!result.ok) {
        setErrorMessage(result.error || 'Gagal mengirim permintaan reset password.');
        return;
      }
      setSuccessMessage(
        'Permintaan reset password diterima. Sistem telah membuat password sementara yang hanya dapat dilihat di Dashboard Admin. Silakan hubungi Admin untuk mendapatkan password sementara tersebut.'
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghubungi server autentikasi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForceChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const passCheck = validatePassword(newPassword);
    if (!passCheck.valid) {
      setErrorMessage(passCheck.error || 'Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('Konfirmasi password baru tidak sama.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await completeTempPasswordChange(newPassword);
      if (!result.ok || !result.profile) {
        setErrorMessage(result.error || 'Gagal menyimpan password baru.');
        return;
      }
      setNewPassword('');
      setConfirmNewPassword('');
      if (onPasswordChangeComplete) {
        onPasswordChangeComplete(result.profile);
      } else {
        onAuthenticated(result.profile, false);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghubungi server autentikasi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLockedError = errorCode === 'ACCOUNT_LOCKED';
  const activeMode = initialMode === 'FORCE_CHANGE_PASSWORD' ? 'FORCE_CHANGE_PASSWORD' : mode;

  return (
    <div
      className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-4 sm:p-6"
      data-testid="auth-screen"
    >
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
          {/* Brand Header */}
          <div className="bg-[#0F172A] px-6 py-6 text-white">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#1E3A5F] border border-white/15 flex items-center justify-center shrink-0">
                <Wrench className="w-5 h-5 text-[#EAE0CF]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm font-bold tracking-tight text-white leading-snug">
                  CV PERKASA MANDIRI PUTRA
                </h1>
                <p className="text-xs text-[#B7CDD9] mt-0.5">
                  Workshop Invoice System
                </p>
              </div>
            </div>
          </div>

          {/* Mode Tabs (Login / Daftar) */}
          {(activeMode === 'LOGIN' || activeMode === 'REGISTER') && (
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => switchMode('LOGIN')}
                data-testid="auth-tab-login"
                className={`py-3 text-xs font-bold transition-colors cursor-pointer ${
                  activeMode === 'LOGIN'
                    ? 'bg-white text-[#0F172A] border-b-2 border-[#1E3A5F]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => switchMode('REGISTER')}
                data-testid="auth-tab-register"
                className={`py-3 text-xs font-bold transition-colors cursor-pointer ${
                  activeMode === 'REGISTER'
                    ? 'bg-white text-[#0F172A] border-b-2 border-[#1E3A5F]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Daftar Akun
              </button>
            </div>
          )}

          {/* Body */}
          <div className="p-6 space-y-4">
            {statusBanner && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-900"
              >
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{statusBanner}</span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                data-testid="auth-error-message"
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                  isLockedError
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {isLockedError ? (
                  <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="space-y-1">
                  <div className="font-semibold leading-snug">{errorMessage}</div>
                  {!isLockedError && remainingAttempts !== null && remainingAttempts > 0 && (
                    <div className="text-[11px] font-medium text-red-600">
                      Sisa percobaan login sebelum akun terkunci otomatis:{' '}
                      <strong className="font-mono">{remainingAttempts}x</strong>
                    </div>
                  )}
                </div>
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                data-testid="auth-success-message"
                className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-800"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed">{successMessage}</span>
              </div>
            )}

            {/* LOGIN FORM */}
            {activeMode === 'LOGIN' && (
              <form onSubmit={handleLoginSubmit} className="space-y-4" data-testid="auth-login-form">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Masuk ke Sistem</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Gunakan username dan password akun Anda untuk mengakses dashboard.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username"
                    autoComplete="username"
                    autoCapitalize="none"
                    disabled={isSubmitting}
                    data-testid="auth-username-input"
                    className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none transition-colors disabled:opacity-60"
                  />
                </div>

                <PasswordField
                  id="login-password"
                  label="Password"
                  value={password}
                  onChange={setPassword}
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  testId="auth-password-input"
                />

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => switchMode('FORGOT')}
                    data-testid="auth-forgot-link"
                    className="text-xs font-semibold text-[#1E3A5F] hover:text-[#0F172A] hover:underline cursor-pointer"
                  >
                    Lupa password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-testid="auth-submit-login-btn"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-xl shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Memverifikasi...</span>
                    </>
                  ) : (
                    <span>Masuk</span>
                  )}
                </button>
              </form>
            )}

            {/* REGISTER FORM */}
            {activeMode === 'REGISTER' && (
              <form
                onSubmit={handleRegisterSubmit}
                className="space-y-4"
                data-testid="auth-register-form"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900">Daftar Akun Baru</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Akun pertama otomatis menjadi Admin. Akun berikutnya menunggu persetujuan Admin.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="reg-username"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Username
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: Bastian"
                    autoComplete="username"
                    autoCapitalize="none"
                    disabled={isSubmitting}
                    data-testid="auth-reg-username-input"
                    className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none transition-colors disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-fullname"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Bastian Mangatur Dabutar"
                    autoComplete="name"
                    disabled={isSubmitting}
                    data-testid="auth-reg-fullname-input"
                    className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none transition-colors disabled:opacity-60"
                  />
                </div>

                <PasswordField
                  id="reg-password"
                  label="Password"
                  value={password}
                  onChange={setPassword}
                  placeholder="Minimal 6 karakter"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  testId="auth-reg-password-input"
                />

                <PasswordField
                  id="reg-confirm-password"
                  label="Konfirmasi Password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder="Ulangi password"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  testId="auth-reg-confirm-input"
                />

                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-testid="auth-submit-register-btn"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Mendaftarkan...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                      <span>Daftar Akun</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* FORGOT PASSWORD FORM */}
            {activeMode === 'FORGOT' && (
              <form
                onSubmit={handleForgotSubmit}
                className="space-y-4"
                data-testid="auth-forgot-form"
              >
                <button
                  type="button"
                  onClick={() => switchMode('LOGIN')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Kembali ke Halaman Masuk</span>
                </button>

                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
                    <span>Lupa Password</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Masukkan username Anda. Sistem akan membuat password sementara yang hanya bisa
                    dilihat oleh Admin di Dashboard Admin untuk diberikan kepada Anda secara langsung.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="forgot-username"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Username
                  </label>
                  <input
                    id="forgot-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username akun Anda"
                    autoComplete="username"
                    autoCapitalize="none"
                    disabled={isSubmitting}
                    data-testid="auth-forgot-username-input"
                    className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none transition-colors disabled:opacity-60"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-testid="auth-submit-forgot-btn"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-xl shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Mengirim Permintaan...</span>
                    </>
                  ) : (
                    <span>Buat Password Sementara</span>
                  )}
                </button>
              </form>
            )}

            {/* FORCE CHANGE PASSWORD FORM */}
            {activeMode === 'FORCE_CHANGE_PASSWORD' && (
              <form
                onSubmit={handleForceChangeSubmit}
                className="space-y-4"
                data-testid="auth-force-change-form"
              >
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-2.5 text-xs text-blue-900">
                  <ShieldCheck className="w-4 h-4 text-[#1E3A5F] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-bold">Password Sementara Terverifikasi</div>
                    <p className="mt-0.5 leading-relaxed">
                      Halo <strong>{forcedProfile?.fullName || forcedProfile?.username || 'User'}</strong>,
                      demi keamanan silakan buat password baru sebelum masuk ke aplikasi.
                    </p>
                  </div>
                </div>

                <PasswordField
                  id="force-new-password"
                  label="Password Baru"
                  value={newPassword}
                  onChange={setNewPassword}
                  placeholder="Minimal 6 karakter"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  testId="auth-force-new-password-input"
                />

                <PasswordField
                  id="force-confirm-password"
                  label="Konfirmasi Password Baru"
                  value={confirmNewPassword}
                  onChange={setConfirmNewPassword}
                  placeholder="Ulangi password baru"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  testId="auth-force-confirm-input"
                />

                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-testid="auth-submit-force-change-btn"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Menyimpan Password...</span>
                    </>
                  ) : (
                    <span>Simpan Password Baru &amp; Masuk</span>
                  )}
                </button>

                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Keluar dan Ganti Akun</span>
                  </button>
                )}
              </form>
            )}
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-500 mt-4">
          Sistem Manajemen Invoice &amp; Tagihan · CV. Perkasa Mandiri Putra
        </p>
      </div>
    </div>
  );
};
