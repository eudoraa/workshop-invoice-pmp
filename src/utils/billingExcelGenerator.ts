import ExcelJS from 'exceljs';
import { SavedInvoiceRecord } from '../types/invoice';
import {
  BILLING_COMPANY_HEADER,
  DEFAULT_BILLING_RECIPIENT,
  formatBillingDateDmy,
  formatIndonesianDate,
  getBillingDocumentTitle,
  parseBillingDateToExcelUtcDate,
  resolveBillingClientGroup,
  sanitizeTagihanNumber,
} from './billingPdfGenerator';
import { sortRecordsByNoInvoiceAsc } from './dashboardLogic';
import { calculateInvoiceTotals, formatCurrencyComma } from './invoiceLogic';
import {
  getRecordDisplayModel,
  getRecordDisplayNoSpo,
  getRecordDisplayTanggalSpo,
} from './invoiceStorage';

export const BILLING_EXCEL_SHEET_NAME = 'Rekap Tagihan';
export const BILLING_EXCEL_DATE_FORMAT = 'dd/mm/yyyy';
export const BILLING_EXCEL_CURRENCY_FORMAT = '"Rp" #,##0';

export interface BillingExcelRowData {
  no: number;
  tanggalSpo: string;
  tanggalSpoDate: Date | null;
  noSpo: string;
  noInvoice: string;
  jenisMobil: string;
  noPolisi: string;
  jasa: number;
  sparepart: number;
  totalTagihan: number;
}

/**
 * Returns the standardized .xlsx filename for a billing recap based on selected clients and billing number.
 */
export function getBillingExcelFilename(
  records: Pick<SavedInvoiceRecord, 'presetId'>[],
  tagihanNumber: string | number
): string {
  const cleanNum = sanitizeTagihanNumber(tagihanNumber) || '0';
  const group = resolveBillingClientGroup(records);
  if (group === 'GOFLEET') {
    return `Rekap Invoice GoFleet #${cleanNum}.xlsx`;
  }
  if (group === 'OLX') {
    return `Rekap Invoice OLX Mobbi #${cleanNum}.xlsx`;
  }
  return `Rekap Invoice PMP #${cleanNum}.xlsx`;
}

/**
 * Resolves numeric Jasa, Sparepart, and Grand Total values for an archived invoice record,
 * falling back to payloadJson line-items if stored subtotals are missing on older rows.
 */
function resolveNumericSubtotals(rec: SavedInvoiceRecord): {
  jasa: number;
  sparepart: number;
  totalTagihan: number;
} {
  let jasa = Math.round(Number(rec.subTotalJasa) || 0);
  let sparepart = Math.round(Number(rec.subTotalPart) || 0);
  let totalTagihan = Math.round(Number(rec.grandTotal) || 0);

  if (jasa === 0 && sparepart === 0 && rec.payloadJson) {
    try {
      const parsed = JSON.parse(rec.payloadJson);
      const inv = parsed?.invoiceData;
      if (inv && (Array.isArray(inv.jasaList) || Array.isArray(inv.sparepartList))) {
        const totals = calculateInvoiceTotals({
          jasaList: Array.isArray(inv.jasaList) ? inv.jasaList : [],
          sparepartList: Array.isArray(inv.sparepartList) ? inv.sparepartList : [],
          enablePpn: Boolean(inv.enablePpn),
          ppnRate: Number(inv.ppnRate) || 0,
          enablePph: Boolean(inv.enablePph),
          pphRate: Number(inv.pphRate) || 0,
        });
        jasa = Math.round(totals.subTotalJasa || 0);
        sparepart = Math.round(totals.subTotalSparepart || 0);
        if (totalTagihan === 0) {
          totalTagihan = Math.round(totals.grandTotal || 0);
        }
      }
    } catch {
      // ignore malformed payloadJson
    }
  }

  return { jasa, sparepart, totalTagihan };
}

/**
 * Builds the exact 9-column row data for the Rekapan Tagihan Excel table:
 * - Sorted ascending by noInvoice (smallest -> largest)
 * - Authentic Tanggal SPO, PO-based No. SPO (never SPK/...), uppercase Jenis Mobil & No. Polisi
 * - Native numbers for Jasa, Sparepart, and Total Tagihan
 */
