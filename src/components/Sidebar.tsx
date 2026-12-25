import React, { useEffect } from 'react';
import {
  Archive,
  Calculator,
  ClipboardList,
  FileCheck2,
  FileText,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Stamp,
  UserCircle,
  Wrench,
  X,
} from 'lucide-react';
import { UserProfile } from '../types/auth';
import { ActivePage, SheetsConnectionStatus } from '../types/invoice';

interface SidebarProps {
  activePage: ActivePage;
  onSelectPage: (page: ActivePage) => void;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isMobileDrawerOpen: boolean;
  onCloseMobileDrawer: () => void;
  isCalculatorOpen: boolean;
  onToggleCalculatorDesktop: () => void;
  onOpenCalculatorMobile: () => void;
  activeClientName: string;
  archivedCount: number;
  sheetsStatus: SheetsConnectionStatus;
  currentUser: UserProfile;
  adminBadgeCount?: number;
  onSignOut: () => void;
  onRefreshCloud: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  isSidebarOpen,
  onToggleSidebar,
  isMobileDrawerOpen,
  onCloseMobileDrawer,
  isCalculatorOpen,
  onToggleCalculatorDesktop,
  onOpenCalculatorMobile,
  activeClientName,
  archivedCount,
  sheetsStatus,
  currentUser,
  adminBadgeCount = 0,
  onSignOut,
  onRefreshCloud,
}) => {
  const isCloudOk = sheetsStatus === 'ok';
  const isAdmin = currentUser.role === 'admin';

  useEffect(() => {
    if (!isMobileDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobileDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen, onCloseMobileDrawer]);

  const renderSidebarContent = (expanded: boolean, isMobile: boolean) => (
    <>
      {/* Top Header & Navigation */}
      <div>
        {/* Header Sidebar */}
        <div
          className={`border-b border-white/10 flex items-center ${
            expanded ? 'px-4 py-3.5 justify-between gap-2.5' : 'p-3 justify-center'
          }`}
        >
          {expanded ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onSelectPage('DASHBOARD');
                  if (isMobile) onCloseMobileDrawer();
                }}
                title="Buka Dashboard Operasional"
                aria-label="CV PERKASA MANDIRI PUTRA - Buka Dashboard"
                data-testid={isMobile ? 'mobile-sidebar-brand-btn' : 'sidebar-brand-btn'}
                className="flex items-center gap-2.5 min-w-0 text-left rounded-xl -m-1.5 p-1.5 hover:bg-white/8 transition-colors duration-200 cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-[#547792]/35 border border-white/15 flex items-center justify-center shrink-0 shadow-xs">
                  <Wrench className="w-4 h-4 text-[#EAE0CF]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold tracking-tight text-white leading-snug">
                    CV PERKASA MANDIRI PUTRA
                  </div>
                  <p className="text-[11px] text-[#B7CDD9] mt-0.5 truncate">
                    Workshop Invoice System
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={isMobile ? onCloseMobileDrawer : onToggleSidebar}
                aria-expanded={isMobile ? undefined : isSidebarOpen}
                aria-label={isMobile ? 'Tutup Menu Navigasi' : 'Tutup Sidebar'}
                title={isMobile ? 'Tutup Menu Navigasi' : 'Tutup Sidebar'}
                className="p-2 min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:p-1.5 flex items-center justify-center rounded-lg text-[#B7CDD9] hover:text-white hover:bg-white/10 transition-colors duration-200 shrink-0 cursor-pointer"
              >
                {isMobile ? (
                  <X className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-expanded={isSidebarOpen}
              aria-label="Buka Sidebar"
              title="Buka Sidebar"
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-[#EAE0CF] hover:text-white transition-colors duration-200 cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navigation Sections */}
        <nav
          className={expanded ? 'p-3.5 space-y-4' : 'p-2.5 space-y-3.5'}
          aria-label="Navigasi Utama"
        >
          {/* Standalone Top Menu: Dashboard */}
          <div className="pb-3.5 border-b border-white/10">
            <button
              type="button"
              onClick={() => {
                onSelectPage('DASHBOARD');
                if (isMobile) onCloseMobileDrawer();
              }}
              title="Dashboard"
              aria-label="Dashboard"
              aria-current={activePage === 'DASHBOARD' ? 'page' : undefined}
              data-testid={isMobile ? 'mobile-sidebar-dashboard' : 'sidebar-dashboard'}
              className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'DASHBOARD'
                  ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {expanded && activePage === 'DASHBOARD' && (
                <span className="w-1 h-4 rounded-full bg-[#EAE0CF] shrink-0" aria-hidden="true" />
              )}
              <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Dashboard</span>}
            </button>
          </div>

          {/* Section 1: DOKUMEN & OPERASIONAL */}
          <div className="space-y-1">
            {expanded && (
              <div className="px-3 mb-2 text-[10px] font-bold tracking-[0.08em] text-[#94B4C1] uppercase">
                OPERASIONAL
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onSelectPage('INVOICE');
                if (isMobile) onCloseMobileDrawer();
              }}
              title="Buat Invoice"
              aria-label="Buat Invoice"
              aria-current={activePage === 'INVOICE' ? 'page' : undefined}
              className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'INVOICE'
                  ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {expanded && activePage === 'INVOICE' && (
                <span className="w-1 h-4 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Buat Invoice</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectPage('PKB');
                if (isMobile) onCloseMobileDrawer();
              }}
              title="Buat PKB"
              aria-label="Buat PKB"
              aria-current={activePage === 'PKB' ? 'page' : undefined}
              className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'PKB'
                  ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {expanded && activePage === 'PKB' && (
                <span className="w-1 h-4 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Buat PKB</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectPage('BILLING');
                if (isMobile) onCloseMobileDrawer();
              }}
              title="Buat Tagihan"
              aria-label="Buat Tagihan"
              aria-current={activePage === 'BILLING' ? 'page' : undefined}
              data-testid={isMobile ? 'mobile-sidebar-tagihan' : 'sidebar-tagihan'}
              className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'BILLING'
                  ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {expanded && activePage === 'BILLING' && (
                <span className="w-1 h-4 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Buat Tagihan</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectPage('STEMPEL_SPO');
                if (isMobile) onCloseMobileDrawer();
              }}
              title="Buat Tanda Terima"
              aria-label="Buat Tanda Terima"
              aria-current={activePage === 'STEMPEL_SPO' ? 'page' : undefined}
              data-testid={isMobile ? 'mobile-sidebar-stempel-spo' : 'sidebar-stempel-spo'}
              className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'STEMPEL_SPO'
                  ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {expanded && activePage === 'STEMPEL_SPO' && (
                <span className="w-1 h-4 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <Stamp className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Buat Tanda Terima</span>}
            </button>
          </div>

          {/* Section 2: ALAT & ARSIP */}
          <div className="pt-3.5 border-t border-white/10 space-y-1">
            {expanded && (
              <div className="px-3 mb-2 text-[10px] font-bold tracking-[0.08em] text-[#94B4C1] uppercase">
                ALAT &amp; ARSIP
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (isMobile) {
                  onOpenCalculatorMobile();
                  onCloseMobileDrawer();
                } else {
                  onToggleCalculatorDesktop();
                }
              }}
              title="Kalkulator"
              aria-label="Kalkulator"
              aria-pressed={isCalculatorOpen}
              data-testid={isMobile ? 'mobile-sidebar-kalkulator' : 'sidebar-kalkulator'}
              className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                isCalculatorOpen
                  ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {expanded && isCalculatorOpen && (
                <span className="w-1 h-4 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <Calculator className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Kalkulator</span>}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectPage('ARCHIVE');
                if (isMobile) onCloseMobileDrawer();
              }}
              title={expanded ? 'Arsip' : `Arsip (${archivedCount})`}
              aria-label="Arsip"
              aria-current={activePage === 'ARCHIVE' ? 'page' : undefined}
              data-testid={isMobile ? 'mobile-sidebar-arsip' : 'sidebar-arsip'}
              className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'justify-between gap-2 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'ARCHIVE'
                  ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                {expanded && activePage === 'ARCHIVE' && (
                  <span className="w-1 h-4 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                )}
                <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                {expanded && <span className="truncate">Arsip</span>}
              </span>
              {expanded ? (
                <span
                  data-testid={isMobile ? 'mobile-sidebar-arsip-count' : 'sidebar-arsip-count'}
                  className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md shrink-0 ${
                    activePage === 'ARCHIVE'
                      ? 'bg-[#1B2B3C]/70 text-[#EAE0CF]'
                      : 'bg-[#162432] text-[#B7CDD9]'
                  }`}
                >
                  {archivedCount}
                </span>
              ) : (
                archivedCount > 0 && (
                  <span
                    className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EAE0CF] text-[#1B2B3C] text-[10px] leading-none font-mono font-bold tabular-nums flex items-center justify-center shadow-xs"
                    aria-hidden="true"
                  >
                    {archivedCount > 99 ? '99+' : archivedCount}
                  </span>
                )
              )}
            </button>
          </div>

          {/* Section 3: AKUN & SISTEM */}
          <div className="pt-3.5 border-t border-white/10 space-y-1">
            {expanded && (
              <div className="px-3 mb-2 text-[10px] font-bold tracking-[0.08em] text-[#94B4C1] uppercase">
                AKUN &amp; SISTEM
              </div>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onSelectPage('ADMIN_USERS');
                  if (isMobile) onCloseMobileDrawer();
                }}
                title={expanded ? 'Manajemen User' : `Manajemen User (${adminBadgeCount})`}
                aria-label="Manajemen User"
                aria-current={activePage === 'ADMIN_USERS' ? 'page' : undefined}
                data-testid={isMobile ? 'mobile-sidebar-admin-users' : 'sidebar-admin-users'}
                className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                  expanded ? 'justify-between gap-2 px-3 py-2.5' : 'justify-center p-2.5'
                } ${
                  activePage === 'ADMIN_USERS'
                    ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  {expanded && activePage === 'ADMIN_USERS' && (
                    <span className="w-1 h-4 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
                  )}
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {expanded && <span className="truncate">Manajemen User</span>}
                </span>
                {adminBadgeCount > 0 &&
                  (expanded ? (
                    <span className="px-2 py-0.5 text-[11px] font-mono font-bold tabular-nums rounded-md bg-amber-400 text-slate-950 shrink-0">
                      {adminBadgeCount}
                    </span>
                  ) : (
                    <span
                      className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] leading-none font-mono font-bold tabular-nums flex items-center justify-center shadow-xs"
                      aria-hidden="true"
                    >
                      {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                    </span>
                  ))}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onSelectPage('PROFILE');
                if (isMobile) onCloseMobileDrawer();
              }}
              title="Profil Saya"
              aria-label="Profil Saya"
              aria-current={activePage === 'PROFILE' ? 'page' : undefined}
              data-testid={isMobile ? 'mobile-sidebar-profile' : 'sidebar-profile'}
              className={`relative w-full flex items-center rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'PROFILE'
                  ? 'bg-[#1E3A5F] text-white shadow-xs ring-1 ring-white/15'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {expanded && activePage === 'PROFILE' && (
                <span className="w-1 h-4 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <UserCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Profil Saya</span>}
            </button>
          </div>
        </nav>
      </div>

      {/* Bottom Section: Preset Tujuan Aktif + User Card + Cloud Status Pill */}
      {expanded ? (
        <div className="p-3 space-y-2.5">
          <div className="p-3 rounded-lg bg-[#182736] border border-[#94B4C1]/30 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{currentUser.fullName}</div>
              <div className="text-[10px] text-[#94B4C1] font-mono truncate">
                @{currentUser.username} · {isAdmin ? 'Admin' : 'User'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onSignOut();
                if (isMobile) onCloseMobileDrawer();
              }}
              title="Keluar dari Akun"
              aria-label="Keluar dari Akun"
              data-testid={isMobile ? 'mobile-sidebar-logout-btn' : 'sidebar-logout-btn'}
              className="p-2 rounded-lg text-slate-300 hover:text-red-300 hover:bg-red-500/15 transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-3 rounded-lg bg-[#182736] border border-[#94B4C1]/25">
            <div className="text-[10px] font-medium text-[#94B4C1]">
              Preset Tujuan Aktif
            </div>
            <div
              className="mt-1 text-[11px] font-semibold text-[#EAE0CF] leading-snug break-words"
              data-testid={isMobile ? 'mobile-sidebar-active-preset' : 'sidebar-active-preset'}
            >
              {activePage === 'PKB'
                ? 'SOLUSI MOBILITAS BANGSA (Khusus GoFleet)'
                : activePage === 'STEMPEL_SPO'
                ? 'PT. SERASI MITRA MOBIL (Khusus OLXMobbi)'
                : activeClientName}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onRefreshCloud();
              if (isMobile) onCloseMobileDrawer();
            }}
            data-testid={isMobile ? 'mobile-sidebar-sheets-status' : 'sidebar-sheets-status'}
            title={
              isCloudOk
                ? 'Database cloud Supabase terhubung. Klik untuk sinkronisasi ulang.'
                : 'Koneksi cloud bermasalah. Klik untuk mencoba ulang.'
            }
            className="w-full flex items-center justify-between px-3 py-2 min-h-[44px] lg:min-h-0 rounded-lg bg-[#182736] hover:bg-[#1e3144] border border-[#94B4C1]/25 transition-colors cursor-pointer"
          >
            <span className="text-[11px] font-medium text-[#94B4C1]">
              Status Cloud
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                isCloudOk
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isCloudOk ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span>{isCloudOk ? 'Cloud: OK' : 'Cloud: Offline'}</span>
            </span>
          </button>
        </div>
      ) : (
        <div className="p-2.5 mb-2 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Keluar dari Akun"
            title={`Keluar (@${currentUser.username})`}
            className="w-10 h-10 rounded-lg bg-[#182736] hover:bg-red-500/20 border border-[#94B4C1]/30 flex items-center justify-center text-slate-300 hover:text-red-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
          <div
            className="w-10 h-10 rounded-lg bg-[#182736] border border-[#94B4C1]/30 flex items-center justify-center text-[11px] font-bold text-[#EAE0CF]"
            title={`Preset Tujuan Aktif: ${
              activePage === 'PKB' ? 'SOLUSI MOBILITAS BANGSA' : activeClientName
            }`}
          >
            {activePage === 'PKB' || activeClientName.includes('SOLUSI')
              ? 'GF'
              : 'OLX'}
          </div>
          <button
            type="button"
            onClick={onRefreshCloud}
            aria-label={isCloudOk ? 'Cloud: OK' : 'Cloud: Offline'}
            title={isCloudOk ? 'Cloud: OK (Klik sinkronisasi)' : 'Cloud: Offline (Klik coba lagi)'}
            className={`w-10 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
              isCloudOk
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
            }`}
          >
            {isCloudOk ? 'OK' : 'OFF'}
          </button>
        </div>
      )}
    </>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar (lg+) */}
      <aside
        data-testid="app-sidebar"
        data-open={isSidebarOpen ? 'true' : 'false'}
        className={`hidden lg:flex no-print shrink-0 bg-[#0F172A] text-white flex-col justify-between border-r border-slate-800 select-none transition-all duration-300 sticky top-0 h-screen overflow-y-auto overscroll-contain ${
          isSidebarOpen ? 'w-64' : 'w-16'
        }`}
      >
        {renderSidebarContent(isSidebarOpen, false)}
      </aside>

      {/* Mobile Drawer Sidebar (< lg) */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden no-print fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/60"
            onClick={onCloseMobileDrawer}
            aria-hidden="true"
          />
          <aside
            data-testid="mobile-sidebar-drawer"
            className="relative z-50 w-72 max-w-[82vw] h-full overflow-y-auto overscroll-contain bg-[#0F172A] text-white flex flex-col justify-between border-r border-slate-800 shadow-2xl select-none"
          >
            {renderSidebarContent(true, true)}
          </aside>
        </div>
      )}
    </>
  );
};

