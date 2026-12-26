import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calculator,
  CloudOff,
  Download,
  FileEdit,
  Loader2,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import { SavedInvoiceRecord, SheetsConnectionStatus } from '../../types/invoice';
import {
  ActiveDraftSummary,
  computeDashboardMetrics,
  formatFullIndonesianDate,
  getGreetingForUser,
  MonthlyRevenueBucket,
  parseYearMonthFromDateString,
} from '../../utils/dashboardLogic';
import { formatCurrencyComma } from '../../utils/invoiceLogic';
import {
  getRecordDisplayModel,
  getRecordDisplayNoSpo,
  hasBillingStatus,
  parseSavedInvoicePayload,
} from '../../utils/invoiceStorage';
import { CountUpRupiah, MobileSheet, SlidingSegmentedTabs } from './MobilePrimitives';

interface MobileDashboardViewProps {
  records: SavedInvoiceRecord[];
  isLoading: boolean;
  errorMessage: string;
  sheetsStatus: SheetsConnectionStatus;
  currentUserName?: string;
  activeDraft: ActiveDraftSummary | null;
  onResumeDraft: (type: 'INVOICE' | 'PKB') => void;
  onOpenInvoice: (record: SavedInvoiceRecord) => void;
  onNavigateToBilling: () => void;
  onNavigateToArchive: () => void;
  onNavigateToCreateInvoice: () => void;
  onOpenCalculator: () => void;
  onRefreshCloud: () => void;
  onNotify: (msg: string) => void;
}

function formatCompactAxis(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} M`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')} jt`;
  if (value >= 1_000) return `${Math.round(value / 1_000)} rb`;
  return String(value);
}

