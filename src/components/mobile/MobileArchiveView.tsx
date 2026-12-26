import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { ClientPresetId, SavedInvoiceRecord } from '../../types/invoice';
import {
  DEFAULT_BILLING_RECIPIENT,
  formatIndonesianDate,
  generateAndDownloadBillingPdf,
} from '../../utils/billingPdfGenerator';
import { generateBillingExcel } from '../../utils/billingExcelGenerator';
import { BillingRecapGroup, groupBilledRecaps } from '../../utils/dashboardLogic';
import { formatCurrencyComma } from '../../utils/invoiceLogic';
import {
  filterSavedInvoices,
  getRecordDisplayModel,
  getRecordDisplayNoSpo,
  hasBillingStatus,
  parseSavedInvoicePayload,
} from '../../utils/invoiceStorage';
import { InvoicePaperPreview } from '../InvoicePaperPreview';
import { ScaledA4Preview } from '../ScaledA4Preview';
import { MobileSheet, SlidingSegmentedTabs } from './MobilePrimitives';

interface MobileArchiveViewProps {
  records: SavedInvoiceRecord[];
  isLoading: boolean;
  errorMessage: string;
  viewMode: 'INVOICES' | 'RECAPS';
  onViewModeChange: (mode: 'INVOICES' | 'RECAPS') => void;
  onRefresh: () => Promise<void>;
  onOpenInvoice: (record: SavedInvoiceRecord) => void;
  onDeleteInvoice: (record: SavedInvoiceRecord) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const MobileArchiveView: React.FC<MobileArchiveViewProps> = ({
  records,
  isLoading,
  errorMessage,
  viewMode,
  onViewModeChange,
  onRefresh,
  onOpenInvoice,
  onDeleteInvoice,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<'ALL' | ClientPresetId>('ALL');
  const [selectedRecord, setSelectedRecord] = useState<SavedInvoiceRecord | null>(null);
  const [previewRecord, setPreviewRecord] = useState<SavedInvoiceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedInvoiceRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [busyRecapKey, setBusyRecapKey] = useState<string | null>(null);
  const [detailRecap, setDetailRecap] = useState<BillingRecapGroup | null>(null);

  const filtered = useMemo(
    () => filterSavedInvoices(records, searchQuery, clientFilter),
    [records, searchQuery, clientFilter]
  );

  const recaps = useMemo(() => groupBilledRecaps(records), [records]);

  const parsedPreview = useMemo(() => {
    if (!previewRecord) return null;
    return parseSavedInvoicePayload(previewRecord);
  }, [previewRecord]);

  const handleDownloadInvoicePdf = async (rec: SavedInvoiceRecord) => {
    setIsDownloadingPdf(true);
    try {
      const parsed = parseSavedInvoicePayload(rec);
      const { generateAndDownloadInvoicePdf } = await import('../../utils/pdfGenerator');
      generateAndDownloadInvoicePdf(parsed.invoiceData, parsed.templateType);
      onNotify(`Mengunduh PDF ${rec.noInvoice}`);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunduh PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await onDeleteInvoice(deleteTarget);
      setDeleteTarget(null);
      setSelectedRecord(null);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus invoice.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRecapPdf = (recap: BillingRecapGroup) => {
    setBusyRecapKey(`pdf-${recap.tagihanNumber}`);
    try {
      const filename = generateAndDownloadBillingPdf({
        records: recap.records,
        tagihanNumber: recap.tagihanNumber,
        tanggalRekapan: formatIndonesianDate(),
        namaPenerima: DEFAULT_BILLING_RECIPIENT,
      });
      onNotify(`Mengunduh ${filename}`);
    } finally {
      setBusyRecapKey(null);
    }
  };

  const handleRecapExcel = async (recap: BillingRecapGroup) => {
    setBusyRecapKey(`xls-${recap.tagihanNumber}`);
    try {
      const filename = await generateBillingExcel(
        recap.records,
        recap.tagihanNumber,
        formatIndonesianDate(),
        DEFAULT_BILLING_RECIPIENT
      );
      onNotify(`Mengunduh ${filename}`);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunduh Excel.');
    } finally {
      setBusyRecapKey(null);
    }
  };

  return (
    <div className="space-y-3.5 m-view-enter" data-testid="mobile-archive-view">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight" style={{ color: 'var(--m-text-primary)' }}>
            Arsip Dokumen
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--m-text-muted)' }}>
            {records.length} invoice tersimpan di cloud
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRefresh().then(() => onNotify('Arsip diperbarui.')).catch(() => {})}
          aria-label="Segarkan arsip"
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--m-bg-surface)',
            border: '1px solid var(--m-border-hairline)',
            color: 'var(--m-text-primary)',
          }}
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {/* Sliding Mode Switch */}
      <SlidingSegmentedTabs
        leftLabel={`Invoice (${records.length})`}
        rightLabel={`Rekapan (${recaps.length})`}
        activeIndex={viewMode === 'RECAPS' ? 1 : 0}
        onChange={(idx) => onViewModeChange(idx === 1 ? 'RECAPS' : 'INVOICES')}
        ariaLabel="Pilih jenis arsip"
      />

