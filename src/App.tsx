/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  FileText,
  LayoutTemplate,
  Loader2,
  PanelLeft,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { ScaledA4Preview } from './components/ScaledA4Preview';
import { Sidebar } from './components/Sidebar';
import { UserProfile } from './types/auth';
import { useIsMobileViewport } from './hooks/useIsMobileViewport';
import { useMobileTheme } from './hooks/useMobileTheme';
import { adminListUsers, fetchCurrentProfile, signOutUser } from './utils/authService';
import { getSupabaseClient, isSupabaseConfigured } from './utils/supabaseClient';

const MobileAppShell = lazy(() =>
  import('./components/mobile/MobileAppShell').then((m) => ({ default: m.MobileAppShell }))
);

const AdminUsersView = lazy(() =>
  import('./components/AdminUsersView').then((m) => ({ default: m.AdminUsersView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);

const CreateBillingView = lazy(() =>
  import('./components/CreateBillingView').then((m) => ({ default: m.CreateBillingView }))
);
const FloatingCalculator = lazy(() =>
  import('./components/FloatingCalculator').then((m) => ({ default: m.FloatingCalculator }))
);
const InvoiceArchiveView = lazy(() =>
  import('./components/InvoiceArchiveView').then((m) => ({ default: m.InvoiceArchiveView }))
);
const InvoiceFormPanel = lazy(() =>
  import('./components/InvoiceFormPanel').then((m) => ({ default: m.InvoiceFormPanel }))
);
const InvoicePaperPreview = lazy(() =>
  import('./components/InvoicePaperPreview').then((m) => ({ default: m.InvoicePaperPreview }))
);
const PkbFormPanel = lazy(() =>
  import('./components/PkbFormPanel').then((m) => ({ default: m.PkbFormPanel }))
);
const PkbPaperPreview = lazy(() =>
  import('./components/PkbPaperPreview').then((m) => ({ default: m.PkbPaperPreview }))
);
const SpoModal = lazy(() =>
  import('./components/SpoModal').then((m) => ({ default: m.SpoModal }))
);
const StempelSpoView = lazy(() =>
  import('./components/StempelSpoView').then((m) => ({ default: m.StempelSpoView }))
);
import {
  CalculatorState,
  createInitialCalculatorState,
} from './utils/calculatorLogic';
import {
  detectActiveDraft,
  DraftMeta,
} from './utils/dashboardLogic';
import {
  ActivePage,
  InvoiceData,
  PkbData,
  SavedInvoiceRecord,
  SheetsConnectionStatus,
  SpoExtractionResult,
  TemplateStyle,
} from './types/invoice';
import {
  calculateInvoiceTotals,
  createInitialInvoiceData,
  createInitialPkbData,
  extractYearFromInvoiceDate,
  formatCurrencyComma,
  getPrintDocumentTitle,
  getTargetPdfFilename,
  getTargetPkbFilename,
  normalizeInvoiceData,
  parseTemplateStyle,
  resolveDisplaySpk,
  resolveSpoToInvoiceAndPkb,
  syncInvoiceYearFromDate,
  syncPkbNoFromInvoice,
} from './utils/invoiceLogic';
import {
  applyBilledStatusLocally,
  deleteInvoiceFromCloud,
  fetchSavedInvoices,
  hasBillingStatus,
  markInvoicesAsBilledInCloud,
  parseSavedInvoicePayload,
  saveInvoiceToCloud,
  updateBillingRecapInvoicesInCloud,
  updateRecapMembershipLocally,
  upsertSavedRecordLocally,
} from './utils/invoiceStorage';

const INVOICE_STORAGE_KEY = 'pmp_workshop_invoice_state_v1';
const PKB_STORAGE_KEY = 'pmp_workshop_pkb_state_v1';
const TEMPLATE_STYLE_STORAGE_KEY = 'pmp_workshop_template_style_v1';
const DRAFT_META_STORAGE_KEY = 'pmp_workshop_draft_meta_v1';

function loadSavedDraftMeta(): DraftMeta | null {
  try {
    const raw = localStorage.getItem(DRAFT_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DraftMeta>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      type: parsed.type === 'PKB' ? 'PKB' : 'INVOICE',
      updatedAt: Number(parsed.updatedAt) || Date.now(),
      hasUnsavedInvoice: Boolean(parsed.hasUnsavedInvoice),
      hasUnsavedPkb: Boolean(parsed.hasUnsavedPkb),
    };
  } catch {
    return null;
  }
}

function loadSavedTemplateStyle(): TemplateStyle {
  try {
    return parseTemplateStyle(localStorage.getItem(TEMPLATE_STYLE_STORAGE_KEY));
  } catch {
    return 'default';
  }
}

function loadSavedInvoiceData(): InvoiceData {
  try {
    const raw = localStorage.getItem(INVOICE_STORAGE_KEY);
    if (!raw) {
      return createInitialInvoiceData();
    }
    const parsed = JSON.parse(raw) as Partial<InvoiceData>;
    const initial = createInitialInvoiceData();
    const merged: InvoiceData = {
      ...initial,
      ...parsed,
      jasaList: Array.isArray(parsed.jasaList) ? parsed.jasaList : [],
      sparepartList: Array.isArray(parsed.sparepartList) ? parsed.sparepartList : [],
    };
    merged.noSpk = resolveDisplaySpk(merged.noSpk, merged.noInv);
    return normalizeInvoiceData(merged);
  } catch {
    return createInitialInvoiceData();
  }
}

function loadSavedPkbData(): PkbData {
  try {
    const raw = localStorage.getItem(PKB_STORAGE_KEY);
    if (!raw) {
      return createInitialPkbData();
    }
    const parsed = JSON.parse(raw) as Partial<PkbData>;
    const initial = createInitialPkbData();
    return {
      ...initial,
      ...parsed,
      jasaList: Array.isArray(parsed.jasaList) ? parsed.jasaList : [],
      sparepartList: Array.isArray(parsed.sparepartList) ? parsed.sparepartList : [],
    };
  } catch {
    return createInitialPkbData();
  }
}

export default function App() {
  const isMobileViewport = useIsMobileViewport();
  const { theme: mobileTheme, toggleTheme: handleToggleMobileTheme } =
    useMobileTheme(isMobileViewport);

  const [authStatus, setAuthStatus] = useState<
    'LOADING' | 'UNAUTHENTICATED' | 'FORCE_PASSWORD_CHANGE' | 'AUTHENTICATED'
  >('LOADING');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authBanner, setAuthBanner] = useState<string>('');
  const [adminBadgeCount, setAdminBadgeCount] = useState<number>(0);

  const [activePage, setActivePage] = useState<ActivePage>('DASHBOARD');
  const [mobileTab, setMobileTab] = useState<'FORM' | 'PREVIEW'>('FORM');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [isCalculatorMinimized, setIsCalculatorMinimized] = useState<boolean>(false);
  const [calculatorState, setCalculatorState] = useState<CalculatorState>(() =>
    createInitialCalculatorState()
  );
  const [templateStyle, setTemplateStyle] = useState<TemplateStyle>(() =>
    loadSavedTemplateStyle()
  );
  const [invoiceData, setInvoiceData] = useState<InvoiceData>(() =>
    loadSavedInvoiceData()
  );
  const [pkbData, setPkbData] = useState<PkbData>(() => loadSavedPkbData());
  const [draftMeta, setDraftMeta] = useState<DraftMeta | null>(() => loadSavedDraftMeta());
  const [isSpoModalOpen, setIsSpoModalOpen] = useState<boolean>(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState<boolean>(false);
  const [isDownloadConfirmOpen, setIsDownloadConfirmOpen] = useState<boolean>(false);
  const [isSavingAndDownloading, setIsSavingAndDownloading] = useState<boolean>(false);
  const [downloadModalError, setDownloadModalError] = useState<string>('');
  const [archivedInvoices, setArchivedInvoices] = useState<SavedInvoiceRecord[]>([]);
  const [isArchiveLoading, setIsArchiveLoading] = useState<boolean>(false);
  const [archiveError, setArchiveError] = useState<string>('');
  const [sheetsStatus, setSheetsStatus] = useState<SheetsConnectionStatus>('offline');
  const [isSheetsSettingsModalOpen, setIsSheetsSettingsModalOpen] = useState<boolean>(false);
  const [archiveViewMode, setArchiveViewMode] = useState<'INVOICES' | 'RECAPS'>('INVOICES');
  const [editingInvoice, setEditingInvoice] = useState<SavedInvoiceRecord | null>(null);
  const [previewScalePercent, setPreviewScalePercent] = useState<number>(100);
  const [toastMessage, setToastMessage] = useState<string>('');

  const handleSelectPage = useCallback((page: ActivePage) => {
    if (page === 'ADMIN_USERS' && currentUser?.role !== 'admin') {
      setActivePage('DASHBOARD');
      return;
    }
    setActivePage(page);
    if (page === 'INVOICE' || page === 'PKB' || page === 'STEMPEL_SPO') {
      setIsSidebarOpen(false);
    } else {
      setIsSidebarOpen(true);
    }
  }, [currentUser?.role]);

  const handleSignOut = useCallback(async (bannerMessage = '') => {
    await signOutUser();
    setCurrentUser(null);
    setAuthStatus('UNAUTHENTICATED');
    setAuthBanner(bannerMessage);
    setArchivedInvoices([]);
    setAdminBadgeCount(0);
    setEditingInvoice(null);
    setActivePage('DASHBOARD');
  }, []);

  const refreshAdminBadge = useCallback(async (profile: UserProfile | null) => {
    if (!profile || profile.role !== 'admin') {
      setAdminBadgeCount(0);
      return;
    }
    try {
      const list = await adminListUsers();
      const pending = list.filter((u) => u.status === 'pending').length;
      const locked = list.filter((u) => u.isLocked).length;
      const resets = list.filter((u) => Boolean(u.tempPassword)).length;
      setAdminBadgeCount(pending + locked + resets);
    } catch {
      // Ignore badge refresh failures
    }
  }, []);

  // Hydrate Supabase session & subscribe to auth state changes
  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setAuthBanner(
        'Konfigurasi Supabase belum lengkap. Pastikan VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY sudah diatur.'
      );
      setAuthStatus('UNAUTHENTICATED');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthStatus('UNAUTHENTICATED');
      return;
    }

    let mounted = true;

    const syncSessionUser = async (userId?: string) => {
      if (!userId) {
        if (!mounted) return;
        setCurrentUser(null);
        setAuthStatus('UNAUTHENTICATED');
        return;
      }

      const profile = await fetchCurrentProfile(userId);
      if (!mounted) return;

      if (!profile) {
        await handleSignOut('Profil akun Anda tidak ditemukan.');
        return;
      }
      if (profile.isLocked) {
        await handleSignOut('Akun Anda terkunci setelah 3x percobaan login gagal. Hubungi Admin.');
        return;
      }
      if (profile.status !== 'approved') {
        const msg =
          profile.status === 'pending'
            ? 'Akun Anda masih menunggu persetujuan Admin.'
            : profile.status === 'rejected'
            ? 'Pendaftaran akun Anda ditolak oleh Admin.'
            : 'Akun Anda sedang dinonaktifkan oleh Admin.';
        await handleSignOut(msg);
        return;
      }

      setAuthBanner('');
      setCurrentUser(profile);
      if (profile.mustChangePassword) {
        setAuthStatus('FORCE_PASSWORD_CHANGE');
      } else {
        setAuthStatus('AUTHENTICATED');
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      syncSessionUser(data.session?.user?.id);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
        setAuthStatus('UNAUTHENTICATED');
        setArchivedInvoices([]);
        setAdminBadgeCount(0);
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        if (session?.user?.id) {
          syncSessionUser(session.user.id);
        }
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [handleSignOut]);

  // Auto-save templateStyle to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(TEMPLATE_STYLE_STORAGE_KEY, templateStyle);
    } catch {
      // Ignore storage quota errors
    }
  }, [templateStyle]);

  // Auto-save Invoice to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(INVOICE_STORAGE_KEY, JSON.stringify(invoiceData));
    } catch {
      // Ignore storage quota errors
    }
  }, [invoiceData]);

  // Auto-save PKB to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(PKB_STORAGE_KEY, JSON.stringify(pkbData));
    } catch {
      // Ignore storage quota errors
    }
  }, [pkbData]);

  // Auto-save draftMeta to localStorage
  useEffect(() => {
    try {
      if (draftMeta) {
        localStorage.setItem(DRAFT_META_STORAGE_KEY, JSON.stringify(draftMeta));
      } else {
        localStorage.removeItem(DRAFT_META_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [draftMeta]);

  // Synchronize No PKB automatically ONLY when active preset is GoFleet (unless manually overridden)
  useEffect(() => {
    setPkbData((prev) =>
      syncPkbNoFromInvoice(prev, invoiceData.presetId, invoiceData.noInv)
    );
  }, [invoiceData.noInv, invoiceData.presetId]);

  // Synchronize Tahun automatically whenever Tanggal Invoice changes (GoFleet & OLXMobbi)
  useEffect(() => {
    setInvoiceData((prev) => syncInvoiceYearFromDate(prev));
  }, [invoiceData.tglInv, invoiceData.tglInvIso]);

  // Auto-dismiss notification toast
  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 4500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!isDownloadConfirmOpen && !isResetConfirmOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isDownloadConfirmOpen && !isSavingAndDownloading) {
        setIsDownloadConfirmOpen(false);
        setDownloadModalError('');
      } else if (isResetConfirmOpen) {
        setIsResetConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDownloadConfirmOpen, isSavingAndDownloading, isResetConfirmOpen]);

  // Cloud archive fetch helper (Supabase)
  const refreshArchive = useCallback(async (_overrideUrl?: string) => {
    if (authStatus !== 'AUTHENTICATED') return;
    setIsArchiveLoading(true);
    setArchiveError('');
    try {
      const list = await fetchSavedInvoices();
      setArchivedInvoices(list);
      setSheetsStatus('ok');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memuat Arsip Invoice dari Supabase.';
      setArchiveError(msg);
      setSheetsStatus('offline');
      throw err;
    } finally {
      setIsArchiveLoading(false);
    }
  }, [authStatus]);

  // Load saved invoice archive & admin badge once authenticated
  useEffect(() => {
    if (authStatus !== 'AUTHENTICATED') return;
    refreshArchive().catch(() => {
      // Error state is stored in archiveError & sheetsStatus='offline'
    });
    refreshAdminBadge(currentUser);
  }, [authStatus, currentUser, refreshArchive, refreshAdminBadge]);

  // Refresh archive automatically when entering Dashboard, Arsip, or Buat Tagihan
  useEffect(() => {
    if (
      authStatus === 'AUTHENTICATED' &&
      (activePage === 'DASHBOARD' || activePage === 'ARCHIVE' || activePage === 'BILLING')
    ) {
      refreshArchive().catch(() => {
        // Error state is stored in archiveError & sheetsStatus='offline'
      });
    }
    if (authStatus === 'AUTHENTICATED' && activePage === 'ADMIN_USERS') {
      refreshAdminBadge(currentUser);
    }
  }, [authStatus, activePage, currentUser, refreshArchive, refreshAdminBadge]);

  const invoiceTotals = useMemo(
    () => calculateInvoiceTotals(invoiceData),
    [invoiceData]
  );

  const activeDraft = useMemo(
    () => detectActiveDraft(invoiceData, pkbData, draftMeta),
    [invoiceData, pkbData, draftMeta]
  );

  const handleInvoiceFormChange = useCallback(
    (nextInvoice: React.SetStateAction<InvoiceData>) => {
      setInvoiceData(nextInvoice);
      setDraftMeta((prev) => ({
        type: 'INVOICE',
        updatedAt: Date.now(),
        hasUnsavedInvoice: true,
        hasUnsavedPkb: prev?.hasUnsavedPkb ?? false,
      }));
    },
    []
  );

  const handlePkbFormChange = useCallback(
    (nextPkb: React.SetStateAction<PkbData>) => {
      setPkbData(nextPkb);
      setDraftMeta((prev) => ({
        type: 'PKB',
        updatedAt: Date.now(),
        hasUnsavedInvoice: prev?.hasUnsavedInvoice ?? false,
        hasUnsavedPkb: true,
      }));
    },
    []
  );

  const targetFilename =
    activePage === 'PKB'
      ? getTargetPkbFilename(pkbData.noPkb, pkbData.noPolisi)
      : getTargetPdfFilename(invoiceData.noInv, invoiceData.noPolisi);

  const handleApplySpoExtraction = (extracted: SpoExtractionResult) => {
    const plan = resolveSpoToInvoiceAndPkb({
      currentInvoice: invoiceData,
      currentPkb: pkbData,
      extracted,
      activePage,
    });

    if (activePage === 'INVOICE' || plan.nextInvoice !== invoiceData) {
      setEditingInvoice(null);
    }
    setInvoiceData(plan.nextInvoice);
    setPkbData(plan.nextPkb);
    setDraftMeta((prev) => ({
      type: activePage === 'PKB' ? 'PKB' : 'INVOICE',
      updatedAt: Date.now(),
      hasUnsavedInvoice: plan.nextInvoice !== invoiceData ? true : (prev?.hasUnsavedInvoice ?? false),
      hasUnsavedPkb: plan.nextPkb !== pkbData ? true : (prev?.hasUnsavedPkb ?? false),
    }));
    setToastMessage(plan.toastMessage);
  };

  const handleConfirmReset = () => {
    if (activePage === 'INVOICE') {
      const freshInvoice = createInitialInvoiceData();
      setInvoiceData(freshInvoice);
      setEditingInvoice(null);
      setDraftMeta((prev) => ({
        type: 'PKB',
        updatedAt: Date.now(),
        hasUnsavedInvoice: false,
        hasUnsavedPkb: prev?.hasUnsavedPkb ?? false,
      }));
      try {
        localStorage.removeItem(INVOICE_STORAGE_KEY);
      } catch {
        // ignore
      }
      setToastMessage('Form invoice berhasil direset.');
    } else {
      const freshPkb = createInitialPkbData();
      setPkbData(freshPkb);
      setDraftMeta((prev) => ({
        type: 'INVOICE',
        updatedAt: Date.now(),
        hasUnsavedInvoice: prev?.hasUnsavedInvoice ?? false,
        hasUnsavedPkb: false,
      }));
      try {
        localStorage.removeItem(PKB_STORAGE_KEY);
      } catch {
        // ignore
      }
      setToastMessage('Form PKB berhasil direset.');
    }
    setIsResetConfirmOpen(false);
  };

  const handlePrint = useCallback(() => {
    const originalTitle = document.title;
    const printTitle = getPrintDocumentTitle(targetFilename);
    let restored = false;

    const restoreTitle = () => {
      if (restored) return;
      restored = true;
      document.title = originalTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };

    window.addEventListener('afterprint', restoreTitle, { once: true });
    document.title = printTitle;
    window.print();
    window.setTimeout(restoreTitle, 1000);
  }, [targetFilename]);

  // Intercept Cmd + P (macOS) & Ctrl + P (Windows/Linux) to run unified print flow
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (activePage === 'INVOICE' || activePage === 'PKB') &&
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'p'
      ) {
        e.preventDefault();
        handlePrint();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePage, handlePrint]);

  const handleDownloadPdfClick = async () => {
    if (activePage === 'INVOICE') {
      setDownloadModalError('');
      setIsDownloadConfirmOpen(true);
      return;
    }
    const { generatePkbPdf } = await import('./utils/pkbPdfGenerator');
    generatePkbPdf(pkbData, templateStyle);
    setToastMessage(`Mengunduh ${targetFilename}`);
  };

  const handleDownloadOnly = async () => {
    const { generateAndDownloadInvoicePdf } = await import('./utils/pdfGenerator');
    generateAndDownloadInvoicePdf(invoiceData, templateStyle);
    setIsDownloadConfirmOpen(false);
    setDownloadModalError('');
    setToastMessage(`Mengunduh ${targetFilename}`);
  };

  const handleSaveAndDownload = async () => {
    setIsSavingAndDownloading(true);
    setDownloadModalError('');
    try {
      const isEdit = editingInvoice !== null;
      const existingId = isEdit ? editingInvoice.id : undefined;
      let preservedStatus = '-';
      if (isEdit) {
        const latestMatch = archivedInvoices.find((item) => item.id === editingInvoice.id);
        if (latestMatch && hasBillingStatus(latestMatch.statusTagihan)) {
          preservedStatus = latestMatch.statusTagihan;
        } else if (hasBillingStatus(editingInvoice.statusTagihan)) {
          preservedStatus = editingInvoice.statusTagihan;
        }
      }

      const savedRecord = await saveInvoiceToCloud(invoiceData, templateStyle, {
        isEdit,
        existingId,
        existingStatusTagihan: preservedStatus,
      });
      const downloadedFilename = targetFilename;
      setArchivedInvoices((prev) => upsertSavedRecordLocally(prev, savedRecord, isEdit));
      setArchiveError('');
      setSheetsStatus('ok');
      const { generateAndDownloadInvoicePdf } = await import('./utils/pdfGenerator');
      generateAndDownloadInvoicePdf(invoiceData, templateStyle);

      // Immediately reset form & edit state after successful Save & Download
      setInvoiceData(createInitialInvoiceData());
      setEditingInvoice(null);
      setDraftMeta((prev) => ({
        type: 'PKB',
        updatedAt: Date.now(),
        hasUnsavedInvoice: false,
        hasUnsavedPkb: prev?.hasUnsavedPkb ?? false,
      }));
      try {
        localStorage.removeItem(INVOICE_STORAGE_KEY);
      } catch {
        // ignore
      }
      setIsDownloadConfirmOpen(false);
      setToastMessage(
        isEdit
          ? `Perubahan invoice disimpan ke Arsip & mengunduh ${downloadedFilename}. Form dikosongkan.`
          : `Invoice baru disimpan ke Arsip & mengunduh ${downloadedFilename}. Form dikosongkan.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan invoice ke Arsip Cloud.';
      setDownloadModalError(msg);
    } finally {
      setIsSavingAndDownloading(false);
    }
  };

  const handleOpenArchivedInvoice = (record: SavedInvoiceRecord) => {
    const restored = parseSavedInvoicePayload(record);
    setInvoiceData(restored.invoiceData);
    setTemplateStyle(restored.templateType);
    setEditingInvoice(record);
    handleSelectPage('INVOICE');
    setMobileTab('FORM');
    setToastMessage(
      `Mode Edit: Invoice ${restored.invoiceData.noInv || record.noInvoice} dimuat ke form.`
    );
  };

  const handleDeleteArchivedInvoice = async (record: SavedInvoiceRecord) => {
    await deleteInvoiceFromCloud(record.id);
    setArchivedInvoices((prev) => prev.filter((item) => item.id !== record.id));
    setToastMessage(`Invoice ${record.noInvoice} dihapus dari Arsip.`);
  };

  const handleMarkInvoicesBilled = async (ids: string[], tagihanNumber: string) => {
    await markInvoicesAsBilledInCloud(ids, tagihanNumber);
    setArchivedInvoices((prev) => applyBilledStatusLocally(prev, ids, tagihanNumber));
    setToastMessage(
      `Rekapan Tagihan #${tagihanNumber} (${ids.length} invoice) berhasil dibuat & tersimpan di Arsip Dokumen.`
    );
  };

  const handleUpdateRecapInvoices = async (
    tagihanNumber: string,
    addedIds: string[],
    removedIds: string[]
  ) => {
    try {
      await updateBillingRecapInvoicesInCloud(tagihanNumber, addedIds, removedIds);
      setArchivedInvoices((prev) =>
        updateRecapMembershipLocally(prev, tagihanNumber, addedIds, removedIds)
      );
      const parts: string[] = [];
      if (addedIds.length > 0) parts.push(`${addedIds.length} ditambah`);
      if (removedIds.length > 0) parts.push(`${removedIds.length} dikeluarkan`);
      setToastMessage(
        parts.length > 0
          ? `Rekapan Tagihan #${tagihanNumber} diperbarui (${parts.join(', ')}).`
          : `Rekapan Tagihan #${tagihanNumber} tidak mengalami perubahan.`
      );
    } catch (err) {
      refreshArchive().catch(() => {});
      throw err;
    }
  };

  const handleToggleCalculatorDesktop = () => {
    setIsCalculatorOpen((prev) => {
      if (prev) {
        setIsCalculatorMinimized(false);
        return false;
      }
      setIsCalculatorMinimized(false);
      return true;
    });
  };

  const handleOpenCalculatorMobile = () => {
    setIsCalculatorOpen(true);
    setIsCalculatorMinimized(false);
  };

  const handleTopBarSidebarToggle = () => {
    if (window.innerWidth < 1024) {
      setIsMobileDrawerOpen((prev) => !prev);
    } else {
      setIsSidebarOpen((prev) => !prev);
    }
  };

  if (authStatus === 'LOADING') {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-6 h-6 animate-spin text-[#1E3A5F]" aria-hidden="true" />
        <span className="text-xs font-semibold">Memeriksa sesi login...</span>
      </div>
    );
  }

  if (authStatus === 'UNAUTHENTICATED' || !currentUser) {
    return (
      <AuthScreen
        initialMode="LOGIN"
        statusBanner={authBanner}
        onAuthenticated={(profile, requiresPasswordChange) => {
          setAuthBanner('');
          setCurrentUser(profile);
          setActivePage('DASHBOARD');
          setAuthStatus(requiresPasswordChange ? 'FORCE_PASSWORD_CHANGE' : 'AUTHENTICATED');
        }}
      />
    );
  }

  if (authStatus === 'FORCE_PASSWORD_CHANGE') {
    return (
      <AuthScreen
        initialMode="FORCE_CHANGE_PASSWORD"
        forcedProfile={currentUser}
        onAuthenticated={(profile) => {
          setCurrentUser(profile);
          setAuthStatus('AUTHENTICATED');
        }}
        onPasswordChangeComplete={(profile) => {
          setCurrentUser(profile);
          setAuthStatus('AUTHENTICATED');
          setToastMessage('Password baru berhasil disimpan. Selamat datang!');
        }}
        onSignOut={() => handleSignOut()}
      />
    );
  }

  const isTopBarSimple =
    activePage === 'DASHBOARD' ||
    activePage === 'ARCHIVE' ||
    activePage === 'BILLING' ||
    activePage === 'STEMPEL_SPO' ||
    activePage === 'ADMIN_USERS' ||
    activePage === 'PROFILE';

  return (
    <>
      {isMobileViewport ? (
        <Suspense
          fallback={
            <div className="print:hidden min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-[#1E40AF]" aria-hidden="true" />
              <span className="text-xs font-semibold">Memuat tampilan mobile...</span>
            </div>
          }
        >
          <MobileAppShell
            activePage={activePage}
            onSelectPage={handleSelectPage}
            theme={mobileTheme}
            onToggleTheme={handleToggleMobileTheme}
            currentUser={currentUser}
            onProfileUpdated={(updated) => setCurrentUser(updated)}
            onSignOut={() => handleSignOut()}
            adminBadgeCount={adminBadgeCount}
            onAdminBadgeCountUpdate={setAdminBadgeCount}
            archivedInvoices={archivedInvoices}
            isArchiveLoading={isArchiveLoading}
            archiveError={archiveError}
            sheetsStatus={sheetsStatus}
            archiveViewMode={archiveViewMode}
            onArchiveViewModeChange={setArchiveViewMode}
            onRefreshArchive={() => refreshArchive()}
            onOpenArchivedInvoice={handleOpenArchivedInvoice}
            onDeleteArchivedInvoice={handleDeleteArchivedInvoice}
            onMarkInvoicesBilled={handleMarkInvoicesBilled}
            onUpdateRecapInvoices={handleUpdateRecapInvoices}
            activeDraft={activeDraft}
            invoiceData={invoiceData}
            pkbData={pkbData}
            invoiceGrandTotal={invoiceTotals.grandTotal}
            templateStyle={templateStyle}
            onChangeTemplateStyle={setTemplateStyle}
            onInvoiceChange={handleInvoiceFormChange}
            onPkbChange={handlePkbFormChange}
            editingInvoiceNo={editingInvoice ? editingInvoice.noInvoice : null}
            onExitEditMode={() => setEditingInvoice(null)}
            targetFilename={targetFilename}
            isSavingAndDownloading={isSavingAndDownloading}
            onOpenSpoModal={() => setIsSpoModalOpen(true)}
            onRequestReset={() => setIsResetConfirmOpen(true)}
            onPrimaryDownloadClick={handleDownloadPdfClick}
            calculatorState={calculatorState}
            onCalculatorStateChange={setCalculatorState}
            toastMessage={toastMessage}
            onNotify={setToastMessage}
          />
        </Suspense>
      ) : (
      /* Seluruh Aplikasi Interaktif Desktop disembunyikan saat Cetak Printer (100% UTUH) */
      <div className="print:hidden min-h-screen bg-[#F4F6F9] text-[#0F172A] flex flex-col lg:flex-row">
        {/* Kolom Kiri: Collapsible Sidebar Navigasi */}
      <Sidebar
        activePage={activePage}
        onSelectPage={handleSelectPage}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        isMobileDrawerOpen={isMobileDrawerOpen}
        onCloseMobileDrawer={() => setIsMobileDrawerOpen(false)}
        isCalculatorOpen={isCalculatorOpen}
        onToggleCalculatorDesktop={handleToggleCalculatorDesktop}
        onOpenCalculatorMobile={handleOpenCalculatorMobile}
        activeClientName={invoiceData.namaKlien}
        archivedCount={archivedInvoices.length}
        sheetsStatus={sheetsStatus}
        currentUser={currentUser}
        adminBadgeCount={adminBadgeCount}
        onSignOut={() => handleSignOut()}
        onRefreshCloud={() => {
          refreshArchive()
            .then(() => setToastMessage('Data cloud berhasil disinkronkan.'))
            .catch(() => {});
        }}
      />

      {/* Kolom Kanan: Area Kerja Utama */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 bg-white/95 border-b border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] px-4 lg:px-6 py-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <button
              type="button"
              onClick={handleTopBarSidebarToggle}
              aria-label={isSidebarOpen ? 'Perkecil Sidebar' : 'Perluas Sidebar'}
              title={isSidebarOpen ? 'Perkecil Sidebar' : 'Perluas Sidebar'}
              data-testid="topbar-sidebar-toggle"
              className="p-2 min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:p-1.5 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors duration-200 shrink-0 cursor-pointer"
            >
              <PanelLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            {activePage === 'DASHBOARD' ? (
              <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                Dashboard Operasional
              </div>
            ) : (
              <h1 className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                {activePage === 'INVOICE'
                  ? 'Buat Invoice'
                  : activePage === 'PKB'
                  ? 'Buat PKB'
                  : activePage === 'BILLING'
                  ? 'Buat Tagihan'
                  : activePage === 'STEMPEL_SPO'
                  ? 'Buat Tanda Terima'
                  : activePage === 'ADMIN_USERS'
                  ? 'Manajemen User'
                  : activePage === 'PROFILE'
                  ? 'Profil Saya'
                  : 'Arsip Dokumen'}
              </h1>
            )}
            {activePage === 'DASHBOARD' || activePage === 'ARCHIVE' || activePage === 'BILLING' ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium tabular-nums text-slate-600 bg-slate-100 border border-slate-200 max-w-full truncate">
                {activePage === 'BILLING'
                  ? `${archivedInvoices.filter((item) => !hasBillingStatus(item.statusTagihan)).length} belum direkap`
                  : `${archivedInvoices.length} dokumen tersimpan`}
              </span>
            ) : activePage === 'STEMPEL_SPO' ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium text-orange-800 bg-orange-50 border border-orange-200 max-w-full truncate">
                Tanda Terima &amp; SPO Stemp · Khusus OLXMobbi
              </span>
            ) : activePage === 'ADMIN_USERS' || activePage === 'PROFILE' ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium text-slate-600 bg-slate-100 border border-slate-200 max-w-full truncate">
                @{currentUser.username} · {currentUser.role === 'admin' ? 'Admin' : 'User'}
              </span>
            ) : (
              <span
                className="text-xs font-mono font-medium bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg border border-slate-200 max-w-full truncate"
                data-testid="topbar-target-filename"
                title={targetFilename}
              >
                {targetFilename}
              </span>
            )}
          </div>

          {/* Tombol Aksi + Pemilih Template di Kanan Atas (1 baris rapi di desktop) */}
          {isTopBarSimple ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectPage('INVOICE')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg shadow-xs transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Buat Invoice</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto xl:shrink-0">
              {/* Pemilih Template Desain (Default vs New Gen) */}
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 bg-slate-50 border border-slate-300 hover:border-slate-400 rounded-lg transition-colors duration-200 shrink-0">
                <LayoutTemplate className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                <select
                  aria-label="Template Desain"
                  data-testid="template-style-select"
                  value={templateStyle}
                  onChange={(e) => setTemplateStyle(parseTemplateStyle(e.target.value))}
                  className="text-xs font-semibold text-slate-800 bg-transparent rounded focus-visible:outline-2 focus-visible:outline-[#1E3A5F] cursor-pointer pr-0.5"
                >
                  <option value="default">Default</option>
                  <option value="newgen">New Gen</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(true)}
                title="Reset Form"
                aria-label="Reset Form"
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                title="Cetak Printer (Cmd/Ctrl + P)"
                aria-label="Cetak Printer"
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Cetak</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdfClick}
                data-testid="topbar-download-pdf-btn"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PDF</span>
              </button>
            </div>
          )}
        </header>

        {/* Notification Toast */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            data-testid="app-toast"
            className="no-print fixed bottom-5 right-5 z-40 max-w-[calc(100vw-2.5rem)] flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#0F172A] text-slate-100 text-xs font-medium shadow-lg border border-slate-700"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Workspace */}
        <main className="flex-1 p-4 lg:p-6">
          {activePage === 'DASHBOARD' ? (
            <DashboardView
              records={archivedInvoices}
              isLoading={isArchiveLoading}
              errorMessage={archiveError}
              sheetsStatus={sheetsStatus}
              currentUserName={currentUser.fullName || currentUser.username}
              activeDraft={activeDraft}
              onResumeDraft={(draftType) => {
                handleSelectPage(draftType);
                setMobileTab('FORM');
              }}
              onOpenInvoice={handleOpenArchivedInvoice}
              onOpenSpoModal={() => {
                handleSelectPage('INVOICE');
                setIsSpoModalOpen(true);
              }}
              onNavigateToBilling={() => handleSelectPage('BILLING')}
              onNavigateToCreateInvoice={() => handleSelectPage('INVOICE')}
              onRefreshCloud={() => {
                refreshArchive().catch(() => {});
              }}
            />
          ) : activePage === 'ADMIN_USERS' && currentUser.role === 'admin' ? (
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-16 text-xs text-slate-600 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                  <span>Memuat halaman Manajemen User...</span>
                </div>
              }
            >
              <AdminUsersView
                currentUser={currentUser}
                onUsersCountUpdate={({ pending, locked, resets }) => {
                  setAdminBadgeCount(pending + locked + resets);
                }}
              />
            </Suspense>
          ) : activePage === 'PROFILE' ? (
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-16 text-xs text-slate-600 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                  <span>Memuat halaman Profil Saya...</span>
                </div>
              }
            >
              <ProfileView
                profile={currentUser}
                onProfileUpdated={(updated) => setCurrentUser(updated)}
                onSignOut={() => handleSignOut()}
              />
            </Suspense>
          ) : activePage === 'STEMPEL_SPO' ? (
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-16 text-xs text-slate-600 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                  <span>Memuat halaman Buat Tanda Terima...</span>
                </div>
              }
            >
              <StempelSpoView onNotify={(msg) => setToastMessage(msg)} />
            </Suspense>
          ) : activePage === 'ARCHIVE' ? (
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-16 text-xs text-slate-600 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                  <span>Memuat halaman Arsip Dokumen...</span>
                </div>
              }
            >
              <InvoiceArchiveView
                records={archivedInvoices}
                isLoading={isArchiveLoading}
                errorMessage={archiveError}
                viewMode={archiveViewMode}
                onViewModeChange={setArchiveViewMode}
                onRefresh={refreshArchive}
                onOpenInvoice={handleOpenArchivedInvoice}
                onDeleteInvoice={handleDeleteArchivedInvoice}
                onUpdateRecapInvoices={handleUpdateRecapInvoices}
                onNavigateToCreate={() => handleSelectPage('INVOICE')}
                isSettingsModalOpen={isSheetsSettingsModalOpen}
                onOpenSettingsModal={() => setIsSheetsSettingsModalOpen(true)}
                onCloseSettingsModal={() => setIsSheetsSettingsModalOpen(false)}
              />
            </Suspense>
          ) : activePage === 'BILLING' ? (
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-16 text-xs text-slate-600 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                  <span>Memuat halaman Buat Tagihan...</span>
                </div>
              }
            >
              <CreateBillingView
                records={archivedInvoices}
                isLoading={isArchiveLoading}
                errorMessage={archiveError}
                onMarkInvoicesBilled={handleMarkInvoicesBilled}
                onNavigateToArchiveRecaps={() => {
                  setArchiveViewMode('RECAPS');
                  handleSelectPage('ARCHIVE');
                }}
                onNavigateToCreateInvoice={() => handleSelectPage('INVOICE')}
              />
            </Suspense>
          ) : (
            <>
              {/* Tab Switcher Mobile (Form Input / Preview A4) */}
              <div
                className="no-print xl:hidden grid grid-cols-2 gap-2 mb-5 p-1 rounded-xl bg-white border border-[#547792]/35 shadow-xs"
                role="tablist"
                aria-label="Tampilan Mobile"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'FORM'}
                  data-testid="mobile-tab-form"
                  onClick={() => setMobileTab('FORM')}
                  className={`px-3 py-2.5 min-h-[44px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mobileTab === 'FORM'
                      ? 'bg-[#213448] text-white'
                      : 'bg-[#EAE0CF]/45 text-[#213448] hover:bg-[#EAE0CF]/75'
                  }`}
                >
                  Form Input
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'PREVIEW'}
                  data-testid="mobile-tab-preview"
                  onClick={() => setMobileTab('PREVIEW')}
                  className={`px-3 py-2.5 min-h-[44px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mobileTab === 'PREVIEW'
                      ? 'bg-[#213448] text-white'
                      : 'bg-[#EAE0CF]/45 text-[#213448] hover:bg-[#EAE0CF]/75'
                  }`}
                >
                  Preview A4
                </button>
              </div>

              <Suspense
                fallback={
                  <div className="flex items-center justify-center py-16 text-xs text-[#3E5C73] gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#547792]" aria-hidden="true" />
                    <span>Memuat editor dokumen...</span>
                  </div>
                }
              >
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  {/* Panel Kiri: Form Pengaturan & Input */}
                  <div
                    className={`no-print min-w-0 xl:col-span-5 ${
                      mobileTab === 'FORM' ? 'block' : 'hidden xl:block'
                    }`}
                  >
                    {activePage === 'INVOICE' ? (
                      <InvoiceFormPanel
                        data={invoiceData}
                        onChange={handleInvoiceFormChange}
                        editingInvoiceNo={editingInvoice ? editingInvoice.noInvoice : null}
                        onExitEditMode={() => setEditingInvoice(null)}
                        onOpenSpoModal={() => setIsSpoModalOpen(true)}
                      />
                    ) : (
                      <PkbFormPanel
                        data={pkbData}
                        linkedNoInv={invoiceData.noInv}
                        activeInvoicePreset={invoiceData.presetId}
                        onChange={handlePkbFormChange}
                        onOpenSpoModal={() => setIsSpoModalOpen(true)}
                      />
                    )}
                  </div>

                  {/* Panel Kanan: Live Preview Kertas A4 Auto-Fit Scale */}
                  <div
                    className={`min-w-0 xl:col-span-7 ${
                      mobileTab === 'PREVIEW' ? 'block' : 'hidden xl:block'
                    }`}
                  >
                    <div className="bg-[#E8EDF3] rounded-2xl p-3 sm:p-4 border border-slate-200">
                      <div className="no-print flex items-center justify-between mb-3 px-1">
                        <span className="text-xs font-semibold text-slate-800">
                          {activePage === 'INVOICE'
                            ? 'Live Preview Kertas A4 Invoice'
                            : 'Live Preview Kertas A4 PKB'}
                        </span>
                        <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                          {previewScalePercent}% · 210mm × 297mm
                        </span>
                      </div>
                      <ScaledA4Preview onScaleChange={setPreviewScalePercent}>
                        {activePage === 'INVOICE' ? (
                          <InvoicePaperPreview
                            data={invoiceData}
                            templateStyle={templateStyle}
                          />
                        ) : (
                          <PkbPaperPreview
                            data={pkbData}
                            templateStyle={templateStyle}
                          />
                        )}
                      </ScaledA4Preview>
                    </div>
                  </div>
                </div>
              </Suspense>
            </>
          )}
        </main>
      </div>

      {/* Floating Windows Standard Calculator (Desktop Only) */}
      {isCalculatorOpen && (
        <Suspense fallback={null}>
          <FloatingCalculator
            isOpen={isCalculatorOpen}
            isMinimized={isCalculatorMinimized}
            state={calculatorState}
            onStateChange={setCalculatorState}
            onMinimize={() => setIsCalculatorMinimized(true)}
            onRestore={() => setIsCalculatorMinimized(false)}
            onClose={() => {
              setIsCalculatorOpen(false);
              setIsCalculatorMinimized(false);
            }}
          />
        </Suspense>
      )}
      </div>
      )}

      {/* Modal Ekstrak SPO / PO (Shared Desktop & Mobile) */}
      {isSpoModalOpen && (
        <Suspense fallback={null}>
          <SpoModal
            isOpen={isSpoModalOpen}
            onClose={() => setIsSpoModalOpen(false)}
            onApplyExtraction={handleApplySpoExtraction}
            invoiceYear={extractYearFromInvoiceDate(
              invoiceData.tglInv,
              invoiceData.tglInvIso
            )}
          />
        </Suspense>
      )}

      {/* Modal Konfirmasi Download PDF Invoice */}
      {isDownloadConfirmOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="download-confirm-title"
          data-testid="download-confirm-modal"
        >
          <div className="bg-white rounded-2xl border border-[#547792]/35 shadow-xl w-full max-w-md overflow-hidden">
            {/* Header Modal */}
            <div className="px-6 py-4 bg-[#213448] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Download className="w-4 h-4 text-[#EAE0CF]" aria-hidden="true" />
                <h2 id="download-confirm-title" className="text-sm font-bold">
                  Download PDF Invoice
                </h2>
              </div>
              <button
                type="button"
                disabled={isSavingAndDownloading}
                onClick={() => {
                  setIsDownloadConfirmOpen(false);
                  setDownloadModalError('');
                }}
                aria-label="Tutup Pop-up Download"
                data-testid="download-modal-close-btn"
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center rounded-lg text-[#94B4C1] hover:text-white hover:bg-[#547792]/30 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body Ringkasan Dokumen */}
            <div className="p-6 space-y-4">
              <p className="text-xs text-[#3E5C73] leading-relaxed">
                Pilih apakah dokumen invoice ini akan disimpan ke Arsip Cloud terlebih dahulu atau
                langsung diunduh sebagai PDF.
              </p>

              <div className="p-4 rounded-xl bg-[#F7F5F0] border border-[#547792]/35 divide-y divide-[#94B4C1]/25 text-xs">
                <div className="pb-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#3E5C73]">No. Invoice</span>
                  <span
                    className="font-mono font-bold text-[#213448] text-right"
                    data-testid="download-summary-no-inv"
                  >
                    {invoiceData.noInv.trim() || '-'}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#3E5C73] shrink-0">Klien</span>
                  <span
                    className="font-semibold text-[#213448] text-right truncate"
                    title={invoiceData.namaKlien}
                  >
                    {invoiceData.namaKlien}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#3E5C73]">No. Polisi</span>
                  <span className="font-mono font-semibold text-[#213448] text-right">
                    {invoiceData.noPolisi.trim() || '-'}
                  </span>
                </div>
                <div className="pt-2.5 flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#213448]">Grand Total</span>
                  <span
                    className="font-mono font-bold text-sm text-[#213448] tabular-nums text-right"
                    data-testid="download-summary-total"
                  >
                    Rp {formatCurrencyComma(invoiceTotals.grandTotal)}
                  </span>
                </div>
              </div>

              {downloadModalError && (
                <div
                  role="alert"
                  data-testid="download-modal-error"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{downloadModalError}</span>
                  </div>
                </div>
              )}

              {/* 2 Tombol Opsi Utama */}
              <div className="pt-1 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSavingAndDownloading}
                  onClick={handleDownloadOnly}
                  data-testid="download-only-btn"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/35 border border-[#547792]/55 rounded-lg transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingAndDownloading}
                  onClick={handleSaveAndDownload}
                  data-testid="save-and-download-btn"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSavingAndDownloading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Simpan &amp; Download</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Reset Form */}
      {isResetConfirmOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
        >
          <div className="bg-white rounded-xl border border-[#547792]/35 shadow-xl w-full max-w-md p-6">
            <h2 id="reset-modal-title" className="text-base font-bold text-[#213448]">
              {activePage === 'INVOICE'
                ? 'Konfirmasi Reset Form Invoice'
                : 'Konfirmasi Reset Form PKB'}
            </h2>
            <p className="text-xs text-[#3E5C73] mt-2 leading-relaxed">
              Apakah Anda yakin ingin mengosongkan seluruh input pada form{' '}
              {activePage === 'INVOICE' ? 'Invoice' : 'PKB'} ini? Data yang tersimpan
              otomatis di browser akan direset ke pengaturan awal.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/30 border border-[#547792]/55 rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
              >
                Ya, Reset Form
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kontainer Khusus Cetak A4 (100% tanpa scale/transform/padding workspace) */}
      {(activePage === 'INVOICE' || activePage === 'PKB') && (
        <div
          className="hidden print:block print-sheet-root"
          data-testid="print-sheet-root"
        >
          <Suspense fallback={null}>
            {activePage === 'PKB' ? (
              <PkbPaperPreview
                data={pkbData}
                templateStyle={templateStyle}
                isPrintMode
              />
            ) : (
              <InvoicePaperPreview
                data={invoiceData}
                templateStyle={templateStyle}
                isPrintMode
              />
            )}
          </Suspense>
        </div>
      )}
    </>
  );
}