export function buildBillingExcelRows(records: SavedInvoiceRecord[]): BillingExcelRowData[] {
  const sortedRecords = sortRecordsByNoInvoiceAsc(records);
  return sortedRecords.map((rec, index) => {
    const rawTanggal =
      getRecordDisplayTanggalSpo(rec) || (rec.tanggalInvoice || '').trim() || '-';
    const tanggalSpo = formatBillingDateDmy(rawTanggal);
    const tanggalSpoDate = parseBillingDateToExcelUtcDate(rawTanggal);
    const noSpo = getRecordDisplayNoSpo(rec);
    const jenisMobil = getRecordDisplayModel(rec).toUpperCase();
    const noPolisi = ((rec.noPolisi || '-').trim() || '-').toUpperCase();
    const { jasa, sparepart, totalTagihan } = resolveNumericSubtotals(rec);

    return {
      no: index + 1,
      tanggalSpo,
      tanggalSpoDate,
      noSpo,
      noInvoice: (rec.noInvoice || '-').trim() || '-',
      jenisMobil,
      noPolisi,
      jasa,
      sparepart,
      totalTagihan,
    };
  });
}

export interface BuiltBillingExcel {
  workbook: ExcelJS.Workbook;
  filename: string;
  totalRowIndex: number;
  signatureStartRow: number;
  signatureRoleRow: number;
  signatureNameRow: number;
}

const THIN_BORDER_DARK: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF1E293B' } },
  left: { style: 'thin', color: { argb: 'FF1E293B' } },
  bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
  right: { style: 'thin', color: { argb: 'FF1E293B' } },
};

const THIN_BORDER_CELL: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF475569' } },
  left: { style: 'thin', color: { argb: 'FF475569' } },
  bottom: { style: 'thin', color: { argb: 'FF475569' } },
  right: { style: 'thin', color: { argb: 'FF475569' } },
};

/**
 * Builds a professionally styled ExcelJS Workbook (.xlsx) for Rekapan Tagihan:
 * - Worksheet: "Rekap Tagihan"
 * - Rows 1-3: CV. PERKASA MANDIRI PUTRA company header
 * - Row 5: Merged bold centered client-specific title (A5:I5)
 * - Row 7: 9-column dark header (#1E293B, white bold, centered, full border)
 * - Rows 8+: Ascending noInvoice data rows with native Number currency columns ("Rp" #,##0)
 * - TOTAL row: Merged A..F ("TOTAL"), active Excel formulas =SUM(G8:G..), =SUM(H8:H..), =SUM(I8:I..), fill #F1F5F9
 * - Signature block (3 rows below TOTAL): Left (B-C) & Right (G-I) aligned with 4 blank signature rows
 * - Auto-fitted column widths to prevent truncation / ###
 */