      {errorMessage && (
        <div
          role="alert"
          className="m-card p-3.5 text-xs"
          style={{ color: 'var(--m-badge-danger-text)', backgroundColor: 'var(--m-badge-danger-bg)' }}
        >
          {errorMessage}
        </div>
      )}

      {viewMode === 'INVOICES' ? (
        <>
          {/* Pill Search */}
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
              placeholder="Cari No. Invoice, No. Polisi, atau Mobil..."
              aria-label="Cari invoice di arsip"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-full text-xs font-medium outline-none"
              style={{
                backgroundColor: 'var(--m-bg-surface)',
                border: '1px solid var(--m-border-hairline)',
                color: 'var(--m-text-primary)',
              }}
            />
          </div>

          {/* Horizontal Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {(['ALL', 'GOFLEET', 'OLX'] as const).map((preset) => {
              const active = clientFilter === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setClientFilter(preset)}
                  className="px-3.5 py-2 min-h-[38px] rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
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

          {/* Invoice Card Rows */}
          {isLoading && records.length === 0 ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="m-card p-4">
                  <div className="m-skeleton h-14 w-full" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="m-card p-8 text-center text-xs" style={{ color: 'var(--m-text-muted)' }}>
              Tidak ada invoice yang cocok dengan filter saat ini.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((rec) => {
                const isGf = rec.presetId === 'GOFLEET';
                const isBilled = hasBillingStatus(rec.statusTagihan);
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setSelectedRecord(rec)}
                    className="w-full m-card p-4 text-left transition-transform active:scale-[0.985]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="text-sm font-bold tabular-nums"
                            style={{ color: 'var(--m-text-primary)' }}
                          >
                            {rec.noPolisi || '-'}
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
                          className="text-[11.5px] truncate tabular-nums mt-1"
                          style={{ color: 'var(--m-text-muted)' }}
                        >
                          {rec.noInvoice} · {getRecordDisplayModel(rec)}
                        </div>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0"
                        style={{
                          backgroundColor: isBilled
                            ? 'var(--m-badge-success-bg)'
                            : 'var(--m-badge-warning-bg)',
                          color: isBilled
                            ? 'var(--m-badge-success-text)'
                            : 'var(--m-badge-warning-text)',
                        }}
                      >
                        {isBilled ? rec.statusTagihan : 'Belum Ditagih'}
                      </span>
                    </div>

                    <div
                      className="mt-3 pt-2.5 flex items-center justify-between text-xs"
                      style={{ borderTop: '1px solid var(--m-border-hairline)' }}
                    >
                      <span className="tabular-nums" style={{ color: 'var(--m-text-muted)' }}>
                        {rec.tanggalInvoice || '-'}
                      </span>
                      <span
                        className="text-sm font-bold tabular-nums"
                        style={{ color: 'var(--m-text-primary)' }}
                      >
                        Rp {formatCurrencyComma(rec.grandTotal)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Rekapan List */
        <div className="space-y-3">
          {recaps.length === 0 ? (
            <div className="m-card p-8 text-center text-xs" style={{ color: 'var(--m-text-muted)' }}>
              Belum ada rekapan tagihan yang dibuat.
            </div>
          ) : (
            recaps.map((recap) => (
              <div key={recap.tagihanNumber} className="m-card p-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setDetailRecap(recap)}
                  className="w-full text-left flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[15px] font-bold tabular-nums"
                        style={{ color: 'var(--m-text-primary)' }}
                      >
                        Tagihan #{recap.tagihanNumber}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums"
                        style={{
                          backgroundColor: 'var(--m-badge-success-bg)',
                          color: 'var(--m-badge-success-text)',
                        }}
                      >
                        {recap.unitCount} inv
                      </span>
                    </div>
                    <div className="text-xs mt-1" style={{ color: 'var(--m-text-muted)' }}>
                      {recap.clientLabel}
                    </div>
                  </div>
                  <div
                    className="text-sm font-bold tabular-nums"
                    style={{ color: 'var(--m-accent-text)' }}
                  >
                    Rp {formatCurrencyComma(recap.totalNominal)}
                  </div>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyRecapKey !== null}
                    onClick={() => handleRecapPdf(recap)}
                    className="min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    style={{
                      backgroundColor: 'var(--m-bg-subtle)',
                      color: 'var(--m-text-primary)',
                      border: '1px solid var(--m-border-strong)',
                    }}
                  >
                    <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyRecapKey !== null}
                    onClick={() => handleRecapExcel(recap)}
                    className="min-h-[42px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    style={{
                      backgroundColor: 'var(--m-excel-bg)',
                      color: 'var(--m-excel-text)',
                    }}
                  >
                    {busyRecapKey === `xls-${recap.tagihanNumber}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Download Excel</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Invoice Detail Sheet */}
      <MobileSheet
        isOpen={selectedRecord !== null}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord?.noInvoice || 'Detail Invoice'}
        subtitle={
          selectedRecord
            ? `${selectedRecord.tanggalInvoice || '-'} · ${getRecordDisplayNoSpo(selectedRecord)}`
            : undefined
        }
      >
        {selectedRecord && (
          <div className="space-y-4">
            <div
              className="p-3.5 rounded-2xl space-y-2 text-xs"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-hairline)',
              }}
            >
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--m-text-muted)' }}>Klien</span>
                <span className="font-semibold text-right">{selectedRecord.klien}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--m-text-muted)' }}>No. Polisi</span>
                <span className="font-bold tabular-nums">{selectedRecord.noPolisi}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--m-text-muted)' }}>Kendaraan</span>
                <span className="font-semibold text-right">{getRecordDisplayModel(selectedRecord)}</span>
              </div>
              <div
                className="pt-2 flex justify-between text-sm"
                style={{ borderTop: '1px solid var(--m-border-hairline)' }}
              >
                <span className="font-bold">Grand Total</span>
                <span className="font-bold tabular-nums" style={{ color: 'var(--m-accent-text)' }}>
                  Rp {formatCurrencyComma(selectedRecord.grandTotal)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const rec = selectedRecord;
                  setSelectedRecord(null);
                  onOpenInvoice(rec);
                }}
                className="min-h-[44px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--m-accent-primary)',
                  color: 'var(--m-accent-on-primary)',
                }}
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Buka / Edit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const rec = selectedRecord;
                  setSelectedRecord(null);
                  setPreviewRecord(rec);
                }}
                className="min-h-[44px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--m-bg-surface)',
                  color: 'var(--m-text-primary)',
                  border: '1px solid var(--m-border-strong)',
                }}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Preview A4</span>
              </button>
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={() => handleDownloadInvoicePdf(selectedRecord)}
                className="min-h-[44px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--m-bg-subtle)',
                  color: 'var(--m-text-primary)',
                }}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(selectedRecord)}
                className="min-h-[44px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--m-badge-danger-bg)',
                  color: 'var(--m-badge-danger-text)',
                }}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        )}
      </MobileSheet>

      {/* Read-only A4 Preview Sheet (White paper invariant) */}
      <MobileSheet
        isOpen={previewRecord !== null && parsedPreview !== null}
        onClose={() => setPreviewRecord(null)}
        title={`Preview ${previewRecord?.noInvoice || ''}`}
        subtitle="Pratinjau kertas A4 (putih bersih)"
      >
        {parsedPreview && (
          <div className="space-y-3">
            <div className="p-2 rounded-2xl" style={{ backgroundColor: 'var(--m-bg-subtle)' }}>
              <div className="print-paper-surface rounded-xl overflow-hidden">
                <ScaledA4Preview>
                  <InvoicePaperPreview
                    data={parsedPreview.invoiceData}
                    templateStyle={parsedPreview.templateType}
                  />
                </ScaledA4Preview>
              </div>
            </div>
            {previewRecord && (
              <button
                type="button"
                onClick={() => handleDownloadInvoicePdf(previewRecord)}
                className="w-full min-h-[44px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--m-accent-primary)',
                  color: 'var(--m-accent-on-primary)',
                }}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download PDF</span>
              </button>
            )}
          </div>
        )}
      </MobileSheet>

      {/* Delete Confirmation Sheet */}
      <MobileSheet
        isOpen={deleteTarget !== null}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title="Hapus Invoice dari Arsip?"
        subtitle={deleteTarget ? `${deleteTarget.noInvoice} · ${deleteTarget.noPolisi}` : undefined}
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--m-text-secondary)' }}>
            Tindakan ini akan menghapus data invoice tersebut dari penyimpanan cloud secara permanen.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-[44px] rounded-[13px] text-xs font-bold"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                color: 'var(--m-text-primary)',
              }}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="min-h-[44px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-1.5 bg-red-600 text-white"
            >
              {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>Ya, Hapus</span>
            </button>
          </div>
        </div>
      </MobileSheet>

      {/* Recap Detail Sheet */}
      <MobileSheet
        isOpen={detailRecap !== null}
        onClose={() => setDetailRecap(null)}
        title={detailRecap ? `Rincian Tagihan #${detailRecap.tagihanNumber}` : 'Rincian Rekapan'}
        subtitle={
          detailRecap
            ? `${detailRecap.unitCount} invoice · Rp ${formatCurrencyComma(detailRecap.totalNominal)}`
            : undefined
        }
      >
        {detailRecap && (
          <div className="space-y-2">
            {detailRecap.records.map((inv) => (
              <div
                key={inv.id}
                className="p-3 rounded-xl flex items-center justify-between gap-2 text-xs"
                style={{ backgroundColor: 'var(--m-bg-subtle)' }}
              >
                <div className="min-w-0">
                  <div className="font-bold tabular-nums">{inv.noInvoice}</div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--m-text-muted)' }}>
                    {inv.noPolisi} · {getRecordDisplayModel(inv)}
                  </div>
                </div>
                <div className="font-bold tabular-nums shrink-0">
                  Rp {formatCurrencyComma(inv.grandTotal)}
                </div>
              </div>
            ))}
          </div>
        )}
      </MobileSheet>
    </div>
  );
};
