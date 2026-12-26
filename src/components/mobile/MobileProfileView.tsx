import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Save,
  Shield,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import { UserProfile } from '../../types/auth';
import { SheetsConnectionStatus } from '../../types/invoice';
import {
  changeOwnPassword,
  updateOwnFullName,
  validateFullName,
  validatePassword,
} from '../../utils/authService';
import { usePwaInstall } from '../../hooks/usePwaInstall';

interface MobileProfileViewProps {
  profile: UserProfile;
  sheetsStatus: SheetsConnectionStatus;
  archivedCount: number;
  adminBadgeCount: number;
  onProfileUpdated: (profile: UserProfile) => void;
  onRefreshCloud: () => void;
  onOpenAdminUsers: () => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
}

export const MobileProfileView: React.FC<MobileProfileViewProps> = ({
  profile,
  sheetsStatus,
  archivedCount,
  adminBadgeCount,
  onProfileUpdated,
  onRefreshCloud,
  onOpenAdminUsers,
  onSignOut,
  onNotify,
}) => {
  const { canPromptInstall, isStandalone, isIos, promptInstall } = usePwaInstall();
  const [showManualInstallGuide, setShowManualInstallGuide] = useState(false);

  const [fullNameInput, setFullNameInput] = useState(profile.fullName);
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameError, setNameError] = useState('');
  const [nameSuccess, setNameSuccess] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');

  const isAdmin = profile.role === 'admin';
  const isCloudOk = sheetsStatus === 'ok';

  const handleInstallShortcut = async () => {
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        onNotify('Shortcut PMP App dipasang ke Layar Utama.');
      }
      return;
    }
    setShowManualInstallGuide((prev) => !prev);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameError('');
    setNameSuccess('');
    const check = validateFullName(fullNameInput);
    if (!check.valid) {
      setNameError(check.error || 'Nama lengkap tidak valid.');
      return;
    }
    setIsSavingName(true);
    try {
      const updated = await updateOwnFullName(check.normalized);
      onProfileUpdated(updated);
      setFullNameInput(updated.fullName);
      setNameSuccess('Nama lengkap berhasil diperbarui.');
    } catch (err: unknown) {
      setNameError(err instanceof Error ? err.message : 'Gagal memperbarui nama lengkap.');
    } finally {
      setIsSavingName(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');
    if (!currentPassword) {
      setPassError('Password saat ini wajib diisi.');
      return;
    }
    const check = validatePassword(newPassword);
    if (!check.valid) {
      setPassError(check.error || 'Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('Konfirmasi password baru tidak sama.');
      return;
    }

    setIsSavingPassword(true);
    try {
      const res = await changeOwnPassword(currentPassword, newPassword);
      if (!res.ok) {
        setPassError(res.error || 'Gagal mengganti password.');
        return;
      }
      if (res.profile) onProfileUpdated(res.profile);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPassSuccess('Password akun berhasil diubah.');
    } catch (err: unknown) {
      setPassError(err instanceof Error ? err.message : 'Gagal mengganti password.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <div className="space-y-3.5 m-view-enter" data-testid="mobile-profile-view">
      <div className="pt-1">
        <h1 className="text-[20px] font-bold tracking-tight" style={{ color: 'var(--m-text-primary)' }}>
          Profil &amp; Sistem
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--m-text-muted)' }}>
          Akun, shortcut HP, status cloud &amp; pengaturan
        </p>
      </div>

      {/* Account Identity Card */}
      <section className="m-card p-4 flex items-center gap-3.5">
        <div
          className="w-13 h-13 rounded-2xl flex items-center justify-center text-base font-bold shrink-0"
          style={{
            backgroundColor: 'var(--m-accent-primary)',
            color: 'var(--m-accent-on-primary)',
          }}
        >
          {(profile.fullName || profile.username).slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold truncate" style={{ color: 'var(--m-text-primary)' }}>
            {profile.fullName}
          </div>
          <div className="text-xs font-mono truncate" style={{ color: 'var(--m-text-muted)' }}>
            @{profile.username}
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold"
              style={{
                backgroundColor: 'var(--m-badge-gofleet-bg)',
                color: 'var(--m-badge-gofleet-text)',
              }}
            >
              <Shield className="w-3 h-3" aria-hidden="true" />
              <span>{isAdmin ? 'Admin' : 'User'}</span>
            </span>
            <span
              className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold"
              style={{
                backgroundColor: 'var(--m-badge-success-bg)',
                color: 'var(--m-badge-success-text)',
              }}
            >
              Aktif
            </span>
          </div>
        </div>
      </section>

      {/* PWA Shortcut / Install App Card */}
      <section className="m-card p-4 space-y-3" data-testid="mobile-pwa-install-card">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--m-accent-soft)',
                color: 'var(--m-accent-text)',
              }}
            >
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                Shortcut Aplikasi di HP
              </div>
              <div className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
                {isStandalone
                  ? 'Sudah berjalan sebagai aplikasi layar utama'
                  : 'Tambahkan ikon PMP App ke layar utama HP'}
              </div>
            </div>
          </div>

          {isStandalone ? (
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0"
              style={{
                backgroundColor: 'var(--m-badge-success-bg)',
                color: 'var(--m-badge-success-text)',
              }}
            >
              Terpasang
            </span>
          ) : (
            <button
              type="button"
              onClick={handleInstallShortcut}
              className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold shrink-0 inline-flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--m-accent-primary)',
                color: 'var(--m-accent-on-primary)',
              }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{canPromptInstall ? 'Pasang' : 'Cara Pasang'}</span>
            </button>
          )}
        </div>

        {showManualInstallGuide && !isStandalone && (
          <div
            className="p-3 rounded-xl text-xs space-y-1.5 leading-relaxed"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              color: 'var(--m-text-secondary)',
            }}
          >
            {isIos ? (
              <>
                <div className="font-bold" style={{ color: 'var(--m-text-primary)' }}>
                  Panduan iPhone / Safari:
                </div>
                <div>1. Ketuk tombol <strong>Bagikan (Share)</strong> di bar bawah Safari.</div>
                <div>2. Pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>, lalu ketuk <strong>Tambah</strong>.</div>
              </>
            ) : (
              <>
                <div className="font-bold" style={{ color: 'var(--m-text-primary)' }}>
                  Panduan Android / Chrome:
                </div>
                <div>1. Ketuk menu <strong>titik tiga (⋮)</strong> di kanan atas browser.</div>
                <div>2. Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>.</div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Cloud / Google Sheets Status Card */}
      <section className="m-card p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: isCloudOk
                ? 'var(--m-badge-success-bg)'
                : 'var(--m-badge-danger-bg)',
              color: isCloudOk
                ? 'var(--m-badge-success-text)'
                : 'var(--m-badge-danger-text)',
            }}
          >
            {isCloudOk ? (
              <Cloud className="w-5 h-5" aria-hidden="true" />
            ) : (
              <CloudOff className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
              {isCloudOk ? 'Sheets / Cloud: OK' : 'Sheets / Cloud: Offline'}
            </div>
            <div className="text-[11.5px] tabular-nums" style={{ color: 'var(--m-text-muted)' }}>
              {archivedCount} dokumen tersinkronisasi
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefreshCloud}
          className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold shrink-0 inline-flex items-center gap-1.5"
          style={{
            backgroundColor: 'var(--m-bg-subtle)',
            color: 'var(--m-text-primary)',
          }}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sinkron</span>
        </button>
      </section>

      {/* Role-Gated Admin Users Management */}
      {isAdmin && (
        <button
          type="button"
          onClick={onOpenAdminUsers}
          data-testid="mobile-profile-admin-btn"
          className="w-full m-card p-4 flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.985]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--m-badge-warning-bg)',
                color: 'var(--m-badge-warning-text)',
              }}
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                Manajemen User
              </div>
              <div className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
                Persetujuan akun, reset password &amp; buka kunci
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {adminBadgeCount > 0 && (
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
                style={{
                  backgroundColor: 'var(--m-badge-warning-bg)',
                  color: 'var(--m-badge-warning-text)',
                }}
              >
                {adminBadgeCount}
              </span>
            )}
            <span className="text-base" style={{ color: 'var(--m-text-muted)' }}>
              ›
            </span>
          </div>
        </button>
      )}

      {/* Edit Full Name */}
      <form onSubmit={handleSaveName} className="m-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--m-text-primary)' }}>
          <User className="w-4 h-4" style={{ color: 'var(--m-accent-text)' }} aria-hidden="true" />
          <span>Informasi Profil</span>
        </div>

        <div>
          <label
            htmlFor="mobile-profile-fullname"
            className="block text-xs font-semibold mb-1"
            style={{ color: 'var(--m-text-secondary)' }}
          >
            Nama Lengkap
          </label>
          <input
            id="mobile-profile-fullname"
            type="text"
            value={fullNameInput}
            onChange={(e) => setFullNameInput(e.target.value)}
            disabled={isSavingName}
            className="w-full min-h-[44px] px-3.5 rounded-xl text-sm outline-none"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              border: '1px solid var(--m-border-hairline)',
              color: 'var(--m-text-primary)',
            }}
          />
        </div>

        {nameError && (
          <div
            className="p-2.5 rounded-xl text-xs flex items-center gap-2"
            style={{ backgroundColor: 'var(--m-badge-danger-bg)', color: 'var(--m-badge-danger-text)' }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{nameError}</span>
          </div>
        )}
        {nameSuccess && (
          <div
            className="p-2.5 rounded-xl text-xs flex items-center gap-2"
            style={{ backgroundColor: 'var(--m-badge-success-bg)', color: 'var(--m-badge-success-text)' }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{nameSuccess}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSavingName}
          className="min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
          style={{
            backgroundColor: 'var(--m-accent-primary)',
            color: 'var(--m-accent-on-primary)',
          }}
        >
          {isSavingName ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>Simpan Perubahan</span>
        </button>
      </form>

      {/* Change Password */}
      <form onSubmit={handleSavePassword} className="m-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--m-text-primary)' }}>
          <KeyRound className="w-4 h-4" style={{ color: 'var(--m-accent-text)' }} aria-hidden="true" />
          <span>Ganti Password</span>
        </div>

        <div>
          <label
            htmlFor="mobile-current-pw"
            className="block text-xs font-semibold mb-1"
            style={{ color: 'var(--m-text-secondary)' }}
          >
            Password Saat Ini
          </label>
          <div className="relative">
            <input
              id="mobile-current-pw"
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={isSavingPassword}
              autoComplete="current-password"
              className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl text-sm outline-none"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-hairline)',
                color: 'var(--m-text-primary)',
              }}
            />
            <button
              type="button"
              onClick={() => setShowCurrent((p) => !p)}
              aria-label="Lihat password saat ini"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2"
              style={{ color: 'var(--m-text-muted)' }}
            >
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="mobile-new-pw"
            className="block text-xs font-semibold mb-1"
            style={{ color: 'var(--m-text-secondary)' }}
          >
            Password Baru
          </label>
          <div className="relative">
            <input
              id="mobile-new-pw"
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              disabled={isSavingPassword}
              autoComplete="new-password"
              className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl text-sm outline-none"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-hairline)',
                color: 'var(--m-text-primary)',
              }}
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              aria-label="Lihat password baru"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2"
              style={{ color: 'var(--m-text-muted)' }}
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="mobile-confirm-pw"
            className="block text-xs font-semibold mb-1"
            style={{ color: 'var(--m-text-secondary)' }}
          >
            Konfirmasi Password Baru
          </label>
          <input
            id="mobile-confirm-pw"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Ulangi password baru"
            disabled={isSavingPassword}
            autoComplete="new-password"
            className="w-full min-h-[44px] px-3.5 rounded-xl text-sm outline-none"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              border: '1px solid var(--m-border-hairline)',
              color: 'var(--m-text-primary)',
            }}
          />
        </div>

        {passError && (
          <div
            className="p-2.5 rounded-xl text-xs flex items-center gap-2"
            style={{ backgroundColor: 'var(--m-badge-danger-bg)', color: 'var(--m-badge-danger-text)' }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{passError}</span>
          </div>
        )}
        {passSuccess && (
          <div
            className="p-2.5 rounded-xl text-xs flex items-center gap-2"
            style={{ backgroundColor: 'var(--m-badge-success-bg)', color: 'var(--m-badge-success-text)' }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{passSuccess}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSavingPassword}
          className="min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
          style={{
            backgroundColor: 'var(--m-excel-bg)',
            color: 'var(--m-excel-text)',
          }}
        >
          {isSavingPassword ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
          <span>Perbarui Password</span>
        </button>
      </form>

      {/* Sign Out */}
      <button
        type="button"
        onClick={onSignOut}
        data-testid="mobile-profile-logout-btn"
        className="w-full min-h-[46px] rounded-[14px] text-xs font-bold inline-flex items-center justify-center gap-2"
        style={{
          backgroundColor: 'var(--m-badge-danger-bg)',
          color: 'var(--m-badge-danger-text)',
        }}
      >
        <LogOut className="w-4 h-4" aria-hidden="true" />
        <span>Keluar dari Akun</span>
      </button>
    </div>
  );
};
