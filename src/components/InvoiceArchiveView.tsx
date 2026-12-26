import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Copy,
  Download,
  Eye,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  History,
  Loader2,
  MinusCircle,
  Pencil,
  PlusCircle,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { ClientPresetId, SavedInvoiceRecord } from '../types/invoice';
import { formatBillingDateDmy } from '../utils/billingPdfGenerator';
import { getClientBadgeMeta } from '../utils/clientBadge';
import {
  BillingRecapGroup,
  groupBilledRecaps,
  sortRecordsByNoInvoiceAsc,
} from '../utils/dashboardLogic';
import { formatCurrencyComma } from '../utils/invoiceLogic';
import {
  APPS_SCRIPT_TEMPLATE,
  computeRecapMembershipDiff,
  filterSavedInvoices,
  getConfiguredSheetUrl,
  getLocalGoogleSheetUrl,
  getRecordDisplayModel,
  getRecordDisplayNoSpo,
  getRecordDisplayTanggalSpo,
  hasBillingStatus,
  parseSavedInvoicePayload,
  setLocalGoogleSheetUrl,
} from '../utils/invoiceStorage';
import { InvoicePaperPreview } from './InvoicePaperPreview';

interface InvoiceArchiveViewProps {
  records: SavedInvoiceRecord[];
  isLoading: boolean;
  errorMessage: string;
  viewMode?: 'INVOICES' | 'RECAPS';
  onViewModeChange?: (mode: 'INVOICES' | 'RECAPS') => void;
  onRefresh: (overrideUrl?: string) => Promise<void>;
  onOpenInvoice: (record: SavedInvoiceRecord) => void;
  onDeleteInvoice: (record: SavedInvoiceRecord) => Promise<void>;
  onUpdateRecapInvoices: (
    tagihanNumber: string,
    addedIds: string[],
    removedIds: string[]
  ) => Promise<void>;
  onNavigateToCreate: () => void;
  isSettingsModalOpen: boolean;
  onOpenSettingsModal: () => void;
  onCloseSettingsModal: () => void;
}