export function buildBillingExcelWorkbook(
  invoices: SavedInvoiceRecord[],
  tagihanNumber: string | number,
  tanggalRekapan?: string,
  namaPenerima?: string
): BuiltBillingExcel {
  const sortedRecords = sortRecordsByNoInvoiceAsc(invoices);
  const cleanNum = sanitizeTagihanNumber(tagihanNumber) || '0';
  const docTitle = getBillingDocumentTitle(sortedRecords, cleanNum);
  const filename = getBillingExcelFilename(sortedRecords, cleanNum);
  const displayDate = (tanggalRekapan || '').trim() || formatIndonesianDate();
  const displayRecipient = (namaPenerima || '').trim() || DEFAULT_BILLING_RECIPIENT;
  const rows = buildBillingExcelRows(sortedRecords);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = BILLING_COMPANY_HEADER.name;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(BILLING_EXCEL_SHEET_NAME, {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const fullAddress = `${BILLING_COMPANY_HEADER.addressLine1} ${BILLING_COMPANY_HEADER.addressLine2}`;

  // =========================================================================
  // BARIS 1-4: KOP PERUSAHAAN
  // =========================================================================
  sheet.mergeCells('A1:I1');
  const row1 = sheet.getRow(1);
  row1.height = 22;
  const cellA1 = sheet.getCell('A1');
  cellA1.value = BILLING_COMPANY_HEADER.name;
  cellA1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  cellA1.alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.mergeCells('A2:I2');
  const row2 = sheet.getRow(2);
  row2.height = 17;
  const cellA2 = sheet.getCell('A2');
  cellA2.value = fullAddress;
  cellA2.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
  cellA2.alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.mergeCells('A3:I3');
  const row3 = sheet.getRow(3);
  row3.height = 17;
  const cellA3 = sheet.getCell('A3');
  cellA3.value = BILLING_COMPANY_HEADER.phone;
  cellA3.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
  cellA3.alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.getRow(4).height = 8;

  // =========================================================================
  // BARIS 5: JUDUL REKAPAN (BOLD, RATA TENGAH, MERGE A5:I5)
  // =========================================================================
  sheet.mergeCells('A5:I5');
  const row5 = sheet.getRow(5);
  row5.height = 22;
  const cellA5 = sheet.getCell('A5');
  cellA5.value = docTitle;
  cellA5.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } };
  cellA5.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.getRow(6).height = 10;

  // =========================================================================
  // BARIS 7: HEADER TABEL (#1E293B, TEKS PUTIH BOLD, RATA TENGAH, BORDER PENUH)
  // =========================================================================
  const headers = [
    'NO.',
    'TANGGAL SPO',
    'NO. SPO',
    'NO. INVOICE',
    'JENIS MOBIL',
    'NO. POLISI',
    'JASA',
    'SPAREPART',
    'TOTAL TAGIHAN',
  ] as const;

  const headerRow = sheet.getRow(7);
  headerRow.height = 24;
  headers.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER_DARK;
  });

  // =========================================================================
  // BARIS 8 DST.: DATA INVOICE (URUT NO. INVOICE TERKECIL -> TERBESAR)
  // =========================================================================
  const dataStartRow = 8;
  let sumJasa = 0;
  let sumPart = 0;
  let sumGrand = 0;

  rows.forEach((item, idx) => {
    const rowNumber = dataStartRow + idx;
    const row = sheet.getRow(rowNumber);
    row.height = 20;

    sumJasa += item.jasa;
    sumPart += item.sparepart;
    sumGrand += item.totalTagihan;

    const values: (string | number | Date)[] = [
      item.no,
      item.tanggalSpoDate ?? item.tanggalSpo,
      item.noSpo,
      item.noInvoice,
      item.jenisMobil,
      item.noPolisi,
      item.jasa,
      item.sparepart,
      item.totalTagihan,
    ];

    values.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.border = THIN_BORDER_CELL;

      if (colIdx === 1) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if (val instanceof Date) {
          cell.numFmt = BILLING_EXCEL_DATE_FORMAT;
        }
      } else if (colIdx === 0 || colIdx === 3 || colIdx === 5) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (colIdx >= 6) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = BILLING_EXCEL_CURRENCY_FORMAT;
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
  });

  // =========================================================================
  // BARIS TOTAL (BOLD, BORDER PENUH, FILL #F1F5F9, RUMUS EXCEL =SUM(...))
  // =========================================================================
  const dataEndRow = rows.length > 0 ? dataStartRow + rows.length - 1 : dataStartRow;
  const totalRowIndex = rows.length > 0 ? dataEndRow + 1 : dataStartRow;
  const totalRow = sheet.getRow(totalRowIndex);
  totalRow.height = 22;

  sheet.mergeCells(`A${totalRowIndex}:F${totalRowIndex}`);

  const totalLabelCell = sheet.getCell(`A${totalRowIndex}`);
  totalLabelCell.value = 'TOTAL';

  const jasaTotalCell = sheet.getCell(`G${totalRowIndex}`);
  const partTotalCell = sheet.getCell(`H${totalRowIndex}`);
  const grandTotalCell = sheet.getCell(`I${totalRowIndex}`);

  if (rows.length > 0) {
    jasaTotalCell.value = { formula: `SUM(G${dataStartRow}:G${dataEndRow})`, result: sumJasa };
    partTotalCell.value = { formula: `SUM(H${dataStartRow}:H${dataEndRow})`, result: sumPart };
    grandTotalCell.value = { formula: `SUM(I${dataStartRow}:I${dataEndRow})`, result: sumGrand };
  } else {
    jasaTotalCell.value = 0;
    partTotalCell.value = 0;
    grandTotalCell.value = 0;
  }

  for (let colIdx = 1; colIdx <= 9; colIdx++) {
    const cell = totalRow.getCell(colIdx);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' },
    };
    cell.border = THIN_BORDER_DARK;

    if (colIdx <= 6) {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = BILLING_EXCEL_CURRENCY_FORMAT;
    }
  }

  // =========================================================================
  // BLOK TANDA TANGAN (3 BARIS DI BAWAH BARIS TOTAL, 4 BARIS KOSONG TTD SEJAJAR)
  // =========================================================================
  const signatureStartRow = totalRowIndex + 3;
  const signatureRoleRow = signatureStartRow + 1;
  // 4 empty rows: signatureRoleRow + 1 .. signatureRoleRow + 4
  const signatureNameRow = signatureRoleRow + 5;

  // Sebelah Kanan: Baris Tanggal Jakarta (G-I)
  sheet.mergeCells(`G${signatureStartRow}:I${signatureStartRow}`);
  const rightDateCell = sheet.getCell(`G${signatureStartRow}`);
  rightDateCell.value = `Jakarta, ${displayDate}`;
  rightDateCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
  rightDateCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Baris Jabatan Sejajar: Kiri (B-C) "Yang Menerima," & Kanan (G-I) "Mengetahui,"
  sheet.mergeCells(`B${signatureRoleRow}:C${signatureRoleRow}`);
  const leftRoleCell = sheet.getCell(`B${signatureRoleRow}`);
  leftRoleCell.value = 'Yang Menerima,';
  leftRoleCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
  leftRoleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(`G${signatureRoleRow}:I${signatureRoleRow}`);
  const rightRoleCell = sheet.getCell(`G${signatureRoleRow}`);
  rightRoleCell.value = 'Mengetahui,';
  rightRoleCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
  rightRoleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // 4 baris kosong ruang tanda tangan dengan tinggi standar nyaman
  for (let r = signatureRoleRow + 1; r < signatureNameRow; r++) {
    sheet.getRow(r).height = 18;
  }

  // Baris Nama / Garis Tanda Tangan Sejajar: Kiri (B-C) & Kanan (G-I)
  sheet.mergeCells(`B${signatureNameRow}:C${signatureNameRow}`);
  const leftNameCell = sheet.getCell(`B${signatureNameRow}`);
  leftNameCell.value = '( ........................................ )';
  leftNameCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
  leftNameCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(`G${signatureNameRow}:I${signatureNameRow}`);
  const rightNameCell = sheet.getCell(`G${signatureNameRow}`);
  rightNameCell.value = `(${displayRecipient})`;
  rightNameCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
  rightNameCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // =========================================================================
  // AUTO-SIZE COLUMN WIDTHS (ANTI TERPOTONG / ###)
  // =========================================================================
  const formatRpLength = (amount: number) => `Rp ${formatCurrencyComma(Math.round(amount))}`.length;

  const maxLengths = [
    Math.max('NO.'.length, ...rows.map((r) => String(r.no).length)),
    Math.max('TANGGAL SPO'.length, ...rows.map((r) => r.tanggalSpo.length)),
    Math.max('NO. SPO'.length, ...rows.map((r) => r.noSpo.length)),
    Math.max('NO. INVOICE'.length, ...rows.map((r) => r.noInvoice.length)),
    Math.max('JENIS MOBIL'.length, ...rows.map((r) => r.jenisMobil.length)),
    Math.max('NO. POLISI'.length, ...rows.map((r) => r.noPolisi.length)),
    Math.max('JASA'.length, formatRpLength(sumJasa), ...rows.map((r) => formatRpLength(r.jasa))),
    Math.max(
      'SPAREPART'.length,
      formatRpLength(sumPart),
      ...rows.map((r) => formatRpLength(r.sparepart))
    ),
    Math.max(
      'TOTAL TAGIHAN'.length,
      formatRpLength(sumGrand),
      ...rows.map((r) => formatRpLength(r.totalTagihan))
    ),
  ];

  const minWidths = [6, 15, 26, 17, 26, 14, 18, 18, 20];
  maxLengths.forEach((len, idx) => {
    const padding = idx >= 6 ? 6 : 4;
    sheet.getColumn(idx + 1).width = Math.max(minWidths[idx], len + padding);
  });

  return {
    workbook,
    filename,
    totalRowIndex,
    signatureStartRow,
    signatureRoleRow,
    signatureNameRow,
  };
}

/**
 * Generates and downloads a real styled .xlsx Excel file for Rekapan Tagihan.
 */
export async function generateBillingExcel(
  invoices: SavedInvoiceRecord[],
  tagihanNumber: string | number,
  tanggalRekapan?: string,
  namaPenerima?: string
): Promise<string> {
  const { workbook, filename } = buildBillingExcelWorkbook(
    invoices,
    tagihanNumber,
    tanggalRekapan,
    namaPenerima
  );

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}
