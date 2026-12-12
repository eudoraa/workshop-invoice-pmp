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
      {/* Header + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#213448]">
            Grafik Omzet 6 Bulan (Jasa vs Sparepart)
          </h3>
          <p className="text-xs text-[#547792] mt-0.5">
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
        className="min-h-[34px] mb-2 px-3 py-1.5 rounded-lg bg-[#F7F5F0] border border-[#94B4C1]/35 flex flex-wrap items-center justify-between gap-2 text-xs"
        data-testid="dashboard-chart-tooltip"
      >
        {hoveredBucket ? (
          <>
            <span className="font-bold text-[#213448]">{hoveredBucket.fullLabel}</span>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
              <span className="text-[#213448]">
                Jasa: <strong>Rp {formatCurrencyComma(hoveredBucket.jasa)}</strong>
              </span>
              <span className="text-[#94B4C1]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#547792]">
                Part: <strong>Rp {formatCurrencyComma(hoveredBucket.part)}</strong>
              </span>
              <span className="text-[#94B4C1]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#213448] font-bold">
                Total: Rp {formatCurrencyComma(hoveredBucket.total)}
              </span>
            </div>
          </>
        ) : (
          <span className="text-[#547792] text-[11px]">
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
          {/* Horizontal grid lines & Y axis labels */}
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
                  fill="#547792"
                  fontSize="10"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {formatCompactRupiahAxis(tickVal)}
                </text>
              </g>
            );
          })}

          {/* Grouped Month Bars */}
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
                {/* Hover Column Highlight */}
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

                {/* Jasa Bar */}
                <rect
                  x={jasaX}
                  y={chartBottom - jasaHeight}
                  width={barWidth}
                  height={jasaHeight}
                  rx={3}
                  fill="#213448"
                  opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1}
                />

                {/* Sparepart Bar */}
                <rect
                  x={partX}
                  y={chartBottom - partHeight}
                  width={barWidth}
                  height={partHeight}
                  rx={3}
                  fill="#547792"
                  opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1}
                />

                {/* Month X-Axis Label */}
                <text
                  x={groupCenterX}
                  y={chartBottom + 18}
                  textAnchor="middle"
                  fill={isHovered ? '#213448' : '#547792'}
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
      {/* 1. Custom 2-Side Header */}
      <section className="bg-white rounded-xl border border-[#94B4C1]/40 px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="text-xl sm:text-2xl font-bold text-[#213448] tracking-tight"
            data-testid="dashboard-greeting"
          >
            {greetingText}
          </h1>
          <p className="text-xs text-[#547792] mt-1">
            Ringkasan operasional bengkel, progres penagihan, dan arsip CV. Perkasa Mandiri Putra
          </p>
        </div>

        <div
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#213448] bg-[#F7F5F0] border border-[#94B4C1]/45 rounded-lg px-3.5 py-2 shrink-0 self-start sm:self-center"
          data-testid="dashboard-date"
        >
          <Calendar className="w-4 h-4 text-[#547792] shrink-0" />
          <span>{todayFormatted}</span>
        </div>
      </section>

      {/* 2. Draft Resume Horizontal Banner (Conditional) */}
      {activeDraft && (
        <section
          data-testid="dashboard-draft-banner"
          className="bg-[#EAE0CF]/55 rounded-xl border border-[#94B4C1]/60 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#213448] text-[#EAE0CF] flex items-center justify-center shrink-0">
              <FileEdit className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#213448]">
                Lanjutkan Draft Invoice / PKB terakhir
              </div>
              <div className="text-xs text-[#547792] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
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
                    <span className="font-mono text-[#547792]">{activeDraft.noDokumen}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onResumeDraft(activeDraft.type)}
            data-testid="dashboard-resume-draft-btn"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#213448] hover:bg-[#547792] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
          >
            <span>Lanjutkan</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Connection warning if unconfigured or offline */}
      {(!isConfigured || errorMessage) && (
        <div
          role="alert"
          data-testid="dashboard-sheets-notice"
          className="bg-white rounded-xl border border-amber-300/80 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start sm:items-center gap-2.5 text-[#213448]">
            <CloudOff className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              {errorMessage
                ? errorMessage
                : 'Google Sheets belum terhubung. Hubungkan URL Web App agar KPI dan grafik omzet tersinkronisasi otomatis.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigateToArchiveSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#213448] bg-[#F7F5F0] hover:bg-[#EAE0CF]/60 border border-[#94B4C1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Atur Google Sheets</span>
          </button>
        </div>
      )}

      {/* 3. 4 KPI Summary Cards (Inline Row) */}
      <section
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        aria-label="Ringkasan KPI Operasional"
      >
        {/* KPI 1: Omzet */}
        <div
          className="bg-white rounded-xl border border-[#94B4C1]/40 p-5 flex flex-col justify-between"
          data-testid="kpi-omzet"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#547792]">Omzet</span>
            <Wallet className="w-4 h-4 text-[#547792] shrink-0" />
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono tabular-nums text-[#213448]">
              Rp {formatCurrencyComma(metrics.totalOmzet)}
            </div>
            <p className="text-[11px] text-[#547792] mt-1">
              Total nilai seluruh invoice tersimpan
            </p>
          </div>
        </div>

        {/* KPI 2: Belum Ditagih (!) */}
        <div
          className="bg-white rounded-xl border border-[#94B4C1]/40 p-5 flex flex-col justify-between"
          data-testid="kpi-unbilled"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#213448] inline-flex items-center gap-1.5">
              <span>Belum Ditagih</span>
              <span
                className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-amber-100 text-amber-700 font-bold text-[10px]"
                title="Menunggu dibuatkan rekapan tagihan"
              >
                !
              </span>
            </span>
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono tabular-nums text-[#213448]">
              Rp {formatCurrencyComma(metrics.unbilledTotal)}
            </div>
            <p className="text-[11px] text-amber-700 font-medium mt-1 font-mono tabular-nums">
              {metrics.unbilledCount} invoice belum direkap
            </p>
          </div>
        </div>

        {/* KPI 3: Sudah Ditagih */}
        <div
          className="bg-white rounded-xl border border-[#94B4C1]/40 p-5 flex flex-col justify-between"
          data-testid="kpi-billed"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#547792]">Sudah Ditagih</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono tabular-nums text-[#213448]">
              Rp {formatCurrencyComma(metrics.billedTotal)}
            </div>
            <p className="text-[11px] text-emerald-700 font-medium mt-1 font-mono tabular-nums">
              {metrics.billedCount} invoice sudah direkap
            </p>
          </div>
        </div>

        {/* KPI 4: Unit */}
        <div
          className="bg-white rounded-xl border border-[#94B4C1]/40 p-5 flex flex-col justify-between"
          data-testid="kpi-units"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#547792]">Unit</span>
            <Car className="w-4 h-4 text-[#547792] shrink-0" />
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono tabular-nums text-[#213448]">
              {metrics.unitCount} Unit
            </div>
            <p className="text-[11px] text-[#547792] mt-1">
              Total kendaraan / transaksi tercatat
            </p>
          </div>
        </div>
      </section>

      {/* 4. Middle Section (2-Column Grid: 6-Month Chart + Client Summary) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: 6-Month Grouped Bar Chart */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#94B4C1]/40 p-5 flex flex-col justify-between">
          {isLoading && records.length === 0 ? (
            <div className="space-y-3 py-4">
              <div className="h-5 w-48 rounded bg-[#F7F5F0] animate-pulse" />
              <div className="h-52 rounded-lg bg-[#F7F5F0] animate-pulse" />
            </div>
          ) : (
            <SixMonthGroupedChart series={metrics.monthlySeries} />
          )}
        </div>

        {/* Right: Ringkasan Klien (GoFleet & OLXMobbi) */}
        <div
          className="lg:col-span-5 bg-white rounded-xl border border-[#94B4C1]/40 p-5 flex flex-col justify-between"
          data-testid="dashboard-client-summary"
        >
          <div>
            <h3 className="text-sm font-bold text-[#213448]">Ringkasan Klien</h3>
            <p className="text-xs text-[#547792] mt-0.5">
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
                      <div className="text-[11px] text-[#547792] truncate">
                        {client.companyName}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono tabular-nums text-[#213448]">
                        Rp {formatCurrencyComma(client.totalOmzet)}
                      </div>
                      <div className="text-[11px] text-[#547792] font-mono tabular-nums">
                        {client.unitCount} unit
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar & Status Breakdown */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-[#547792]">
                        Progres Ditagih:{' '}
                        <strong className="font-mono text-[#213448]">
                          {client.billedPercent}%
                        </strong>
                      </span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          client.unbilledCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {client.unbilledCount > 0
                          ? `${client.unbilledCount} belum ditagih`
                          : 'Semua sudah ditagih'}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F7F5F0] overflow-hidden border border-[#94B4C1]/30">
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

          <div className="mt-4 pt-3 border-t border-[#94B4C1]/25 flex items-center justify-between text-[11px] text-[#547792]">
            <span>Sinkronisasi Cloud</span>
            <span className="font-mono font-semibold text-[#213448]">
              {sheetsStatus === 'ok' ? 'Terhubung ke Google Sheets' : 'Mode Offline'}
            </span>
          </div>
        </div>
      </section>

      {/* 5. Bottom Section (2-Column Grid: Latest Invoices + Ready to Bill) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Tabel Invoice Terbaru (5-6 transaksi terakhir) */}
        <div
          className="lg:col-span-7 bg-white rounded-xl border border-[#94B4C1]/40 overflow-hidden flex flex-col"
          data-testid="dashboard-latest-invoices"
        >
          <div className="px-5 py-3.5 border-b border-[#94B4C1]/30 bg-[#F7F5F0]/70 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#213448]">Invoice Terbaru</h3>
              <p className="text-[11px] text-[#547792]">
                {metrics.latestInvoices.length} transaksi terakhir tersimpan di Arsip
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateToCreateInvoice}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/40 border border-[#94B4C1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#547792]" />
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
            <div className="px-5 py-10 text-center text-xs text-[#547792] flex-1 flex flex-col items-center justify-center">
              <p className="font-semibold text-[#213448]">Belum ada invoice tersimpan.</p>
              <p className="mt-1">
                Simpan invoice pertama Anda melalui menu Buat Invoice agar tampil di sini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#94B4C1]/35 bg-[#F7F5F0]/40 text-[11px] font-bold text-[#547792]">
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
                        <div className="text-[10px] text-[#547792] font-mono tabular-nums">
                          Rp {formatCurrencyComma(rec.grandTotal)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle max-w-[180px]">
                        <div className="font-semibold text-[#213448]">
                          {rec.presetId === 'OLX' ? 'OLXMobbi' : 'GoFleet'}
                        </div>
                        <div className="text-[11px] text-[#547792] truncate" title={rec.klien}>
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#213448] bg-[#EAE0CF]/55 hover:bg-[#EAE0CF] border border-[#94B4C1]/60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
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

        {/* Right: Siap Masuk Tagihan (Pengingat Tagihan) */}
        <div
          className="lg:col-span-5 bg-white rounded-xl border border-[#94B4C1]/40 overflow-hidden flex flex-col justify-between"
          data-testid="dashboard-ready-to-bill"
        >
          <div>
            <div className="px-5 py-3.5 border-b border-[#94B4C1]/30 bg-[#F7F5F0]/70 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#213448]">Siap Masuk Tagihan</h3>
                <p className="text-[11px] text-[#547792]">
                  Diurutkan dari nomor invoice terkecil ke terbesar
                </p>
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-amber-700">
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
              <div className="px-5 py-10 text-center text-xs text-[#547792]">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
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
                      <div className="text-[11px] text-[#547792] flex items-center gap-1.5 mt-0.5">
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

          <div className="p-4 border-t border-[#94B4C1]/30 bg-[#F7F5F0]/50">
            <button
              type="button"
              onClick={onNavigateToBilling}
              data-testid="dashboard-create-billing-shortcut"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Tagihan Rekapan</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
