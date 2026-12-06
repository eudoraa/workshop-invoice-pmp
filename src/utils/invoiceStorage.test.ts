import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialInvoiceData, applyClientPreset, updateNoInvoice } from './invoiceLogic';
import {
  applyBilledStatusLocally,
  buildSavedInvoiceRecord,
  filterSavedInvoices,
  formatBillingStatus,
  hasBillingStatus,
  normalizeCloudRecords,
  parseSavedInvoicePayload,
  upsertSavedRecordLocally,
  validateSheetWebAppUrl,
} from './invoiceStorage';

test('buildSavedInvoiceRecord uses noInvoice as anti-duplicate ID, computes totals, and serializes full payloadJson', () => {
  const base = updateNoInvoice(createInitialInvoiceData('2026-11-17'), 'PMP20266922');
  const invoice = {
    ...base,
    noPolisi: 'B1415DOL',
    model: 'TOYOTA CALYA',
    nomorSpo: 'PO-SMB-2611-009123',
    jasaList: [{ id: 'j1', nama: 'JASA PERGANTIAN OLI LENGKAP CH. 160.000', hargaSatuan: 100000, qty: 1 }],
    sparepartList: [
      { id: 'p1', nama: 'MANUAL TRANSMISSION FLUID', hargaSatuan: 70000, qty: 2 },
      { id: 'p2', nama: 'OIL FILTER', hargaSatuan: 25000, qty: 1 },
    ],
  };

  const record = buildSavedInvoiceRecord(invoice, 'newgen', '2026-11-17T08:30:00.000Z');
  assert.equal(record.id, 'PMP20266922');
  assert.equal(record.noInvoice, 'PMP20266922');
  assert.equal(record.presetId, 'GOFLEET');
  assert.equal(record.templateType, 'newgen');
  assert.equal(record.subTotalJasa, 100000);
  assert.equal(record.subTotalPart, 165000);
  assert.equal(record.grandTotal, 265000);

  // Restoring via parseSavedInvoicePayload reproduces full InvoiceData and templateType
  const restored = parseSavedInvoicePayload(record);
  assert.equal(restored.templateType, 'newgen');
  assert.equal(restored.invoiceData.noInv, 'PMP20266922');
  assert.equal(restored.invoiceData.noPolisi, 'B1415DOL');
  assert.equal(restored.invoiceData.jasaList.length, 1);
  assert.equal(restored.invoiceData.sparepartList.length, 2);
  assert.equal(restored.invoiceData.tahun, '2026');

  // Empty or '-' noInv generates unique DRAFT id instead of colliding on '-'
  const draftRecord = buildSavedInvoiceRecord(
    { ...base, noInv: '-' },
    'default',
    '2026-11-17T08:35:00.000Z'
  );
  assert.match(draftRecord.id, /^DRAFT-/);
  assert.equal(draftRecord.noInvoice, '-');
});

test('upsertSavedRecordLocally replaces existing record when saving same noInvoice again', () => {
  const base = updateNoInvoice(createInitialInvoiceData('2026-11-17'), 'PMP20267001');
  const first = buildSavedInvoiceRecord(
    { ...base, jasaList: [{ id: '1', nama: 'JASA A', hargaSatuan: 50000, qty: 1 }] },
    'default',
    '2026-11-17T08:00:00.000Z'
  );
  const second = buildSavedInvoiceRecord(
    { ...base, jasaList: [{ id: '1', nama: 'JASA A REVISI', hargaSatuan: 75000, qty: 1 }] },
    'newgen',
    '2026-11-17T09:00:00.000Z'
  );

  const listAfterFirst = upsertSavedRecordLocally([], first);
  assert.equal(listAfterFirst.length, 1);

  const listAfterSecond = upsertSavedRecordLocally(listAfterFirst, second);
  assert.equal(listAfterSecond.length, 1);
  assert.equal(listAfterSecond[0].grandTotal, 75000);
  assert.equal(listAfterSecond[0].templateType, 'newgen');
});

