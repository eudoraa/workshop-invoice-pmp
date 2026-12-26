import React, { Suspense, lazy, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ClipboardList,
  FileCheck2,
  FileText,
  Home,
  Loader2,
  Moon,
  Plus,
  Stamp,
  Sun,
  UserCircle,
} from 'lucide-react';
import '../../styles/mobile-fintech.css';
import { UserProfile } from '../../types/auth';
import {
  ActivePage,
  InvoiceData,
  PkbData,
  SavedInvoiceRecord,
  SheetsConnectionStatus,
  TemplateStyle,
} from '../../types/invoice';
import { CalculatorState } from '../../utils/calculatorLogic';
import { ActiveDraftSummary } from '../../utils/dashboardLogic';
import { hasBillingStatus } from '../../utils/invoiceStorage';
import { MobileThemeMode } from '../../hooks/useMobileTheme';
import { MobileArchiveView } from './MobileArchiveView';
import { MobileBillingView } from './MobileBillingView';
import { MobileCalculatorSheet } from './MobileCalculatorSheet';
import { MobileDashboardView } from './MobileDashboardView';
import { MobileDocumentEditor } from './MobileDocumentEditor';
import { MobileSheet, MobileToastPill } from './MobilePrimitives';
import { MobileProfileView } from './MobileProfileView';
import { MobileStempelSpoEditor } from './MobileStempelSpoEditor';

const AdminUsersView = lazy(() =>
  import('../AdminUsersView').then((m) => ({ default: m.AdminUsersView }))
);

interface MobileAppShellProps {
  activePage: ActivePage;
  onSelectPage: (page: ActivePage) => void;
  theme: MobileThemeMode;
  onToggleTheme: () => void;
  currentUser: UserProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onSignOut: () => void;
  adminBadgeCount: number;
  onAdminBadgeCountUpdate: (count: number) => void;
  archivedInvoices: SavedInvoiceRecord[];
  isArchiveLoading: boolean;
  archiveError: string;
  sheetsStatus: SheetsConnectionStatus;
  archiveViewMode: 'INVOICES' | 'RECAPS';
  onArchiveViewModeChange: (mode: 'INVOICES' | 'RECAPS') => void;
  onRefreshArchive: () => Promise<void>;
  onOpenArchivedInvoice: (record: SavedInvoiceRecord) => void;
  onDeleteArchivedInvoice: (record: SavedInvoiceRecord) => Promise<void>;
  onMarkInvoicesBilled: (ids: string[], tagihanNumber: string) => Promise<void>;
  onUpdateRecapInvoices: (
    tagihanNumber: string,
    addedIds: string[],
    removedIds: string[]
  ) => Promise<void>;
  activeDraft: ActiveDraftSummary | null;
  invoiceData: InvoiceData;
  pkbData: PkbData;
  invoiceGrandTotal: number;
  templateStyle: TemplateStyle;
  onChangeTemplateStyle: (style: TemplateStyle) => void;
  onInvoiceChange: React.Dispatch<React.SetStateAction<InvoiceData>>;
  onPkbChange: React.Dispatch<React.SetStateAction<PkbData>>;
  editingInvoiceNo: string | null;
  onExitEditMode: () => void;
  targetFilename: string;
  isSavingAndDownloading: boolean;
  onOpenSpoModal: () => void;
  onRequestReset: () => void;
  onPrimaryDownloadClick: () => void;
  calculatorState: CalculatorState;
  onCalculatorStateChange: React.Dispatch<React.SetStateAction<CalculatorState>>;
  toastMessage: string;
  onNotify: (msg: string) => void;
}