export const InvoiceArchiveView: React.FC<InvoiceArchiveViewProps> = ({
  records,
  isLoading,
  errorMessage,
  viewMode,
  onViewModeChange,
  onRefresh,
  onOpenInvoice,
  onDeleteInvoice,
  onUpdateRecapInvoices,
  onNavigateToCreate,
  isSettingsModalOpen,
  onOpenSettingsModal,
  onCloseSettingsModal,
}) => {
  const [internalViewMode, setInternalViewMode] = useState<'INVOICES' | 'RECAPS'>('INVOICES');
  const activeViewMode = viewMode ?? internalViewMode;
  const handleChangeViewMode = (nextMode: 'INVOICES' | 'RECAPS') => {
    setInternalViewMode(nextMode);
    onViewModeChange?.(nextMode);
  };

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<'ALL' | ClientPresetId>('ALL');

  // Read-only invoice preview modal state
  const [previewRecord, setPreviewRecord] = useState<SavedInvoiceRecord | null>(null);
  const [isDownloadingPreviewPdf, setIsDownloadingPreviewPdf] = useState<boolean>(false);

  // Recap detail, edit & export state
  const [detailRecapTagihan, setDetailRecapTagihan] = useState<string | null>(null);
  const [editingRecapTagihan, setEditingRecapTagihan] = useState<string | null>(null);
  const [draftRecapIds, setDraftRecapIds] = useState<string[]>([]);
  const [recapEditSearch, setRecapEditSearch] = useState<string>('');
  const [recapEditClientFilter, setRecapEditClientFilter] = useState<'ALL' | ClientPresetId>('ALL');
  const [isSavingRecapEdit, setIsSavingRecapEdit] = useState<boolean>(false);
  const [recapEditError, setRecapEditError] = useState<string>('');
  const [exportingExcelTagihan, setExportingExcelTagihan] = useState<string | null>(null);
  const [downloadingPdfTagihan, setDownloadingPdfTagihan] = useState<string | null>(null);

  const parsedPreview = useMemo(() => {
    if (!previewRecord) return null;
    return parseSavedInvoicePayload(previewRecord);
  }, [previewRecord]);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<SavedInvoiceRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string>('');

  // Settings modal state
  const activeConfig = getConfiguredSheetUrl();
  const [sheetUrlInput, setSheetUrlInput] = useState<string>(() => getLocalGoogleSheetUrl());
  const [settingsError, setSettingsError] = useState<string>('');
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);
  const [showScriptGuide, setShowScriptGuide] = useState<boolean>(false);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);

  useEffect(() => {
    if (isSettingsModalOpen) {
      setSheetUrlInput(getLocalGoogleSheetUrl() || getConfiguredSheetUrl().url);
      setSettingsError('');
    }
  }, [isSettingsModalOpen]);

  useEffect(() => {
    if (
      !isSettingsModalOpen &&
      !deleteTarget &&
      !previewRecord &&
      !detailRecapTagihan &&
      !editingRecapTagihan
    ) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteTarget && !isDeleting) {
        setDeleteTarget(null);
      } else if (editingRecapTagihan && !isSavingRecapEdit) {
        setEditingRecapTagihan(null);
      } else if (detailRecapTagihan) {
        setDetailRecapTagihan(null);
      } else if (previewRecord) {
        setPreviewRecord(null);
      } else if (isSettingsModalOpen && !isSavingSettings) {
        onCloseSettingsModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isSettingsModalOpen,
    isSavingSettings,
    deleteTarget,
    isDeleting,
    previewRecord,
    detailRecapTagihan,
    editingRecapTagihan,
    isSavingRecapEdit,
    onCloseSettingsModal,
  ]);

  const filteredRecords = useMemo(
    () => filterSavedInvoices(records, searchQuery, clientFilter),
    [records, searchQuery, clientFilter]
  );

  const summaryTotals = useMemo(() => {
    return filteredRecords.reduce(
      (acc, item) => ({
        jasa: acc.jasa + (Number(item.subTotalJasa) || 0),
        part: acc.part + (Number(item.subTotalPart) || 0),
        grand: acc.grand + (Number(item.grandTotal) || 0),
      }),
      { jasa: 0, part: 0, grand: 0 }
    );
  }, [filteredRecords]);

  // Grouped billing recaps from already-billed records
  const allRecapGroups = useMemo(() => groupBilledRecaps(records), [records]);

  const detailRecap = useMemo(
    () =>
      detailRecapTagihan
        ? allRecapGroups.find((g) => g.tagihanNumber === detailRecapTagihan) ?? null
        : null,
    [allRecapGroups, detailRecapTagihan]
  );

  const editingRecapGroup = useMemo(
    () =>
      editingRecapTagihan
        ? allRecapGroups.find((g) => g.tagihanNumber === editingRecapTagihan) ?? null
        : null,
    [allRecapGroups, editingRecapTagihan]
  );

  const originalRecapIds = useMemo(
    () => (editingRecapGroup ? editingRecapGroup.records.map((r) => r.id) : []),
    [editingRecapGroup]
  );

  const originalRecapIdSet = useMemo(() => new Set(originalRecapIds), [originalRecapIds]);
  const draftRecapIdSet = useMemo(() => new Set(draftRecapIds), [draftRecapIds]);

  const draftIncludedRecords = useMemo(
    () => sortRecordsByNoInvoiceAsc(records.filter((r) => draftRecapIdSet.has(r.id))),
    [records, draftRecapIdSet]
  );

  const draftTotalNominal = useMemo(
    () =>
      draftIncludedRecords.reduce(
        (sum, rec) => sum + Math.round(Number(rec.grandTotal) || 0),
        0
      ),
    [draftIncludedRecords]
  );

  const recapEditDiff = useMemo(
    () => computeRecapMembershipDiff(originalRecapIds, draftRecapIds),
    [originalRecapIds, draftRecapIds]
  );

  const eligibleToAddRecords = useMemo(() => {
    if (!editingRecapTagihan) return [];
    const candidates = records.filter(
      (rec) =>
        !draftRecapIdSet.has(rec.id) &&
        (!hasBillingStatus(rec.statusTagihan) || originalRecapIdSet.has(rec.id))
    );
    return sortRecordsByNoInvoiceAsc(
      filterSavedInvoices(candidates, recapEditSearch, recapEditClientFilter)
    );
  }, [
    editingRecapTagihan,
    records,
    draftRecapIdSet,
    originalRecapIdSet,
    recapEditSearch,
    recapEditClientFilter,
  ]);

  const handleOpenEditRecap = (recap: BillingRecapGroup) => {
    setEditingRecapTagihan(recap.tagihanNumber);
    setDraftRecapIds(recap.records.map((r) => r.id));
    setRecapEditSearch('');
    setRecapEditClientFilter(
      recap.clientGroup === 'GOFLEET'
        ? 'GOFLEET'
        : recap.clientGroup === 'OLX'
        ? 'OLX'
        : 'ALL'
    );
    setRecapEditError('');
  };

  const handleRemoveFromDraftRecap = (id: string) => {
    setDraftRecapIds((prev) => prev.filter((item) => item !== id));
    setRecapEditError('');
  };

  const handleAddToDraftRecap = (id: string) => {
    setDraftRecapIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setRecapEditError('');
  };

  const handleSaveRecapEdit = async (downloadPdfAfterSave: boolean = false) => {
    if (!editingRecapTagihan || isSavingRecapEdit) return;
    if (!recapEditDiff.hasChanges) {
      setEditingRecapTagihan(null);
      return;
    }

    setIsSavingRecapEdit(true);
    setRecapEditError('');
    try {
      const targetTagihan = editingRecapTagihan;
      const nextRecordsForPdf = draftIncludedRecords;
      await onUpdateRecapInvoices(
        targetTagihan,
        recapEditDiff.addedIds,
        recapEditDiff.removedIds
      );
      if (downloadPdfAfterSave && nextRecordsForPdf.length > 0) {
        const {
          DEFAULT_BILLING_RECIPIENT,
          formatIndonesianDate,
          generateAndDownloadBillingPdf,
        } = await import('../utils/billingPdfGenerator');
        generateAndDownloadBillingPdf({
          records: nextRecordsForPdf,
          tagihanNumber: targetTagihan,
          tanggalRekapan: formatIndonesianDate(),
          namaPenerima: DEFAULT_BILLING_RECIPIENT,
        });
      }
      setEditingRecapTagihan(null);
    } catch (err: unknown) {
      setRecapEditError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan perubahan rekapan ke Supabase.'
      );
    } finally {
      setIsSavingRecapEdit(false);
    }
  };

  const filteredRecapGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRecapGroups.filter((group) => {
      if (clientFilter !== 'ALL' && group.clientGroup !== clientFilter) {
        return false;
      }
      if (!q) return true;
      if (
        group.label.toLowerCase().includes(q) ||
        group.tagihanNumber.toLowerCase().includes(q) ||
        group.clientLabel.toLowerCase().includes(q)
      ) {
        return true;
      }
      return group.records.some((rec) => {
        const spo = getRecordDisplayNoSpo(rec).toLowerCase();
        const model = getRecordDisplayModel(rec).toLowerCase();
        return (
          rec.noInvoice.toLowerCase().includes(q) ||
          rec.noPolisi.toLowerCase().includes(q) ||
          spo.includes(q) ||
          model.includes(q)
        );
      });
    });
  }, [allRecapGroups, searchQuery, clientFilter]);

  const recapGrandTotal = useMemo(
    () => filteredRecapGroups.reduce((sum, g) => sum + g.totalNominal, 0),
    [filteredRecapGroups]
  );

  const handleRedownloadRecapPdf = async (recap: BillingRecapGroup) => {
    if (downloadingPdfTagihan) return;
    setDownloadingPdfTagihan(recap.tagihanNumber);
    try {
      const {
        DEFAULT_BILLING_RECIPIENT,
        formatIndonesianDate,
        generateAndDownloadBillingPdf,
      } = await import('../utils/billingPdfGenerator');
      generateAndDownloadBillingPdf({
        records: recap.records,
        tagihanNumber: recap.tagihanNumber,
        tanggalRekapan: formatIndonesianDate(),
        namaPenerima: DEFAULT_BILLING_RECIPIENT,
      });
    } finally {
      setDownloadingPdfTagihan(null);
    }
  };

  const handleDownloadRecapExcel = async (recap: BillingRecapGroup) => {
    if (exportingExcelTagihan) return;
    setExportingExcelTagihan(recap.tagihanNumber);
    try {
      const [{ generateBillingExcel }, { formatIndonesianDate }] = await Promise.all([
        import('../utils/billingExcelGenerator'),
        import('../utils/billingPdfGenerator'),
      ]);
      await generateBillingExcel(recap.records, recap.tagihanNumber, formatIndonesianDate());
    } finally {
      setExportingExcelTagihan(null);
    }
  };

  const handleOpenSettings = () => {
    setSheetUrlInput(getLocalGoogleSheetUrl() || activeConfig.url);
    setSettingsError('');
    onOpenSettingsModal();
  };

  const handleSaveSheetUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError('');
    const result = setLocalGoogleSheetUrl(sheetUrlInput);
    if (!result.ok) {
      setSettingsError(result.error || 'URL tidak valid.');
      return;
    }

    setIsSavingSettings(true);
    try {
      const effectiveUrl = getConfiguredSheetUrl().url;
      if (effectiveUrl) {
        await onRefresh(effectiveUrl);
      }
      onCloseSettingsModal();
    } catch (err: unknown) {
      setSettingsError(
        err instanceof Error ? err.message : 'Gagal terhubung ke Google Sheets Web App.'
      );
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleClearLocalUrl = () => {
    setLocalGoogleSheetUrl('');
    setSheetUrlInput('');
    setSettingsError('');
    onRefresh().catch(() => {
      // Ignore refresh error after clearing local URL
    });
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      setCopiedScript(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await onDeleteInvoice(deleteTarget);
      setDeleteTarget(null);
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error ? err.message : 'Gagal menghapus data dari Arsip Cloud.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const isConfigured = true;

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto" data-testid="invoice-archive-view">
      {/* Toolbar: Search, Client Filter, Refresh, Settings */}
      <div className="pmp-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          {/* Quick Search Input */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-[#3E5C73] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeViewMode === 'INVOICES'
                  ? 'Cari No. Invoice, No. Polisi, Model, atau No. SPO...'
                  : 'Cari Nomor Rekapan (#94), No. Invoice, No. Polisi, atau No. SPO...'
              }
              aria-label="Cari Arsip Invoice"
              data-testid="archive-search-input"
              className="w-full pl-9 pr-8 py-2 min-h-[44px] sm:min-h-0 text-xs text-[#1B2B3C] bg-[#F8FAFC] border border-[#547792]/35 rounded-lg focus:bg-white focus:border-[#486B85] focus:ring-2 focus:ring-[#486B85]/30 transition-colors duration-150"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Bersihkan Pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#3E5C73] hover:text-[#213448] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Segmented Client Filter */}
          <div
            className="inline-flex items-center p-1 rounded-lg bg-[#F7F5F0] border border-[#547792]/40 shrink-0"
            role="group"
            aria-label="Filter Klien"
          >
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'GOFLEET', label: 'GoFleet' },
                { id: 'OLX', label: 'OLXMobbi' },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setClientFilter(option.id)}
                aria-pressed={clientFilter === option.id}
                data-testid={`archive-filter-${option.id.toLowerCase()}`}
                className={`px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  clientFilter === option.id
                    ? 'bg-[#213448] text-white'
                    : 'text-[#3E5C73] hover:text-[#213448]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right Actions: Refresh + Settings */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onRefresh()}
            disabled={isLoading || !isConfigured}
            data-testid="archive-refresh-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/35 border border-[#547792]/55 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          data-testid="archive-error-banner"
          className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onRefresh()}
              className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-100 rounded-lg transition-colors cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <div className="pmp-card rounded-2xl overflow-hidden">
        {/* Table Header Strip with Dropdown Selector & Metadata */}
        <div className="px-5 py-3.5 border-b border-[#547792]/20 flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#3E5C73]">
            <select
              value={activeViewMode}
              onChange={(e) => handleChangeViewMode(e.target.value as 'INVOICES' | 'RECAPS')}
              aria-label="Pilih Jenis Daftar Arsip"
              data-testid="archive-list-select"
              className="font-bold text-xs text-[#213448] bg-white hover:bg-[#EAE0CF]/40 border border-[#547792]/45 rounded-lg px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#547792]/40 transition-colors"
            >
              <option value="INVOICES">Daftar Invoice Tersimpan</option>
              <option value="RECAPS">Daftar Rekapan Tagihan</option>
            </select>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {activeViewMode === 'INVOICES'
                ? `${filteredRecords.length} dari ${records.length} dokumen`
                : `${filteredRecapGroups.length} dari ${allRecapGroups.length} rekapan`}
            </span>
          </div>
          <div className="text-xs text-[#3E5C73]">
            {activeViewMode === 'RECAPS'
              ? 'Otomatis dikelompokkan berdasarkan nomor tagihan (terbaru di atas)'
              : 'Tersinkronisasi otomatis via Database Cloud Supabase'}
          </div>
        </div>

        {/* State 1: Not Configured */}
        {!isConfigured ? (
          <div
            className="px-6 py-14 text-center max-w-lg mx-auto"
            data-testid="archive-unconfigured-state"
          >
            <div className="w-12 h-12 rounded-xl bg-[#EAE0CF]/60 text-[#213448] flex items-center justify-center mx-auto mb-4">
              <CloudOff className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-sm font-bold text-[#213448]">
              Hubungkan Google Sheets Web App untuk Arsip Lintas Komputer
            </h2>
            <p className="text-xs text-[#3E5C73] mt-2 leading-relaxed">
              Tempelkan URL Web App Google Apps Script Anda agar seluruh dokumen invoice yang
              disimpan dapat dibuka, diedit, atau diunduh ulang dari komputer mana pun.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenSettings}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Atur URL Google Sheets</span>
              </button>
              <button
                type="button"
                onClick={onNavigateToCreate}
                className="px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/35 border border-[#547792]/55 rounded-lg transition-colors cursor-pointer"
              >
                Kembali ke Buat Invoice
              </button>
            </div>
          </div>
        ) : isLoading && records.length === 0 ? (
          /* State 2: Initial Loading Skeleton */
          <div className="p-5 space-y-3" data-testid="archive-loading-state">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="h-11 rounded-lg bg-[#F7F5F0] border border-[#94B4C1]/25 animate-pulse"
              />
            ))}
          </div>
        ) : activeViewMode === 'RECAPS' ? (
          filteredRecapGroups.length === 0 ? (
            <div
              className="px-6 py-14 text-center max-w-md mx-auto"
              data-testid="archive-recaps-empty"
            >
              <div className="w-12 h-12 rounded-xl bg-[#EAE0CF]/60 text-[#213448] flex items-center justify-center mx-auto mb-4">
                <History className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold text-[#213448]">
                {allRecapGroups.length === 0
                  ? 'Belum Ada Rekapan Tagihan Dibuat'
                  : 'Tidak Ada Rekapan yang Sesuai Filter'}
              </h2>
              <p className="text-xs text-[#3E5C73] mt-2 leading-relaxed">
                {allRecapGroups.length === 0
                  ? 'Rekapan tagihan yang telah dibuat dari menu Buat Tagihan akan otomatis tersimpan dan dapat diunduh ulang kapan saja di sini.'
                  : 'Coba ubah kata kunci pencarian atau pilih filter klien "Semua".'}
              </p>
              {allRecapGroups.length > 0 && (
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setClientFilter('ALL');
                    }}
                    className="px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors cursor-pointer"
                  >
                    Reset Filter
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table
                  className="w-full text-left border-collapse"
                  data-testid="archive-recaps-table"
                >
                  <thead>
                    <tr className="border-b border-[#547792]/30 bg-[#F7F5F0]/60 text-[11px] font-bold text-[#3E5C73]">
                      <th className="py-3 pl-5 pr-3 whitespace-nowrap">Nomor Rekapan</th>
                      <th className="py-3 px-3 whitespace-nowrap">Klien</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Jumlah Unit</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        Total Nominal Tagihan
                      </th>
                      <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#94B4C1]/25 text-xs">
                    {filteredRecapGroups.map((recap) => (
                      <tr
                        key={recap.tagihanNumber}
                        data-testid={`archive-recap-row-${recap.tagihanNumber}`}
                        className="hover:bg-[#F7F5F0]/80 transition-colors"
                      >
                        <td className="py-3.5 pl-5 pr-3 align-middle whitespace-nowrap">
                          <span className="font-mono text-sm font-bold text-[#213448]">
                            {recap.label}
                          </span>
                          <div className="text-[11px] text-[#3E5C73] mt-0.5">
                            {recap.records[0]?.noInvoice}
                            {recap.records.length > 1
                              ? ` - ${recap.records[recap.records.length - 1]?.noInvoice}`
                              : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                          {(() => {
                            const badge = getClientBadgeMeta(recap.clientGroup);
                            return (
                              <>
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.pillClass}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} aria-hidden="true" />
                                  <span>{recap.clientLabel}</span>
                                </span>
                                <div className="text-[11px] text-slate-500 mt-1">
                                  {recap.clientGroup === 'GOFLEET'
                                    ? 'PT. Solusi Mobilitas Bangsa'
                                    : recap.clientGroup === 'OLX'
                                    ? 'PT. Serasi Mitra Mobil'
                                    : 'Gabungan Klien'}
                                </div>
                              </>
                            );
                          })()}
                        </td>

                        <td className="py-3.5 px-3 align-middle text-center font-mono font-bold tabular-nums text-[#213448] whitespace-nowrap">
                          {recap.unitCount} Unit
                        </td>

                        <td className="py-3.5 px-3 align-middle text-right font-mono font-bold tabular-nums text-[#213448] whitespace-nowrap">
                          Rp {formatCurrencyComma(recap.totalNominal)}
                        </td>

                        <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setDetailRecapTagihan(recap.tagihanNumber)}
                              data-testid={`recap-detail-btn-${recap.tagihanNumber}`}
                              aria-label={`Lihat Detail Rekapan ${recap.label}`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/50 border border-[#547792]/55 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#3E5C73]" aria-hidden="true" />
                              <span>Lihat Detail</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditRecap(recap)}
                              data-testid={`recap-edit-btn-${recap.tagihanNumber}`}
                              aria-label={`Edit Rekapan ${recap.label}`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-[#213448] bg-[#EAE0CF]/75 hover:bg-[#DFD2BC] border border-[#547792]/45 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#213448]" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRedownloadRecapPdf(recap)}
                              disabled={downloadingPdfTagihan === recap.tagihanNumber}
                              data-testid={`recap-download-btn-${recap.tagihanNumber}`}
                              aria-label={`Download PDF Rekapan ${recap.label}`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg shadow-xs transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                            >
                              {downloadingPdfTagihan === recap.tagihanNumber ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>Download PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadRecapExcel(recap)}
                              disabled={exportingExcelTagihan === recap.tagihanNumber}
                              data-testid={`recap-download-excel-btn-${recap.tagihanNumber}`}
                              aria-label={`Download Excel Rekapan ${recap.label}`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                            >
                              {exportingExcelTagihan === recap.tagihanNumber ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>Download Excel</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="px-5 py-3 border-t border-[#547792]/25 bg-[#F7F5F0]/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[#3E5C73]">
                  Total {filteredRecapGroups.length} rekapan ditampilkan
                </span>
                <div className="font-mono tabular-nums font-bold text-[#213448]">
                  Akumulasi Nominal: Rp {formatCurrencyComma(recapGrandTotal)}
                </div>
              </div>
            </>
          )
        ) : filteredRecords.length === 0 ? (
          /* State 3: Empty (No Data or No Search Matches) */
          <div className="px-6 py-14 text-center max-w-md mx-auto" data-testid="archive-empty-state">
            <div className="w-12 h-12 rounded-xl bg-[#EAE0CF]/60 text-[#213448] flex items-center justify-center mx-auto mb-4">
              <Archive className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-sm font-bold text-[#213448]">
              {records.length === 0
                ? 'Belum Ada Invoice Tersimpan di Arsip'
                : 'Tidak Ada Dokumen yang Sesuai Filter'}
            </h2>
            <p className="text-xs text-[#3E5C73] mt-2 leading-relaxed">
              {records.length === 0
                ? 'Klik "Download PDF Invoice" lalu pilih "Simpan & Download" untuk mulai menyimpan arsip transaksi ke Google Sheets.'
                : 'Coba ubah kata kunci pencarian atau pilih filter klien "Semua".'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              {records.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setClientFilter('ALL');
                  }}
                  className="px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors cursor-pointer"
                >
                  Reset Filter
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNavigateToCreate}
                  className="px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors cursor-pointer"
                >
                  Buat Invoice Baru
                </button>
              )}
            </div>
          </div>
        ) : (
          /* State 4: Populated Data Table */
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="archive-table">
                <thead>
                  <tr className="border-b border-[#547792]/30 bg-[#F7F5F0]/60 text-[11px] font-bold text-[#3E5C73]">
                    <th className="py-3 pl-3.5 pr-2 whitespace-nowrap">No. Invoice</th>
                    <th className="py-3 px-2 whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-2 whitespace-nowrap">Klien</th>
                    <th className="py-3 px-2 whitespace-nowrap">No. Polisi &amp; Model</th>
                    <th className="py-3 px-2 whitespace-nowrap">No. SPO</th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">Total Jasa</th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">Total Part</th>
                    <th className="py-3 px-2 text-right whitespace-nowrap">Grand Total</th>
                    <th className="py-3 px-2 text-center whitespace-nowrap">Status Tagihan</th>
                    <th className="py-3 pl-2 pr-3.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#94B4C1]/25 text-xs">
                  {filteredRecords.map((record) => {
                    const isBilled = hasBillingStatus(record.statusTagihan);
                    const displayModel = getRecordDisplayModel(record);
                    const displayNoSpo = getRecordDisplayNoSpo(record);
                    const rawTanggalSpo = getRecordDisplayTanggalSpo(record);
                    const displayTanggalSpo = rawTanggalSpo
                      ? formatBillingDateDmy(rawTanggalSpo)
                      : '';

                    return (
                      <tr
                        key={record.id}
                        data-testid={`archive-row-${record.id}`}
                        className="hover:bg-[#F7F5F0]/80 transition-colors"
                      >
                        <td className="py-3 pl-3.5 pr-2 align-middle whitespace-nowrap">
                          <div className="font-mono font-bold text-[#213448] text-[11px]">
                            {record.noInvoice}
                          </div>
                          <div className="text-[11px] text-[#3E5C73] mt-0.5">
                            {record.templateType === 'newgen' ? 'New Gen' : 'Default'}
                          </div>
                        </td>

                        <td className="py-3 px-2 align-middle whitespace-nowrap text-[#213448] text-[11px]">
                          {record.tanggalInvoice}
                        </td>

                        <td className="py-3 px-2 align-middle max-w-[125px]">
                          {(() => {
                            const badge = getClientBadgeMeta(record.presetId);
                            return (
                              <>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.pillClass}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} aria-hidden="true" />
                                  <span>{badge.label}</span>
                                </span>
                                <div className="text-[11px] text-slate-500 truncate mt-0.5" title={record.klien}>
                                  {record.klien}
                                </div>
                              </>
                            );
                          })()}
                        </td>

                        <td className="py-3 px-2 align-middle max-w-[110px]">
                          <div className="font-mono font-semibold text-[#213448] text-[11px] whitespace-nowrap">
                            {record.noPolisi}
                          </div>
                          <div
                            className="text-[11px] text-[#3E5C73] truncate"
                            title={displayModel}
                            data-testid={`archive-model-${record.id}`}
                          >
                            {displayModel}
                          </div>
                        </td>

                        <td
                          className="py-3 px-2 align-middle max-w-[115px]"
                          data-testid={`archive-spo-${record.id}`}
                        >
                          <div
                            className="font-mono text-[11px] text-[#213448] truncate"
                            title={displayNoSpo}
                          >
                            {displayNoSpo}
                          </div>
                          {displayTanggalSpo && (
                            <div
                              className="text-[11px] text-[#3E5C73] truncate mt-0.5"
                              title={`Tanggal SPO: ${displayTanggalSpo}`}
                              data-testid={`archive-spo-date-${record.id}`}
                            >
                              {displayTanggalSpo}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-2 align-middle text-right font-mono text-[11px] tabular-nums text-[#213448] whitespace-nowrap">
                          Rp {formatCurrencyComma(record.subTotalJasa)}
                        </td>

                        <td className="py-3 px-2 align-middle text-right font-mono text-[11px] tabular-nums text-[#213448] whitespace-nowrap">
                          Rp {formatCurrencyComma(record.subTotalPart)}
                        </td>

                        <td className="py-3 px-2 align-middle text-right font-mono text-[11px] tabular-nums font-bold text-[#213448] whitespace-nowrap">
                          Rp {formatCurrencyComma(record.grandTotal)}
                        </td>

                        <td
                          className="py-3 px-2 align-middle text-center whitespace-nowrap"
                          data-testid={`archive-status-${record.id}`}
                        >
                          {isBilled ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                              {record.statusTagihan}
                            </span>
                          ) : (
                            <span className="text-xs text-[#526A7E] font-medium">-</span>
                          )}
                        </td>

                        <td className="py-3 pl-2 pr-3.5 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewRecord(record)}
                              data-testid={`archive-view-${record.id}`}
                              aria-label={`Lihat pratinjau invoice ${record.noInvoice}`}
                              className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[44px] sm:min-h-0 sm:px-2 sm:py-1.5 text-[11px] font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/60 border border-[#547792]/45 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Eye className="w-3 h-3" aria-hidden="true" />
                              <span>Lihat</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenInvoice(record)}
                              data-testid={`archive-edit-${record.id}`}
                              aria-label={`Edit invoice ${record.noInvoice}`}
                              className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[44px] sm:min-h-0 sm:px-2 sm:py-1.5 text-[11px] font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError('');
                                setDeleteTarget(record);
                              }}
                              data-testid={`archive-delete-${record.id}`}
                              aria-label={`Hapus invoice ${record.noInvoice}`}
                              className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[44px] sm:min-h-0 sm:px-2 sm:py-1.5 text-[11px] font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Summary Footer */}
            <div className="px-5 py-3 border-t border-[#547792]/25 bg-[#F7F5F0]/80 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-[#3E5C73]">
                Ringkasan {filteredRecords.length} dokumen ditampilkan
              </span>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[#213448]">
                <span>Jasa: Rp {formatCurrencyComma(summaryTotals.jasa)}</span>
                <span className="text-[#3E5C73]" aria-hidden="true">
                  ·
                </span>
                <span>Part: Rp {formatCurrencyComma(summaryTotals.part)}</span>
                <span className="text-[#3E5C73]" aria-hidden="true">
                  ·
                </span>
                <span className="font-bold">
                  Grand Total: Rp {formatCurrencyComma(summaryTotals.grand)}
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modal: Pengaturan URL Google Sheets */}
      {isSettingsModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheets-settings-title"
          data-testid="sheets-settings-modal"
        >
          <div className="bg-white rounded-2xl border border-[#547792]/35 shadow-xl w-full max-w-xl overflow-hidden my-8">
            <div className="px-6 py-4 bg-[#213448] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 text-[#EAE0CF]" aria-hidden="true" />
                <h2 id="sheets-settings-title" className="text-sm font-bold">
                  Pengaturan URL Google Sheets Web App
                </h2>
              </div>
              <button
                type="button"
                onClick={onCloseSettingsModal}
                disabled={isSavingSettings}
                aria-label="Tutup Pengaturan URL Sheets"
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center rounded-lg text-[#94B4C1] hover:text-white hover:bg-[#547792]/30 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveSheetUrl} className="p-6 space-y-4">
              {/* Connection Status Summary */}
              <div className="p-3.5 rounded-lg bg-[#F7F5F0] border border-[#547792]/35 text-xs space-y-1">
                <div className="font-semibold text-[#213448]">Status Koneksi Saat Ini</div>
                <div className="text-[#3E5C73]">
                  {activeConfig.source === 'env'
                    ? 'Aktif melalui environment variable VITE_GOOGLE_SHEET_URL.'
                    : activeConfig.source === 'localStorage'
                    ? 'Aktif melalui URL yang disimpan pada browser ini.'
                    : 'Belum ada URL Web App Google Sheets yang dikonfigurasi.'}
                </div>
                {activeConfig.url && (
                  <div className="font-mono text-[11px] text-[#213448] break-all pt-1">
                    {activeConfig.url}
                  </div>
                )}
              </div>

              {/* URL Input */}
              <div>
                <label
                  htmlFor="google-sheet-url-input"
                  className="block text-xs font-semibold text-[#213448] mb-1.5"
                >
                  URL Web App Google Sheets (Fallback Penyimpanan Browser)
                </label>
                <input
                  id="google-sheet-url-input"
                  type="url"
                  value={sheetUrlInput}
                  onChange={(e) => {
                    setSheetUrlInput(e.target.value);
                    setSettingsError('');
                  }}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  data-testid="sheets-url-input"
                  className="w-full px-3 py-2 text-xs font-mono text-[#213448] bg-[#F7F5F0] border border-[#547792]/45 rounded-lg focus:bg-white focus:border-[#547792] focus:ring-2 focus:ring-[#547792]/40"
                />
                <p className="text-[11px] text-[#3E5C73] mt-1.5">
                  Jika <code className="font-mono">VITE_GOOGLE_SHEET_URL</code> sudah diatur di
                  server/env, sistem memprioritaskannya sebagai URL utama.
                </p>
              </div>

              {settingsError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{settingsError}</span>
                </div>
              )}

              {/* Collapsible Apps Script Reference */}
              <div className="border border-[#547792]/35 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowScriptGuide((prev) => !prev)}
                  aria-expanded={showScriptGuide}
                  className="w-full px-3.5 py-2.5 min-h-[44px] sm:min-h-0 bg-[#F7F5F0]/80 hover:bg-[#EAE0CF]/40 flex items-center justify-between text-xs font-semibold text-[#213448] transition-colors cursor-pointer"
                >
                  <span>Contoh Kode Google Apps Script (doGet &amp; doPost)</span>
                  {showScriptGuide ? (
                    <ChevronUp className="w-4 h-4 text-[#3E5C73]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#3E5C73]" aria-hidden="true" />
                  )}
                </button>
                {showScriptGuide && (
                  <div className="p-3.5 bg-white border-t border-[#547792]/25 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#3E5C73]">
                        Deploy sebagai Web App (Execute as: Me, Who has access: Anyone).
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 sm:py-1 text-[11px] font-semibold text-[#213448] bg-[#F7F5F0] hover:bg-[#EAE0CF]/60 border border-[#547792]/50 rounded-md transition-colors shrink-0 cursor-pointer"
                      >
                        {copiedScript ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            <span>Salin Kode</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-3 rounded-lg bg-[#213448] text-[#EAE0CF] text-[11px] font-mono overflow-x-auto max-h-44 leading-relaxed">
                      {APPS_SCRIPT_TEMPLATE}
                    </pre>
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {getLocalGoogleSheetUrl() ? (
                  <button
                    type="button"
                    onClick={handleClearLocalUrl}
                    className="px-3 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                  >
                    Hapus URL Lokal
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCloseSettingsModal}
                    disabled={isSavingSettings}
                    className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/35 border border-[#547792]/55 rounded-lg transition-colors cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    data-testid="sheets-save-url-btn"
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>{isSavingSettings ? 'Menghubungkan...' : 'Simpan & Muat Data'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Rekapan Tagihan */}
      {detailRecap && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recap-detail-modal-title"
          data-testid="recap-detail-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setDetailRecapTagihan(null);
            }
          }}
        >
          <div className="bg-white rounded-2xl border border-[#547792]/35 shadow-xl w-full max-w-4xl overflow-hidden my-8">
            {/* Header */}
            <div className="px-6 py-4 bg-[#213448] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="recap-detail-modal-title"
                  className="text-sm font-bold flex items-center gap-2"
                >
                  <FileCheck2 className="w-4 h-4 text-[#EAE0CF] shrink-0" aria-hidden="true" />
                  <span>
                    Detail Rekapan Tagihan {detailRecap.label} - {detailRecap.clientLabel}
                  </span>
                </h2>
                <p className="text-[11px] text-[#94B4C1] mt-0.5">
                  {detailRecap.unitCount} unit invoice (diurutkan dari No. Invoice terkecil ke terbesar)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailRecapTagihan(null)}
                aria-label="Tutup Modal Detail Rekapan"
                data-testid="recap-detail-close-btn"
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center rounded-lg text-[#94B4C1] hover:text-white hover:bg-[#547792]/30 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body Table */}
            <div className="max-h-[60vh] overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="recap-detail-table">
                <thead className="sticky top-0 bg-[#F7F5F0] border-b border-[#547792]/30 text-[11px] font-bold text-[#3E5C73]">
                  <tr>
                    <th className="py-2.5 pl-5 pr-2 text-center whitespace-nowrap">No.</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Tanggal SPO</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">No. SPO</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">No. Invoice</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Jenis Mobil</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">No. Polisi</th>
                    <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#94B4C1]/25 text-xs">
                  {detailRecap.records.map((rec, index) => {
                    const tanggalSpo = formatBillingDateDmy(
                      getRecordDisplayTanggalSpo(rec) || rec.tanggalInvoice
                    );
                    const noSpo = getRecordDisplayNoSpo(rec);
                    const model = getRecordDisplayModel(rec).toUpperCase();
                    return (
                      <tr key={rec.id} className="hover:bg-[#F7F5F0]/60">
                        <td className="py-2.5 pl-5 pr-2 text-center font-mono tabular-nums text-[#3E5C73]">
                          {index + 1}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-[#213448] text-[11px]">
                          {tanggalSpo}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[#213448] whitespace-nowrap">
                          {noSpo}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[#213448] whitespace-nowrap">
                          {rec.noInvoice}
                        </td>
                        <td
                          className="py-2.5 px-3 text-[#213448] text-[11px] max-w-[180px] truncate"
                          title={model}
                        >
                          {model}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#213448] whitespace-nowrap">
                          {rec.noPolisi.toUpperCase()}
                        </td>
                        <td className="py-2.5 pl-3 pr-5 text-right font-mono font-bold tabular-nums text-[#213448] whitespace-nowrap">
                          Rp {formatCurrencyComma(rec.grandTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-[#F7F5F0]/90 border-t border-[#547792]/25 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#3E5C73]">
                Total Tagihan {detailRecap.label}:{' '}
                <strong className="font-mono text-sm text-[#213448] tabular-nums ml-1">
                  Rp {formatCurrencyComma(detailRecap.totalNominal)}
                </strong>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDetailRecapTagihan(null)}
                  className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/40 border border-[#547792]/55 rounded-lg transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailRecap;
                    setDetailRecapTagihan(null);
                    handleOpenEditRecap(target);
                  }}
                  data-testid="recap-detail-edit-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-[#EAE0CF] hover:bg-[#DFD2BC] border border-[#547792]/40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Rekapan</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRedownloadRecapPdf(detailRecap)}
                  disabled={downloadingPdfTagihan === detailRecap.tagihanNumber}
                  data-testid="recap-detail-download-pdf-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg shadow-xs transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {downloadingPdfTagihan === detailRecap.tagihanNumber ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadRecapExcel(detailRecap)}
                  disabled={exportingExcelTagihan === detailRecap.tagihanNumber}
                  data-testid="recap-detail-download-excel-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {exportingExcelTagihan === detailRecap.tagihanNumber ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Download Excel</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Rekapan Tagihan (Take Out / Tambah Invoice) */}
      {editingRecapTagihan && editingRecapGroup && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recap-edit-modal-title"
          data-testid="recap-edit-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingRecapEdit) {
              setEditingRecapTagihan(null);
            }
          }}
        >
          <div className="bg-white rounded-2xl border border-[#547792]/35 shadow-xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 bg-[#213448] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="recap-edit-modal-title"
                  className="text-sm font-bold flex items-center gap-2"
                >
                  <Pencil className="w-4 h-4 text-[#EAE0CF] shrink-0" aria-hidden="true" />
                  <span>
                    Edit Rekapan Tagihan #{editingRecapTagihan} - {editingRecapGroup.clientLabel}
                  </span>
                </h2>
                <p className="text-[11px] text-[#94B4C1] mt-0.5">
                  Keluarkan (take out) invoice yang tidak jadi ditagih atau tambahkan invoice yang belum direkap.
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingRecapEdit}
                onClick={() => setEditingRecapTagihan(null)}
                aria-label="Tutup Modal Edit Rekapan"
                data-testid="recap-edit-close-btn"
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center rounded-lg text-[#94B4C1] hover:text-white hover:bg-[#547792]/30 transition-colors disabled:opacity-40 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body: 2 Columns (Included vs Available Unbilled) */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-4 bg-[#F8FAFC]">
              {/* Panel Kiri: Invoice di Dalam Rekapan Ini */}
              <div className="bg-white rounded-xl border border-[#547792]/30 flex flex-col overflow-hidden min-h-[320px] max-h-[58vh]">
                <div className="px-4 py-3 bg-[#F7F5F0] border-b border-[#547792]/25 flex items-center justify-between gap-2 shrink-0">
                  <div>
                    <div className="text-xs font-bold text-[#213448]">
                      Invoice di Rekapan #{editingRecapTagihan}
                    </div>
                    <div className="text-[11px] text-[#3E5C73] mt-0.5 font-mono tabular-nums">
                      {draftIncludedRecords.length} unit · Rp {formatCurrencyComma(draftTotalNominal)}
                    </div>
                  </div>
                  {recapEditDiff.hasChanges && (
                    <div className="flex items-center gap-1.5 text-[10px] font-bold">
                      {recapEditDiff.addedIds.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          +{recapEditDiff.addedIds.length} baru
                        </span>
                      )}
                      {recapEditDiff.removedIds.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                          -{recapEditDiff.removedIds.length} keluar
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#94B4C1]/20">
                  {draftIncludedRecords.length === 0 ? (
                    <div className="p-6 text-center space-y-2">
                      <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        <AlertCircle className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <p className="text-xs font-bold text-[#213448]">
                        Semua invoice telah dikeluarkan dari Rekapan #{editingRecapTagihan}
                      </p>
                      <p className="text-[11px] text-[#3E5C73] leading-relaxed">
                        Jika disimpan dalam kondisi kosong, Rekapan #{editingRecapTagihan} akan
                        dihapus dari daftar rekapan dan seluruh invoicenya kembali ke status Belum
                        Direkap.
                      </p>
                    </div>
                  ) : (
                    draftIncludedRecords.map((rec, idx) => {
                      const isNewlyAdded = !originalRecapIdSet.has(rec.id);
                      const badge = getClientBadgeMeta(rec.presetId);
                      return (
                        <div
                          key={rec.id}
                          data-testid={`recap-edit-included-${rec.id}`}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs ${
                            isNewlyAdded ? 'bg-emerald-50/50' : 'hover:bg-[#F7F5F0]/60'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] text-[#3E5C73] tabular-nums">
                                {idx + 1}.
                              </span>
                              <span className="font-mono font-bold text-[#213448]">
                                {rec.noInvoice}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.pillClass}`}
                              >
                                {badge.label}
                              </span>
                              {isNewlyAdded && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  Baru
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#3E5C73] truncate mt-0.5">
                              <span className="font-mono font-semibold text-[#213448]">
                                {rec.noPolisi}
                              </span>{' '}
                              · {getRecordDisplayModel(rec)} ·{' '}
                              <span className="font-mono">{getRecordDisplayNoSpo(rec)}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono font-bold tabular-nums text-[#213448] whitespace-nowrap">
                              Rp {formatCurrencyComma(rec.grandTotal)}
                            </span>
                            <button
                              type="button"
                              disabled={isSavingRecapEdit}
                              onClick={() => handleRemoveFromDraftRecap(rec.id)}
                              data-testid={`recap-edit-remove-${rec.id}`}
                              aria-label={`Keluarkan invoice ${rec.noInvoice} dari rekapan`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 text-[11px] font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-300 rounded-lg transition-colors whitespace-nowrap disabled:opacity-45 cursor-pointer"
                            >
                              <MinusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Keluarkan</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Panel Kanan: Tambahkan Invoice Belum Direkap */}
              <div className="bg-white rounded-xl border border-[#547792]/30 flex flex-col overflow-hidden min-h-[320px] max-h-[58vh]">
                <div className="px-4 py-3 bg-[#F7F5F0] border-b border-[#547792]/25 space-y-2.5 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#213448]">
                      Tambah Invoice Belum Direkap
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#3E5C73]">
                      {eligibleToAddRecords.length} tersedia
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="w-3.5 h-3.5 text-[#3E5C73] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={recapEditSearch}
                        onChange={(e) => setRecapEditSearch(e.target.value)}
                        placeholder="Cari No. Invoice, No. Polisi, Model, SPO..."
                        aria-label="Cari invoice belum direkap untuk ditambahkan"
                        data-testid="recap-edit-search-input"
                        className="w-full pl-8 pr-7 py-1.5 text-xs text-[#1B2B3C] bg-white border border-[#547792]/35 rounded-lg focus:border-[#486B85] focus:ring-2 focus:ring-[#486B85]/25"
                      />
                      {recapEditSearch && (
                        <button
                          type="button"
                          onClick={() => setRecapEditSearch('')}
                          aria-label="Bersihkan pencarian invoice"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#3E5C73] hover:text-[#213448] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div
                      className="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#547792]/35 shrink-0"
                      role="group"
                      aria-label="Filter klien invoice tersedia"
                    >
                      {(
                        [
                          { id: 'ALL', label: 'Semua' },
                          { id: 'GOFLEET', label: 'GoFleet' },
                          { id: 'OLX', label: 'OLXMobbi' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRecapEditClientFilter(opt.id)}
                          aria-pressed={recapEditClientFilter === opt.id}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            recapEditClientFilter === opt.id
                              ? 'bg-[#213448] text-white'
                              : 'text-[#3E5C73] hover:text-[#213448]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#94B4C1]/20">
                  {eligibleToAddRecords.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#3E5C73]">
                      Tidak ada invoice belum direkap yang sesuai filter saat ini.
                    </div>
                  ) : (
                    eligibleToAddRecords.map((rec) => {
                      const wasRemovedInSession = originalRecapIdSet.has(rec.id);
                      const badge = getClientBadgeMeta(rec.presetId);
                      return (
                        <div
                          key={rec.id}
                          data-testid={`recap-edit-available-${rec.id}`}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs ${
                            wasRemovedInSession ? 'bg-amber-50/50' : 'hover:bg-[#F7F5F0]/60'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-[#213448]">
                                {rec.noInvoice}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.pillClass}`}
                              >
                                {badge.label}
                              </span>
                              {wasRemovedInSession && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                  Baru dikeluarkan
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#3E5C73] truncate mt-0.5">
                              <span className="font-mono font-semibold text-[#213448]">
                                {rec.noPolisi}
                              </span>{' '}
                              · {getRecordDisplayModel(rec)} ·{' '}
                              <span className="font-mono">{getRecordDisplayNoSpo(rec)}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono font-bold tabular-nums text-[#213448] whitespace-nowrap">
                              Rp {formatCurrencyComma(rec.grandTotal)}
                            </span>
                            <button
                              type="button"
                              disabled={isSavingRecapEdit}
                              onClick={() => handleAddToDraftRecap(rec.id)}
                              data-testid={`recap-edit-add-${rec.id}`}
                              aria-label={`Tambahkan invoice ${rec.noInvoice} ke rekapan`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] sm:min-h-0 text-[11px] font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors whitespace-nowrap disabled:opacity-45 cursor-pointer"
                            >
                              <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Tambah</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {recapEditError && (
              <div
                role="alert"
                className="mx-5 mb-2 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700 shrink-0"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{recapEditError}</span>
              </div>
            )}

            {/* Footer Actions */}
            <div className="px-5 sm:px-6 py-4 bg-white border-t border-[#547792]/25 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-[#3E5C73]">
                Total Baru ({draftIncludedRecords.length} Unit):{' '}
                <strong className="font-mono text-sm text-[#213448] tabular-nums ml-1">
                  Rp {formatCurrencyComma(draftTotalNominal)}
                </strong>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSavingRecapEdit}
                  onClick={() => setEditingRecapTagihan(null)}
                  className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/40 border border-[#547792]/55 rounded-lg transition-colors disabled:opacity-45 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!recapEditDiff.hasChanges || isSavingRecapEdit}
                  onClick={() => handleSaveRecapEdit(false)}
                  data-testid="recap-edit-save-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#213448] hover:bg-[#162638] rounded-lg shadow-xs transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSavingRecapEdit ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Simpan Perubahan</span>
                </button>
                {draftIncludedRecords.length > 0 && (
                  <button
                    type="button"
                    disabled={!recapEditDiff.hasChanges || isSavingRecapEdit}
                    onClick={() => handleSaveRecapEdit(true)}
                    data-testid="recap-edit-save-pdf-btn"
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg shadow-xs transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSavingRecapEdit ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Simpan &amp; Download PDF</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Pratinjau Invoice (Hanya Lihat) */}
      {previewRecord && parsedPreview && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-preview-modal-title"
          data-testid="archive-preview-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPreviewRecord(null);
            }
          }}
        >
          <div className="bg-white rounded-2xl border border-[#547792]/35 shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Header Modal */}
            <div className="px-4 sm:px-6 py-3.5 bg-[#213448] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Eye className="w-4 h-4 text-[#EAE0CF] shrink-0" aria-hidden="true" />
                  <h2 id="archive-preview-modal-title" className="text-sm font-bold">
                    Pratinjau Invoice (Hanya Lihat)
                  </h2>
                  <span className="px-2 py-0.5 rounded bg-[#547792]/45 text-[#EAE0CF] font-mono text-[11px] font-semibold">
                    {previewRecord.noInvoice}
                  </span>
                </div>
                <p className="text-[11px] text-[#EAE0CF]/80 mt-0.5 truncate">
                  {previewRecord.noPolisi} · {getRecordDisplayModel(previewRecord)} ·{' '}
                  {previewRecord.klien}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                aria-label="Tutup pratinjau invoice"
                data-testid="archive-preview-close-btn"
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center rounded-lg text-[#94B4C1] hover:text-white hover:bg-[#547792]/30 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Paper Preview Canvas */}
            <div className="flex-1 overflow-y-auto overflow-x-auto bg-[#F0ECE3] p-3 sm:p-6">
              <div className="min-w-[680px] max-w-[780px] mx-auto shadow-md rounded-sm">
                <InvoicePaperPreview
                  data={parsedPreview.invoiceData}
                  templateStyle={parsedPreview.templateType}
                />
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#547792]/25 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="text-[11px] text-[#3E5C73] flex flex-wrap items-center gap-2">
                <span>
                  Tgl: <strong className="text-[#213448]">{previewRecord.tanggalInvoice}</strong>
                </span>
                {hasBillingStatus(previewRecord.statusTagihan) && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {previewRecord.statusTagihan}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewRecord(null)}
                  data-testid="archive-preview-dismiss-btn"
                  className="px-3.5 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/40 border border-[#547792]/50 rounded-lg transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={isDownloadingPreviewPdf}
                  onClick={async () => {
                    if (isDownloadingPreviewPdf) return;
                    setIsDownloadingPreviewPdf(true);
                    try {
                      const { generateAndDownloadInvoicePdf } = await import(
                        '../utils/pdfGenerator'
                      );
                      generateAndDownloadInvoicePdf(
                        parsedPreview.invoiceData,
                        parsedPreview.templateType
                      );
                    } finally {
                      setIsDownloadingPreviewPdf(false);
                    }
                  }}
                  data-testid="archive-preview-download-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-[#EAE0CF] hover:bg-[#DFD2BC] border border-[#547792]/35 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isDownloadingPreviewPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = previewRecord;
                    setPreviewRecord(null);
                    onOpenInvoice(target);
                  }}
                  data-testid="archive-preview-edit-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Invoice</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Hapus Invoice */}
      {deleteTarget && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-archive-title"
          data-testid="archive-delete-modal"
        >
          <div className="bg-white rounded-xl border border-[#547792]/35 shadow-xl w-full max-w-md p-6">
            <h2 id="delete-archive-title" className="text-base font-bold text-[#213448]">
              Hapus Invoice dari Arsip?
            </h2>
            <p className="text-xs text-[#3E5C73] mt-2 leading-relaxed">
              Dokumen{' '}
              <strong className="font-mono text-[#213448]">{deleteTarget.noInvoice}</strong> (
              {deleteTarget.noPolisi} · {deleteTarget.klien}) akan dihapus permanen dari Arsip
              Cloud.
            </p>
            {deleteError && (
              <div className="mt-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {deleteError}
              </div>
            )}
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/35 border border-[#547792]/55 rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                data-testid="archive-confirm-delete-btn"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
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