test('normalizeCloudRecords handles Google Apps Script response shapes and sorts newest first', () => {
  const olxBase = applyClientPreset(
    updateNoInvoice(createInitialInvoiceData('2026-11-18'), 'SJM202602446'),
    'OLX'
  );
  const rec1 = buildSavedInvoiceRecord(
    { ...olxBase, noPolisi: 'B1640DFM', model: 'MG ZS', nomorSpo: 'PO/B2C27/26/10/000002' },
    'default',
    '2026-11-18T08:00:00.000Z'
  );
  const gfBase = updateNoInvoice(createInitialInvoiceData('2026-11-19'), 'PMP20266999');
  const rec2 = buildSavedInvoiceRecord(
    { ...gfBase, noPolisi: 'B1415DOL', model: 'TOYOTA CALYA', nomorSpo: 'PO-SMB-2611-009123' },
    'newgen',
    '2026-11-19T10:00:00.000Z'
  );

  const normalized = normalizeCloudRecords({ ok: true, data: [rec1, rec2] });
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].noInvoice, 'PMP20266999');
  assert.equal(normalized[1].noInvoice, 'SJM202602446');

  // Filtering by client & search query
  assert.equal(filterSavedInvoices(normalized, '', 'ALL').length, 2);
  assert.equal(filterSavedInvoices(normalized, '', 'GOFLEET').length, 1);
  assert.equal(filterSavedInvoices(normalized, '', 'OLX').length, 1);
  assert.equal(filterSavedInvoices(normalized, 'B1640DFM', 'ALL')[0].noInvoice, 'SJM202602446');
  assert.equal(filterSavedInvoices(normalized, 'calya', 'ALL')[0].noInvoice, 'PMP20266999');
  assert.equal(filterSavedInvoices(normalized, 'PO/B2C27', 'OLX')[0].noInvoice, 'SJM202602446');
});

test('validateSheetWebAppUrl allows valid https URLs and rejects unsafe schemes', () => {
  assert.equal(
    validateSheetWebAppUrl('https://script.google.com/macros/s/AKfycbx123/exec').valid,
    true
  );
  assert.equal(validateSheetWebAppUrl('').valid, true);
  assert.equal(validateSheetWebAppUrl('javascript:alert(1)').valid, false);
  assert.equal(validateSheetWebAppUrl('not-a-url').valid, false);
});

test('billing status helpers format, apply locally, and preserve statusTagihan on re-save', () => {
  assert.equal(formatBillingStatus('94'), 'Sudah direkap #94');
  assert.equal(formatBillingStatus('#102'), 'Sudah direkap #102');
  assert.equal(formatBillingStatus(''), '-');
  assert.equal(hasBillingStatus('Sudah direkap #94'), true);
  assert.equal(hasBillingStatus('-'), false);
  assert.equal(hasBillingStatus(''), false);

  const base1 = updateNoInvoice(createInitialInvoiceData('2026-12-06'), 'PMP20268801');
  const base2 = updateNoInvoice(createInitialInvoiceData('2026-12-06'), 'PMP20268802');
  const rec1 = buildSavedInvoiceRecord(base1, 'newgen', '2026-12-06T08:00:00.000Z');
  const rec2 = buildSavedInvoiceRecord(base2, 'default', '2026-12-06T08:05:00.000Z');
  assert.equal(rec1.statusTagihan, '-');

  const afterBilled = applyBilledStatusLocally([rec1, rec2], ['PMP20268801'], '94');
  assert.equal(afterBilled[0].statusTagihan, 'Sudah direkap #94');
  assert.equal(afterBilled[1].statusTagihan, '-');

  // Re-saving an edited billed invoice preserves existing statusTagihan explicitly and via upsert
  const editedExplicit = buildSavedInvoiceRecord(
    { ...base1, model: 'TOYOTA CALYA G' },
    'newgen',
    '2026-12-06T09:00:00.000Z',
    'Sudah direkap #94'
  );
  assert.equal(editedExplicit.statusTagihan, 'Sudah direkap #94');

  const editedImplicit = buildSavedInvoiceRecord(
    { ...base1, model: 'TOYOTA CALYA G' },
    'newgen',
    '2026-12-06T09:05:00.000Z'
  );
  const upserted = upsertSavedRecordLocally(afterBilled, editedImplicit);
  const matched = upserted.find((r) => r.id === 'PMP20268801');
  assert.equal(matched?.statusTagihan, 'Sudah direkap #94');
});
