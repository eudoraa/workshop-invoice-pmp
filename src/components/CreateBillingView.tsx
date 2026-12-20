import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { ClientPresetId, SavedInvoiceRecord } from '../types/invoice';
import { getClientBadgeMeta } from '../utils/clientBadge';
import {
  calculateBillingGrandTotal,
  DEFAULT_BILLING_RECIPIENT,
  formatBillingDateDmy,
  formatIndonesianDate,
  generateAndDownloadBillingPdf,
  getBillingDocumentTitle,
  getBillingPdfFilename,
  resolveBillingClientGroup,
  sanitizeTagihanNumber,
} from '../utils/billingPdfGenerator';
import {
  groupBilledRecaps,
  sortRecordsByNoInvoiceAsc,
} from '../utils/dashboardLogic';
import { formatCurrencyComma } from '../utils/invoiceLogic';
import {
  filterSavedInvoices,
  filterUnbilledInvoices,
  getConfiguredSheetUrl,
  getRecordDisplayModel,
  getRecordDisplayNoSpo,
  getRecordDisplayTanggalSpo,
  hasBillingStatus,
} from '../utils/invoiceStorage';

interface CreateBillingViewProps {
  records: SavedInvoiceRecord[];
  isLoading: boolean;
  errorMessage: string;
  onMarkInvoicesBilled: (ids: string[], tagihanNumber: string) => Promise<void>;
  onNavigateToArchiveSettings: () => void;
  onNavigateToArchiveRecaps: () => void;
  onNavigateToCreateInvoice: () => void;
}

