import React, { useEffect } from 'react';
import {
  Archive,
  Calculator,
  ClipboardList,
  FileCheck2,
  FileText,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Wrench,
  X,
} from 'lucide-react';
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
  onOpenSheetsSettings: () => void;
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
  onOpenSheetsSettings,
}) => {
  const isSheetsOk = sheetsStatus === 'ok';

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
          className={`border-b border-[#547792]/40 flex items-center ${
            expanded ? 'p-4 justify-between gap-2.5' : 'p-3 justify-center'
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
                className="flex items-start gap-2.5 min-w-0 text-left rounded-lg -m-1 p-1 hover:bg-[#547792]/25 transition-colors cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-[#547792]/25 border border-[#94B4C1]/40 flex items-center justify-center shrink-0 shadow-xs">
                  <Wrench className="w-4 h-4 text-[#EAE0CF]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-snug">
                    CV PERKASA MANDIRI PUTRA
                  </div>
                  <p className="text-[11px] text-[#94B4C1] mt-0.5 truncate">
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
                className="p-2 min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:p-1.5 flex items-center justify-center rounded-lg text-[#94B4C1] hover:text-white hover:bg-[#547792]/30 transition-colors shrink-0 cursor-pointer"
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
              className="w-10 h-10 rounded-lg bg-[#547792]/25 hover:bg-[#547792]/40 border border-[#94B4C1]/40 flex items-center justify-center text-[#EAE0CF] hover:text-white transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navigation Sections */}
        <nav
          className={expanded ? 'p-4 space-y-4' : 'p-2.5 space-y-3.5'}
          aria-label="Navigasi Utama"
        >
          {/* Standalone Top Menu: Dashboard */}
          <div className="pb-4 border-b border-[#547792]/35">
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
              className={`w-full flex items-center rounded-lg font-semibold text-sm transition-colors cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'DASHBOARD'
                  ? 'bg-[#547792] text-white shadow-xs'
                  : 'text-[#94B4C1] hover:bg-[#547792]/30 hover:text-white'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Dashboard</span>}
            </button>
          </div>

          {/* Section 1: MENU UTAMA */}
          <div className="space-y-1.5">
            {expanded && (
              <div className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-[#94B4C1] uppercase">
                MENU UTAMA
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
              className={`w-full flex items-center rounded-lg font-semibold text-sm transition-colors cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'INVOICE'
                  ? 'bg-[#547792] text-white shadow-xs'
                  : 'text-[#94B4C1] hover:bg-[#547792]/30 hover:text-white'
              }`}
            >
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
              className={`w-full flex items-center rounded-lg font-semibold text-sm transition-colors cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'PKB'
                  ? 'bg-[#547792] text-white shadow-xs'
                  : 'text-[#94B4C1] hover:bg-[#547792]/30 hover:text-white'
              }`}
            >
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
              className={`w-full flex items-center rounded-lg font-semibold text-sm transition-colors cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'BILLING'
                  ? 'bg-[#547792] text-white shadow-xs'
                  : 'text-[#94B4C1] hover:bg-[#547792]/30 hover:text-white'
              }`}
            >
              <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded && <span className="truncate">Buat Tagihan</span>}
            </button>
          </div>

          {/* Section 2: TOOLS */}
          <div className="pt-4 border-t border-[#547792]/35 space-y-1.5">
            {expanded && (
              <div className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-[#94B4C1] uppercase">
                TOOLS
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
              className={`w-full flex items-center rounded-lg font-semibold text-sm transition-colors cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'gap-3 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                isCalculatorOpen
                  ? 'bg-[#547792] text-white shadow-xs'
                  : 'text-[#94B4C1] hover:bg-[#547792]/30 hover:text-white'
              }`}
            >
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
              className={`relative w-full flex items-center rounded-lg font-semibold text-sm transition-colors cursor-pointer min-h-[44px] lg:min-h-0 ${
                expanded ? 'justify-between gap-2 px-3 py-2.5' : 'justify-center p-2.5'
              } ${
                activePage === 'ARCHIVE'
                  ? 'bg-[#547792] text-white shadow-xs'
                  : 'text-[#94B4C1] hover:bg-[#547792]/30 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                {expanded && <span className="truncate">Arsip</span>}
              </span>
              {expanded ? (
                <span
                  data-testid={isMobile ? 'mobile-sidebar-arsip-count' : 'sidebar-arsip-count'}
                  className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md shrink-0 ${
                    activePage === 'ARCHIVE'
                      ? 'bg-[#213448]/60 text-[#EAE0CF]'
                      : 'bg-[#182736] text-[#94B4C1]'
                  }`}
                >
                  {archivedCount}
                </span>
              ) : (
                archivedCount > 0 && (
                  <span
                    className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EAE0CF] text-[#213448] text-[11px] leading-none font-mono font-bold tabular-nums flex items-center justify-center"
                    aria-hidden="true"
                  >
                    {archivedCount > 99 ? '99+' : archivedCount}
                  </span>
                )
              )}
            </button>
          </div>
        </nav>
      </div>

      {/* Bottom Section: Preset Tujuan Aktif + Google Sheets Connection Status Pill */}
      {expanded ? (
        <div className="p-3 space-y-2.5">
          <div className="p-3.5 rounded-lg bg-[#182736] border border-[#94B4C1]/30">
            <div className="text-[11px] font-medium text-[#94B4C1]">
              Preset Tujuan Aktif
            </div>
            <div
              className="mt-1 text-xs font-semibold text-[#EAE0CF] leading-snug break-words"
              data-testid={isMobile ? 'mobile-sidebar-active-preset' : 'sidebar-active-preset'}
            >
              {activePage === 'PKB'
                ? 'SOLUSI MOBILITAS BANGSA (Khusus GoFleet)'
                : activeClientName}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenSheetsSettings();
              if (isMobile) onCloseMobileDrawer();
            }}
            data-testid={isMobile ? 'mobile-sidebar-sheets-status' : 'sidebar-sheets-status'}
            title={
              isSheetsOk
                ? 'Google Sheets terhubung dan berhasil mengambil data'
                : 'Google Sheets belum terhubung atau gagal mengambil data, klik untuk pengaturan'
            }
            className="w-full flex items-center justify-between px-3 py-2 min-h-[44px] lg:min-h-0 rounded-lg bg-[#182736] hover:bg-[#1e3144] border border-[#94B4C1]/25 transition-colors cursor-pointer"
          >
            <span className="text-[11px] font-medium text-[#94B4C1]">
              Status Cloud
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                isSheetsOk
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isSheetsOk ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span>{isSheetsOk ? 'Sheets: OK' : 'Sheets: Offline'}</span>
            </span>
          </button>
        </div>
      ) : (
        <div className="p-2.5 mb-2 flex flex-col items-center gap-2">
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
            onClick={onOpenSheetsSettings}
            aria-label={isSheetsOk ? 'Sheets: OK' : 'Sheets: Offline'}
            title={isSheetsOk ? 'Sheets: OK' : 'Sheets: Offline'}
            className={`w-10 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
              isSheetsOk
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
            }`}
          >
            {isSheetsOk ? 'OK' : 'OFF'}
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
        className={`hidden lg:flex no-print shrink-0 bg-[#213448] text-white flex-col justify-between border-r border-[#547792]/40 select-none transition-all duration-300 sticky top-0 h-screen ${
          isSidebarOpen ? 'w-64' : 'w-16'
        }`}
      >
        {renderSidebarContent(isSidebarOpen, false)}
      </aside>

      {/* Mobile Drawer Sidebar (< lg) */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden no-print fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-[#213448]/60"
            onClick={onCloseMobileDrawer}
            aria-hidden="true"
          />
          <aside
            data-testid="mobile-sidebar-drawer"
            className="relative z-50 w-72 max-w-[82vw] h-full bg-[#213448] text-white flex flex-col justify-between border-r border-[#547792]/40 shadow-2xl select-none"
          >
            {renderSidebarContent(true, true)}
          </aside>
        </div>
      )}
    </>
  );
};