export const MobileAppShell: React.FC<MobileAppShellProps> = ({
  activePage,
  onSelectPage,
  theme,
  onToggleTheme,
  currentUser,
  onProfileUpdated,
  onSignOut,
  adminBadgeCount,
  onAdminBadgeCountUpdate,
  archivedInvoices,
  isArchiveLoading,
  archiveError,
  sheetsStatus,
  archiveViewMode,
  onArchiveViewModeChange,
  onRefreshArchive,
  onOpenArchivedInvoice,
  onDeleteArchivedInvoice,
  onMarkInvoicesBilled,
  onUpdateRecapInvoices,
  activeDraft,
  invoiceData,
  pkbData,
  invoiceGrandTotal,
  templateStyle,
  onChangeTemplateStyle,
  onInvoiceChange,
  onPkbChange,
  editingInvoiceNo,
  onExitEditMode,
  targetFilename,
  isSavingAndDownloading,
  onOpenSpoModal,
  onRequestReset,
  onPrimaryDownloadClick,
  calculatorState,
  onCalculatorStateChange,
  toastMessage,
  onNotify,
}) => {
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [isCalcOpen, setIsCalcOpen] = useState(false);

  const isDark = theme === 'dark';
  const unbilledCount = archivedInvoices.filter(
    (item) => !hasBillingStatus(item.statusTagihan)
  ).length;

  const selectAndCloseCreate = (page: ActivePage) => {
    setIsCreateMenuOpen(false);
    onSelectPage(page);
  };

  return (
    <div
      className={`print:hidden pmp-mobile-shell ${isDark ? 'pmp-mobile-dark' : ''}`}
      data-testid="mobile-app-shell"
    >
      {/* Floating Capsule Toast */}
      <MobileToastPill message={toastMessage} />

      {/* Main Content Workspace (pb-24 so nothing is hidden behind 5-slot Bottom Nav) */}
      <main className="px-4 pt-3 pb-24 max-w-lg mx-auto">
        {activePage === 'DASHBOARD' && (
          <MobileDashboardView
            records={archivedInvoices}
            isLoading={isArchiveLoading}
            errorMessage={archiveError}
            sheetsStatus={sheetsStatus}
            currentUserName={currentUser.fullName || currentUser.username}
            activeDraft={activeDraft}
            onResumeDraft={(draftType) => onSelectPage(draftType)}
            onOpenInvoice={onOpenArchivedInvoice}
            onNavigateToBilling={() => onSelectPage('BILLING')}
            onNavigateToArchive={() => onSelectPage('ARCHIVE')}
            onNavigateToCreateInvoice={() => onSelectPage('INVOICE')}
            onOpenCalculator={() => setIsCalcOpen(true)}
            onRefreshCloud={() => {
              onRefreshArchive()
                .then(() => onNotify('Data cloud disinkronkan.'))
                .catch(() => {});
            }}
            onNotify={onNotify}
          />
        )}

        {activePage === 'ARCHIVE' && (
          <MobileArchiveView
            records={archivedInvoices}
            isLoading={isArchiveLoading}
            errorMessage={archiveError}
            viewMode={archiveViewMode}
            onViewModeChange={onArchiveViewModeChange}
            onRefresh={onRefreshArchive}
            onOpenInvoice={onOpenArchivedInvoice}
            onDeleteInvoice={onDeleteArchivedInvoice}
            onUpdateRecapInvoices={onUpdateRecapInvoices}
            onNotify={onNotify}
          />
        )}

        {(activePage === 'INVOICE' || activePage === 'PKB') && (
          <MobileDocumentEditor
            mode={activePage}
            invoiceData={invoiceData}
            pkbData={pkbData}
            invoiceGrandTotal={invoiceGrandTotal}
            templateStyle={templateStyle}
            editingInvoiceNo={editingInvoiceNo}
            targetFilename={targetFilename}
            isSavingAndDownloading={isSavingAndDownloading}
            onChangeTemplateStyle={onChangeTemplateStyle}
            onInvoiceChange={onInvoiceChange}
            onPkbChange={onPkbChange}
            onExitEditMode={onExitEditMode}
            onOpenSpoModal={onOpenSpoModal}
            onRequestReset={onRequestReset}
            onPrimaryDownloadClick={onPrimaryDownloadClick}
          />
        )}

        {activePage === 'STEMPEL_SPO' && (
          <MobileStempelSpoEditor onNotify={onNotify} />
        )}

        {activePage === 'BILLING' && (
          <MobileBillingView
            records={archivedInvoices}
            isLoading={isArchiveLoading}
            onMarkInvoicesBilled={onMarkInvoicesBilled}
            onNavigateToArchiveRecaps={() => {
              onArchiveViewModeChange('RECAPS');
              onSelectPage('ARCHIVE');
            }}
            onNotify={onNotify}
          />
        )}

        {activePage === 'PROFILE' && (
          <MobileProfileView
            profile={currentUser}
            sheetsStatus={sheetsStatus}
            archivedCount={archivedInvoices.length}
            adminBadgeCount={adminBadgeCount}
            onProfileUpdated={onProfileUpdated}
            onRefreshCloud={() => {
              onRefreshArchive()
                .then(() => onNotify('Sinkronisasi selesai.'))
                .catch(() => {});
            }}
            onOpenAdminUsers={() => onSelectPage('ADMIN_USERS')}
            onSignOut={onSignOut}
            onNotify={onNotify}
          />
        )}

        {activePage === 'ADMIN_USERS' && currentUser.role === 'admin' && (
          <div className="space-y-3 m-view-enter">
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onSelectPage('PROFILE')}
                aria-label="Kembali ke Profil"
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--m-bg-surface)',
                  border: '1px solid var(--m-border-hairline)',
                  color: 'var(--m-text-primary)',
                }}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-[19px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                  Manajemen User
                </h1>
                <p className="text-xs" style={{ color: 'var(--m-text-muted)' }}>
                  Persetujuan akun &amp; buka kunci
                </p>
              </div>
            </div>

            <div className="pmp-mobile-form-adapt">
              <Suspense
                fallback={
                  <div className="py-12 flex items-center justify-center gap-2 text-xs">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memuat daftar user...</span>
                  </div>
                }
              >
                <AdminUsersView
                  currentUser={currentUser}
                  onUsersCountUpdate={({ pending, locked, resets }) => {
                    onAdminBadgeCountUpdate(pending + locked + resets);
                  }}
                />
              </Suspense>
            </div>
          </div>
        )}
      </main>

      {/* Fixed 5-Slot Bottom Navigation Bar */}
      <nav
        className="fixed left-0 right-0 bottom-0 z-40 m-bottom-nav"
        aria-label="Navigasi Utama Mobile"
        data-testid="mobile-bottom-nav"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 items-center px-1.5 pt-1.5">
          {/* Slot 1: Beranda */}
          <button
            type="button"
            onClick={() => onSelectPage('DASHBOARD')}
            aria-current={activePage === 'DASHBOARD' ? 'page' : undefined}
            data-testid="mobile-nav-beranda"
            className="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10.5px] transition-transform active:scale-95"
            style={{
              color:
                activePage === 'DASHBOARD'
                  ? 'var(--m-accent-text)'
                  : 'var(--m-text-secondary)',
              fontWeight: activePage === 'DASHBOARD' ? 700 : 600,
            }}
          >
            <Home className="w-5 h-5" aria-hidden="true" />
            <span>Beranda</span>
          </button>

          {/* Slot 2: Arsip */}
          <button
            type="button"
            onClick={() => onSelectPage('ARCHIVE')}
            aria-current={activePage === 'ARCHIVE' ? 'page' : undefined}
            data-testid="mobile-nav-arsip"
            className="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10.5px] transition-transform active:scale-95"
            style={{
              color:
                activePage === 'ARCHIVE'
                  ? 'var(--m-accent-text)'
                  : 'var(--m-text-secondary)',
              fontWeight: activePage === 'ARCHIVE' ? 700 : 600,
            }}
          >
            <Archive className="w-5 h-5" aria-hidden="true" />
            <span>Arsip</span>
          </button>

          {/* Slot 3: Prominent Center '+' Operational Trigger */}
          <div className="flex justify-center items-center">
            <button
              type="button"
              onClick={() => setIsCreateMenuOpen((prev) => !prev)}
              aria-label="Menu Buat Dokumen"
              aria-expanded={isCreateMenuOpen}
              data-testid="mobile-nav-create-fab"
              className="w-[52px] h-[52px] -mt-5 rounded-full flex items-center justify-center transition-transform active:scale-90"
              style={{
                backgroundColor: 'var(--m-accent-primary)',
                color: 'var(--m-accent-on-primary)',
                border: '3px solid var(--m-bg-canvas)',
                boxShadow: 'var(--m-shadow-fab)',
              }}
            >
              <Plus
                className="w-6 h-6 transition-transform duration-300"
                style={{ transform: isCreateMenuOpen ? 'rotate(45deg)' : 'rotate(0deg)' }}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Slot 4: Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap'}
            data-testid="mobile-nav-theme"
            className="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-transform active:scale-95"
            style={{ color: 'var(--m-text-secondary)' }}
          >
            {isDark ? (
              <Sun className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5" aria-hidden="true" />
            )}
            <span>{isDark ? 'Terang' : 'Gelap'}</span>
          </button>

          {/* Slot 5: Profil */}
          <button
            type="button"
            onClick={() => onSelectPage('PROFILE')}
            aria-current={
              activePage === 'PROFILE' || activePage === 'ADMIN_USERS' ? 'page' : undefined
            }
            data-testid="mobile-nav-profil"
            className="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10.5px] transition-transform active:scale-95"
            style={{
              color:
                activePage === 'PROFILE' || activePage === 'ADMIN_USERS'
                  ? 'var(--m-accent-text)'
                  : 'var(--m-text-secondary)',
              fontWeight:
                activePage === 'PROFILE' || activePage === 'ADMIN_USERS' ? 700 : 600,
            }}
          >
            <UserCircle className="w-5 h-5" aria-hidden="true" />
            <span>Profil</span>
          </button>
        </div>
      </nav>

      {/* '+' Operational Create Bottom Sheet */}
      <MobileSheet
        isOpen={isCreateMenuOpen}
        onClose={() => setIsCreateMenuOpen(false)}
        title="Buat Dokumen Operasional"
        subtitle="CV. Perkasa Mandiri Putra"
        testId="mobile-create-menu-sheet"
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => selectAndCloseCreate('INVOICE')}
            className="w-full p-3.5 rounded-2xl flex items-center gap-3.5 text-left transition-transform active:scale-[0.985]"
            style={{
              backgroundColor: 'var(--m-bg-surface)',
              border: '1px solid var(--m-border-hairline)',
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--m-accent-soft)',
                color: 'var(--m-accent-text)',
              }}
            >
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                Buat Invoice
              </div>
              <div className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
                Upload SPO foto/PDF + Live Preview A4
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectAndCloseCreate('PKB')}
            className="w-full p-3.5 rounded-2xl flex items-center gap-3.5 text-left transition-transform active:scale-[0.985]"
            style={{
              backgroundColor: 'var(--m-bg-surface)',
              border: '1px solid var(--m-border-hairline)',
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--m-badge-gofleet-bg)',
                color: 'var(--m-badge-gofleet-text)',
              }}
            >
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                Buat PKB
              </div>
              <div className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
                Perintah Kerja Bengkel khusus GoFleet
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectAndCloseCreate('STEMPEL_SPO')}
            className="w-full p-3.5 rounded-2xl flex items-center gap-3.5 text-left transition-transform active:scale-[0.985]"
            style={{
              backgroundColor: 'var(--m-bg-surface)',
              border: '1px solid var(--m-border-hairline)',
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--m-badge-olx-bg)',
                color: 'var(--m-badge-olx-text)',
              }}
            >
              <Stamp className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13.5px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                Buat Tanda Terima / Stempel SPO
              </div>
              <div className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
                Otomatis Tanda Terima &amp; stempel PDF OLXMobbi
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectAndCloseCreate('BILLING')}
            className="w-full p-3.5 rounded-2xl flex items-center gap-3.5 text-left transition-transform active:scale-[0.985]"
            style={{
              backgroundColor: 'var(--m-bg-surface)',
              border: '1px solid var(--m-border-hairline)',
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--m-badge-success-bg)',
                color: 'var(--m-badge-success-text)',
              }}
            >
              <FileCheck2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                  Buat Tagihan
                </span>
                {unbilledCount > 0 && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums"
                    style={{
                      backgroundColor: 'var(--m-badge-warning-bg)',
                      color: 'var(--m-badge-warning-text)',
                    }}
                  >
                    {unbilledCount} belum direkap
                  </span>
                )}
              </div>
              <div className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
                Rekap invoice ke PDF &amp; Excel (.xlsx)
              </div>
            </div>
          </button>
        </div>
      </MobileSheet>

      {/* Calculator Bottom Sheet */}
      <MobileCalculatorSheet
        isOpen={isCalcOpen}
        onClose={() => setIsCalcOpen(false)}
        state={calculatorState}
        onStateChange={onCalculatorStateChange}
      />
    </div>
  );
};
