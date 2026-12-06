import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBillingPdfRows,
  calculateBillingGrandTotal,
  formatIndonesianDate,
  getBillingDocumentTitle,
  getBillingPdfFilename,
  resolveBillingClientGroup,
  sanitizeTagihanNumber,
} from './billingPdfGenerator';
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

test('buildBillingPdfRows uses Tanggal SPO, authentic PO No. SPO (never SPK/...), and uppercase Model Kendaraan', () => {
  const sampleRecord: SavedInvoiceRecord = {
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

  const rows = buildBillingPdfRows([sampleRecord]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].no, '1');
  assert.equal(rows[0].tanggal, '12/11/2026');
  assert.equal(rows[0].noSpo, 'PO-SMB-2611-010641');
  assert.equal(rows[0].noInvoice, 'PMP20266975');
  assert.equal(rows[0].jenisMobil, 'TOYOTA CALYA 1.2 G');
  assert.equal(rows[0].noPolisi, 'B1415DOL');
  assert.equal(rows[0].jumlahFormatted, '240,000');
});
