import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareNoInvoiceAsc,
  computeDashboardMetrics,
  detectActiveDraft,
  extractTagihanNumber,
  formatFullIndonesianDate,
  getGreetingForJesica,
  groupBilledRecaps,
  parseYearMonthFromDateString,
  sortRecordsByNoInvoiceAsc,
} from './dashboardLogic';
import { createInitialInvoiceData, createInitialPkbData } from './invoiceLogic';
import { SavedInvoiceRecord } from '../types/invoice';

function makeRecord(overrides: Partial<SavedInvoiceRecord>): SavedInvoiceRecord {
  return {
    id: overrides.id || 'INV-1',
    savedAt: overrides.savedAt || '2026-12-01T10:00:00.000Z',
    noInvoice: overrides.noInvoice || 'PMP20266990',
    tanggalInvoice: overrides.tanggalInvoice || '1 Desember 2026',
    klien: overrides.klien || 'SOLUSI MOBILITAS BANGSA',
    presetId: overrides.presetId || 'GOFLEET',
    noPolisi: overrides.noPolisi || 'B1234ABC',
    model: overrides.model || 'TOYOTA CALYA',
    modelKendaraan: overrides.modelKendaraan || overrides.model || 'TOYOTA CALYA',
    nomorSpo: overrides.nomorSpo || 'PO-SMB-2612-0001',
    noSpo: overrides.noSpo || overrides.nomorSpo || 'PO-SMB-2612-0001',
    tanggalSpo: overrides.tanggalSpo || '01/12/2026',
    templateType: overrides.templateType || 'newgen',
    subTotalJasa: overrides.subTotalJasa ?? 100000,
    subTotalPart: overrides.subTotalPart ?? 200000,
    grandTotal: overrides.grandTotal ?? 300000,
    statusTagihan: overrides.statusTagihan ?? '-',
    payloadJson: overrides.payloadJson || '{}',
  };
}

test('getGreetingForJesica follows exact local time windows', () => {
  assert.equal(getGreetingForJesica(new Date(2026, 11, 12, 4, 0)), 'Selamat pagi, Jesica');
  assert.equal(getGreetingForJesica(new Date(2026, 11, 12, 10, 59)), 'Selamat pagi, Jesica');
  assert.equal(getGreetingForJesica(new Date(2026, 11, 12, 11, 0)), 'Selamat siang, Jesica');
  assert.equal(getGreetingForJesica(new Date(2026, 11, 12, 14, 59)), 'Selamat siang, Jesica');
  assert.equal(getGreetingForJesica(new Date(2026, 11, 12, 15, 0)), 'Selamat sore, Jesica');
  assert.equal(getGreetingForJesica(new Date(2026, 11, 12, 17, 59)), 'Selamat sore, Jesica');
  assert.equal(getGreetingForJesica(new Date(2026, 11, 12, 18, 0)), 'Selamat malam, Jesica');
  assert.equal(getGreetingForJesica(new Date(2026, 11, 12, 3, 59)), 'Selamat malam, Jesica');
});

test('formatFullIndonesianDate includes Indonesian day name and month', () => {
  assert.equal(formatFullIndonesianDate(new Date(2026, 11, 12)), 'Sabtu, 12 Desember 2026');
  assert.equal(formatFullIndonesianDate(new Date(2026, 7, 17)), 'Senin, 17 Agustus 2026');
});

test('compareNoInvoiceAsc and sortRecordsByNoInvoiceAsc sort smallest to largest naturally', () => {
  const input = [
    makeRecord({ id: '3', noInvoice: 'PMP20267005' }),
    makeRecord({ id: '1', noInvoice: 'PMP20266990' }),
    makeRecord({ id: '4', noInvoice: '-' }),
    makeRecord({ id: '2', noInvoice: 'PMP20266991' }),
    makeRecord({ id: '5', noInvoice: 'PMP202610000' }),
  ];

  const sorted = sortRecordsByNoInvoiceAsc(input);
  assert.deepEqual(
    sorted.map((r) => r.noInvoice),
    ['PMP20266990', 'PMP20266991', 'PMP20267005', 'PMP202610000', '-']
  );
  assert.ok(compareNoInvoiceAsc('PMP20266990', 'PMP20266991') < 0);
});

test('extractTagihanNumber and groupBilledRecaps group by recap number, descending groups and ascending items', () => {
  assert.equal(extractTagihanNumber('Sudah direkap #94'), '94');
  assert.equal(extractTagihanNumber('-'), '');

  const records: SavedInvoiceRecord[] = [
    makeRecord({ id: 'a', noInvoice: 'PMP20266995', presetId: 'GOFLEET', grandTotal: 500000, statusTagihan: 'Sudah direkap #94' }),
    makeRecord({ id: 'b', noInvoice: 'PMP20266991', presetId: 'GOFLEET', grandTotal: 300000, statusTagihan: 'Sudah direkap #94' }),
    makeRecord({ id: 'c', noInvoice: 'PMP20267010', presetId: 'OLX', grandTotal: 750000, statusTagihan: 'Sudah direkap #97' }),
    makeRecord({ id: 'd', noInvoice: 'PMP20267012', presetId: 'GOFLEET', grandTotal: 250000, statusTagihan: '-' }),
  ];

  const groups = groupBilledRecaps(records);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].tagihanNumber, '97');
  assert.equal(groups[0].clientLabel, 'OLXMobbi');
  assert.equal(groups[0].unitCount, 1);
  assert.equal(groups[0].totalNominal, 750000);

  assert.equal(groups[1].tagihanNumber, '94');
  assert.equal(groups[1].clientLabel, 'GoFleet');
  assert.equal(groups[1].unitCount, 2);
  assert.equal(groups[1].totalNominal, 800000);
  assert.deepEqual(
    groups[1].records.map((r) => r.noInvoice),
    ['PMP20266991', 'PMP20266995']
  );
});

