import {
  ClientPresetId,
  InvoiceData,
  PkbData,
  SavedInvoiceRecord,
} from '../types/invoice';
import {
  hasBillingStatus,
  resolveRealModelKendaraan,
  resolveRealNoSpo,
} from './invoiceStorage';

const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const MONTH_NAME_TO_INDEX: Record<string, number> = {
  januari: 0,
  jan: 0,
  februari: 1,
  feb: 1,
  maret: 2,
  mar: 2,
  april: 3,
  apr: 3,
  mei: 4,
  may: 4,
  juni: 5,
  jun: 5,
  juli: 6,
  jul: 6,
  agustus: 7,
  agu: 7,
  agt: 7,
  aug: 7,
  september: 8,
  sep: 8,
  oktober: 9,
  okt: 9,
  oct: 9,
  november: 10,
  nov: 10,
  desember: 11,
  des: 11,
  dec: 11,
};

/**
 * Returns a localized time-of-day greeting for workshop admin Jesica:
 * - 04:00 - 10:59 -> Selamat pagi, Jesica
 * - 11:00 - 14:59 -> Selamat siang, Jesica
 * - 15:00 - 17:59 -> Selamat sore, Jesica
 * - 18:00 - 03:59 -> Selamat malam, Jesica
 */
export function getGreetingForUser(
  fullName?: string | null,
  date: Date = new Date()
): string {
  const hour = date.getHours();
  const cleanName = String(fullName ?? '').trim().split(/\s+/)[0] || 'Admin';
  let prefix = 'Selamat malam';
  if (hour >= 4 && hour <= 10) {
    prefix = 'Selamat pagi';
  } else if (hour >= 11 && hour <= 14) {
    prefix = 'Selamat siang';
  } else if (hour >= 15 && hour <= 17) {
    prefix = 'Selamat sore';
  }
  return `${prefix}, ${cleanName}`;
}

export function getGreetingForJesica(date: Date = new Date()): string {
  return getGreetingForUser('Jesica', date);
}

/**
 * Formats a Date into full Indonesian format with day name (e.g., "Sabtu, 12 Desember 2026").
 */
export function formatFullIndonesianDate(date: Date = new Date()): string {
  const dayName = INDONESIAN_DAYS[date.getDay()] || 'Senin';
  const dayNum = date.getDate();
  const monthName = INDONESIAN_MONTHS[date.getMonth()] || 'Januari';
  const year = date.getFullYear();
  return `${dayName}, ${dayNum} ${monthName} ${year}`;
}

/**
 * Natural ascending comparator for invoice numbers (smallest to largest, e.g. PMP20266990 < PMP20266991).
 * Empty or '-' values are pushed to the end.
 */
