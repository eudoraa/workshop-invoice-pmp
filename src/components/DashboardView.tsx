import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Car,
  CheckCircle2,
  CloudOff,
  FileEdit,
  FileText,
  FolderOpen,
  Plus,
  Settings,
  Wallet,
} from 'lucide-react';
import {
  SavedInvoiceRecord,
  SheetsConnectionStatus,
} from '../types/invoice';
import {
  ActiveDraftSummary,
  computeDashboardMetrics,
  formatFullIndonesianDate,
  getGreetingForJesica,
  MonthlyRevenueBucket,
} from '../utils/dashboardLogic';
import { formatCurrencyComma } from '../utils/invoiceLogic';
import { getConfiguredSheetUrl } from '../utils/invoiceStorage';

interface DashboardViewProps {
  records: SavedInvoiceRecord[];
  isLoading: boolean;
  errorMessage: string;
  sheetsStatus: SheetsConnectionStatus;
  activeDraft: ActiveDraftSummary | null;
  onResumeDraft: (type: 'INVOICE' | 'PKB') => void;
  onOpenInvoice: (record: SavedInvoiceRecord) => void;
  onNavigateToBilling: () => void;
  onNavigateToCreateInvoice: () => void;
  onNavigateToArchiveSettings: () => void;
}

function formatCompactRupiahAxis(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} M`;
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')} jt`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)} rb`;
  }
  return String(value);
}

const SixMonthGroupedChart: React.FC<{
  series: MonthlyRevenueBucket[];
}> = ({ series }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxValue = useMemo(() => {
    const peak = series.reduce(
      (max, item) => Math.max(max, item.jasa, item.part),
      0
    );
    if (peak <= 0) return 1_000_000;
    // Nice ceiling step
    const magnitude = Math.pow(10, Math.floor(Math.log10(peak)));
    const normalized = peak / magnitude;
    const niceSteps = [1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const niceMultiplier = niceSteps.find((s) => normalized <= s) ?? 10;
    return Math.ceil(niceMultiplier * magnitude);
  }, [series]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(maxValue * ratio));
  const chartHeight = 196;
  const chartTop = 14;
  const chartBottom = chartTop + chartHeight;
  const chartLeft = 56;
  const chartRight = 548;
  const plotWidth = chartRight - chartLeft;
  const groupWidth = plotWidth / Math.max(series.length, 1);
  const barWidth = 18;
  const barGap = 5;

  const hoveredBucket = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div className="relative" data-testid="dashboard-revenue-chart">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-bold text-[#213448]">
            Grafik Omzet 6 Bulan (Jasa vs Sparepart)
          </h2>
          <p className="text-xs text-[#3E5C73] mt-0.5">
            Perbandingan bulanan komponen jasa perbaikan dan suku cadang
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-[#213448]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-3 h-3 rounded-xs bg-[#213448] inline-block" aria-hidden="true" />
            <span>Jasa</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-3 h-3 rounded-xs bg-[#547792] inline-block" aria-hidden="true" />
            <span>Sparepart</span>
          </span>
        </div>
      </div>

      {/* Hover Tooltip Bar (Zero layout shift, always crisp) */}
      <div
        className="min-h-[34px] mb-2 px-3 py-1.5 rounded-lg bg-[#F7F5F0] border border-[#547792]/30 flex flex-wrap items-center justify-between gap-2 text-xs"
        data-testid="dashboard-chart-tooltip"
      >
        {hoveredBucket ? (
          <>
            <span className="font-bold text-[#213448]">{hoveredBucket.fullLabel}</span>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
              <span className="text-[#213448]">
                Jasa: <strong>Rp {formatCurrencyComma(hoveredBucket.jasa)}</strong>
              </span>
              <span className="text-[#3E5C73]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#3E5C73]">
                Part: <strong>Rp {formatCurrencyComma(hoveredBucket.part)}</strong>
              </span>
              <span className="text-[#3E5C73]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#213448] font-bold">
                Total: Rp {formatCurrencyComma(hoveredBucket.total)}
              </span>
            </div>
          </>
        ) : (
          <span className="text-[#3E5C73] text-[11px]">
            Arahkan kursor pada batang grafik untuk melihat rincian nominal Jasa &amp; Sparepart per bulan.
          </span>
        )}
      </div>

      {/* Responsive SVG Grouped Bar Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 564 244"
          className="w-full h-auto min-w-[420px] select-none"
          role="img"
          aria-label="Grafik batang omzet 6 bulan terakhir membandingkan Jasa dan Sparepart"
        >
          {yTicks.map((tickVal, idx) => {
            const ratio = tickVal / maxValue;
            const y = chartBottom - ratio * chartHeight;
            return (
              <g key={idx}>
                <line
                  x1={chartLeft}
                  y1={y}
                  x2={chartRight}
                  y2={y}
                  stroke="#94B4C1"
                  strokeOpacity={idx === 0 ? 0.65 : 0.25}
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                  strokeWidth={1}
                />
                <text
                  x={chartLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#3E5C73"
                  fontSize="11"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {formatCompactRupiahAxis(tickVal)}
                </text>
              </g>
            );
          })}

          {series.map((bucket, idx) => {
            const groupCenterX = chartLeft + groupWidth * idx + groupWidth / 2;
            const jasaHeight = Math.max(
              bucket.jasa > 0 ? 3 : 0,
              (bucket.jasa / maxValue) * chartHeight
            );
            const partHeight = Math.max(
              bucket.part > 0 ? 3 : 0,
              (bucket.part / maxValue) * chartHeight
            );

            const jasaX = groupCenterX - barWidth - barGap / 2;
            const partX = groupCenterX + barGap / 2;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={bucket.monthKey}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                tabIndex={0}
                role="button"
                aria-label={`${bucket.fullLabel}: Jasa Rp ${formatCurrencyComma(
                  bucket.jasa
                )}, Sparepart Rp ${formatCurrencyComma(bucket.part)}`}
              >
                <rect
                  x={chartLeft + groupWidth * idx + 4}
                  y={chartTop}
                  width={groupWidth - 8}
                  height={chartHeight}
                  rx={6}
                  fill="#EAE0CF"
                  fillOpacity={isHovered ? 0.45 : 0}
                  className="transition-opacity duration-150"
                />

                <rect
                  x={jasaX}
                  y={chartBottom - jasaHeight}
                  width={barWidth}
                  height={jasaHeight}
                  rx={3}
                  fill="#213448"
                  opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1}
                />

                <rect
                  x={partX}
                  y={chartBottom - partHeight}
                  width={barWidth}
                  height={partHeight}
                  rx={3}
                  fill="#547792"
                  opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1}
                />

                <text
                  x={groupCenterX}
                  y={chartBottom + 18}
                  textAnchor="middle"
                  fill={isHovered ? '#213448' : '#3E5C73'}
                  fontWeight={isHovered ? '700' : '600'}
                  fontSize="11"
                >
                  {bucket.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  records,
  isLoading,
  errorMessage,
  sheetsStatus,
  activeDraft,
  onResumeDraft,
  onOpenInvoice,
  onNavigateToBilling,
  onNavigateToCreateInvoice,
  onNavigateToArchiveSettings,
}) => {
  const now = useMemo(() => new Date(), []);
  const greetingText = useMemo(() => getGreetingForJesica(now), [now]);
  const todayFormatted = useMemo(() => formatFullIndonesianDate(now), [now]);
  const metrics = useMemo(() => computeDashboardMetrics(records, now), [records, now]);

  const activeConfig = getConfiguredSheetUrl();
  const isConfigured = activeConfig.source !== 'none';

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto" data-testid="dashboard-view">
      {/* Header sapaan admin dan tanggal */}
      <section className="pmp-card rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-xl sm:text-2xl font-bold text-[#1B2B3C] tracking-tight"
            data-testid="dashboard-greeting"
          >
            {greetingText}
          </h1>
          <p className="text-xs text-[#3E5C73] mt-1 leading-relaxed">
            Ringkasan operasional bengkel, progres penagihan, dan arsip CV. Perkasa Mandiri Putra
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-center">
          {isLoading && (
            <span
              role="status"
              data-testid="dashboard-syncing-badge"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#3E5C73] bg-[#EAE0CF]/70 border border-[#547792]/30 rounded-lg px-3 py-2"
            >
              Menyinkronkan data...
            </span>
          )}
          <div
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B2B3C] bg-[#F8FAFC] border border-[#547792]/30 rounded-xl px-3.5 py-2"
            data-testid="dashboard-date"
          >
            <Calendar className="w-4 h-4 text-[#486B85] shrink-0" aria-hidden="true" />
            <span>{todayFormatted}</span>
          </div>
        </div>
      </section>

      {/* Banner lanjutkan draft lokal */}
      {activeDraft && (
        <section
          data-testid="dashboard-draft-banner"
          className="bg-[#EFE7D8]/75 rounded-2xl border border-[#547792]/35 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#213448] text-[#EAE0CF] flex items-center justify-center shrink-0">
              <FileEdit className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#213448]">
                Lanjutkan Draft Invoice / PKB terakhir
              </div>
              <div className="text-xs text-[#3E5C73] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-[#213448]">{activeDraft.title}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-[#213448]">
                  {activeDraft.noPolisi}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activeDraft.klien}</span>
                {activeDraft.noDokumen && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#3E5C73]">{activeDraft.noDokumen}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onResumeDraft(activeDraft.type)}
            data-testid="dashboard-resume-draft-btn"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-0 sm:py-2 text-xs font-semibold text-white bg-[#213448] hover:bg-[#547792] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
          >
            <span>Lanjutkan</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Connection warning if unconfigured or offline */}
      {(!isConfigured || errorMessage) && (
        <div
          role="alert"
          data-testid="dashboard-sheets-notice"
          className="bg-white rounded-xl border border-amber-400/80 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start sm:items-center gap-2.5 text-[#213448]">
            <CloudOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>
              {errorMessage
                ? errorMessage
                : 'Google Sheets belum terhubung. Hubungkan URL Web App agar KPI dan grafik omzet tersinkronisasi otomatis.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigateToArchiveSettings}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-[#213448] bg-[#F7F5F0] hover:bg-[#EAE0CF]/60 border border-[#547792]/55 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Atur Google Sheets</span>
          </button>
        </div>
      )}

      {/* Ringkasan KPI operasional */}
      <section
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        aria-label="Ringkasan KPI Operasional"
      >
        <div
          className="pmp-card pmp-card-interactive rounded-2xl p-5 flex flex-col justify-between"
          data-testid="kpi-omzet"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#3E5C73]">
              Omzet
            </span>
            <span className="w-8 h-8 rounded-lg bg-[#F8FAFC] border border-[#547792]/20 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4 text-[#3E5C73]" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono tabular-nums text-[#1B2B3C]">
              Rp {formatCurrencyComma(metrics.totalOmzet)}
            </div>
            <p className="text-[11px] text-[#526A7E] mt-1">
              Total nilai seluruh invoice tersimpan
            </p>
          </div>
        </div>

        {/* Prioritas utama admin: invoice yang belum direkap tagihan */}
        <div
          className="bg-amber-50/75 rounded-2xl border border-amber-400/90 p-5 flex flex-col justify-between shadow-xs transition-shadow duration-200 hover:shadow-md"
          data-testid="kpi-unbilled"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#1B2B3C] inline-flex items-center gap-2">
              <span>Belum Ditagih</span>
              <span className="px-2 py-0.5 rounded-md bg-amber-200/90 text-amber-950 text-[10px] font-bold tracking-normal normal-case">
                Perlu Rekapan
              </span>
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4 text-amber-800" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono tabular-nums text-[#1B2B3C]">
              Rp {formatCurrencyComma(metrics.unbilledTotal)}
            </div>
            <p className="text-[11px] text-amber-900 font-semibold mt-1 font-mono tabular-nums">
              {metrics.unbilledCount} invoice belum direkap
            </p>
          </div>
        </div>

        <div
          className="pmp-card pmp-card-interactive rounded-2xl p-5 flex flex-col justify-between"
          data-testid="kpi-billed"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#3E5C73]">
              Sudah Ditagih
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono tabular-nums text-[#1B2B3C]">
              Rp {formatCurrencyComma(metrics.billedTotal)}
            </div>
            <p className="text-[11px] text-emerald-800 font-medium mt-1 font-mono tabular-nums">
              {metrics.billedCount} invoice sudah direkap
            </p>
          </div>
        </div>

        <div
          className="pmp-card pmp-card-interactive rounded-2xl p-5 flex flex-col justify-between"
          data-testid="kpi-units"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#3E5C73]">
              Unit
            </span>
            <span className="w-8 h-8 rounded-lg bg-[#F8FAFC] border border-[#547792]/20 flex items-center justify-center shrink-0">
              <Car className="w-4 h-4 text-[#3E5C73]" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono tabular-nums text-[#1B2B3C]">
              {metrics.unitCount} Unit
            </div>
            <p className="text-[11px] text-[#526A7E] mt-1">
              Total kendaraan / transaksi tercatat
            </p>
          </div>
        </div>
      </section>

      {/* Grafik omzet 6 bulan & ringkasan klien */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 pmp-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          {isLoading && records.length === 0 ? (
            <div className="space-y-3 py-4">
              <div className="h-5 w-48 rounded bg-[#F7F5F0] animate-pulse" />
              <div className="h-52 rounded-lg bg-[#F7F5F0] animate-pulse" />
            </div>
          ) : (
            <SixMonthGroupedChart series={metrics.monthlySeries} />
          )}
        </div>

        <div
          className="lg:col-span-5 pmp-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between"
          data-testid="dashboard-client-summary"
        >
          <div>
            <h2 className="text-sm font-bold text-[#213448]">Ringkasan Klien</h2>
            <p className="text-xs text-[#3E5C73] mt-0.5">
              Perbandingan unit, omzet, dan progres penagihan per mitra
            </p>
          </div>

          <div className="mt-4 divide-y divide-[#94B4C1]/30 flex-1 flex flex-col justify-center">
            {[metrics.clientSummaries.gofleet, metrics.clientSummaries.olx].map(
              (client, idx) => (
                <div
                  key={client.presetId}
                  data-testid={`dashboard-client-${client.presetId.toLowerCase()}`}
                  className={idx === 0 ? 'pb-4' : 'pt-4'}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#213448]">
                        {client.shortName}
                      </div>
                      <div className="text-[11px] text-[#3E5C73] truncate">
                        {client.companyName}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono tabular-nums text-[#213448]">
                        Rp {formatCurrencyComma(client.totalOmzet)}
                      </div>
                      <div className="text-[11px] text-[#3E5C73] font-mono tabular-nums">
                        {client.unitCount} unit
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-[#3E5C73]">
                        Progres Ditagih:{' '}
                        <strong className="font-mono text-[#213448]">
                          {client.billedPercent}%
                        </strong>
                      </span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          client.unbilledCount > 0 ? 'text-amber-800' : 'text-emerald-800'
                        }`}
                      >
                        {client.unbilledCount > 0
                          ? `${client.unbilledCount} belum ditagih`
                          : 'Semua sudah ditagih'}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F7F5F0] overflow-hidden border border-[#547792]/30">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          client.presetId === 'GOFLEET' ? 'bg-[#213448]' : 'bg-[#547792]'
                        }`}
                        style={{ width: `${client.billedPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[#94B4C1]/30 flex items-center justify-between text-[11px] text-[#3E5C73]">
            <span>Sinkronisasi Cloud</span>
            <span className="font-mono font-semibold text-[#213448]">
              {sheetsStatus === 'ok' ? 'Terhubung ke Google Sheets' : 'Mode Offline'}
            </span>
          </div>
        </div>
      </section>

      {/* Daftar invoice terbaru & pengingat tagihan (proporsi 8/4 agar ritme berbeda dari baris grafik) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div
          className="lg:col-span-8 pmp-card rounded-2xl overflow-hidden flex flex-col"
          data-testid="dashboard-latest-invoices"
        >
          <div className="px-5 py-3.5 border-b border-[#547792]/20 bg-[#F8FAFC] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#213448]">Invoice Terbaru</h2>
              <p className="text-[11px] text-[#3E5C73]">
                {metrics.latestInvoices.length} transaksi terakhir tersimpan di Arsip
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateToCreateInvoice}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/40 border border-[#547792]/55 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#3E5C73]" aria-hidden="true" />
              <span>Invoice Baru</span>
            </button>
          </div>

          {isLoading && records.length === 0 ? (
            <div className="p-5 space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-10 rounded-lg bg-[#F7F5F0] animate-pulse" />
              ))}
            </div>
          ) : metrics.latestInvoices.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[#3E5C73] flex-1 flex flex-col items-center justify-center">
              <p className="font-semibold text-[#213448]">Belum ada invoice tersimpan.</p>
              <p className="mt-1">
                Simpan invoice pertama Anda melalui menu Buat Invoice agar tampil di sini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#547792]/25 bg-[#F7F5F0]/60 text-[11px] font-bold text-[#3E5C73]">
                    <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">No. Invoice</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Klien</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">No. Polisi</th>
                    <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#94B4C1]/25 text-xs">
                  {metrics.latestInvoices.map((rec) => (
                    <tr
                      key={rec.id}
                      data-testid={`dashboard-latest-row-${rec.id}`}
                      className="hover:bg-[#F7F5F0]/70 transition-colors"
                    >
                      <td className="py-2.5 pl-5 pr-3 align-middle whitespace-nowrap">
                        <div className="font-mono font-bold text-[#213448]">
                          {rec.noInvoice}
                        </div>
                        <div className="text-[11px] text-[#3E5C73] font-mono tabular-nums">
                          Rp {formatCurrencyComma(rec.grandTotal)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle max-w-[180px]">
                        <div className="font-semibold text-[#213448]">
                          {rec.presetId === 'OLX' ? 'OLXMobbi' : 'GoFleet'}
                        </div>
                        <div className="text-[11px] text-[#3E5C73] truncate" title={rec.klien}>
                          {rec.klien}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle font-mono font-semibold text-[#213448] whitespace-nowrap">
                        {rec.noPolisi}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 align-middle text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(rec)}
                          data-testid={`dashboard-open-invoice-${rec.id}`}
                          aria-label={`Buka invoice ${rec.noInvoice}`}
                          className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] sm:min-h-0 sm:py-1 sm:px-2.5 text-xs font-semibold text-[#213448] bg-[#EAE0CF]/65 hover:bg-[#EAE0CF] border border-[#547792]/50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" aria-hidden="true" />
                          <span>Buka</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          className="lg:col-span-4 pmp-card rounded-2xl overflow-hidden flex flex-col justify-between"
          data-testid="dashboard-ready-to-bill"
        >
          <div>
            <div className="px-5 py-3.5 border-b border-[#547792]/20 bg-[#EFE7D8]/50 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#213448]">Siap Masuk Tagihan</h2>
                <p className="text-[11px] text-[#3E5C73]">
                  Diurutkan dari nomor invoice terkecil ke terbesar
                </p>
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-amber-900 bg-amber-100 px-2 py-0.5 rounded">
                {metrics.readyToBillInvoices.length} item
              </span>
            </div>

            {isLoading && records.length === 0 ? (
              <div className="p-5 space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 rounded-lg bg-[#F7F5F0] animate-pulse" />
                ))}
              </div>
            ) : metrics.readyToBillInvoices.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-[#3E5C73]">
                <CheckCircle2 className="w-6 h-6 text-emerald-700 mx-auto mb-2" aria-hidden="true" />
                <p className="font-semibold text-[#213448]">
                  Semua invoice sudah masuk tagihan.
                </p>
                <p className="mt-1">Tidak ada tagihan tertunda saat ini.</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#94B4C1]/25 max-h-[290px] overflow-y-auto">
                {metrics.readyToBillInvoices.slice(0, 8).map((rec) => (
                  <li
                    key={rec.id}
                    data-testid={`dashboard-unbilled-item-${rec.id}`}
                    className="px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#F7F5F0]/60 transition-colors text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-[#213448] truncate">
                        {rec.noInvoice}
                      </div>
                      <div className="text-[11px] text-[#3E5C73] flex items-center gap-1.5 mt-0.5">
                        <span>{rec.presetId === 'OLX' ? 'OLXMobbi' : 'GoFleet'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{rec.noPolisi}</span>
                      </div>
                    </div>
                    <div className="font-mono font-bold tabular-nums text-[#213448] whitespace-nowrap shrink-0">
                      Rp {formatCurrencyComma(rec.grandTotal)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-4 border-t border-[#547792]/25 bg-[#F7F5F0]/70">
            <button
              type="button"
              onClick={onNavigateToBilling}
              data-testid="dashboard-create-billing-shortcut"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buat Tagihan Rekapan</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
