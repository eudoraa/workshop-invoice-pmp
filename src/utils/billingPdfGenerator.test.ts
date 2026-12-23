import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import {
  BILLING_PDF_SIGNATURE_GAP_MM,
  BILLING_PDF_SIGNATURE_TOP_MARGIN_MM,
  BILLING_PDF_TOP_MARGIN_MM,
  buildBillingPdfRows,
  calculateBillingGrandTotal,
  createBillingPdfDocument,
  formatBillingDateDmy,
  formatIndonesianDate,
  getBillingDocumentTitle,
  getBillingPdfFilename,
  parseBillingDateToExcelUtcDate,
  resolveBillingClientGroup,
  sanitizeTagihanNumber,
} from './billingPdfGenerator';
import { drawNewGenKopBlock, NEW_GEN_PDF_TOP_MARGIN_MM } from './newGenPdfGenerator';
import { DEFAULT_INVOICE_PDF_TOP_MARGIN_MM } from './pdfGenerator';
import { DEFAULT_PKB_PDF_TOP_MARGIN_MM } from './pkbPdfGenerator';
import { SavedInvoiceRecord } from '../types/invoice';

test('sanitizeTagihanNumber strips leading hashes and whitespace', () => {
  assert.equal(sanitizeTagihanNumber('94'), '94');
  assert.equal(sanitizeTagihanNumber(' #94 '), '94');
  assert.equal(sanitizeTagihanNumber('##105'), '105');
});

test('formatIndonesianDate formats dates in Indonesian month names', () => {
  assert.equal(formatIndonesianDate(new Date(2026, 11, 6)), '6 Desember 2026');
  assert.equal(formatIndonesianDate(new Date(2026, 0, 15)), '15 Januari 2026');
  assert.equal(formatIndonesianDate(new Date(2026, 7, 17)), '17 Agustus 2026');
});

test('formatBillingDateDmy and parseBillingDateToExcelUtcDate normalize Indonesian, numeric, and ISO dates', () => {
  assert.equal(formatBillingDateDmy('18 Desember 2026'), '18/12/2026');
  assert.equal(formatBillingDateDmy('6 Desember 2026'), '06/12/2026');
  assert.equal(formatBillingDateDmy('6 Des 2026'), '06/12/2026');
  assert.equal(formatBillingDateDmy('2026-12-18'), '18/12/2026');
  assert.equal(formatBillingDateDmy('2026-12-17T17:00:00.000Z'), '18/12/2026');
  assert.equal(formatBillingDateDmy('2026-12-18T00:00:00.000Z'), '18/12/2026');
  assert.equal(formatBillingDateDmy('6/12/2026'), '06/12/2026');
  assert.equal(formatBillingDateDmy('18-12-2026'), '18/12/2026');
  assert.equal(formatBillingDateDmy(''), '-');
  assert.equal(formatBillingDateDmy('-'), '-');

  const utcFromIndo = parseBillingDateToExcelUtcDate('18 Desember 2026');
  assert.ok(utcFromIndo instanceof Date);
  assert.equal(utcFromIndo.getUTCFullYear(), 2026);
  assert.equal(utcFromIndo.getUTCMonth(), 11);
  assert.equal(utcFromIndo.getUTCDate(), 18);

  const utcFromWibMidnight = parseBillingDateToExcelUtcDate('2026-12-17T17:00:00.000Z');
  assert.ok(utcFromWibMidnight instanceof Date);
  assert.equal(utcFromWibMidnight.getUTCFullYear(), 2026);
  assert.equal(utcFromWibMidnight.getUTCMonth(), 11);
  assert.equal(utcFromWibMidnight.getUTCDate(), 18);

  assert.equal(parseBillingDateToExcelUtcDate(''), null);
  assert.equal(parseBillingDateToExcelUtcDate('-'), null);
});