export function compareNoInvoiceAsc(a: string, b: string): number {
  const cleanA = String(a ?? '').trim();
  const cleanB = String(b ?? '').trim();
  const emptyA = !cleanA || cleanA === '-';
  const emptyB = !cleanB || cleanB === '-';
  if (emptyA && emptyB) return 0;
  if (emptyA) return 1;
  if (emptyB) return -1;

  return cleanA.localeCompare(cleanB, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

/**
 * Returns a new array of SavedInvoiceRecord sorted ascending by noInvoice (smallest to largest).
 */
export function sortRecordsByNoInvoiceAsc<T extends Pick<SavedInvoiceRecord, 'noInvoice'>>(
  records: T[]
): T[] {
  return [...records].sort((a, b) => compareNoInvoiceAsc(a.noInvoice, b.noInvoice));
}

/**
 * Extracts the billing recap number from a statusTagihan string (e.g. "Sudah direkap #94" -> "94").
 */
export function extractTagihanNumber(statusTagihan?: string | null): string {
  const cleaned = String(statusTagihan ?? '').trim();
  if (!cleaned || cleaned === '-') return '';
  const hashMatch = cleaned.match(/#\s*([A-Za-z0-9-]+)\b/);
  if (hashMatch && hashMatch[1]) {
    return hashMatch[1].trim();
  }
  return '';
}

export type BillingRecapClientLabel = 'GoFleet' | 'OLXMobbi' | 'Campuran';

export interface BillingRecapGroup {
  tagihanNumber: string;
  label: string;
  clientLabel: BillingRecapClientLabel;
  clientGroup: 'GOFLEET' | 'OLX' | 'MIXED';
  unitCount: number;
  totalNominal: number;
  latestSavedAt: string;
  records: SavedInvoiceRecord[];
}

/**
 * Groups all invoices whose statusTagihan contains "Sudah direkap #<number>" by their billing number.
 * - Groups are ordered by highest/newest billing number first (e.g. #97, #96, #94).
 * - Invoices inside each group are sorted ascending by noInvoice.
 */
export function groupBilledRecaps(records: SavedInvoiceRecord[]): BillingRecapGroup[] {
  const map = new Map<string, SavedInvoiceRecord[]>();

  for (const rec of records) {
    if (!hasBillingStatus(rec.statusTagihan)) continue;
    const tagihanNum = extractTagihanNumber(rec.statusTagihan);
    if (!tagihanNum) continue;
    const bucket = map.get(tagihanNum);
    if (bucket) {
      bucket.push(rec);
    } else {
      map.set(tagihanNum, [rec]);
    }
  }

  const groups: BillingRecapGroup[] = [];
  for (const [tagihanNumber, items] of map.entries()) {
    const sortedItems = sortRecordsByNoInvoiceAsc(items);
    const hasGoFleet = sortedItems.some((item) => item.presetId === 'GOFLEET');
    const hasOlx = sortedItems.some((item) => item.presetId === 'OLX');

    let clientGroup: 'GOFLEET' | 'OLX' | 'MIXED' = 'MIXED';
    let clientLabel: BillingRecapClientLabel = 'Campuran';
    if (hasGoFleet && !hasOlx) {
      clientGroup = 'GOFLEET';
      clientLabel = 'GoFleet';
    } else if (hasOlx && !hasGoFleet) {
      clientGroup = 'OLX';
      clientLabel = 'OLXMobbi';
    }

    const totalNominal = sortedItems.reduce(
      (sum, item) => sum + Math.round(Number(item.grandTotal) || 0),
      0
    );

    const latestSavedAt = sortedItems.reduce((latest, item) => {
      if (!item.savedAt) return latest;
      if (!latest) return item.savedAt;
      return Date.parse(item.savedAt) > Date.parse(latest) ? item.savedAt : latest;
    }, '');

    groups.push({
      tagihanNumber,
      label: `#${tagihanNumber}`,
      clientLabel,
      clientGroup,
      unitCount: sortedItems.length,
      totalNominal,
      latestSavedAt,
      records: sortedItems,
    });
  }

  // Sort groups descending by billing number (newest/largest recap number on top)
  return groups.sort((a, b) =>
    b.tagihanNumber.localeCompare(a.tagihanNumber, undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );
}

/**
 * Parses a date string from Indonesian long format ("17 November 2026"),
 * DD/MM/YYYY ("12/11/2026"), or ISO ("2026-11-17...") into { year, monthIndex (0-11) }.
 */
export function parseYearMonthFromDateString(
  raw?: string | null
): { year: number; month: number } | null {
  const str = String(raw ?? '').trim();
  if (!str || str === '-') return null;

  // ISO format: YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    if (year >= 2000 && month >= 0 && month <= 11) {
      return { year, month };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmyMatch) {
    const month = Number(dmyMatch[2]) - 1;
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    if (year >= 2000 && month >= 0 && month <= 11) {
      return { year, month };
    }
  }

  // Indonesian long/short month: "17 November 2026" or "12 Des 2026"
  const indoMatch = str.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (indoMatch) {
    const monthIdx = MONTH_NAME_TO_INDEX[indoMatch[2].toLowerCase()];
    const year = Number(indoMatch[3]);
    if (monthIdx !== undefined && year >= 2000) {
      return { year, month: monthIdx };
    }
  }

  const parsedMs = Date.parse(str);
  if (!Number.isNaN(parsedMs)) {
    const dt = new Date(parsedMs);
    return { year: dt.getFullYear(), month: dt.getMonth() };
  }

  return null;
}

export interface MonthlyRevenueBucket {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Jul", "Agu"
  fullLabel: string; // e.g. "Juli 2026"
  jasa: number;
  part: number;
  total: number;
}

export interface ClientDashboardSummary {
  presetId: ClientPresetId;
  shortName: string;
  companyName: string;
  unitCount: number;
  totalOmzet: number;
  unbilledCount: number;
  billedCount: number;
  billedPercent: number;
}

export interface DashboardMetrics {
  totalOmzet: number;
  unbilledTotal: number;
  unbilledCount: number;
  billedTotal: number;
  billedCount: number;
  unitCount: number;
  monthlySeries: MonthlyRevenueBucket[];
  clientSummaries: {
    gofleet: ClientDashboardSummary;
    olx: ClientDashboardSummary;
  };
  latestInvoices: SavedInvoiceRecord[];
  readyToBillInvoices: SavedInvoiceRecord[];
}

function resolveRecordYearMonth(record: SavedInvoiceRecord): { year: number; month: number } | null {
  return (
    parseYearMonthFromDateString(record.tanggalInvoice) ||
    parseYearMonthFromDateString(record.tanggalSpo) ||
    parseYearMonthFromDateString(record.savedAt)
  );
}

/**
 * Computes all KPIs, 6-month Jasa vs Sparepart series, GoFleet & OLXMobbi summaries,
 * latest 6 invoices, and unbilled invoices sorted ascending by noInvoice.
 */
export function computeDashboardMetrics(
  records: SavedInvoiceRecord[],
  referenceDate: Date = new Date()
): DashboardMetrics {
  let totalOmzet = 0;
  let unbilledTotal = 0;
  let unbilledCount = 0;
  let billedTotal = 0;
  let billedCount = 0;

  // Build 6-month window ending at referenceDate's month (oldest -> newest)
  const monthlySeries: MonthlyRevenueBucket[] = [];
  const monthBucketMap = new Map<string, MonthlyRevenueBucket>();
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();

  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(refYear, refMonth - offset, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const bucket: MonthlyRevenueBucket = {
      monthKey: key,
      label: INDONESIAN_MONTHS_SHORT[m],
      fullLabel: `${INDONESIAN_MONTHS[m]} ${y}`,
      jasa: 0,
      part: 0,
      total: 0,
    };
    monthlySeries.push(bucket);
    monthBucketMap.set(key, bucket);
  }

  const clientAccumulator: Record<
    ClientPresetId,
    { unitCount: number; totalOmzet: number; unbilledCount: number; billedCount: number }
  > = {
    GOFLEET: { unitCount: 0, totalOmzet: 0, unbilledCount: 0, billedCount: 0 },
    OLX: { unitCount: 0, totalOmzet: 0, unbilledCount: 0, billedCount: 0 },
  };

  const unbilledList: SavedInvoiceRecord[] = [];

  for (const rec of records) {
    const grand = Math.round(Number(rec.grandTotal) || 0);
    const jasa = Math.round(Number(rec.subTotalJasa) || 0);
    const part = Math.round(Number(rec.subTotalPart) || 0);
    const isBilled = hasBillingStatus(rec.statusTagihan);

    totalOmzet += grand;
    if (isBilled) {
      billedTotal += grand;
      billedCount += 1;
    } else {
      unbilledTotal += grand;
      unbilledCount += 1;
      unbilledList.push(rec);
    }

    const clientKey: ClientPresetId = rec.presetId === 'OLX' ? 'OLX' : 'GOFLEET';
    const cAcc = clientAccumulator[clientKey];
    cAcc.unitCount += 1;
    cAcc.totalOmzet += grand;
    if (isBilled) {
      cAcc.billedCount += 1;
    } else {
      cAcc.unbilledCount += 1;
    }

    const ym = resolveRecordYearMonth(rec);
    if (ym) {
      const key = `${ym.year}-${String(ym.month + 1).padStart(2, '0')}`;
      const bucket = monthBucketMap.get(key);
      if (bucket) {
        bucket.jasa += jasa;
        bucket.part += part;
        bucket.total += jasa + part;
      }
    }
  }

  const buildClientSummary = (
    presetId: ClientPresetId,
    shortName: string,
    companyName: string
  ): ClientDashboardSummary => {
    const acc = clientAccumulator[presetId];
    const billedPercent =
      acc.unitCount > 0 ? Math.round((acc.billedCount / acc.unitCount) * 100) : 0;
    return {
      presetId,
      shortName,
      companyName,
      unitCount: acc.unitCount,
      totalOmzet: acc.totalOmzet,
      unbilledCount: acc.unbilledCount,
      billedCount: acc.billedCount,
      billedPercent,
    };
  };

  // Latest 6 invoices by savedAt descending (preserving archive order as tiebreaker)
  const latestInvoices = [...records]
    .sort((a, b) => {
      const tA = a.savedAt ? Date.parse(a.savedAt) : 0;
      const tB = b.savedAt ? Date.parse(b.savedAt) : 0;
      if (!Number.isNaN(tB) && !Number.isNaN(tA) && tB !== tA) {
        return tB - tA;
      }
      return compareNoInvoiceAsc(b.noInvoice, a.noInvoice);
    })
    .slice(0, 6);

  const readyToBillInvoices = sortRecordsByNoInvoiceAsc(unbilledList);

  return {
    totalOmzet,
    unbilledTotal,
    unbilledCount,
    billedTotal,
    billedCount,
    unitCount: records.length,
    monthlySeries,
    clientSummaries: {
      gofleet: buildClientSummary(
        'GOFLEET',
        'GoFleet',
        'PT. Solusi Mobilitas Bangsa'
      ),
      olx: buildClientSummary('OLX', 'OLXMobbi', 'PT. Serasi Mitra Mobil'),
    },
    latestInvoices,
    readyToBillInvoices,
  };
}

export interface DraftMeta {
  type: 'INVOICE' | 'PKB';
  updatedAt: number;
  hasUnsavedInvoice: boolean;
  hasUnsavedPkb: boolean;
}

export interface ActiveDraftSummary {
  type: 'INVOICE' | 'PKB';
  title: string;
  noPolisi: string;
  klien: string;
  noDokumen: string;
  model: string;
}

export function hasMeaningfulInvoiceDraft(invoiceData: InvoiceData): boolean {
  const hasRealSpo = resolveRealNoSpo(
    invoiceData as unknown as Record<string, unknown>,
    invoiceData as unknown as Record<string, unknown>
  );
  const hasRealModel = resolveRealModelKendaraan(
    invoiceData as unknown as Record<string, unknown>,
    invoiceData as unknown as Record<string, unknown>
  );
  return Boolean(
    invoiceData.noInv.trim() ||
      invoiceData.noPolisi.trim() ||
      (hasRealSpo && hasRealSpo !== '-') ||
      (hasRealModel && hasRealModel !== '-') ||
      invoiceData.jasaList.length > 0 ||
      invoiceData.sparepartList.length > 0
  );
}

export function hasMeaningfulPkbDraft(pkbData: PkbData): boolean {
  return Boolean(
    pkbData.noPolisi.trim() ||
      pkbData.typeModel.trim() ||
      pkbData.km.trim() ||
      pkbData.jasaList.length > 0 ||
      pkbData.sparepartList.length > 0
  );
}

/**
 * Determines whether there is an active unsaved Invoice or PKB draft to display on the Dashboard banner.
 */
export function detectActiveDraft(
  invoiceData: InvoiceData,
  pkbData: PkbData,
  meta: DraftMeta | null
): ActiveDraftSummary | null {
  const invoiceReady =
    (meta ? meta.hasUnsavedInvoice : true) && hasMeaningfulInvoiceDraft(invoiceData);
  const pkbReady =
    (meta ? meta.hasUnsavedPkb : false) && hasMeaningfulPkbDraft(pkbData);

  if (!invoiceReady && !pkbReady) return null;

  const preferPkb = pkbReady && (!invoiceReady || meta?.type === 'PKB');
  if (preferPkb) {
    return {
      type: 'PKB',
      title: 'Draft PKB Terakhir',
      noPolisi: pkbData.noPolisi.trim().toUpperCase() || 'No. Polisi belum diisi',
      klien: 'GoFleet (PT. Solusi Mobilitas Bangsa)',
      noDokumen: pkbData.noPkb.trim() || 'PKB Baru',
      model: pkbData.typeModel.trim(),
    };
  }

  return {
    type: 'INVOICE',
    title: 'Draft Invoice Terakhir',
    noPolisi: invoiceData.noPolisi.trim().toUpperCase() || 'No. Polisi belum diisi',
    klien:
      invoiceData.presetId === 'OLX'
        ? 'OLXMobbi (PT. Serasi Mitra Mobil)'
        : 'GoFleet (PT. Solusi Mobilitas Bangsa)',
    noDokumen: invoiceData.noInv.trim() || 'Invoice Baru',
    model: invoiceData.model.trim(),
  };
}