export const CreateBillingView: React.FC<CreateBillingViewProps> = ({
  records,
  isLoading,
  errorMessage,
  onMarkInvoicesBilled,
  onNavigateToArchiveSettings,
  onNavigateToArchiveRecaps,
  onNavigateToCreateInvoice,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<'ALL' | ClientPresetId>('ALL');

  // Checklist selection mode
  const [isSelectionMode, setIsSelectionMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Billing modal state (create new recap)
  const [isBillingModalOpen, setIsBillingModalOpen] = useState<boolean>(false);
  const [tagihanNumberInput, setTagihanNumberInput] = useState<string>('');
  const [tanggalRekapanInput, setTanggalRekapanInput] = useState<string>(() =>
    formatIndonesianDate()
  );
  const [namaPenerimaInput, setNamaPenerimaInput] = useState<string>(
    DEFAULT_BILLING_RECIPIENT
  );
  const [modalError, setModalError] = useState<string>('');
  const [isSubmittingBilling, setIsSubmittingBilling] = useState<boolean>(false);

  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  const activeConfig = getConfiguredSheetUrl();
  const isConfigured = activeConfig.source !== 'none';

  // Unbilled records strictly sorted ascending by noInvoice (smallest -> largest)
  const unbilledRecords = useMemo(
    () => sortRecordsByNoInvoiceAsc(filterUnbilledInvoices(records)),
    [records]
  );

  const filteredRecords = useMemo(
    () =>
      sortRecordsByNoInvoiceAsc(
        filterSavedInvoices(unbilledRecords, searchQuery, clientFilter)
      ),
    [unbilledRecords, searchQuery, clientFilter]
  );

  // Count existing recaps for the empty state shortcut to Archive
  const recapCount = useMemo(() => groupBilledRecaps(records).length, [records]);

  // Keep selectedIds synced with currently unbilled records (ascending order)
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedRecords = useMemo(
    () => unbilledRecords.filter((rec) => selectedIdSet.has(rec.id)),
    [unbilledRecords, selectedIdSet]
  );

  const selectedTotalNominal = useMemo(
    () => calculateBillingGrandTotal(selectedRecords),
    [selectedRecords]
  );

  const filteredSelectedCount = useMemo(
    () => filteredRecords.filter((rec) => selectedIdSet.has(rec.id)).length,
    [filteredRecords, selectedIdSet]
  );

  const allFilteredSelected =
    filteredRecords.length > 0 && filteredSelectedCount === filteredRecords.length;
  const someFilteredSelected =
    filteredSelectedCount > 0 && filteredSelectedCount < filteredRecords.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  useEffect(() => {
    if (!isBillingModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isBillingModalOpen && !isSubmittingBilling) {
        setIsBillingModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBillingModalOpen, isSubmittingBilling]);

  const summaryGrandTotal = useMemo(
    () => calculateBillingGrandTotal(filteredRecords),
    [filteredRecords]
  );

  const cleanTagihanNum = sanitizeTagihanNumber(tagihanNumberInput);
  const previewFilename = getBillingPdfFilename(selectedRecords, cleanTagihanNum || '94');
  const previewTitle = getBillingDocumentTitle(selectedRecords, cleanTagihanNum || '94');
  const clientGroup = resolveBillingClientGroup(selectedRecords);

  const handleActivateSelectionMode = () => {
    setIsSelectionMode(true);
  };

  const handleCancelSelectionMode = () => {
    setIsSelectionMode(false);
    setSelectedIds([]);
  };

  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredRecords.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set(selectedIds);
      filteredRecords.forEach((rec) => merged.add(rec.id));
      setSelectedIds(Array.from(merged));
    }
  };

  const handleOpenBillingModal = () => {
    if (selectedRecords.length === 0) return;
    setTanggalRekapanInput(formatIndonesianDate());
    setNamaPenerimaInput(DEFAULT_BILLING_RECIPIENT);
    setModalError('');
    setIsBillingModalOpen(true);
  };

  const handleSubmitBillingPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedNum = sanitizeTagihanNumber(tagihanNumberInput);
    if (!cleanedNum) {
      setModalError('Nomor Tagihan wajib diisi dengan angka (contoh: 94).');
      return;
    }
    if (selectedRecords.length === 0) {
      setModalError('Pilih minimal 1 invoice terlebih dahulu.');
      return;
    }

    setModalError('');
    setIsSubmittingBilling(true);

    try {
      // 1. Generate & download official Rekapan Tagihan PDF (auto-sorted ascending)
      generateAndDownloadBillingPdf({
        records: selectedRecords,
        tagihanNumber: cleanedNum,
        tanggalRekapan: tanggalRekapanInput.trim() || formatIndonesianDate(),
        namaPenerima: namaPenerimaInput.trim() || DEFAULT_BILLING_RECIPIENT,
      });

      // 2. Update Status Tagihan to Google Sheets & local archive state
      await onMarkInvoicesBilled(
        selectedRecords.map((rec) => rec.id),
        cleanedNum
      );

      setIsBillingModalOpen(false);
      setIsSelectionMode(false);
      setSelectedIds([]);
      setTagihanNumberInput('');
    } catch (err: unknown) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'PDF telah dibuat, namun gagal memperbarui status tagihan ke Google Sheets.'
      );
    } finally {
      setIsSubmittingBilling(false);
    }
  };

  return (
    <div
      className={`space-y-5 max-w-[1400px] mx-auto ${isSelectionMode ? 'pb-24' : ''}`}
      data-testid="create-billing-view"
    >
      {/* Toolbar: Search, Client Filter, and Single Primary CTA "Buat Tagihan" */}
      <div className="pmp-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          {/* Quick Search Input */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-[#3E5C73] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari No. Invoice, No. Polisi, Model, atau No. SPO..."
              aria-label="Cari Invoice untuk Tagihan"
              data-testid="billing-search-input"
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
            aria-label="Filter Klien Tagihan"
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
                data-testid={`billing-filter-${option.id.toLowerCase()}`}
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

        {/* Right Action: Single Primary Button "Buat Tagihan" */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleActivateSelectionMode}
            disabled={!isConfigured || unbilledRecords.length === 0}
            aria-pressed={isSelectionMode}
            data-testid="billing-start-select-btn"
            className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
              isSelectionMode
                ? 'bg-[#213448] text-[#EAE0CF] ring-2 ring-[#547792]/50'
                : 'bg-[#547792] hover:bg-[#213448] text-white shadow-xs'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buat Tagihan</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          data-testid="billing-error-banner"
          className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* DAFTAR INVOICE BELUM DIREKAP */}
      <div className="pmp-card rounded-2xl overflow-hidden">
          {/* Table Header Strip */}
          <div className="px-5 py-3.5 border-b border-[#547792]/20 flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
            <div className="flex items-center gap-2 text-xs text-[#3E5C73]">
              <span className="font-bold text-[#213448]">Daftar Invoice Belum Direkap</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {filteredRecords.length} dari {unbilledRecords.length} dokumen (urut No. Invoice terkecil)
              </span>
            </div>
            <div className="text-xs text-[#3E5C73]">
              {isSelectionMode
                ? 'Mode Pilih Aktif: centang invoice yang akan direkap'
                : 'Klik tombol "Buat Tagihan" untuk memilih invoice'}
            </div>
          </div>

          {/* State 1: Not Configured */}
          {!isConfigured ? (
            <div
              className="px-6 py-14 text-center max-w-lg mx-auto"
              data-testid="billing-unconfigured-state"
            >
              <div className="w-12 h-12 rounded-xl bg-[#EAE0CF]/60 text-[#213448] flex items-center justify-center mx-auto mb-4">
                <CloudOff className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold text-[#213448]">
                Google Sheets Belum Terhubung
              </h2>
              <p className="text-xs text-[#3E5C73] mt-2 leading-relaxed">
                Hubungkan URL Web App Google Sheets terlebih dahulu melalui halaman Arsip agar daftar
                invoice tersimpan dapat direkap menjadi dokumen tagihan.
              </p>
              <div className="mt-5 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onNavigateToArchiveSettings}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Buka Pengaturan di Arsip</span>
                </button>
              </div>
            </div>
          ) : isLoading && records.length === 0 ? (
            /* State 2: Initial Loading Skeleton */
            <div className="p-5 space-y-3" data-testid="billing-loading-state">
              {[1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="h-11 rounded-lg bg-[#F7F5F0] border border-[#94B4C1]/25 animate-pulse"
                />
              ))}
            </div>
          ) : filteredRecords.length === 0 ? (
            /* State 3: Empty State */
            <div
              className="px-6 py-14 text-center max-w-md mx-auto"
              data-testid="billing-empty-state"
            >
              <div className="w-12 h-12 rounded-xl bg-[#EAE0CF]/60 text-[#213448] flex items-center justify-center mx-auto mb-4">
                {records.length > 0 && unbilledRecords.length === 0 ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-700" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet className="w-6 h-6" aria-hidden="true" />
                )}
              </div>
              <h2 className="text-sm font-bold text-[#213448]">
                {records.length === 0
                  ? 'Belum Ada Invoice Tersimpan'
                  : unbilledRecords.length === 0
                  ? 'Semua invoice sudah direkap ke dalam tagihan.'
                  : 'Tidak Ada Invoice yang Sesuai Filter'}
              </h2>
              <p className="text-xs text-[#3E5C73] mt-2 leading-relaxed">
                {records.length === 0
                  ? 'Simpan invoice melalui tombol "Download PDF Invoice" -> "Simpan & Download" agar muncul di daftar pembuatan tagihan.'
                  : unbilledRecords.length === 0
                  ? 'Seluruh dokumen yang sudah direkap tersimpan di halaman Arsip Dokumen pada menu Daftar Rekapan Tagihan.'
                  : 'Coba ubah kata kunci pencarian atau pilih filter klien "Semua".'}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2.5">
                {unbilledRecords.length > 0 ? (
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
                ) : recapCount > 0 ? (
                  <button
                    type="button"
                    onClick={onNavigateToArchiveRecaps}
                    data-testid="billing-go-to-archive-recaps-btn"
                    className="px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors cursor-pointer"
                  >
                    Lihat Daftar Rekapan di Arsip
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onNavigateToCreateInvoice}
                    className="px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg transition-colors cursor-pointer"
                  >
                    Buat Invoice Baru
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* State 4: Populated Billing Table (Sorted Ascending by No. Invoice) */
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse" data-testid="billing-table">
                  <thead>
                    <tr className="border-b border-[#547792]/30 bg-[#F7F5F0]/60 text-[11px] font-bold text-[#3E5C73]">
                      {isSelectionMode && (
                        <th className="py-3 pl-4 pr-2 w-10 whitespace-nowrap">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                            <input
                              ref={selectAllCheckboxRef}
                              type="checkbox"
                              checked={allFilteredSelected}
                              onChange={handleToggleSelectAllFiltered}
                              aria-label="Pilih Semua"
                              title="Pilih Semua"
                              data-testid="billing-select-all-checkbox"
                              className="w-4 h-4 rounded border-[#94B4C1] text-[#213448] accent-[#213448] cursor-pointer"
                            />
                            <span className="sr-only">Pilih Semua</span>
                          </label>
                        </th>
                      )}
                      <th
                        className={`py-3 ${
                          isSelectionMode ? 'px-2.5' : 'pl-5 pr-3'
                        } whitespace-nowrap`}
                      >
                        No. Invoice
                      </th>
                      <th className="py-3 px-3 whitespace-nowrap">Tanggal</th>
                      <th className="py-3 px-3 whitespace-nowrap">Klien</th>
                      <th className="py-3 px-3 whitespace-nowrap">No. Polisi &amp; Model</th>
                      <th className="py-3 px-3 whitespace-nowrap">No. SPO</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Grand Total</th>
                      <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Status Tagihan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#94B4C1]/25 text-xs">
                    {filteredRecords.map((record) => {
                      const isChecked = selectedIdSet.has(record.id);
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
                          data-testid={`billing-row-${record.id}`}
                          onClick={isSelectionMode ? () => handleToggleRow(record.id) : undefined}
                          className={`transition-colors ${
                            isSelectionMode ? 'cursor-pointer' : ''
                          } ${
                            isChecked
                              ? 'bg-[#EAE0CF]/40 hover:bg-[#EAE0CF]/55'
                              : 'hover:bg-[#F7F5F0]/80'
                          }`}
                        >
                          {isSelectionMode && (
                            <td
                              className="py-3 pl-4 pr-2 align-middle"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleRow(record.id)}
                                aria-label={`Pilih invoice ${record.noInvoice}`}
                                data-testid={`billing-checkbox-${record.id}`}
                                className="w-4 h-4 rounded border-[#94B4C1] text-[#213448] accent-[#213448] cursor-pointer"
                              />
                            </td>
                          )}

                          <td
                            className={`py-3 ${
                              isSelectionMode ? 'px-2.5' : 'pl-5 pr-3'
                            } align-middle whitespace-nowrap`}
                          >
                            <div className="font-mono font-bold text-[#213448]">
                              {record.noInvoice}
                            </div>
                            <div className="text-[11px] text-[#3E5C73] mt-0.5">
                              {record.templateType === 'newgen' ? 'New Gen' : 'Default'}
                            </div>
                          </td>

                          <td className="py-3 px-3 align-middle whitespace-nowrap text-[#213448] text-[11px]">
                            {record.tanggalInvoice}
                          </td>

                          <td className="py-3 px-3 align-middle max-w-[190px]">
                            {(() => {
                              const badge = getClientBadgeMeta(record.presetId);
                              return (
                                <>
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.pillClass}`}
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

                          <td className="py-3 px-3 align-middle max-w-[180px]">
                            <div className="font-mono font-semibold text-[#213448] whitespace-nowrap">
                              {record.noPolisi}
                            </div>
                            <div
                              className="text-[11px] text-[#3E5C73] truncate"
                              title={displayModel}
                              data-testid={`billing-model-${record.id}`}
                            >
                              {displayModel}
                            </div>
                          </td>

                          <td
                            className="py-3 px-3 align-middle max-w-[180px]"
                            data-testid={`billing-spo-${record.id}`}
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
                                data-testid={`billing-spo-date-${record.id}`}
                              >
                                {displayTanggalSpo}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 align-middle text-right font-mono text-xs tabular-nums font-bold text-[#213448] whitespace-nowrap">
                            Rp {formatCurrencyComma(record.grandTotal)}
                          </td>

                          <td
                            className="py-3 pl-3 pr-5 align-middle text-right whitespace-nowrap"
                            data-testid={`billing-status-${record.id}`}
                          >
                            {isBilled ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{record.statusTagihan}</span>
                              </span>
                            ) : (
                              <span className="text-xs text-[#526A7E] font-medium">-</span>
                            )}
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
                <div className="font-mono tabular-nums font-bold text-[#213448]">
                  Total Ditampilkan: Rp {formatCurrencyComma(summaryGrandTotal)}
                </div>
              </div>
            </>
          )}
        </div>

      {/* Floating Action Bar (Pojok Kanan Bawah) saat Mode Checklist Aktif */}
      {isSelectionMode && (
        <div
          data-testid="billing-floating-bar"
          className="no-print fixed bottom-5 right-5 z-40 max-w-[calc(100vw-2.5rem)] bg-[#213448] text-white rounded-2xl shadow-2xl border border-[#547792] px-4 py-3 flex flex-wrap items-center gap-4"
        >
          <div className="flex items-center gap-3 pr-1">
            <div>
              <div
                className="text-xs font-semibold text-[#94B4C1]"
                data-testid="billing-selected-count"
              >
                {selectedRecords.length} invoice dipilih
              </div>
              <div
                className="text-sm font-mono font-bold tabular-nums text-[#EAE0CF]"
                data-testid="billing-selected-total"
              >
                Rp {formatCurrencyComma(selectedTotalNominal)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCancelSelectionMode}
              data-testid="billing-cancel-select-btn"
              className="px-3.5 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#EAE0CF] bg-transparent hover:bg-[#547792]/30 border border-[#94B4C1]/50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleOpenBillingModal}
              disabled={selectedRecords.length === 0}
              data-testid="billing-open-pdf-modal-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#547792] hover:bg-[#648aa7] rounded-lg shadow-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buat PDF Tagihan</span>
            </button>
          </div>
        </div>
      )}

      {/* Pop-up Modal Nomor Tagihan & Generate PDF Rekapan */}
      {isBillingModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="billing-modal-title"
          data-testid="billing-number-modal"
        >
          <div className="bg-white rounded-2xl border border-[#547792]/35 shadow-xl w-full max-w-lg overflow-hidden my-8">
            {/* Header */}
            <div className="px-6 py-4 bg-[#213448] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileCheck2 className="w-4 h-4 text-[#EAE0CF]" aria-hidden="true" />
                <h2 id="billing-modal-title" className="text-sm font-bold">
                  Buat PDF Rekapan Tagihan
                </h2>
              </div>
              <button
                type="button"
                disabled={isSubmittingBilling}
                onClick={() => setIsBillingModalOpen(false)}
                aria-label="Tutup Pop-up Nomor Tagihan"
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center rounded-lg text-[#94B4C1] hover:text-white hover:bg-[#547792]/30 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmitBillingPdf} className="p-6 space-y-4">
              {/* Ringkasan Invoice Terpilih */}
              <div className="p-3.5 rounded-xl bg-[#F7F5F0] border border-[#547792]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-[#3E5C73]">
                  <span className="font-bold text-[#213448]">
                    {selectedRecords.length} invoice terpilih
                  </span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {clientGroup === 'GOFLEET'
                      ? 'GoFleet'
                      : clientGroup === 'OLX'
                      ? 'OLXMobbi'
                      : 'Campuran'}
                  </span>
                </div>
                <div className="font-mono font-bold text-[#213448] tabular-nums">
                  Rp {formatCurrencyComma(selectedTotalNominal)}
                </div>
              </div>

              {/* Input Nomor Tagihan + Preview Label & Filename */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="billing-tagihan-number"
                    className="text-xs font-semibold text-[#213448]"
                  >
                    Nomor Tagihan
                  </label>
                  <span
                    data-testid="billing-tagihan-label-preview"
                    className="font-mono text-xs font-bold text-[#3E5C73]"
                  >
                    {cleanTagihanNum ? `#${cleanTagihanNum}` : '#-'}
                  </span>
                </div>
                <input
                  id="billing-tagihan-number"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  required
                  autoFocus
                  value={tagihanNumberInput}
                  onChange={(e) => {
                    setTagihanNumberInput(e.target.value);
                    setModalError('');
                  }}
                  placeholder="Contoh: 94"
                  data-testid="billing-number-input"
                  className="w-full px-3 py-2 text-sm font-mono font-bold text-[#213448] bg-[#F7F5F0] border border-[#547792]/45 rounded-lg focus:bg-white focus:border-[#547792] focus:ring-2 focus:ring-[#547792]/40"
                />
                <div className="mt-2 p-2.5 rounded-lg bg-[#F7F5F0]/80 border border-[#547792]/30 space-y-1 text-[11px]">
                  <div className="text-[#3E5C73]">
                    Nama file PDF:{' '}
                    <strong
                      className="font-mono text-[#213448]"
                      data-testid="billing-filename-preview"
                    >
                      {previewFilename}
                    </strong>
                  </div>
                  <div className="text-[#3E5C73] truncate" title={previewTitle}>
                    Judul dokumen: <span className="font-semibold text-[#213448]">{previewTitle}</span>
                  </div>
                </div>
              </div>

              {/* Input Tanggal Rekapan & Nama Yang Mengetahui */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="billing-tanggal-rekapan"
                    className="block text-xs font-semibold text-[#213448] mb-1.5"
                  >
                    Tanggal Rekapan
                  </label>
                  <input
                    id="billing-tanggal-rekapan"
                    type="text"
                    value={tanggalRekapanInput}
                    onChange={(e) => setTanggalRekapanInput(e.target.value)}
                    placeholder="6 Desember 2026"
                    data-testid="billing-date-input"
                    className="w-full px-3 py-2 text-xs text-[#213448] bg-[#F7F5F0] border border-[#547792]/45 rounded-lg focus:bg-white focus:border-[#547792] focus:ring-2 focus:ring-[#547792]/40"
                  />
                </div>
                <div>
                  <label
                    htmlFor="billing-nama-penerima"
                    className="block text-xs font-semibold text-[#213448] mb-1.5"
                  >
                    Nama Yang Mengetahui
                  </label>
                  <input
                    id="billing-nama-penerima"
                    type="text"
                    value={namaPenerimaInput}
                    onChange={(e) => setNamaPenerimaInput(e.target.value)}
                    placeholder="Adi Bram Suryana"
                    data-testid="billing-recipient-input"
                    className="w-full px-3 py-2 text-xs text-[#213448] bg-[#F7F5F0] border border-[#547792]/45 rounded-lg focus:bg-white focus:border-[#547792] focus:ring-2 focus:ring-[#547792]/40"
                  />
                </div>
              </div>

              {modalError && (
                <div
                  role="alert"
                  data-testid="billing-modal-error"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Footer Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSubmittingBilling}
                  onClick={() => setIsBillingModalOpen(false)}
                  data-testid="billing-modal-cancel-btn"
                  className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/35 border border-[#547792]/55 rounded-lg transition-colors disabled:opacity-45 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBilling || !cleanTagihanNum}
                  data-testid="billing-modal-submit-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingBilling ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Simpan PDF Tagihan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
