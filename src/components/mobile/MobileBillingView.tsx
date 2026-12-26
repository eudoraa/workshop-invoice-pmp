import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Search,
} from 'lucide-react';
import { ClientPresetId, SavedInvoiceRecord } from '../../types/invoice';
import {
  calculateBillingGrandTotal,
  DEFAULT_BILLING_RECIPIENT,
  formatIndonesianDate,
  generateAndDownloadBillingPdf,
  sanitizeTagihanNumber,
} from '../../utils/billingPdfGenerator';
import { generateBillingExcel } from '../../utils/billingExcelGenerator';
import { sortRecordsByNoInvoiceAsc } from '../../utils/dashboardLogic';
import { formatCurrencyComma } from '../../utils/invoiceLogic';
import {
  filterSavedInvoices,
  filterUnbilledInvoices,
  getRecordDisplayModel,
} from '../../utils/invoiceStorage';
import { MobileSheet } from './MobilePrimitives';

interface MobileBillingViewProps {
  records: SavedInvoiceRecord[];
  isLoading: boolean;
  onMarkInvoicesBilled: (ids: string[], tagihanNumber: string) => Promise<void>;
  onNavigateToArchiveRecaps: () => void;
  onNotify: (msg: string) => void;
}

export const MobileBillingView: React.FC<MobileBillingViewProps> = ({
  records,
  isLoading,
  onMarkInvoicesBilled,
  onNavigateToArchiveRecaps,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<'ALL' | ClientPresetId>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalMode, setModalMode] = useState<'PDF' | 'EXCEL' | null>(null);
  const [tagihanNumber, setTagihanNumber] = useState<string>('');
  const [tanggalRekapan, setTanggalRekapan] = useState<string>(() => formatIndonesianDate());
  const [namaPenerima, setNamaPenerima] = useState<string>(DEFAULT_BILLING_RECIPIENT);
  const [modalError, setModalError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const unbilledRecords = useMemo(
    () => sortRecordsByNoInvoiceAsc(filterUnbilledInvoices(records)),
    [records]
  );

  const filtered = useMemo(
    () =>
      sortRecordsByNoInvoiceAsc(
        filterSavedInvoices(unbilledRecords, searchQuery, clientFilter)
      ),
    [unbilledRecords, searchQuery, clientFilter]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedRecords = useMemo(
    () => unbilledRecords.filter((r) => selectedSet.has(r.id)),
    [unbilledRecords, selectedSet]
  );
  const selectedTotal = useMemo(
    () => calculateBillingGrandTotal(selectedRecords),
    [selectedRecords]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filtered.map((r) => r.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleSubmitBilling = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNum = sanitizeTagihanNumber(tagihanNumber);
    if (!cleanNum) {
      setModalError('Nomor Tagihan wajib diisi (misal: 043).');
      return;
    }
    if (selectedRecords.length === 0) {
      setModalError('Pilih minimal 1 invoice terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    setModalError('');
    try {
      if (modalMode === 'EXCEL') {
        const filename = await generateBillingExcel(
          selectedRecords,
          cleanNum,
          tanggalRekapan.trim() || formatIndonesianDate(),
          namaPenerima.trim() || DEFAULT_BILLING_RECIPIENT
        );
        await onMarkInvoicesBilled(
          selectedRecords.map((r) => r.id),
          cleanNum
        );
        onNotify(`Mengunduh ${filename} & menandai ${selectedRecords.length} invoice sudah direkap.`);
      } else {
        const filename = generateAndDownloadBillingPdf({
          records: selectedRecords,
          tagihanNumber: cleanNum,
          tanggalRekapan: tanggalRekapan.trim() || formatIndonesianDate(),
          namaPenerima: namaPenerima.trim() || DEFAULT_BILLING_RECIPIENT,
        });
        await onMarkInvoicesBilled(
          selectedRecords.map((r) => r.id),
          cleanNum
        );
        onNotify(`Mengunduh ${filename}`);
      }
      setSelectedIds([]);
      setTagihanNumber('');
      setModalMode(null);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Gagal membuat rekapan tagihan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-3.5 pb-24 m-view-enter" data-testid="mobile-billing-view">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pt-1">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight" style={{ color: 'var(--m-text-primary)' }}>
            Buat Tagihan
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--m-text-muted)' }}>
            {unbilledRecords.length} invoice belum direkap (urut naik)
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateToArchiveRecaps}
          className="px-3 py-2 rounded-xl text-xs font-semibold shrink-0"
          style={{
            backgroundColor: 'var(--m-bg-surface)',
            border: '1px solid var(--m-border-hairline)',
            color: 'var(--m-text-primary)',
          }}
        >
          Lihat Rekapan
        </button>
      </div>

      {/* Search + Filters */}
      <div className="relative">
        <Search
          className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: 'var(--m-text-muted)' }}
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari No. Invoice atau No. Polisi..."
          aria-label="Cari invoice belum direkap"
          className="w-full min-h-[44px] pl-10 pr-4 rounded-full text-xs font-medium outline-none"
          style={{
            backgroundColor: 'var(--m-bg-surface)',
            border: '1px solid var(--m-border-hairline)',
            color: 'var(--m-text-primary)',
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(['ALL', 'GOFLEET', 'OLX'] as const).map((preset) => {
            const active = clientFilter === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setClientFilter(preset)}
                className="px-3 py-1.5 min-h-[36px] rounded-full text-xs font-semibold whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--m-accent-primary)' : 'var(--m-bg-surface)',
                  color: active ? 'var(--m-accent-on-primary)' : 'var(--m-text-secondary)',
                  border: `1px solid ${active ? 'var(--m-accent-primary)' : 'var(--m-border-hairline)'}`,
                }}
              >
                {preset === 'ALL' ? 'Semua' : preset === 'GOFLEET' ? 'GoFleet' : 'OLXMobbi'}
              </button>
            );
          })}
        </div>

        {filtered.length > 0 && (
          <button
            type="button"
            onClick={toggleSelectAllFiltered}
            className="text-xs font-bold shrink-0 px-2 py-1"
            style={{ color: 'var(--m-accent-text)' }}
          >
            {filtered.every((r) => selectedSet.has(r.id)) ? 'Batal Semua' : 'Pilih Semua'}
          </button>
        )}
      </div>

      {/* Checklist Items */}
      {isLoading && records.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="m-card p-4">
              <div className="m-skeleton h-12 w-full" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="m-card p-8 text-center space-y-2">
          <p className="text-xs font-semibold" style={{ color: 'var(--m-text-primary)' }}>
            Semua invoice sudah masuk rekapan tagihan.
          </p>
          <p className="text-xs" style={{ color: 'var(--m-text-muted)' }}>
            Anda dapat melihat atau mengunduh ulang daftar rekapan di menu Arsip.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((rec) => {
            const checked = selectedSet.has(rec.id);
            const isGf = rec.presetId === 'GOFLEET';
            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => toggleSelect(rec.id)}
                className="w-full m-card p-3.5 flex items-center gap-3 text-left transition-all active:scale-[0.985]"
                style={{
                  borderColor: checked ? 'var(--m-accent-primary)' : 'var(--m-border-hairline)',
                  backgroundColor: checked ? 'var(--m-accent-soft)' : 'var(--m-bg-surface)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors"
                  style={{
                    backgroundColor: checked ? 'var(--m-accent-primary)' : 'var(--m-bg-subtle)',
                    border: `1.5px solid ${checked ? 'var(--m-accent-primary)' : 'var(--m-border-strong)'}`,
                    color: '#FFFFFF',
                  }}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                </span>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="text-[13.5px] font-bold tabular-nums"
                      style={{ color: 'var(--m-text-primary)' }}
                    >
                      {rec.noInvoice}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      style={{
                        backgroundColor: isGf
                          ? 'var(--m-badge-gofleet-bg)'
                          : 'var(--m-badge-olx-bg)',
                        color: isGf
                          ? 'var(--m-badge-gofleet-text)'
                          : 'var(--m-badge-olx-text)',
                      }}
                    >
                      {isGf ? 'GoFleet' : 'OLXMobbi'}
                    </span>
                  </div>
                  <div
                    className="text-[11.5px] truncate tabular-nums mt-0.5"
                    style={{ color: 'var(--m-text-muted)' }}
                  >
                    {rec.noPolisi} · {getRecordDisplayModel(rec)}
                  </div>
                </div>

                <div
                  className="text-xs font-bold tabular-nums shrink-0"
                  style={{ color: 'var(--m-text-primary)' }}
                >
                  Rp {formatCurrencyComma(rec.grandTotal)}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Floating Bottom Action Bar (above 5-slot Bottom Nav) */}
      <div
        className="fixed left-0 right-0 z-30 px-4 py-3 m-sticky-action-bar"
        style={{ bottom: 'calc(66px + env(safe-area-inset-bottom))' }}
      >
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div
              className="text-[10.5px] font-semibold uppercase tracking-wide tabular-nums"
              style={{ color: 'var(--m-text-muted)' }}
            >
              {selectedRecords.length} Invoice Dipilih
            </div>
            <div
              className="text-sm font-bold tabular-nums truncate"
              style={{ color: 'var(--m-text-primary)' }}
            >
              Rp {formatCurrencyComma(selectedTotal)}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={selectedRecords.length === 0}
              onClick={() => {
                setModalError('');
                setModalMode('EXCEL');
              }}
              className="min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45"
              style={{
                backgroundColor: 'var(--m-excel-bg)',
                color: 'var(--m-excel-text)',
              }}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              disabled={selectedRecords.length === 0}
              onClick={() => {
                setModalError('');
                setModalMode('PDF');
              }}
              className="min-h-[42px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45"
              style={{
                backgroundColor: 'var(--m-accent-primary)',
                color: 'var(--m-accent-on-primary)',
              }}
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buat PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Billing Form Sheet */}
      <MobileSheet
        isOpen={modalMode !== null}
        onClose={() => !isSubmitting && setModalMode(null)}
        title={modalMode === 'EXCEL' ? 'Download Rekapan Excel (.xlsx)' : 'Buat PDF Rekapan Tagihan'}
        subtitle={`${selectedRecords.length} invoice · Rp ${formatCurrencyComma(selectedTotal)}`}
      >
        <form onSubmit={handleSubmitBilling} className="space-y-3.5">
          <div>
            <label
              htmlFor="mobile-tagihan-no"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--m-text-secondary)' }}
            >
              Nomor Tagihan
            </label>
            <input
              id="mobile-tagihan-no"
              type="text"
              inputMode="numeric"
              value={tagihanNumber}
              onChange={(e) => setTagihanNumber(e.target.value)}
              placeholder="Contoh: 043"
              className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono outline-none"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-strong)',
                color: 'var(--m-text-primary)',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="mobile-tagihan-tgl"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--m-text-secondary)' }}
            >
              Tanggal Rekapan
            </label>
            <input
              id="mobile-tagihan-tgl"
              type="text"
              value={tanggalRekapan}
              onChange={(e) => setTanggalRekapan(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl text-sm outline-none"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-strong)',
                color: 'var(--m-text-primary)',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="mobile-tagihan-penerima"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--m-text-secondary)' }}
            >
              Nama Mengetahui / Penerima
            </label>
            <input
              id="mobile-tagihan-penerima"
              type="text"
              value={namaPenerima}
              onChange={(e) => setNamaPenerima(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl text-sm outline-none"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-strong)',
                color: 'var(--m-text-primary)',
              }}
            />
          </div>

          {modalError && (
            <div
              role="alert"
              className="p-3 rounded-xl text-xs flex items-start gap-2"
              style={{
                backgroundColor: 'var(--m-badge-danger-bg)',
                color: 'var(--m-badge-danger-text)',
              }}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{modalError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[46px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-2"
            style={{
              backgroundColor:
                modalMode === 'EXCEL' ? 'var(--m-excel-bg)' : 'var(--m-accent-primary)',
              color: '#FFFFFF',
            }}
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>
              {modalMode === 'EXCEL' ? 'Simpan & Download Excel (.xlsx)' : 'Simpan & Download PDF'}
            </span>
          </button>
        </form>
      </MobileSheet>
    </div>
  );
};
