import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {
  BILLING_EXCEL_CURRENCY_FORMAT,
  BILLING_EXCEL_DATE_FORMAT,
  BILLING_EXCEL_SHEET_NAME,
  buildBillingExcelRows,
  buildBillingExcelWorkbook,
  getBillingExcelFilename,
} from './billingExcelGenerator';
import { SavedInvoiceRecord } from '../types/invoice';

function createSampleRecord(overrides: Partial<SavedInvoiceRecord>): SavedInvoiceRecord {
  return {
    id: 'INV-1',
    savedAt: '2026-12-06T08:00:00.000Z',
    noInvoice: 'PMP20262195',
    tanggalInvoice: '6 Desember 2026',
    klien: 'SOLUSI MOBILITAS BANGSA',
    presetId: 'GOFLEET',
    noPolisi: 'b1234smb',
    model: 'toyota calya 1.2 g',
    modelKendaraan: 'toyota calya 1.2 g',
    nomorSpo: 'PO-SMB-2612-001001',
    noSpo: 'PO-SMB-2612-001001',
    tanggalSpo: '04/12/2026',
    templateType: 'newgen',
    subTotalJasa: 150000,
    subTotalPart: 350000,
    grandTotal: 500000,
    statusTagihan: 'Sudah direkap #94',
    payloadJson: '{}',
    ...overrides,
  };
}

test('getBillingExcelFilename matches GoFleet, OLXMobbi, and mixed naming conventions', () => {
  assert.equal(
    getBillingExcelFilename([{ presetId: 'GOFLEET' }], '94'),
    'Rekap Invoice GoFleet #94.xlsx'
  );
  assert.equal(
    getBillingExcelFilename([{ presetId: 'OLX' }], '#18'),
    'Rekap Invoice OLX Mobbi #18.xlsx'
  );
  assert.equal(
    getBillingExcelFilename([{ presetId: 'GOFLEET' }, { presetId: 'OLX' }], '205'),
    'Rekap Invoice PMP #205.xlsx'
  );
});

test('buildBillingExcelRows sorts ascending by noInvoice and recovers real SPO, Tanggal SPO, Model, and subtotals from payloadJson', () => {
  const recHigh = createSampleRecord({
    id: 'INV-2',
    noInvoice: 'PMP20262196',
    noSpo: 'SPK/PMP/GR/2196',
    nomorSpo: 'SPK/PMP/GR/2196',
    tanggalSpo: '',
    model: '-',
    modelKendaraan: '-',
    noPolisi: 'b9999xyz',
    subTotalJasa: 0,
    subTotalPart: 0,
    grandTotal: 750000,
    payloadJson: JSON.stringify({
      templateType: 'newgen',
      invoiceData: {
        noInv: 'PMP20262196',
        noSpk: 'SPK/PMP/GR/2196',
        nomorSpo: 'PO-SMB-2612-001099',
        tanggalSpo: '05/12/2026',
        model: 'daihatsu sigra 1.2 r',
        jasaList: [{ id: 'j1', nama: 'Service', qty: 1, hargaSatuan: 250000 }],
        sparepartList: [{ id: 'p1', nama: 'Oli', qty: 2, hargaSatuan: 250000 }],
      },
    }),
  });

  const recLow = createSampleRecord({
    id: 'INV-1',
    noInvoice: 'PMP20262195',
    subTotalJasa: 100000,
    subTotalPart: 200000,
    grandTotal: 300000,
  });

  // Intentionally pass descending order
  const rows = buildBillingExcelRows([recHigh, recLow]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].no, 1);
  assert.equal(rows[0].noInvoice, 'PMP20262195');
  assert.equal(rows[0].jasa, 100000);
  assert.equal(rows[0].sparepart, 200000);
  assert.equal(rows[0].totalTagihan, 300000);

  assert.equal(rows[1].no, 2);
  assert.equal(rows[1].noInvoice, 'PMP20262196');
  assert.equal(rows[1].tanggalSpo, '05/12/2026');
  assert.ok(rows[1].tanggalSpoDate instanceof Date);
  assert.equal(rows[1].tanggalSpoDate.getUTCFullYear(), 2026);
  assert.equal(rows[1].tanggalSpoDate.getUTCMonth(), 11);
  assert.equal(rows[1].tanggalSpoDate.getUTCDate(), 5);
  assert.equal(rows[1].noSpo, 'PO-SMB-2612-001099');
  assert.equal(rows[1].jenisMobil, 'DAIHATSU SIGRA 1.2 R');
  assert.equal(rows[1].noPolisi, 'B9999XYZ');
  assert.equal(rows[1].jasa, 250000);
  assert.equal(rows[1].sparepart, 500000);
  assert.equal(rows[1].totalTagihan, 750000);

  // Verify Indonesian date fallback from tanggalInvoice produces DD/MM/YYYY + UTC Date
  const fallbackRec = createSampleRecord({
    id: 'INV-3',
    noInvoice: 'PMP20262198',
    tanggalSpo: '',
    tanggalInvoice: '18 Desember 2026',
  });
  const [fallbackRow] = buildBillingExcelRows([fallbackRec]);
  assert.equal(fallbackRow.tanggalSpo, '18/12/2026');
  assert.ok(fallbackRow.tanggalSpoDate instanceof Date);
  assert.equal(fallbackRow.tanggalSpoDate.getUTCFullYear(), 2026);
  assert.equal(fallbackRow.tanggalSpoDate.getUTCMonth(), 11);
  assert.equal(fallbackRow.tanggalSpoDate.getUTCDate(), 18);
});

