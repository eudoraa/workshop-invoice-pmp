import { jsPDF } from 'jspdf';
import { PMP_LOGO_BASE64 } from '../components/PmpMonogramLogo';
import { SavedInvoiceRecord } from '../types/invoice';
import { sortRecordsByNoInvoiceAsc } from './dashboardLogic';
import { formatCurrencyComma } from './invoiceLogic';
import {
  getRecordDisplayModel,
  getRecordDisplayNoSpo,
  getRecordDisplayTanggalSpo,
} from './invoiceStorage';

export type BillingClientGroup = 'GOFLEET' | 'OLX' | 'MIXED';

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

const MONTH_NAME_TO_NUMBER: Record<string, number> = {
  januari: 1,
  jan: 1,
  january: 1,
  februari: 2,
  feb: 2,
  february: 2,
  maret: 3,
  mar: 3,
  march: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  june: 6,
  juli: 7,
  jul: 7,
  july: 7,
  agustus: 8,
  agu: 8,
  agt: 8,
  aug: 8,
  august: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  october: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
  dec: 12,
  december: 12,
};

export interface ParsedCalendarDate {
  day: number;
  month: number;
  year: number;
}

function buildValidCalendarDate(
  day: number,
  month: number,
  year: number
): ParsedCalendarDate | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2200 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { day, month, year };
}

/**
 * Parses common Indonesian, English, numeric, and ISO date strings into calendar date parts.
 */
export function parseFlexibleDateParts(
  raw?: string | null
): ParsedCalendarDate | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || trimmed === '-') {
    return null;
  }

  // 1. DD/MM/YYYY, D/M/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (second > 12 && first <= 12) {
      return buildValidCalendarDate(second, first, year);
    }
    return buildValidCalendarDate(first, second, year);
  }

  // 2. YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = trimmed.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (ymdMatch) {
    return buildValidCalendarDate(
      Number(ymdMatch[3]),
      Number(ymdMatch[2]),
      Number(ymdMatch[1])
    );
  }

  // 3. ISO timestamp (normalize in UTC+7 / Asia/Jakarta so midnight WIB never shifts a day)
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const dt = new Date(trimmed);
    if (!Number.isNaN(dt.getTime())) {
      const wib = new Date(dt.getTime() + 7 * 60 * 60 * 1000);
      return buildValidCalendarDate(
        wib.getUTCDate(),
        wib.getUTCMonth() + 1,
        wib.getUTCFullYear()
      );
    }
  }

  // 4. Named month formats: "18 Desember 2026", "Sabtu, 18 Desember 2026", "6 Des 2026"
  const namedDmyMatch = trimmed.match(
    /^(?:[A-Za-z]+,\s*)?(\d{1,2})[\s\/-]+([A-Za-z]+)\.?[\s\/-]+(\d{4})$/
  );
  if (namedDmyMatch) {
    const day = Number(namedDmyMatch[1]);
    const monthKey = namedDmyMatch[2].toLowerCase();
    const month = MONTH_NAME_TO_NUMBER[monthKey];
    const year = Number(namedDmyMatch[3]);
    if (month) {
      return buildValidCalendarDate(day, month, year);
    }
  }

  // 5. English named month format: "December 18, 2026"
  const namedMdyMatch = trimmed.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (namedMdyMatch) {
    const monthKey = namedMdyMatch[1].toLowerCase();
    const month = MONTH_NAME_TO_NUMBER[monthKey];
    const day = Number(namedMdyMatch[2]);
    const year = Number(namedMdyMatch[3]);
    if (month) {
      return buildValidCalendarDate(day, month, year);
    }
  }

  return null;
}

/**
 * Formats a date string into numeric DD/MM/YYYY format (e.g., "18 Desember 2026" -> "18/12/2026").
 * Returns the trimmed input if unparseable, or "-" when empty.
 */
export function formatBillingDateDmy(raw?: string | null): string {
  const parts = parseFlexibleDateParts(raw);
  if (parts) {
    const dd = String(parts.day).padStart(2, '0');
    const mm = String(parts.month).padStart(2, '0');
    return `${dd}/${mm}/${parts.year}`;
  }
  const trimmed = String(raw ?? '').trim();
  return trimmed || '-';
}

/**
 * Parses a date string into a UTC midnight Date object suitable for ExcelJS cells
 * so Excel serial dates never shift due to local timezone offsets.
 */
