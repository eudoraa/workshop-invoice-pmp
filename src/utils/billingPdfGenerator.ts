import { jsPDF } from 'jspdf';
import { PMP_LOGO_BASE64 } from '../components/PmpMonogramLogo';
import { SavedInvoiceRecord } from '../types/invoice';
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
 * - TANGGAL: uses Tanggal SPO (falling back to Tanggal Invoice if Tanggal SPO is empty)
 * - NO. SPO: uses real client Nomor SPO (PO-... / PO/..., never SPK/...)
 * - JENIS MOBIL: uppercase Model Kendaraan (with payloadJson fallback)
 */
export function buildBillingPdfRows(records: SavedInvoiceRecord[]): BillingPdfRowData[] {
  return records.map((rec, index) => {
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

/**
 * Generates and downloads an official A4 Portrait Vector PDF for Rekapan Tagihan
 * with company kop header, full-bordered 7-column table, bold total row, and signature block.
 */
export function generateAndDownloadBillingPdf(options: GenerateBillingPdfOptions): string {
  const { records, tagihanNumber, tanggalRekapan, namaPenerima } = options;
  const cleanNum = sanitizeTagihanNumber(tagihanNumber) || '0';
  const docTitle = getBillingDocumentTitle(records, cleanNum);
  const filename = getBillingPdfFilename(records, cleanNum);
  const grandTotal = calculateBillingGrandTotal(records);
  const displayDate = (tanggalRekapan || '').trim() || formatIndonesianDate();
  const displayRecipient = (namaPenerima || '').trim() || DEFAULT_BILLING_RECIPIENT;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 15;
  const contentWidth = pageWidth - marginX * 2; // 180mm
  const centerX = pageWidth / 2; // 105mm

  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  // =========================================================================
  // 1. KOP SURAT KIRI ATAS (LOGO MP + IDENTITAS CV. PERKASA MANDIRI PUTRA)
  // =========================================================================
  doc.addImage(PMP_LOGO_BASE64, 'PNG', marginX, 12, 18, 9);

  let y = 25;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(BILLING_COMPANY_HEADER.name, marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  y += 3.8;
  doc.text(BILLING_COMPANY_HEADER.addressLine1, marginX, y);
  y += 3.6;
  doc.text(BILLING_COMPANY_HEADER.addressLine2, marginX, y);
  y += 3.6;
  doc.text(BILLING_COMPANY_HEADER.phone, marginX, y);

  // =========================================================================
  // 2. JUDUL TENGAH (BOLD)
  // =========================================================================
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(docTitle, centerX, y, { align: 'center' });

  y += 6;

  // =========================================================================
  // 3. TABEL RINCIAN 7 KOLOM (GARIS BORDER PENUH)
  // =========================================================================
  // Total width = 9 + 22 + 36 + 27 + 35 + 21 + 30 = 180mm
  const cols = [
    { key: 'no', label: 'NO.', width: 9, align: 'center' as const },
    { key: 'tanggal', label: 'TANGGAL', width: 22, align: 'center' as const },
    { key: 'spo', label: 'NO. SPO', width: 36, align: 'left' as const },
    { key: 'invoice', label: 'NO. INVOICE', width: 27, align: 'center' as const },
    { key: 'mobil', label: 'JENIS MOBIL', width: 35, align: 'left' as const },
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
    const headerH = 8;
    doc.setLineWidth(0.3);
    doc.setFillColor(242, 244, 247);
    doc.rect(marginX, startY, contentWidth, headerH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    cols.forEach((col, i) => {
      const x = colXs[i];
      doc.rect(x, startY, col.width, headerH);
      doc.text(col.label, x + col.width / 2, startY + 5.2, { align: 'center' });
    });

    return startY + headerH;
  };

  y = drawTableHeader(y);

  // Body rows
  const lineHeight = 3.6;
  const padY = 2.2;
  const padX = 1.6;
  const pdfRows = buildBillingPdfRows(records);

  pdfRows.forEach((row) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);

    const noText = row.no;
    const tanggalText = row.tanggal;
    const spoText = row.noSpo;
    const invText = row.noInvoice;
    const mobilText = row.jenisMobil;
    const nopolText = row.noPolisi;
    const amountText = row.jumlahFormatted;

    const spoLines = doc.splitTextToSize(spoText, cols[2].width - padX * 2) as string[];
    const invLines = doc.splitTextToSize(invText, cols[3].width - padX * 2) as string[];
    const mobilLines = doc.splitTextToSize(mobilText, cols[4].width - padX * 2) as string[];
    const nopolLines = doc.splitTextToSize(nopolText, cols[5].width - padX * 2) as string[];

    const maxLines = Math.max(
      1,
      spoLines.length,
      invLines.length,
      mobilLines.length,
      nopolLines.length
    );
    const rowH = Math.max(7.2, maxLines * lineHeight + padY * 2);

    // Page break if row would exceed bottom margin
    if (y + rowH > pageHeight - 20) {
      doc.addPage();
      y = 15;
      y = drawTableHeader(y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
    }

    // Draw borders for every cell
    doc.setLineWidth(0.25);
    cols.forEach((col, i) => {
      doc.rect(colXs[i], y, col.width, rowH);
    });

    const singleLineBaselineY = y + rowH / 2 + 1.1;

    // 1. NO.
    doc.text(noText, colXs[0] + cols[0].width / 2, singleLineBaselineY, { align: 'center' });

    // 2. TANGGAL
    doc.text(tanggalText, colXs[1] + cols[1].width / 2, singleLineBaselineY, { align: 'center' });

    // 3. NO. SPO
    const spoStartY = y + (rowH - spoLines.length * lineHeight) / 2 + 2.8;
    doc.text(spoLines, colXs[2] + padX, spoStartY);

    // 4. NO. INVOICE
    const invStartY = y + (rowH - invLines.length * lineHeight) / 2 + 2.8;
    doc.text(invLines, colXs[3] + cols[3].width / 2, invStartY, { align: 'center' });

    // 5. JENIS MOBIL (UPPERCASE)
    const mobilStartY = y + (rowH - mobilLines.length * lineHeight) / 2 + 2.8;
    doc.text(mobilLines, colXs[4] + padX, mobilStartY);

    // 6. NO. POLISI (UPPERCASE)
    const nopolStartY = y + (rowH - nopolLines.length * lineHeight) / 2 + 2.8;
    doc.text(nopolLines, colXs[5] + cols[5].width / 2, nopolStartY, { align: 'center' });

    // 7. JUMLAH (Rp left, number right)
    doc.text('Rp', colXs[6] + 1.8, singleLineBaselineY);
    doc.text(amountText, colXs[6] + cols[6].width - 1.8, singleLineBaselineY, { align: 'right' });

    y += rowH;
  });

  // =========================================================================
  // 4. BARIS TOTAL DI BAWAH TABEL (BOLD, BORDER PENUH)
  // =========================================================================
  const totalRowH = 8.2;
  if (y + totalRowH > pageHeight - 18) {
    doc.addPage();
    y = 15;
  }

  const labelSpanWidth = contentWidth - cols[6].width; // 150mm
  doc.setLineWidth(0.3);
  doc.setFillColor(247, 245, 240);
  doc.rect(marginX, y, labelSpanWidth, totalRowH, 'FD');
  doc.rect(colXs[6], y, cols[6].width, totalRowH, 'FD');

  const totalBaselineY = y + totalRowH / 2 + 1.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('TOTAL', marginX + labelSpanWidth / 2, totalBaselineY, { align: 'center' });
  doc.text('Rp', colXs[6] + 1.8, totalBaselineY);
  doc.text(formatCurrencyComma(grandTotal), colXs[6] + cols[6].width - 1.8, totalBaselineY, {
    align: 'right',
  });

  y += totalRowH;

  // =========================================================================
  // 5. BLOK TANDA TANGAN DI KANAN BAWAH
  // =========================================================================
  const signatureNeededHeight = 44;
  if (y + signatureNeededHeight > pageHeight - 15) {
    doc.addPage();
    y = 20;
  } else {
    y += 12;
  }

  const sigCenterX = 160;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Yang Menerima', sigCenterX, y, { align: 'center' });
  y += 4.5;
  doc.text(`Jakarta, ${displayDate}`, sigCenterX, y, { align: 'center' });

  // Ruang kosong untuk tanda tangan
  y += 24;
  doc.setFont('helvetica', 'normal');
  doc.text(`(${displayRecipient})`, sigCenterX, y, { align: 'center' });

  doc.save(filename);
  return filename;
}