test('parseYearMonthFromDateString handles Indonesian long dates, DD/MM/YYYY, and ISO', () => {
  assert.deepEqual(parseYearMonthFromDateString('17 November 2026'), { year: 2026, month: 10 });
  assert.deepEqual(parseYearMonthFromDateString('06/12/2026'), { year: 2026, month: 11 });
  assert.deepEqual(parseYearMonthFromDateString('2026-08-05T10:00:00.000Z'), { year: 2026, month: 7 });
});

test('computeDashboardMetrics aggregates KPIs, 6-month Jasa vs Part, client summaries, and ascending unbilled list', () => {
  const refDate = new Date(2026, 11, 12); // Dec 2026
  const records: SavedInvoiceRecord[] = [
    makeRecord({
      id: '1',
      noInvoice: 'PMP20266995',
      tanggalInvoice: '10 Desember 2026',
      presetId: 'GOFLEET',
      subTotalJasa: 150000,
      subTotalPart: 250000,
      grandTotal: 400000,
      statusTagihan: '-',
      savedAt: '2026-12-10T10:00:00.000Z',
    }),
    makeRecord({
      id: '2',
      noInvoice: 'PMP20266990',
      tanggalInvoice: '15 November 2026',
      presetId: 'GOFLEET',
      subTotalJasa: 100000,
      subTotalPart: 300000,
      grandTotal: 400000,
      statusTagihan: 'Sudah direkap #94',
      savedAt: '2026-11-15T10:00:00.000Z',
    }),
    makeRecord({
      id: '3',
      noInvoice: 'PMP20266992',
      tanggalInvoice: '20 November 2026',
      presetId: 'OLX',
      subTotalJasa: 200000,
      subTotalPart: 500000,
      grandTotal: 700000,
      statusTagihan: '',
      savedAt: '2026-11-20T10:00:00.000Z',
    }),
  ];

  const metrics = computeDashboardMetrics(records, refDate);
  assert.equal(metrics.totalOmzet, 1500000);
  assert.equal(metrics.unbilledTotal, 1100000);
  assert.equal(metrics.unbilledCount, 2);
  assert.equal(metrics.billedTotal, 400000);
  assert.equal(metrics.billedCount, 1);
  assert.equal(metrics.unitCount, 3);

  assert.equal(metrics.monthlySeries.length, 6);
  const novBucket = metrics.monthlySeries.find((m) => m.monthKey === '2026-11');
  const decBucket = metrics.monthlySeries.find((m) => m.monthKey === '2026-12');
  assert.equal(novBucket?.jasa, 300000);
  assert.equal(novBucket?.part, 800000);
  assert.equal(decBucket?.jasa, 150000);
  assert.equal(decBucket?.part, 250000);

  assert.equal(metrics.clientSummaries.gofleet.unitCount, 2);
  assert.equal(metrics.clientSummaries.gofleet.unbilledCount, 1);
  assert.equal(metrics.clientSummaries.gofleet.billedPercent, 50);

  assert.equal(metrics.clientSummaries.olx.unitCount, 1);
  assert.equal(metrics.clientSummaries.olx.unbilledCount, 1);
  assert.equal(metrics.clientSummaries.olx.billedPercent, 0);

  // Ready to bill sorted ascending by noInvoice
  assert.deepEqual(
    metrics.readyToBillInvoices.map((r) => r.noInvoice),
    ['PMP20266992', 'PMP20266995']
  );
  // Latest invoices sorted newest savedAt first
  assert.equal(metrics.latestInvoices[0].id, '1');
});

test('detectActiveDraft returns null when blank and returns active draft summary when unsaved edits exist', () => {
  const blankInv = createInitialInvoiceData();
  const blankPkb = createInitialPkbData();
  assert.equal(detectActiveDraft(blankInv, blankPkb, null), null);

  const filledInv = {
    ...blankInv,
    noInv: 'PMP20267020',
    noPolisi: 'b1919xyz',
    presetId: 'OLX' as const,
  };
  const draft = detectActiveDraft(filledInv, blankPkb, {
    type: 'INVOICE',
    updatedAt: Date.now(),
    hasUnsavedInvoice: true,
    hasUnsavedPkb: false,
  });
  assert.ok(draft);
  assert.equal(draft.type, 'INVOICE');
  assert.equal(draft.noPolisi, 'B1919XYZ');
  assert.match(draft.klien, /OLXMobbi/);

  // After save marks hasUnsavedInvoice=false, banner disappears
  assert.equal(
    detectActiveDraft(filledInv, blankPkb, {
      type: 'INVOICE',
      updatedAt: Date.now(),
      hasUnsavedInvoice: false,
      hasUnsavedPkb: false,
    }),
    null
  );
});
