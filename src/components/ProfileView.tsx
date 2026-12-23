import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Save,
  Shield,
  User,
} from 'lucide-react';
import { UserProfile } from '../types/auth';
import {
  changeOwnPassword,
  updateOwnFullName,
  validateFullName,
  validatePassword,
} from '../utils/authService';

interface ProfileViewProps {
  profile: UserProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onSignOut: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  onProfileUpdated,
  onSignOut,
}) => {
  const [fullNameInput, setFullNameInput] = useState<string>(profile.fullName);
  const [isSavingName, setIsSavingName] = useState<boolean>(false);
  const [nameError, setNameError] = useState<string>('');
  const [nameSuccess, setNameSuccess] = useState<string>('');

  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showCurrent, setShowCurrent] = useState<boolean>(false);
  const [showNew, setShowNew] = useState<boolean>(false);
  const [showConfirm, setShowConfirm] = useState<boolean>(false);
  const [isSavingPassword, setIsSavingPassword] = useState<boolean>(false);
  const [passError, setPassError] = useState<string>('');
  const [passSuccess, setPassSuccess] = useState<string>('');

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
      if (res.profile) {
        onProfileUpdated(res.profile);
      }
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

  const joinedLabel = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '-';

  return (
    <div className="space-y-5 max-w-4xl mx-auto" data-testid="profile-view">
      {/* Account Summary Card */}
      <div className="pmp-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-[#1E3A5F] text-[#EAE0CF] flex items-center justify-center text-lg font-bold shrink-0">
            {(profile.fullName || profile.username).slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">{profile.fullName}</h2>
            <div className="font-mono text-xs text-slate-600 mt-0.5">@{profile.username}</div>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  profile.role === 'admin'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-100 text-slate-700 border-slate-300'
                }`}
              >
                <Shield className="w-3 h-3" aria-hidden="true" />
                <span>{profile.role === 'admin' ? 'Admin' : 'User'}</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                Aktif
              </span>
              <span className="text-[11px] text-slate-500">Terdaftar {joinedLabel}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Keluar</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Edit Full Name */}
        <form onSubmit={handleSaveName} className="pmp-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <User className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
            <span>Informasi Profil</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Username</label>
            <input
              type="text"
              value={profile.username}
              disabled
              className="w-full px-3.5 py-2.5 text-sm font-mono text-slate-500 bg-slate-100 border border-slate-200 rounded-xl cursor-not-allowed"
            />
          </div>

          <div>
            <label
              htmlFor="profile-fullname-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Nama Lengkap
            </label>
            <input
              id="profile-fullname-input"
              type="text"
              value={fullNameInput}
              onChange={(e) => setFullNameInput(e.target.value)}
              disabled={isSavingName}
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none"
            />
          </div>

          {nameError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{nameError}</span>
            </div>
          )}
          {nameSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{nameSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSavingName}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSavingName ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Simpan Perubahan</span>
          </button>
        </form>

        {/* Change Own Password */}
        <form onSubmit={handleSavePassword} className="pmp-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <KeyRound className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
            <span>Ganti Password</span>
          </div>

          <div>
            <label
              htmlFor="profile-current-password"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Password Saat Ini
            </label>
            <div className="relative">
              <input
                id="profile-current-password"
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={isSavingPassword}
                autoComplete="current-password"
                className="w-full pl-3.5 pr-11 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((prev) => !prev)}
                aria-label={showCurrent ? 'Sembunyikan password saat ini' : 'Lihat password saat ini'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-new-password"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Password Baru
            </label>
            <div className="relative">
              <input
                id="profile-new-password"
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                disabled={isSavingPassword}
                autoComplete="new-password"
                className="w-full pl-3.5 pr-11 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={showNew ? 'Sembunyikan password baru' : 'Lihat password baru'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-confirm-password"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Konfirmasi Password Baru
            </label>
            <div className="relative">
              <input
                id="profile-confirm-password"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
                disabled={isSavingPassword}
                autoComplete="new-password"
                className="w-full pl-3.5 pr-11 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/20 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? 'Sembunyikan konfirmasi password' : 'Lihat konfirmasi password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {passError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{passError}</span>
            </div>
          )}
          {passSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{passSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSavingPassword}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSavingPassword ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Perbarui Password</span>
          </button>
        </form>
      </div>
    </div>
  );
};
