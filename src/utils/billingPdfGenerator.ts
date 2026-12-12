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
      tanggal: tanggalSpo || tanggalFallback,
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

export interface CreatedBillingPdf {
  doc: jsPDF;
  filename: string;
  totalPages: number;
}

/**
 * Builds the compact single-page-optimized A4 Portrait Vector PDF for Rekapan Tagihan:
 * - Automatically sorts invoices ascending by noInvoice
 * - Compact vertical rhythm (margins ~9mm, 7.5pt table body, 1.5mm vertical cell padding)
 *   so up to 21 transaction rows + header + TOTAL + 2-column signature block fit cleanly on 1 A4 page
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
  const marginTop = 9;
  const marginBottom = 9;
  const contentWidth = pageWidth - marginX * 2; // 186mm
  const centerX = pageWidth / 2; // 105mm

  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  // =========================================================================
  // 1. KOP SURAT KIRI ATAS (RINGKAS AGAR 21 BARIS MUAT 1 HALAMAN A4)
  // =========================================================================
  doc.addImage(PMP_LOGO_BASE64, 'PNG', marginX, marginTop, 15, 7.5);

  let y = marginTop + 10.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(BILLING_COMPANY_HEADER.name, marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  y += 3.2;
  doc.text(BILLING_COMPANY_HEADER.addressLine1, marginX, y);
  y += 3.1;
  doc.text(BILLING_COMPANY_HEADER.addressLine2, marginX, y);
  y += 3.1;
  doc.text(BILLING_COMPANY_HEADER.phone, marginX, y);

  // =========================================================================
  // 2. JUDUL TENGAH (BOLD)
  // =========================================================================
  y += 6.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.2);
  doc.text(docTitle, centerX, y, { align: 'center' });

  y += 4.2;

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
    const headerH = 6.8;
    doc.setLineWidth(0.3);
    doc.setFillColor(242, 244, 247);
    doc.rect(marginX, startY, contentWidth, headerH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    cols.forEach((col, i) => {
      const x = colXs[i];
      doc.rect(x, startY, col.width, headerH);
      doc.text(col.label, x + col.width / 2, startY + 4.5, { align: 'center' });
    });

    return startY + headerH;
  };

  y = drawTableHeader(y);

  // Body rows (compact rhythm: 7.5pt font, 1.5mm vertical padding, 3.2mm line height)
  const bodyFontSize = 7.5;
  const lineHeight = 3.2;
  const padY = 1.5;
  const padX = 1.4;
  const minRowH = 6.2;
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
    if (y + rowH > pageHeight - marginBottom - 8) {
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
    const spoStartY = y + (rowH - spoLines.length * lineHeight) / 2 + 2.4;
    doc.text(spoLines, colXs[2] + padX, spoStartY);

    // 4. NO. INVOICE
    const invStartY = y + (rowH - invLines.length * lineHeight) / 2 + 2.4;
    doc.text(invLines, colXs[3] + cols[3].width / 2, invStartY, { align: 'center' });

    // 5. JENIS MOBIL (UPPERCASE)
    const mobilStartY = y + (rowH - mobilLines.length * lineHeight) / 2 + 2.4;
    doc.text(mobilLines, colXs[4] + padX, mobilStartY);

    // 6. NO. POLISI (UPPERCASE)
    const nopolStartY = y + (rowH - nopolLines.length * lineHeight) / 2 + 2.4;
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
  const totalRowH = 7.2;
  if (y + totalRowH > pageHeight - marginBottom) {
    doc.addPage();
    y = marginTop;
  }

  const labelSpanWidth = contentWidth - cols[6].width; // 156mm
  doc.setLineWidth(0.3);
  doc.setFillColor(247, 245, 240);
  doc.rect(marginX, y, labelSpanWidth, totalRowH, 'FD');
  doc.rect(colXs[6], y, cols[6].width, totalRowH, 'FD');

  const totalBaselineY = y + totalRowH / 2 + 1.1;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('TOTAL', marginX + labelSpanWidth / 2, totalBaselineY, { align: 'center' });
  doc.text('Rp', colXs[6] + 1.5, totalBaselineY);
  doc.text(formatCurrencyComma(grandTotal), colXs[6] + cols[6].width - 1.5, totalBaselineY, {
    align: 'right',
  });

  y += totalRowH;

  // =========================================================================
  // 5. BLOK TANDA TANGAN 2 KOLOM SEJAJAR (KIRI: YANG MENERIMA, KANAN: MENGETAHUI)
  // =========================================================================
  const sigTopGap = 7;
  const sigHeaderHeight = 8.2; // 2 text lines on right side
  const sigBlankSpace = 14; // ~14mm (~50px) blank area for signatures
  const sigTotalNeeded = sigTopGap + sigHeaderHeight + sigBlankSpace + 5;

  if (y + sigTotalNeeded > pageHeight - marginBottom) {
    doc.addPage();
    y = marginTop + 6;
  } else {
    y += sigTopGap;
  }

  const leftSigCenterX = marginX + 42; // 54mm
  const rightSigCenterX = pageWidth - marginX - 42; // 156mm
  const rightDateY = y;
  const roleLabelY = y + 4.2;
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