export function parseBillingDateToExcelUtcDate(raw?: string | null): Date | null {
  const parts = parseFlexibleDateParts(raw);
  if (!parts) return null;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export const DEFAULT_BILLING_RECIPIENT = 'Adi Bram Suryana';

export const BILLING_COMPANY_HEADER = {
  name: 'CV. PERKASA MANDIRI PUTRA',
  addressLine1: 'JL. BALAI RAKYAT NO. 101, RT 012 RW 001 KEL. CAKUNG TIMUR,',
  addressLine2: 'KEC. CAKUNG, KOTA JAKARTA TIMUR, DKI JAKARTA - 13910',
  phone: 'Telp 081314456911',
} as const;

/**
 * Normalizes a billing tagihan number by removing leading '#' and extra whitespace.
 */
export function sanitizeTagihanNumber(raw: string | number): string {
  return String(raw ?? '')
    .trim()
    .replace(/^#+/, '')
    .trim();
}

/**
 * Formats a Date into Indonesian long format (e.g., "6 Desember 2026").
 */
export function formatIndonesianDate(date: Date = new Date()): string {
  const day = date.getDate();
  const month = INDONESIAN_MONTHS[date.getMonth()] || 'Januari';
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Determines whether the selected invoices belong exclusively to GoFleet, OLXMobbi, or mixed clients.
 */
export function resolveBillingClientGroup(
  records: Pick<SavedInvoiceRecord, 'presetId'>[]
): BillingClientGroup {
  if (records.length === 0) return 'MIXED';
  const hasGoFleet = records.some((r) => r.presetId === 'GOFLEET');
  const hasOlx = records.some((r) => r.presetId === 'OLX');
  if (hasGoFleet && !hasOlx) return 'GOFLEET';
  if (hasOlx && !hasGoFleet) return 'OLX';
  return 'MIXED';
}

/**
 * Returns the standardized PDF filename for a billing recap based on selected clients and billing number.
 */
export function getBillingPdfFilename(
  records: Pick<SavedInvoiceRecord, 'presetId'>[],
  tagihanNumber: string | number
): string {
  const cleanNum = sanitizeTagihanNumber(tagihanNumber) || '0';
  const group = resolveBillingClientGroup(records);
  if (group === 'GOFLEET') {
    return `Rekap Invoice GoFleet #${cleanNum}.pdf`;
  }
  if (group === 'OLX') {
    return `Rekap Invoice OLX Mobbi #${cleanNum}.pdf`;
  }
  return `Rekap Invoice PMP #${cleanNum}.pdf`;
}

/**
 * Returns the official bold center document title for the billing recap PDF.
 */
export function getBillingDocumentTitle(
  records: Pick<SavedInvoiceRecord, 'presetId'>[],
  tagihanNumber: string | number
): string {
  const cleanNum = sanitizeTagihanNumber(tagihanNumber) || '0';
  const group = resolveBillingClientGroup(records);
  if (group === 'GOFLEET') {
    return `REKAPAN TAGIHAN PT. SOLUSI MOBILITAS BANGSA #${cleanNum}`;
  }
  if (group === 'OLX') {
    return `REKAPAN TAGIHAN PT. SERASI MITRA MOBIL #${cleanNum}`;
  }
  return `REKAPAN TAGIHAN CV. PERKASA MANDIRI PUTRA #${cleanNum}`;
}

/**
 * Calculates the grand total nominal across all selected invoices.
 */
export function calculateBillingGrandTotal(
  records: Pick<SavedInvoiceRecord, 'grandTotal'>[]
): number {
  return records.reduce((sum, item) => sum + Math.round(Number(item.grandTotal) || 0), 0);
}

export interface BillingPdfRowData {
  no: string;
  tanggal: string;
  noSpo: string;
  noInvoice: string;
  jenisMobil: string;
  noPolisi: string;
  jumlahFormatted: string;
}

/**
 * Builds the exact 7-column row data for the Rekapan Tagihan PDF table:
 * - Automatically sorts records ascending by noInvoice (smallest to largest) before numbering 1, 2, 3...
 * - TANGGAL: uses Tanggal SPO (falling back to Tanggal Invoice if Tanggal SPO is empty)
 * - NO. SPO: uses real client Nomor SPO (PO-... / PO/..., never SPK/...)
 * - JENIS MOBIL: uppercase Model Kendaraan (with payloadJson fallback)
 */
export function buildBillingPdfRows(records: SavedInvoiceRecord[]): BillingPdfRowData[] {
  const sortedRecords = sortRecordsByNoInvoiceAsc(records);
  return sortedRecords.map((rec, index) => {
    const tanggalSpo = getRecordDisplayTanggalSpo(rec);
    const tanggalFallback = (rec.tanggalInvoice || '-').trim() || '-';
    const realNoSpo = getRecordDisplayNoSpo(rec);
    const realModel = getRecordDisplayModel(rec);

    return {
      no: String(index + 1),
      tanggal: formatBillingDateDmy(tanggalSpo || tanggalFallback),
      noSpo: realNoSpo,
      noInvoice: (rec.noInvoice || '-').trim() || '-',
      jenisMobil: realModel.toUpperCase(),
      noPolisi: ((rec.noPolisi || '-').trim() || '-').toUpperCase(),
      jumlahFormatted: formatCurrencyComma(Math.round(Number(rec.grandTotal) || 0)),
    };
  });
}

export interface GenerateBillingPdfOptions {
  records: SavedInvoiceRecord[];
  tagihanNumber: string;
  tanggalRekapan: string;
  namaPenerima: string;
}

export const BILLING_PDF_TOP_MARGIN_MM = 20;
export const BILLING_PDF_SIGNATURE_TOP_MARGIN_MM = 5.5;
export const BILLING_PDF_SIGNATURE_GAP_MM = 24;

export interface BillingPdfSignatureLayout {
  topMarginMm: number;
  blankSpaceMm: number;
  rightDateY: number;
  roleLabelY: number;
  leftNameY: number;
  rightNameY: number;
  bottomY: number;
}

export interface CreatedBillingPdf {
  doc: jsPDF;
  filename: string;
  totalPages: number;
  signatureLayout: BillingPdfSignatureLayout;
}

/**
 * Builds the compact single-page-optimized A4 Portrait Vector PDF for Rekapan Tagihan:
 * - Automatically sorts invoices ascending by noInvoice
 * - Compact vertical rhythm (margins 8.5mm, 7.5pt table body, 1.3mm vertical cell padding)
 *   so up to 21 transaction rows + header + TOTAL + spacious 2-column signature block (24mm gap)
 *   fit cleanly on 1 A4 page
 * - 2-column bottom signature block: Left (Yang Menerima + dotted line) & Right (Jakarta date + Mengetahui + signer name)
 */
export function createBillingPdfDocument(options: GenerateBillingPdfOptions): CreatedBillingPdf {
  const { records, tagihanNumber, tanggalRekapan, namaPenerima } = options;
  const sortedRecords = sortRecordsByNoInvoiceAsc(records);
  const cleanNum = sanitizeTagihanNumber(tagihanNumber) || '0';
  const docTitle = getBillingDocumentTitle(sortedRecords, cleanNum);
  const filename = getBillingPdfFilename(sortedRecords, cleanNum);
  const grandTotal = calculateBillingGrandTotal(sortedRecords);
  const displayDate = (tanggalRekapan || '').trim() || formatIndonesianDate();
  const displayRecipient = (namaPenerima || '').trim() || DEFAULT_BILLING_RECIPIENT;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 12;
  const marginTop = BILLING_PDF_TOP_MARGIN_MM;
  const marginBottom = 8.5;
  const contentWidth = pageWidth - marginX * 2; // 186mm
  const centerX = pageWidth / 2; // 105mm

  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  // =========================================================================
  // 1. KOP SURAT KIRI ATAS (RINGKAS AGAR 21 BARIS + TTD LUAS MUAT 1 HALAMAN A4)
  // =========================================================================
  doc.addImage(PMP_LOGO_BASE64, 'PNG', marginX, marginTop, 15, 7.5);

  let y = marginTop + 10.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(BILLING_COMPANY_HEADER.name, marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  y += 3.1;
  doc.text(BILLING_COMPANY_HEADER.addressLine1, marginX, y);
  y += 3.0;
  doc.text(BILLING_COMPANY_HEADER.addressLine2, marginX, y);
  y += 3.0;
  doc.text(BILLING_COMPANY_HEADER.phone, marginX, y);

  // =========================================================================
  // 2. JUDUL TENGAH (BOLD)
  // =========================================================================
  y += 5.8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(docTitle, centerX, y, { align: 'center' });

  y += 3.8;

  // =========================================================================
  // 3. TABEL RINCIAN 7 KOLOM (GARIS BORDER PENUH, PADAT 21 BARIS / 1 HALAMAN)
  // =========================================================================
  // Total width = 8 + 21 + 38 + 27 + 41 + 21 + 30 = 186mm
  const cols = [
    { key: 'no', label: 'NO.', width: 8, align: 'center' as const },
    { key: 'tanggal', label: 'TANGGAL', width: 21, align: 'center' as const },
    { key: 'spo', label: 'NO. SPO', width: 38, align: 'left' as const },
    { key: 'invoice', label: 'NO. INVOICE', width: 27, align: 'center' as const },
    { key: 'mobil', label: 'JENIS MOBIL', width: 41, align: 'left' as const },
    { key: 'nopol', label: 'NO. POLISI', width: 21, align: 'center' as const },
    { key: 'jumlah', label: 'JUMLAH', width: 30, align: 'currency' as const },
  ];

  const colXs: number[] = [];
  let runningX = marginX;
  for (const col of cols) {
    colXs.push(runningX);
    runningX += col.width;
  }

  const drawTableHeader = (startY: number): number => {
    const headerH = 6.5;
    doc.setLineWidth(0.3);
    doc.setFillColor(242, 244, 247);
    doc.rect(marginX, startY, contentWidth, headerH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    cols.forEach((col, i) => {
      const x = colXs[i];
      doc.rect(x, startY, col.width, headerH);
      doc.text(col.label, x + col.width / 2, startY + 4.3, { align: 'center' });
    });

    return startY + headerH;
  };

  y = drawTableHeader(y);

  // Body rows (compact rhythm: 7.5pt font, 1.3mm vertical padding, 3.1mm line height)
  const bodyFontSize = 7.5;
  const lineHeight = 3.1;
  const padY = 1.3;
  const padX = 1.4;
  const minRowH = 5.8;
  const pdfRows = buildBillingPdfRows(sortedRecords);

  pdfRows.forEach((row) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(bodyFontSize);

    const spoLines = doc.splitTextToSize(row.noSpo, cols[2].width - padX * 2) as string[];
    const invLines = doc.splitTextToSize(row.noInvoice, cols[3].width - padX * 2) as string[];
    const mobilLines = doc.splitTextToSize(row.jenisMobil, cols[4].width - padX * 2) as string[];
    const nopolLines = doc.splitTextToSize(row.noPolisi, cols[5].width - padX * 2) as string[];

    const maxLines = Math.max(
      1,
      spoLines.length,
      invLines.length,
      mobilLines.length,
      nopolLines.length
    );
    const rowH = Math.max(minRowH, maxLines * lineHeight + padY * 2);

    // Only break page if row would overflow bottom margin
    if (y + rowH > pageHeight - marginBottom - 7) {
      doc.addPage();
      y = marginTop;
      y = drawTableHeader(y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize);
    }

    doc.setLineWidth(0.24);
    cols.forEach((col, i) => {
      doc.rect(colXs[i], y, col.width, rowH);
    });

    const singleLineBaselineY = y + rowH / 2 + 0.95;

    // 1. NO.
    doc.text(row.no, colXs[0] + cols[0].width / 2, singleLineBaselineY, { align: 'center' });

    // 2. TANGGAL
    doc.text(row.tanggal, colXs[1] + cols[1].width / 2, singleLineBaselineY, { align: 'center' });

    // 3. NO. SPO
    const spoStartY = y + (rowH - spoLines.length * lineHeight) / 2 + 2.3;
    doc.text(spoLines, colXs[2] + padX, spoStartY);

    // 4. NO. INVOICE
    const invStartY = y + (rowH - invLines.length * lineHeight) / 2 + 2.3;
    doc.text(invLines, colXs[3] + cols[3].width / 2, invStartY, { align: 'center' });

    // 5. JENIS MOBIL (UPPERCASE)
    const mobilStartY = y + (rowH - mobilLines.length * lineHeight) / 2 + 2.3;
    doc.text(mobilLines, colXs[4] + padX, mobilStartY);

    // 6. NO. POLISI (UPPERCASE)
    const nopolStartY = y + (rowH - nopolLines.length * lineHeight) / 2 + 2.3;
    doc.text(nopolLines, colXs[5] + cols[5].width / 2, nopolStartY, { align: 'center' });

    // 7. JUMLAH (Rp left, number right)
    doc.text('Rp', colXs[6] + 1.5, singleLineBaselineY);
    doc.text(row.jumlahFormatted, colXs[6] + cols[6].width - 1.5, singleLineBaselineY, {
      align: 'right',
    });

    y += rowH;
  });

  // =========================================================================
  // 4. BARIS TOTAL DI BAWAH TABEL (BOLD, BORDER PENUH)
  // =========================================================================
  const totalRowH = 6.8;
  if (y + totalRowH > pageHeight - marginBottom) {
    doc.addPage();
    y = marginTop;
  }

  const labelSpanWidth = contentWidth - cols[6].width; // 156mm
  doc.setLineWidth(0.3);
  doc.setFillColor(247, 245, 240);
  doc.rect(marginX, y, labelSpanWidth, totalRowH, 'FD');
  doc.rect(colXs[6], y, cols[6].width, totalRowH, 'FD');

  const totalBaselineY = y + totalRowH / 2 + 1.05;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('TOTAL', marginX + labelSpanWidth / 2, totalBaselineY, { align: 'center' });
  doc.text('Rp', colXs[6] + 1.5, totalBaselineY);
  doc.text(formatCurrencyComma(grandTotal), colXs[6] + cols[6].width - 1.5, totalBaselineY, {
    align: 'right',
  });

  y += totalRowH;

  // =========================================================================
  // 5. BLOK TANDA TANGAN 2 KOLOM SEJAJAR (RUANG TTD & STEMPEL 24mm / ~85-90px)
  // =========================================================================
  const sigTopMargin = BILLING_PDF_SIGNATURE_TOP_MARGIN_MM; // 5.5mm (~20px) dari border bawah TOTAL
  const firstLineCapHeight = 2.8; // tinggi huruf ~8.2pt agar jarak visual bersih 5.5mm
  const roleLabelOffset = 4.2; // jarak Jakarta, [Tanggal] -> Mengetahui,
  const sigBlankSpace = BILLING_PDF_SIGNATURE_GAP_MM; // 24mm (~88px) ruang kosong TTD & stempel
  const bottomDescent = 2.0;
  const sigTotalNeeded =
    sigTopMargin + firstLineCapHeight + roleLabelOffset + sigBlankSpace + bottomDescent;

  if (y + sigTotalNeeded > pageHeight - marginBottom) {
    doc.addPage();
    y = marginTop + 4;
  }

  const leftSigCenterX = marginX + 42; // 54mm
  const rightSigCenterX = pageWidth - marginX - 42; // 156mm
  const rightDateY = y + sigTopMargin + firstLineCapHeight;
  const roleLabelY = rightDateY + roleLabelOffset;
  const nameLineY = roleLabelY + sigBlankSpace;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);

  // Sisi Kiri (Penerima)
  doc.text('Yang Menerima,', leftSigCenterX, roleLabelY, { align: 'center' });
  doc.text('( ........................................ )', leftSigCenterX, nameLineY, {
    align: 'center',
  });

  // Sisi Kanan (Yang Mengetahui)
  doc.text(`Jakarta, ${displayDate}`, rightSigCenterX, rightDateY, { align: 'center' });
  doc.text('Mengetahui,', rightSigCenterX, roleLabelY, { align: 'center' });
  doc.text(`(${displayRecipient})`, rightSigCenterX, nameLineY, { align: 'center' });

  return {
    doc,
    filename,
    totalPages: doc.getNumberOfPages(),
    signatureLayout: {
      topMarginMm: sigTopMargin,
      blankSpaceMm: sigBlankSpace,
      rightDateY,
      roleLabelY,
      leftNameY: nameLineY,
      rightNameY: nameLineY,
      bottomY: nameLineY + bottomDescent,
    },
  };
}

/**
 * Generates and downloads the compact A4 Portrait Vector PDF for Rekapan Tagihan.
 */
export function generateAndDownloadBillingPdf(options: GenerateBillingPdfOptions): string {
  const { doc, filename } = createBillingPdfDocument(options);
  doc.save(filename);
  return filename;
}