test('resolveBillingClientGroup, filename, and document title match GoFleet, OLXMobbi, and mixed rules', () => {
  const gofleetOnly = [{ presetId: 'GOFLEET' as const }, { presetId: 'GOFLEET' as const }];
  const olxOnly = [{ presetId: 'OLX' as const }];
  const mixed = [{ presetId: 'GOFLEET' as const }, { presetId: 'OLX' as const }];

  assert.equal(resolveBillingClientGroup(gofleetOnly), 'GOFLEET');
  assert.equal(getBillingPdfFilename(gofleetOnly, '94'), 'Rekap Invoice GoFleet #94.pdf');
  assert.equal(
    getBillingDocumentTitle(gofleetOnly, '94'),
    'REKAPAN TAGIHAN PT. SOLUSI MOBILITAS BANGSA #94'
  );

  assert.equal(resolveBillingClientGroup(olxOnly), 'OLX');
  assert.equal(getBillingPdfFilename(olxOnly, '#12'), 'Rekap Invoice OLX Mobbi #12.pdf');
  assert.equal(
    getBillingDocumentTitle(olxOnly, '#12'),
    'REKAPAN TAGIHAN PT. SERASI MITRA MOBIL #12'
  );

  assert.equal(resolveBillingClientGroup(mixed), 'MIXED');
  assert.equal(getBillingPdfFilename(mixed, '100'), 'Rekap Invoice PMP #100.pdf');
  assert.equal(
    getBillingDocumentTitle(mixed, '100'),
    'REKAPAN TAGIHAN CV. PERKASA MANDIRI PUTRA #100'
  );
});

test('calculateBillingGrandTotal sums selected invoice totals accurately', () => {
  assert.equal(
    calculateBillingGrandTotal([{ grandTotal: 240000 }, { grandTotal: 1225000 }]),
    1465000
  );
  assert.equal(calculateBillingGrandTotal([]), 0);
});

test('buildBillingPdfRows sorts ascending by noInvoice and uses Tanggal SPO, authentic PO No. SPO, and uppercase Model Kendaraan', () => {
  const sampleRecordB: SavedInvoiceRecord = {
    id: 'INV-123',
    savedAt: '2026-11-17T08:00:00.000Z',
    noInvoice: 'PMP20266975',
    tanggalInvoice: '17 November 2026',
    klien: 'SOLUSI MOBILITAS BANGSA',
    presetId: 'GOFLEET',
    noPolisi: 'b1415dol',
    model: '-',
    modelKendaraan: '-',
    nomorSpo: 'SPK/PMP/GR/6975',
    noSpo: 'SPK/PMP/GR/6975',
    tanggalSpo: '',
    templateType: 'newgen',
    subTotalJasa: 100000,
    subTotalPart: 140000,
    grandTotal: 240000,
    statusTagihan: '-',
    payloadJson: JSON.stringify({
      templateType: 'newgen',
      invoiceData: {
        noInv: 'PMP20266975',
        noSpk: 'SPK/PMP/GR/6975',
        nomorSpo: 'PO-SMB-2611-010641',
        tanggalSpo: '12/11/2026',
        model: 'toyota calya 1.2 g',
      },
    }),
  };

  const sampleRecordA: SavedInvoiceRecord = {
    ...sampleRecordB,
    id: 'INV-120',
    noInvoice: 'PMP20266970',
    noSpo: 'PO-SMB-2611-010610',
    nomorSpo: 'PO-SMB-2611-010610',
    tanggalSpo: '10/11/2026',
    model: 'daihatsu sigra',
    modelKendaraan: 'daihatsu sigra',
    noPolisi: 'B1111AAA',
    payloadJson: '{}',
  };

  // Pass descending order to confirm automatic ascending sort
  const rows = buildBillingPdfRows([sampleRecordB, sampleRecordA]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].no, '1');
  assert.equal(rows[0].noInvoice, 'PMP20266970');
  assert.equal(rows[1].no, '2');
  assert.equal(rows[1].tanggal, '12/11/2026');
  assert.equal(rows[1].noSpo, 'PO-SMB-2611-010641');
  assert.equal(rows[1].noInvoice, 'PMP20266975');
  assert.equal(rows[1].jenisMobil, 'TOYOTA CALYA 1.2 G');
  assert.equal(rows[1].noPolisi, 'B1415DOL');
  assert.equal(rows[1].jumlahFormatted, '240,000');

  // Verify Indonesian long dates in both tanggalSpo and tanggalInvoice fallback convert to DD/MM/YYYY
  const indoSpoRecord: SavedInvoiceRecord = {
    ...sampleRecordA,
    id: 'INV-130',
    noInvoice: 'PMP20266980',
    tanggalSpo: '18 Desember 2026',
    tanggalInvoice: '19 Desember 2026',
    payloadJson: '{}',
  };
  const fallbackInvoiceDateRecord: SavedInvoiceRecord = {
    ...sampleRecordA,
    id: 'INV-131',
    noInvoice: 'PMP20266981',
    tanggalSpo: '',
    tanggalInvoice: '18 Desember 2026',
    payloadJson: '{}',
  };
  const dmyRows = buildBillingPdfRows([fallbackInvoiceDateRecord, indoSpoRecord]);
  assert.equal(dmyRows[0].tanggal, '18/12/2026');
  assert.equal(dmyRows[1].tanggal, '18/12/2026');
});

