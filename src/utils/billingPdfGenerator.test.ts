import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBillingGrandTotal,
  formatIndonesianDate,
  getBillingDocumentTitle,
  getBillingPdfFilename,
  resolveBillingClientGroup,
  sanitizeTagihanNumber,
} from './billingPdfGenerator';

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