const MobileRevenueChart: React.FC<{ series: MonthlyRevenueBucket[] }> = ({ series }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const maxValue = useMemo(() => {
    const peak = series.reduce((m, item) => Math.max(m, item.jasa, item.part), 0);
    if (peak <= 0) return 1_000_000;
    const mag = Math.pow(10, Math.floor(Math.log10(peak)));
    const norm = peak / mag;
    const steps = [1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const mult = steps.find((s) => norm <= s) ?? 10;
    return Math.ceil(mult * mag);
  }, [series]);

  const activeBucket = activeIdx !== null ? series[activeIdx] : null;
  const ticks = [0, 0.33, 0.66, 1].map((r) => Math.round(maxValue * r));

  return (
    <section className="m-card p-4" data-testid="mobile-dashboard-chart">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-[15px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
            Omzet 6 Bulan
          </h2>
          <p className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
            Jasa perbaikan vs Sparepart
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold" style={{ color: 'var(--m-text-secondary)' }}>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: 'var(--m-accent-primary)' }} />
            Jasa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: 'var(--m-accent-secondary)' }} />
            Part
          </span>
        </div>
      </div>

      {/* Elevated Tooltip Readout */}
      <div
        className="min-h-[36px] px-3 py-1.5 rounded-xl mb-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[11.5px] tabular-nums"
        style={{
          backgroundColor: 'var(--m-bg-subtle)',
          border: '1px solid var(--m-border-hairline)',
        }}
      >
        {activeBucket ? (
          <>
            <strong style={{ color: 'var(--m-text-primary)' }}>{activeBucket.fullLabel}</strong>
            <span style={{ color: 'var(--m-text-secondary)' }}>
              Jasa <strong style={{ color: 'var(--m-accent-text)' }}>Rp {formatCurrencyComma(activeBucket.jasa)}</strong>
              {' · '}
              Part <strong style={{ color: 'var(--m-accent-secondary)' }}>Rp {formatCurrencyComma(activeBucket.part)}</strong>
            </span>
          </>
        ) : (
          <span style={{ color: 'var(--m-text-muted)' }}>
            Ketuk batang grafik untuk melihat rincian nominal per bulan.
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox="0 0 510 184" className="w-full min-w-[310px] h-auto select-none">
          {ticks.map((tv, i) => {
            const y = 152 - (tv / maxValue) * 134;
            return (
              <g key={i}>
                <line
                  x1={42}
                  y1={y}
                  x2={500}
                  y2={y}
                  stroke="var(--m-border-hairline)"
                  strokeDasharray={i === 0 ? undefined : '3 3'}
                  strokeWidth={1}
                />
                <text x={36} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--m-text-muted)">
                  {formatCompactAxis(tv)}
                </text>
              </g>
            );
          })}

          {series.map((b, idx) => {
            const groupW = 456 / Math.max(series.length, 1);
            const cx = 44 + groupW * idx + groupW / 2;
            const jH = Math.max(b.jasa > 0 ? 5 : 0, Math.round((b.jasa / maxValue) * 134));
            const pH = Math.max(b.part > 0 ? 5 : 0, Math.round((b.part / maxValue) * 134));
            const isSel = activeIdx === idx;
            const dim = activeIdx !== null && !isSel ? 0.45 : 1;

            return (
              <g
                key={b.monthKey}
                className="cursor-pointer"
                opacity={dim}
                onClick={() => setActiveIdx(isSel ? null : idx)}
              >
                <rect
                  x={44 + groupW * idx + 4}
                  y={14}
                  width={groupW - 8}
                  height={142}
                  rx={10}
                  fill="var(--m-bg-subtle)"
                  opacity={isSel ? 0.9 : 0}
                />
                <rect
                  x={cx - 21}
                  y={152 - jH}
                  width={18}
                  height={jH}
                  rx={5}
                  fill="var(--m-accent-primary)"
                />
                <rect
                  x={cx + 3}
                  y={152 - pH}
                  width={18}
                  height={pH}
                  rx={5}
                  fill="var(--m-accent-secondary)"
                />
                <text
                  x={cx}
                  y={172}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isSel ? 700 : 600}
                  fill={isSel ? 'var(--m-text-primary)' : 'var(--m-text-muted)'}
                >
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

export const MobileDashboardView: React.FC<MobileDashboardViewProps> = ({
  records,
  isLoading,
  errorMessage,
  sheetsStatus,
  currentUserName,
  activeDraft,
  onResumeDraft,
  onOpenInvoice,
  onNavigateToBilling,
  onNavigateToArchive,
  onNavigateToCreateInvoice,
  onOpenCalculator,
  onRefreshCloud,
  onNotify,
}) => {
  const [period, setPeriod] = useState<0 | 1>(0); // 0 = ALL, 1 = THIS_MONTH
  const [selectedRecord, setSelectedRecord] = useState<SavedInvoiceRecord | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);

  const now = useMemo(() => new Date(), []);
  const greetingText = useMemo(
    () => getGreetingForUser(currentUserName, now),
    [currentUserName, now]
  );
  const todayFormatted = useMemo(() => formatFullIndonesianDate(now), [now]);
  const allMetrics = useMemo(() => computeDashboardMetrics(records, now), [records, now]);

  const periodRecords = useMemo(() => {
    if (period === 0) return records;
    const y = now.getFullYear();
    const m = now.getMonth();
    return records.filter((rec) => {
      const parsed =
        parseYearMonthFromDateString(rec.tanggalInvoice) ??
        parseYearMonthFromDateString(rec.savedAt);
      return parsed !== null && parsed.year === y && parsed.month === m;
    });
  }, [records, period, now]);

  const periodMetrics = useMemo(
    () => computeDashboardMetrics(periodRecords, now),
    [periodRecords, now]
  );

  const unbilledList = useMemo(
    () => records.filter((r) => !hasBillingStatus(r.statusTagihan)).slice(0, 4),
    [records]
  );

  const isCloudOffline = sheetsStatus !== 'ok' && Boolean(errorMessage);

  const handleDownloadDetailPdf = async (record: SavedInvoiceRecord) => {
    setIsDownloadingPdf(true);
    try {
      const parsed = parseSavedInvoicePayload(record);
      const { generateAndDownloadInvoicePdf } = await import('../../utils/pdfGenerator');
      generateAndDownloadInvoicePdf(parsed.invoiceData, parsed.templateType);
      onNotify(`Mengunduh PDF ${record.noInvoice}`);
      setSelectedRecord(null);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunduh PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-3.5 m-view-enter" data-testid="mobile-dashboard-view">
      {/* Clean Fintech Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1
            className="text-[20px] font-bold tracking-tight leading-snug truncate"
            style={{ color: 'var(--m-text-primary)' }}
          >
            {greetingText}
          </h1>
          <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--m-text-muted)' }}>
            {todayFormatted} · CV. Perkasa Mandiri Putra
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCalculator}
          aria-label="Buka Kalkulator"
          data-testid="mobile-header-calc-btn"
          className="relative w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 transition-transform active:scale-95"
          style={{
            backgroundColor: 'var(--m-bg-surface)',
            border: '1px solid var(--m-border-hairline)',
            color: 'var(--m-text-primary)',
            boxShadow: 'var(--m-shadow-card)',
          }}
        >
          <Calculator className="w-[19px] h-[19px]" aria-hidden="true" />
          <span
            title={sheetsStatus === 'ok' ? 'Cloud: OK' : 'Cloud: Offline'}
            className="absolute top-2 right-2 w-2 h-2 rounded-full"
            style={{
              backgroundColor: sheetsStatus === 'ok' ? '#22C55E' : '#F59E0B',
              boxShadow: '0 0 0 2px var(--m-bg-surface)',
            }}
          />
        </button>
      </header>

      {/* Offline Warning */}
      {isCloudOffline && (
        <div
          role="alert"
          className="m-card p-3.5 flex items-center justify-between gap-3 text-xs"
          style={{ borderColor: 'rgba(245, 158, 11, 0.45)' }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CloudOff className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-snug" style={{ color: 'var(--m-text-secondary)' }}>
              {errorMessage}
            </span>
          </div>
          <button
            type="button"
            onClick={onRefreshCloud}
            className="px-3 py-2 rounded-xl text-xs font-semibold shrink-0 inline-flex items-center gap-1"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              color: 'var(--m-text-primary)',
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ulang</span>
          </button>
        </div>
      )}

      {/* Loading Skeleton when initial data fetching */}
      {isLoading && records.length === 0 ? (
        <div className="space-y-3.5">
          <div className="m-card p-5 space-y-4">
            <div className="m-skeleton h-3.5 w-32" />
            <div className="m-skeleton h-9 w-56" />
            <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--m-border-hairline)' }}>
              <div className="m-skeleton h-16 w-full" />
              <div className="grid grid-cols-2 gap-2.5">
                <div className="m-skeleton h-16 w-full" />
                <div className="m-skeleton h-16 w-full" />
              </div>
            </div>
          </div>
          <div className="m-card p-4">
            <div className="m-skeleton h-48 w-full" />
          </div>
        </div>
      ) : (
        <>
          {/* Hero Balance Card */}
          <section className="m-card p-5 space-y-4" data-testid="mobile-hero-balance">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--m-text-secondary)' }}
                >
                  Total Omzet ({period === 1 ? 'Bulan Ini' : 'Semua Waktu'})
                </div>
                <div
                  className="text-[28px] font-bold tracking-tight leading-tight mt-1.5"
                  style={{ color: 'var(--m-text-primary)' }}
                >
                  <CountUpRupiah value={periodMetrics.totalOmzet} />
                </div>
              </div>
            </div>

            <SlidingSegmentedTabs
              leftLabel="Semua Waktu"
              rightLabel="Bulan Ini"
              activeIndex={period}
              onChange={setPeriod}
              ariaLabel="Filter periode omzet"
              compact
            />

            <div
              className="pt-3.5 space-y-2.5"
              style={{ borderTop: '1px solid var(--m-border-hairline)' }}
            >
              {/* Priority: Belum Ditagih */}
              <button
                type="button"
                onClick={onNavigateToBilling}
                className="w-full p-3.5 rounded-[14px] flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.985]"
                style={{
                  backgroundColor: 'var(--m-badge-warning-bg)',
                  border: '1px solid rgba(245, 158, 11, 0.28)',
                }}
              >
                <div className="min-w-0">
                  <div
                    className="text-[11px] font-bold uppercase tracking-wide flex items-center gap-1.5"
                    style={{ color: 'var(--m-badge-warning-text)' }}
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Belum Ditagih</span>
                  </div>
                  <div
                    className="text-[17px] font-bold tabular-nums mt-1"
                    style={{ color: 'var(--m-text-primary)' }}
                  >
                    Rp {formatCurrencyComma(periodMetrics.unbilledTotal)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: 'var(--m-bg-surface)',
                      color: 'var(--m-badge-warning-text)',
                    }}
                  >
                    {periodMetrics.unbilledCount} dok
                  </span>
                  <div
                    className="text-[11px] font-bold mt-1 flex items-center justify-end gap-0.5"
                    style={{ color: 'var(--m-badge-warning-text)' }}
                  >
                    <span>Rekap</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </div>
                </div>
              </button>

              {/* Sudah Ditagih + Total Unit */}
              <div className="grid grid-cols-2 gap-2.5">
                <div
                  className="p-3 rounded-[14px]"
                  style={{ backgroundColor: 'var(--m-bg-subtle)' }}
                >
                  <div
                    className="text-[10.5px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--m-text-muted)' }}
                  >
                    Sudah Ditagih
                  </div>
                  <div
                    className="text-[14.5px] font-bold tabular-nums mt-1 truncate"
                    style={{ color: 'var(--m-text-primary)' }}
                  >
                    Rp {formatCurrencyComma(periodMetrics.billedTotal)}
                  </div>
                  <div
                    className="text-[11px] font-semibold tabular-nums mt-0.5"
                    style={{ color: 'var(--m-badge-success-text)' }}
                  >
                    {periodMetrics.billedCount} dok
                  </div>
                </div>

                <div
                  className="p-3 rounded-[14px]"
                  style={{ backgroundColor: 'var(--m-bg-subtle)' }}
                >
                  <div
                    className="text-[10.5px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--m-text-muted)' }}
                  >
                    Total Unit
                  </div>
                  <div
                    className="text-[14.5px] font-bold tabular-nums mt-1"
                    style={{ color: 'var(--m-text-primary)' }}
                  >
                    {periodMetrics.unitCount} Unit
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-muted)' }}>
                    {period === 1 ? 'Bulan ini' : 'Semua arsip'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Conditional Draft Banner */}
          {activeDraft && (
            <button
              type="button"
              onClick={() => onResumeDraft(activeDraft.type)}
              data-testid="mobile-draft-banner"
              className="w-full m-card p-3.5 flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.985]"
              style={{
                backgroundColor: 'var(--m-accent-soft)',
                borderColor: 'rgba(37, 99, 235, 0.28)',
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--m-accent-primary)',
                    color: 'var(--m-accent-on-primary)',
                  }}
                >
                  <FileEdit className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold" style={{ color: 'var(--m-accent-text)' }}>
                    Lanjutkan Draft {activeDraft.type === 'PKB' ? 'PKB' : 'Invoice'}
                  </div>
                  <div
                    className="text-[11.5px] truncate tabular-nums mt-0.5"
                    style={{ color: 'var(--m-text-secondary)' }}
                  >
                    {activeDraft.noPolisi} · {activeDraft.klien}
                  </div>
                </div>
              </div>
              <span
                className="px-3 py-1.5 rounded-xl text-xs font-bold shrink-0"
                style={{
                  backgroundColor: 'var(--m-accent-primary)',
                  color: 'var(--m-accent-on-primary)',
                }}
              >
                Buka
              </span>
            </button>
          )}

          {/* 6-Month Revenue Chart */}
          <MobileRevenueChart series={allMetrics.monthlySeries} />

          {/* Client Summary (GoFleet & OLXMobbi) */}
          <section className="m-card p-4 space-y-3">
            <div>
              <h2 className="text-[15px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                Ringkasan Klien
              </h2>
              <p className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
                Progres penagihan mitra korporat
              </p>
            </div>

            <div className="space-y-2.5">
              {[periodMetrics.clientSummaries.gofleet, periodMetrics.clientSummaries.olx].map(
                (client) => {
                  const isGf = client.presetId === 'GOFLEET';
                  return (
                    <div
                      key={client.presetId}
                      className="p-3.5 rounded-[14px]"
                      style={{ backgroundColor: 'var(--m-bg-subtle)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                            style={{
                              backgroundColor: isGf
                                ? 'var(--m-badge-gofleet-bg)'
                                : 'var(--m-badge-olx-bg)',
                              color: isGf
                                ? 'var(--m-badge-gofleet-text)'
                                : 'var(--m-badge-olx-text)',
                            }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
                            <span>{client.shortName}</span>
                          </span>
                          <div
                            className="text-[11px] truncate mt-1"
                            style={{ color: 'var(--m-text-muted)' }}
                          >
                            {client.companyName}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className="text-sm font-bold tabular-nums"
                            style={{ color: 'var(--m-text-primary)' }}
                          >
                            Rp {formatCurrencyComma(client.totalOmzet)}
                          </div>
                          <div
                            className="text-[11px] tabular-nums"
                            style={{ color: 'var(--m-text-muted)' }}
                          >
                            {client.unitCount} unit · {client.unbilledCount} belum ditagih
                          </div>
                        </div>
                      </div>
                      <div
                        className="mt-2.5 h-1.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--m-border-hairline)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${client.billedPercent}%`,
                            backgroundColor: isGf
                              ? 'var(--m-accent-primary)'
                              : 'var(--m-accent-secondary)',
                          }}
                        />
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </section>

          {/* Latest Transactions */}
          <section className="m-card overflow-hidden">
            <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                  Transaksi Terbaru
                </h2>
                <p className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
                  Ketuk baris untuk rincian dan edit
                </p>
              </div>
              <button
                type="button"
                onClick={onNavigateToArchive}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--m-bg-subtle)',
                  color: 'var(--m-text-primary)',
                }}
              >
                Semua
              </button>
            </div>

            {allMetrics.latestInvoices.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-2.5">
                <p className="text-xs font-semibold" style={{ color: 'var(--m-text-secondary)' }}>
                  Belum ada invoice tersimpan.
                </p>
                <button
                  type="button"
                  onClick={onNavigateToCreateInvoice}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--m-accent-primary)',
                    color: 'var(--m-accent-on-primary)',
                  }}
                >
                  Buat Invoice Pertama
                </button>
              </div>
            ) : (
              <div>
                {allMetrics.latestInvoices.map((rec) => {
                  const isGf = rec.presetId === 'GOFLEET';
                  const isBilled = hasBillingStatus(rec.statusTagihan);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedRecord(rec)}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors active:opacity-80"
                      style={{ borderTop: '1px solid var(--m-border-hairline)' }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-[13.5px] font-bold tabular-nums"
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
                          className="text-[11.5px] truncate tabular-nums mt-0.5"
                          style={{ color: 'var(--m-text-muted)' }}
                        >
                          {rec.noInvoice} · {getRecordDisplayModel(rec)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className="text-[13.5px] font-bold tabular-nums"
                          style={{ color: 'var(--m-text-primary)' }}
                        >
                          Rp {formatCurrencyComma(rec.grandTotal)}
                        </div>
                        <span
                          className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            backgroundColor: isBilled
                              ? 'var(--m-badge-success-bg)'
                              : 'var(--m-badge-warning-bg)',
                            color: isBilled
                              ? 'var(--m-badge-success-text)'
                              : 'var(--m-badge-warning-text)',
                          }}
                        >
                          {isBilled ? 'Sudah direkap' : 'Belum Ditagih'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Siap Masuk Tagihan */}
          {unbilledList.length > 0 && (
            <section className="m-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold" style={{ color: 'var(--m-text-primary)' }}>
                  Siap Masuk Tagihan
                </h2>
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
                  style={{
                    backgroundColor: 'var(--m-badge-warning-bg)',
                    color: 'var(--m-badge-warning-text)',
                  }}
                >
                  {allMetrics.unbilledCount} dok
                </span>
              </div>
              <div className="space-y-2">
                {unbilledList.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setSelectedRecord(rec)}
                    className="w-full p-3 rounded-xl flex items-center justify-between gap-2 text-left"
                    style={{ backgroundColor: 'var(--m-bg-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div
                        className="text-xs font-bold tabular-nums"
                        style={{ color: 'var(--m-text-primary)' }}
                      >
                        {rec.noInvoice}
                      </div>
                      <div
                        className="text-[11px] tabular-nums"
                        style={{ color: 'var(--m-text-muted)' }}
                      >
                        {rec.noPolisi}
                      </div>
                    </div>
                    <div
                      className="text-xs font-bold tabular-nums"
                      style={{ color: 'var(--m-text-primary)' }}
                    >
                      Rp {formatCurrencyComma(rec.grandTotal)}
                    </div>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onNavigateToBilling}
                className="w-full min-h-[44px] rounded-[13px] text-xs font-bold transition-transform active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--m-accent-primary)',
                  color: 'var(--m-accent-on-primary)',
                }}
              >
                Buat Rekapan Tagihan
              </button>
            </section>
          )}
        </>
      )}

      {/* Detail Bottom Sheet */}
      <MobileSheet
        isOpen={selectedRecord !== null}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord?.noInvoice || 'Detail Invoice'}
        subtitle={
          selectedRecord
            ? `${selectedRecord.tanggalInvoice || '-'} · ${getRecordDisplayNoSpo(selectedRecord)}`
            : undefined
        }
        testId="mobile-invoice-detail-sheet"
      >
        {selectedRecord && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold"
                style={{
                  backgroundColor:
                    selectedRecord.presetId === 'GOFLEET'
                      ? 'var(--m-badge-gofleet-bg)'
                      : 'var(--m-badge-olx-bg)',
                  color:
                    selectedRecord.presetId === 'GOFLEET'
                      ? 'var(--m-badge-gofleet-text)'
                      : 'var(--m-badge-olx-text)',
                }}
              >
                {selectedRecord.presetId === 'GOFLEET' ? 'GoFleet' : 'OLXMobbi'}
              </span>
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold"
                style={{
                  backgroundColor: hasBillingStatus(selectedRecord.statusTagihan)
                    ? 'var(--m-badge-success-bg)'
                    : 'var(--m-badge-warning-bg)',
                  color: hasBillingStatus(selectedRecord.statusTagihan)
                    ? 'var(--m-badge-success-text)'
                    : 'var(--m-badge-warning-text)',
                }}
              >
                {hasBillingStatus(selectedRecord.statusTagihan)
                  ? selectedRecord.statusTagihan
                  : 'Belum Ditagih'}
              </span>
            </div>

            <div
              className="p-3.5 rounded-2xl space-y-2.5 text-xs"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-hairline)',
              }}
            >
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--m-text-muted)' }}>Klien</span>
                <span className="font-semibold text-right" style={{ color: 'var(--m-text-primary)' }}>
                  {selectedRecord.klien}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--m-text-muted)' }}>No. Polisi</span>
                <span className="font-bold tabular-nums" style={{ color: 'var(--m-text-primary)' }}>
                  {selectedRecord.noPolisi}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--m-text-muted)' }}>Kendaraan</span>
                <span className="font-semibold text-right" style={{ color: 'var(--m-text-primary)' }}>
                  {getRecordDisplayModel(selectedRecord)}
                </span>
              </div>
              <div
                className="pt-2.5 flex justify-between gap-2 text-sm"
                style={{ borderTop: '1px solid var(--m-border-hairline)' }}
              >
                <span className="font-bold" style={{ color: 'var(--m-text-primary)' }}>
                  Grand Total
                </span>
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
                disabled={isDownloadingPdf}
                onClick={() => handleDownloadDetailPdf(selectedRecord)}
                className="min-h-[44px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--m-bg-surface)',
                  color: 'var(--m-text-primary)',
                  border: '1px solid var(--m-border-strong)',
                }}
              >
                {isDownloadingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Download PDF</span>
              </button>
            </div>
          </div>
        )}
      </MobileSheet>
    </div>
  );
};