test('all four PDF generators use 20mm top margin to prevent macOS letterhead clipping', () => {
  assert.equal(BILLING_PDF_TOP_MARGIN_MM, 20);
  assert.equal(NEW_GEN_PDF_TOP_MARGIN_MM, 20);
  assert.equal(DEFAULT_INVOICE_PDF_TOP_MARGIN_MM, 20);
  assert.equal(DEFAULT_PKB_PDF_TOP_MARGIN_MM, 20);

  const probeDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const kopLineY = drawNewGenKopBlock(
    probeDoc,
    12,
    198,
    BILLING_PDF_TOP_MARGIN_MM,
    'CV PERKASA MANDIRI PUTRA'
  );
  assert.equal(kopLineY, BILLING_PDF_TOP_MARGIN_MM + 15);
});

test('createBillingPdfDocument fits 21 transaction rows + header + TOTAL + spacious 24mm 2-column signature block on 1 single A4 page', () => {
  assert.ok(BILLING_PDF_SIGNATURE_TOP_MARGIN_MM >= 5 && BILLING_PDF_SIGNATURE_TOP_MARGIN_MM <= 6);
  assert.ok(BILLING_PDF_SIGNATURE_GAP_MM >= 22 && BILLING_PDF_SIGNATURE_GAP_MM <= 25);

  const twentyOneRecords: SavedInvoiceRecord[] = Array.from({ length: 21 }, (_, idx) => {
    const seq = 6990 + (20 - idx); // intentionally reverse order
    return {
      id: `INV-${seq}`,
      savedAt: '2026-12-06T10:00:00.000Z',
      noInvoice: `PMP2026${seq}`,
      tanggalInvoice: '6 Desember 2026',
      klien: 'SOLUSI MOBILITAS BANGSA',
      presetId: 'GOFLEET',
      noPolisi: `B${1000 + idx}SMB`,
      model: 'TOYOTA CALYA 1.2 G M/T',
      modelKendaraan: 'TOYOTA CALYA 1.2 G M/T',
      nomorSpo: `PO-SMB-2612-010${String(idx + 1).padStart(3, '0')}`,
      noSpo: `PO-SMB-2612-010${String(idx + 1).padStart(3, '0')}`,
      tanggalSpo: '06/12/2026',
      templateType: 'newgen',
      subTotalJasa: 150000,
      subTotalPart: 350000,
      grandTotal: 500000,
      statusTagihan: 'Sudah direkap #98',
      payloadJson: '{}',
    };
  });

  const result = createBillingPdfDocument({
    records: twentyOneRecords,
    tagihanNumber: '98',
    tanggalRekapan: '12 Desember 2026',
    namaPenerima: 'Adi Bram Suryana',
  });

  assert.equal(result.filename, 'Rekap Invoice GoFleet #98.pdf');
  assert.equal(result.totalPages, 1);
  assert.equal(result.signatureLayout.blankSpaceMm, 24);
  assert.equal(result.signatureLayout.leftNameY, result.signatureLayout.rightNameY);
  assert.equal(result.signatureLayout.leftNameY - result.signatureLayout.roleLabelY, 24);
  assert.ok(result.signatureLayout.bottomY <= 288.5);

  // Even when all 21 rows wrap to 2 lines (long vehicle model names), everything still fits on 1 A4 page
  const twentyOneWrappedRecords = twentyOneRecords.map((rec, idx) => ({
    ...rec,
    model: `TOYOTA AVANZA 1.5 G CVT TSS AUTOMATIC ${idx + 1}`,
    modelKendaraan: `TOYOTA AVANZA 1.5 G CVT TSS AUTOMATIC ${idx + 1}`,
  }));

  const wrappedResult = createBillingPdfDocument({
    records: twentyOneWrappedRecords,
    tagihanNumber: '99',
    tanggalRekapan: '12 Desember 2026',
    namaPenerima: 'Adi Bram Suryana',
  });

  assert.equal(wrappedResult.totalPages, 1);
  assert.equal(wrappedResult.signatureLayout.blankSpaceMm, 24);
  assert.equal(wrappedResult.signatureLayout.leftNameY, wrappedResult.signatureLayout.rightNameY);
  assert.ok(wrappedResult.signatureLayout.bottomY <= 288.5);

  // Inspect generated PDF stream
  const pdfOutput = result.doc.output('datauristring');
  assert.ok(pdfOutput.startsWith('data:application/pdf'));
});
