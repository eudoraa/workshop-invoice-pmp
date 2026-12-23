import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Shield,
  Trash2,
  Unlock,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { AdminManagedUser, AdminUserOperation, UserProfile, UserRole } from '../types/auth';
import { adminDeleteUser, adminListUsers, adminUpdateUser } from '../utils/authService';

interface AdminUsersViewProps {
  currentUser: UserProfile;
  onUsersCountUpdate?: (counts: { pending: number; locked: number; resets: number }) => void;
}

type UserFilter = 'ALL' | 'PENDING' | 'LOCKED' | 'RESET' | 'APPROVED' | 'INACTIVE';

function formatShortDateTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  currentUser,
  onUsersCountUpdate,
}) => {
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [noticeMessage, setNoticeMessage] = useState<string>('');
  const [filter, setFilter] = useState<UserFilter>('ALL');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminManagedUser | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const list = await adminListUsers();
      setUsers(list);
      onUsersCountUpdate?.({
        pending: list.filter((u) => u.status === 'pending').length,
        locked: list.filter((u) => u.isLocked).length,
        resets: list.filter((u) => Boolean(u.tempPassword)).length,
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setIsLoading(false);
    }
  }, [onUsersCountUpdate]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!noticeMessage) return;
    const t = window.setTimeout(() => setNoticeMessage(''), 4000);
    return () => window.clearTimeout(t);
  }, [noticeMessage]);

  const counts = useMemo(() => {
    return {
      total: users.length,
      pending: users.filter((u) => u.status === 'pending').length,
      locked: users.filter((u) => u.isLocked).length,
      resets: users.filter((u) => Boolean(u.tempPassword)).length,
      activeAdmins: users.filter((u) => u.role === 'admin' && u.status === 'approved' && !u.isLocked).length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (filter === 'PENDING') return u.status === 'pending';
      if (filter === 'LOCKED') return u.isLocked;
      if (filter === 'RESET') return Boolean(u.tempPassword);
      if (filter === 'APPROVED') return u.status === 'approved' && !u.isLocked;
      if (filter === 'INACTIVE') return u.status === 'disabled' || u.status === 'rejected';
      return true;
    });
  }, [users, filter]);

  const runAction = async (
    target: AdminManagedUser,
    operation: AdminUserOperation,
    successText: string,
    role?: UserRole
  ) => {
    setBusyUserId(target.id);
    setErrorMessage('');
    try {
      await adminUpdateUser(target.id, operation, role);
      setNoticeMessage(successText);
      await loadUsers();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memperbarui akun pengguna.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCopyTempPassword = async (user: AdminManagedUser) => {
    if (!user.tempPassword) return;
    try {
      await navigator.clipboard.writeText(user.tempPassword);
      setCopiedUserId(user.id);
      window.setTimeout(() => setCopiedUserId(null), 2000);
    } catch {
      setErrorMessage('Gagal menyalin password sementara. Silakan salin manual.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setErrorMessage('');
    try {
      await adminDeleteUser(deleteTarget.id);
      setNoticeMessage(`Akun @${deleteTarget.username} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadUsers();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto" data-testid="admin-users-view">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="pmp-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Total Pengguna</span>
            <Users className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {counts.total}
          </div>
        </div>

        <div className="pmp-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>Menunggu Persetujuan</span>
            <UserCheck className="w-4 h-4 text-amber-600" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-900">
            {counts.pending}
          </div>
        </div>

        <div className="pmp-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-red-700">
            <span>Akun Terkunci</span>
            <Lock className="w-4 h-4 text-red-600" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-red-800">
            {counts.locked}
          </div>
        </div>

        <div className="pmp-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-blue-800">
            <span>Reset Password Aktif</span>
            <KeyRound className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-950">
            {counts.resets}
          </div>
        </div>
      </div>

      {/* Notices */}
      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {noticeMessage && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-800"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{noticeMessage}</span>
        </div>
      )}

      {/* Filter & Refresh Toolbar */}
      <div className="pmp-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter Pengguna">
          {(
            [
              { id: 'ALL', label: `Semua (${counts.total})` },
              { id: 'PENDING', label: `Menunggu (${counts.pending})` },
              { id: 'LOCKED', label: `Terkunci (${counts.locked})` },
              { id: 'RESET', label: `Reset Password (${counts.resets})` },
              { id: 'APPROVED', label: 'Aktif' },
              { id: 'INACTIVE', label: 'Nonaktif / Ditolak' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              aria-pressed={filter === tab.id}
              className={`px-3 py-1.5 min-h-[40px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#1E3A5F] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={loadUsers}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-0 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Table */}
      <div className="pmp-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-900">
            Daftar Akun Pengguna &amp; Password Sementara
          </div>
          <div className="text-[11px] text-slate-500">
            Berikan password sementara secara langsung kepada user yang mengajukan reset.
          </div>
        </div>

        {isLoading && users.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
            <span>Memuat daftar akun pengguna...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Tidak ada pengguna pada kategori filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-600">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Pengguna</th>
                  <th className="py-3 px-3 whitespace-nowrap">Peran &amp; Status</th>
                  <th className="py-3 px-3 whitespace-nowrap">Password Sementara</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Aksi Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredUsers.map((user) => {
                  const isSelf = user.id === currentUser.id;
                  const isTargetActiveAdmin =
                    user.role === 'admin' && user.status === 'approved' && !user.isLocked;
                  const isProtectedAdmin = isSelf || (isTargetActiveAdmin && counts.activeAdmins <= 1);
                  const isBusy = busyUserId === user.id;

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* User Info */}
                      <td className="py-3.5 pl-5 pr-3 align-top">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{user.fullName}</span>
                          {isSelf && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold">
                              Anda
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-600 mt-0.5">
                          @{user.username}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Daftar: {formatShortDateTime(user.createdAt)}
                        </div>
                      </td>

                      {/* Role & Status */}
                      <td className="py-3.5 px-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                              user.role === 'admin'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-100 text-slate-700 border-slate-300'
                            }`}
                          >
                            <Shield className="w-3 h-3" aria-hidden="true" />
                            <span>{user.role === 'admin' ? 'Admin' : 'User'}</span>
                          </span>

                          {user.status === 'pending' && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              Menunggu Persetujuan
                            </span>
                          )}
                          {user.status === 'approved' && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Aktif
                            </span>
                          )}
                          {user.status === 'rejected' && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                              Ditolak
                            </span>
                          )}
                          {user.status === 'disabled' && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                              Nonaktif
                            </span>
                          )}
                          {user.isLocked && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 border border-red-300">
                              <Lock className="w-3 h-3" aria-hidden="true" />
                              <span>Terkunci ({user.failedLoginAttempts}x)</span>
                            </span>
                          )}
                          {user.mustChangePassword && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200">
                              Wajib Ganti Password
                            </span>
                          )}
                        </div>
                        {!user.isLocked && user.failedLoginAttempts > 0 && (
                          <div className="text-[11px] text-amber-700 mt-1">
                            Gagal login: {user.failedLoginAttempts}/3
                          </div>
                        )}
                      </td>

                      {/* Temporary Password */}
                      <td className="py-3.5 px-3 align-top">
                        {user.tempPassword ? (
                          <div className="space-y-1.5">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200">
                              <span
                                className="font-mono font-bold text-xs text-blue-950 tracking-wider select-all"
                                data-testid={`temp-password-${user.username}`}
                              >
                                {user.tempPassword}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyTempPassword(user)}
                                title="Salin Password Sementara"
                                className="p-1 rounded hover:bg-blue-100 text-blue-700 cursor-pointer"
                              >
                                {copiedUserId === user.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Berlaku s/d {formatShortDateTime(user.tempPasswordExpiresAt)}
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(
                                  user,
                                  'clear_temp_password',
                                  `Password sementara untuk @${user.username} dibatalkan.`
                                )
                              }
                              className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              Batalkan Kode
                            </button>
                          </div>
                        ) : user.status === 'approved' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runAction(
                                user,
                                'generate_temp_password',
                                `Password sementara baru dibuat untuk @${user.username}.`
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#1E3A5F] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <KeyRound className="w-3 h-3" aria-hidden="true" />
                            <span>Buat Password Sementara</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">-</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 pl-3 pr-5 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {user.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runAction(
                                    user,
                                    'approve',
                                    `Akun @${user.username} telah disetujui dan aktif.`
                                  )
                                }
                                data-testid={`approve-user-${user.username}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <UserCheck className="w-3 h-3" aria-hidden="true" />
                                <span>Setujui</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runAction(
                                    user,
                                    'reject',
                                    `Pendaftaran akun @${user.username} ditolak.`
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <UserX className="w-3 h-3" aria-hidden="true" />
                                <span>Tolak</span>
                              </button>
                            </>
                          )}

                          {user.isLocked && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(
                                  user,
                                  'unlock',
                                  `Kunci akun @${user.username} telah dibuka.`
                                )
                              }
                              data-testid={`unlock-user-${user.username}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 bg-amber-200 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Unlock className="w-3 h-3" aria-hidden="true" />
                              <span>Buka Kunci</span>
                            </button>
                          )}

                          {user.status === 'approved' && !isProtectedAdmin && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runAction(
                                    user,
                                    'set_role',
                                    `Peran @${user.username} diubah menjadi ${
                                      user.role === 'admin' ? 'User' : 'Admin'
                                    }.`,
                                    user.role === 'admin' ? 'user' : 'admin'
                                  )
                                }
                                className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {user.role === 'admin' ? 'Jadikan User' : 'Jadikan Admin'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  runAction(
                                    user,
                                    'disable',
                                    `Akun @${user.username} telah dinonaktifkan.`
                                  )
                                }
                                className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Nonaktifkan
                              </button>
                            </>
                          )}

                          {(user.status === 'disabled' || user.status === 'rejected') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runAction(
                                  user,
                                  'enable',
                                  `Akun @${user.username} diaktifkan kembali.`
                                )
                              }
                              className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Aktifkan
                            </button>
                          )}

                          {!isProtectedAdmin && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget(user)}
                              title={`Hapus akun @${user.username}`}
                              aria-label={`Hapus akun @${user.username}`}
                              className="p-1.5 text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6">
            <h2 className="text-base font-bold text-slate-900">Hapus Akun Pengguna?</h2>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Akun <strong>{deleteTarget.fullName}</strong> (
              <span className="font-mono">@{deleteTarget.username}</span>) akan dihapus permanen.
              Data invoice yang sudah dibuat tidak akan ikut terhapus.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{isDeleting ? 'Menghapus...' : 'Ya, Hapus'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