test('buildBillingExcelWorkbook generates valid styled .xlsx with active SUM formulas, Rupiah numFmt, and aligned signature block', async () => {
  const records: SavedInvoiceRecord[] = [
    createSampleRecord({
      id: 'INV-B',
      noInvoice: 'PMP20262197',
      noSpo: 'PO-SMB-2612-001003',
      noPolisi: 'B3333SMB',
      tanggalSpo: '',
      tanggalInvoice: '18 Desember 2026',
      subTotalJasa: 200000,
      subTotalPart: 450000,
      grandTotal: 650000,
    }),
    createSampleRecord({
      id: 'INV-A',
      noInvoice: 'PMP20262195',
      noSpo: 'PO-SMB-2612-001001',
      noPolisi: 'B1111SMB',
      tanggalSpo: '04/12/2026',
      subTotalJasa: 150000,
      subTotalPart: 350000,
      grandTotal: 500000,
    }),
  ];

  const built = buildBillingExcelWorkbook(records, '94', '12 Desember 2026');
  assert.equal(built.filename, 'Rekap Invoice GoFleet #94.xlsx');
  assert.equal(built.totalRowIndex, 10); // Row 8 & 9 = data, Row 10 = TOTAL
  assert.equal(built.signatureStartRow, 13); // 3 rows below TOTAL
  assert.equal(built.signatureRoleRow, 14);
  assert.equal(built.signatureNameRow, 19); // 4 blank rows (15,16,17,18)

  // Write to real .xlsx binary buffer and re-read via ExcelJS to guarantee valid OpenXML output
  const rawBuffer = await built.workbook.xlsx.writeBuffer();
  const reloaded = new ExcelJS.Workbook();
  await reloaded.xlsx.load(rawBuffer);

  const sheet = reloaded.getWorksheet(BILLING_EXCEL_SHEET_NAME);
  assert.ok(sheet, 'Worksheet "Rekap Tagihan" must exist');

  // Kop Perusahaan (Rows 1-3)
  assert.equal(sheet.getCell('A1').value, 'CV. PERKASA MANDIRI PUTRA');
  assert.equal(sheet.getCell('A1').font?.bold, true);
  assert.equal(sheet.getCell('A1').font?.size, 13);
  assert.ok(String(sheet.getCell('A2').value).includes('JL. BALAI RAKYAT NO. 101'));
  assert.equal(sheet.getCell('A3').value, 'Telp 081314456911');

  // Row 5 Title
  assert.equal(sheet.getCell('A5').value, 'REKAPAN TAGIHAN PT. SOLUSI MOBILITAS BANGSA #94');
  assert.equal(sheet.getCell('A5').font?.bold, true);
  assert.equal(sheet.getCell('A5').alignment?.horizontal, 'center');

  // Row 7 Dark Header (#1E293B, white bold)
  const expectedHeaders = [
    'NO.',
    'TANGGAL SPO',
    'NO. SPO',
    'NO. INVOICE',
    'JENIS MOBIL',
    'NO. POLISI',
    'JASA',
    'SPAREPART',
    'TOTAL TAGIHAN',
  ];
  expectedHeaders.forEach((header, idx) => {
    const cell = sheet.getRow(7).getCell(idx + 1);
    assert.equal(cell.value, header);
    assert.equal(cell.font?.bold, true);
    assert.equal(cell.font?.color?.argb, 'FFFFFFFF');
    assert.equal((cell.fill as ExcelJS.FillPattern)?.fgColor?.argb, 'FF1E293B');
    assert.ok(cell.border?.top && cell.border?.bottom && cell.border?.left && cell.border?.right);
  });

  // Row 8 & 9 Ascending Data + Native Date Format + Numeric Types + Currency Format
  assert.equal(sheet.getCell('A8').value, 1);
  const b8Val = sheet.getCell('B8').value;
  assert.ok(b8Val instanceof Date, 'B8 must be a native Excel Date');
  assert.equal(b8Val.getUTCFullYear(), 2026);
  assert.equal(b8Val.getUTCMonth(), 11);
  assert.equal(b8Val.getUTCDate(), 4);
  assert.equal(sheet.getCell('B8').numFmt, BILLING_EXCEL_DATE_FORMAT);
  assert.equal(sheet.getCell('D8').value, 'PMP20262195');
  assert.equal(sheet.getCell('G8').value, 150000);
  assert.equal(typeof sheet.getCell('G8').value, 'number');
  assert.equal(sheet.getCell('G8').numFmt, BILLING_EXCEL_CURRENCY_FORMAT);

  assert.equal(sheet.getCell('A9').value, 2);
  const b9Val = sheet.getCell('B9').value;
  assert.ok(b9Val instanceof Date, 'B9 must be a native Excel Date');
  assert.equal(b9Val.getUTCFullYear(), 2026);
  assert.equal(b9Val.getUTCMonth(), 11);
  assert.equal(b9Val.getUTCDate(), 18);
  assert.equal(sheet.getCell('B9').numFmt, BILLING_EXCEL_DATE_FORMAT);
  assert.equal(sheet.getCell('D9').value, 'PMP20262197');
  assert.equal(sheet.getCell('I9').value, 650000);
  assert.equal(sheet.getCell('I9').numFmt, BILLING_EXCEL_CURRENCY_FORMAT);

  // Row 10 TOTAL with active SUM formulas and #F1F5F9 fill
  assert.equal(sheet.getCell('A10').value, 'TOTAL');
  assert.equal(sheet.getCell('A10').font?.bold, true);
  assert.equal((sheet.getCell('A10').fill as ExcelJS.FillPattern)?.fgColor?.argb, 'FFF1F5F9');

  const g10 = sheet.getCell('G10').value as ExcelJS.CellFormulaValue;
  const h10 = sheet.getCell('H10').value as ExcelJS.CellFormulaValue;
  const i10 = sheet.getCell('I10').value as ExcelJS.CellFormulaValue;
  assert.equal(g10.formula, 'SUM(G8:G9)');
  assert.equal(g10.result, 350000);
  assert.equal(h10.formula, 'SUM(H8:H9)');
  assert.equal(h10.result, 800000);
  assert.equal(i10.formula, 'SUM(I8:I9)');
  assert.equal(i10.result, 1150000);
  assert.equal(sheet.getCell('I10').numFmt, BILLING_EXCEL_CURRENCY_FORMAT);

  // Signature block (Row 13..19)
  assert.equal(sheet.getCell('G13').value, 'Jakarta, 12 Desember 2026');
  assert.equal(sheet.getCell('B14').value, 'Yang Menerima,');
  assert.equal(sheet.getCell('G14').value, 'Mengetahui,');
  assert.equal(sheet.getCell('B19').value, '( ........................................ )');
  assert.equal(sheet.getCell('G19').value, '(Adi Bram Suryana)');

  // Column widths auto-sized
  for (let colIdx = 1; colIdx <= 9; colIdx++) {
    const width = sheet.getColumn(colIdx).width ?? 0;
    assert.ok(width >= 6, `Column ${colIdx} width (${width}) should be auto-sized`);
  }
  assert.ok((sheet.getColumn(9).width ?? 0) >= 20, 'TOTAL TAGIHAN column width must prevent ###');
});

test('buildBillingExcelWorkbook writes "-" safely when Tanggal SPO and Tanggal Invoice are empty', async () => {
  const emptyDateRecord = createSampleRecord({
    id: 'INV-EMPTY',
    tanggalSpo: '',
    tanggalInvoice: '-',
  });
  const built = buildBillingExcelWorkbook([emptyDateRecord], '95', '18 Desember 2026');
  const rawBuffer = await built.workbook.xlsx.writeBuffer();
  const reloaded = new ExcelJS.Workbook();
  await reloaded.xlsx.load(rawBuffer);
  const sheet = reloaded.getWorksheet(BILLING_EXCEL_SHEET_NAME);
  assert.ok(sheet);
  assert.equal(sheet.getCell('B8').value, '-');
  assert.equal(sheet.getCell('G12').value, 'Jakarta, 18 Desember 2026');
});
