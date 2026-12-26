import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialInvoiceData, applyClientPreset, updateNoInvoice } from './invoiceLogic';
import {
  applyBilledStatusLocally,
  buildSavedInvoiceRecord,
  computeRecapMembershipDiff,
  filterSavedInvoices,
  filterUnbilledInvoices,
  formatBillingStatus,
  generateUniqueInvoiceRecordId,
  hasBillingStatus,
  normalizeCloudRecords,
  parseSavedInvoicePayload,
  updateRecapMembershipLocally,
  upsertSavedRecordLocally,
  validateSheetWebAppUrl,
} from './invoiceStorage';

test('buildSavedInvoiceRecord generates fresh unique INV-* IDs in Create New mode and retains existingId only in Edit mode', () => {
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

  // Mode Buat Baru (isEdit = false) generates unique INV-... IDs every time
  const record1 = buildSavedInvoiceRecord(invoice, 'newgen', {
    nowIso: '2026-11-17T08:30:00.000Z',
    isEdit: false,
  });
  const record2 = buildSavedInvoiceRecord(invoice, 'newgen', {
    nowIso: '2026-11-17T08:31:00.000Z',
    isEdit: false,
  });
  assert.match(record1.id, /^INV-\d+-[a-z0-9]+$/);
  assert.match(record2.id, /^INV-\d+-[a-z0-9]+$/);
  assert.notEqual(record1.id, record2.id);
  assert.equal(record1.noInvoice, 'PMP20266922');
  assert.equal(record1.presetId, 'GOFLEET');
  assert.equal(record1.templateType, 'newgen');
  assert.equal(record1.subTotalJasa, 100000);
  assert.equal(record1.subTotalPart, 165000);
  assert.equal(record1.grandTotal, 265000);

  // Mode Edit (isEdit = true) retains the original record ID and statusTagihan
  const edited = buildSavedInvoiceRecord(invoice, 'default', {
    nowIso: '2026-11-17T08:35:00.000Z',
    isEdit: true,
    existingId: record1.id,
    existingStatusTagihan: 'Sudah direkap #94',
  });
  assert.equal(edited.id, record1.id);
  assert.equal(edited.statusTagihan, 'Sudah direkap #94');

  // Restoring via parseSavedInvoicePayload reproduces full InvoiceData and templateType
  const restored = parseSavedInvoicePayload(record1);
  assert.equal(restored.templateType, 'newgen');
  assert.equal(restored.invoiceData.noInv, 'PMP20266922');
  assert.equal(restored.invoiceData.noPolisi, 'B1415DOL');
  assert.equal(restored.invoiceData.jasaList.length, 1);
  assert.equal(restored.invoiceData.sparepartList.length, 2);
  assert.equal(restored.invoiceData.tahun, '2026');

  // generateUniqueInvoiceRecordId produces unique INV-* format
  assert.notEqual(generateUniqueInvoiceRecordId(), generateUniqueInvoiceRecordId());
});

test('upsertSavedRecordLocally prepends new records when isEdit=false and overwrites only matching ID when isEdit=true', () => {
  const base = updateNoInvoice(createInitialInvoiceData('2026-11-17'), 'PMP20267001');
  const first = buildSavedInvoiceRecord(
    { ...base, jasaList: [{ id: '1', nama: 'JASA A', hargaSatuan: 50000, qty: 1 }] },
    'default',
    { nowIso: '2026-11-17T08:00:00.000Z', isEdit: false }
  );
  // Creating a second invoice sequentially (even with same noInv!) must prepend, NOT overwrite
  const secondNew = buildSavedInvoiceRecord(
    { ...base, jasaList: [{ id: '1', nama: 'JASA B', hargaSatuan: 90000, qty: 1 }] },
    'newgen',
    { nowIso: '2026-11-17T08:10:00.000Z', isEdit: false }
  );

  const listAfterFirst = upsertSavedRecordLocally([], first, false);
  assert.equal(listAfterFirst.length, 1);

  const listAfterSecondNew = upsertSavedRecordLocally(listAfterFirst, secondNew, false);
  assert.equal(listAfterSecondNew.length, 2);
  assert.equal(listAfterSecondNew[0].id, secondNew.id);
  assert.equal(listAfterSecondNew[1].id, first.id);

  // Editing first record (isEdit=true) updates ONLY first record and keeps secondNew intact
  const editedFirst = buildSavedInvoiceRecord(
    { ...base, jasaList: [{ id: '1', nama: 'JASA A REVISI', hargaSatuan: 75000, qty: 1 }] },
    'newgen',
    { nowIso: '2026-11-17T09:00:00.000Z', isEdit: true, existingId: first.id }
  );
  const listAfterEdit = upsertSavedRecordLocally(listAfterSecondNew, editedFirst, true);
  assert.equal(listAfterEdit.length, 2);
  assert.equal(listAfterEdit.find((r) => r.id === first.id)?.grandTotal, 75000);
  assert.equal(listAfterEdit.find((r) => r.id === secondNew.id)?.grandTotal, 90000);
});

test('normalizeCloudRecords handles Google Apps Script response shapes and sorts newest first', () => {
  const olxBase = applyClientPreset(
    updateNoInvoice(createInitialInvoiceData('2026-11-18'), 'SJM202602446'),
    'OLX'
  );
  const rec1 = buildSavedInvoiceRecord(
    { ...olxBase, noPolisi: 'B1640DFM', model: 'MG ZS', nomorSpo: 'PO/B2C27/26/10/000002' },
    'default',
    { nowIso: '2026-11-18T08:00:00.000Z' }
  );
  const gfBase = updateNoInvoice(createInitialInvoiceData('2026-11-19'), 'PMP20266999');
  const rec2 = buildSavedInvoiceRecord(
    { ...gfBase, noPolisi: 'B1415DOL', model: 'TOYOTA CALYA', nomorSpo: 'PO-SMB-2611-009123' },
    'newgen',
    { nowIso: '2026-11-19T10:00:00.000Z' }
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

test('billing status helpers format, apply locally, preserve on edit, and filter unbilled', () => {
  assert.equal(formatBillingStatus('94'), 'Sudah direkap #94');
  assert.equal(formatBillingStatus('#102'), 'Sudah direkap #102');
  assert.equal(formatBillingStatus(''), '-');
  assert.equal(hasBillingStatus('Sudah direkap #94'), true);
  assert.equal(hasBillingStatus('-'), false);
  assert.equal(hasBillingStatus(''), false);

  const base1 = updateNoInvoice(createInitialInvoiceData('2026-12-06'), 'PMP20268801');
  const base2 = updateNoInvoice(createInitialInvoiceData('2026-12-06'), 'PMP20268802');
  const rec1 = buildSavedInvoiceRecord(base1, 'newgen', { nowIso: '2026-12-06T08:00:00.000Z' });
  const rec2 = buildSavedInvoiceRecord(base2, 'default', { nowIso: '2026-12-06T08:05:00.000Z' });
  assert.equal(rec1.statusTagihan, '-');

  const afterBilled = applyBilledStatusLocally([rec1, rec2], [rec1.id], '94');
  assert.equal(afterBilled[0].statusTagihan, 'Sudah direkap #94');
  assert.equal(afterBilled[1].statusTagihan, '-');

  // Re-saving an edited billed invoice preserves existing statusTagihan explicitly and via upsert (isEdit=true)
  const editedExplicit = buildSavedInvoiceRecord(
    { ...base1, model: 'TOYOTA CALYA G' },
    'newgen',
    {
      nowIso: '2026-12-06T09:00:00.000Z',
      isEdit: true,
      existingId: rec1.id,
      existingStatusTagihan: 'Sudah direkap #94',
    }
  );
  assert.equal(editedExplicit.statusTagihan, 'Sudah direkap #94');

  const editedImplicit = buildSavedInvoiceRecord(
    { ...base1, model: 'TOYOTA CALYA G' },
    'newgen',
    { nowIso: '2026-12-06T09:05:00.000Z', isEdit: true, existingId: rec1.id }
  );
  const upserted = upsertSavedRecordLocally(afterBilled, editedImplicit, true);
  const matched = upserted.find((r) => r.id === rec1.id);
  assert.equal(matched?.statusTagihan, 'Sudah direkap #94');

  // filterUnbilledInvoices excludes 'Sudah direkap #...' and keeps only empty or '-'
  const unbilledOnly = filterUnbilledInvoices([
    { ...afterBilled[0] }, // Sudah direkap #94
    { ...afterBilled[1], statusTagihan: '-' },
    { ...afterBilled[1], id: 'INV-3', noInvoice: 'PMP20268803', statusTagihan: '' },
  ]);
  assert.equal(unbilledOnly.length, 2);
  assert.deepEqual(
    unbilledOnly.map((r) => r.id),
    [rec2.id, 'INV-3']
  );
});

test('strictly separates No. SPO from No. SPK and recovers real PO, Model Kendaraan, and Tanggal SPO from payloadJson', () => {
  const base = updateNoInvoice(createInitialInvoiceData('2026-11-17'), 'PMP20266975');
  assert.equal(base.noSpk, 'SPK/PMP/GR/6975');

  // Saving with empty nomorSpo must NEVER fall back to noSpk (SPK/PMP/GR/6975)
  const recWithoutSpo = buildSavedInvoiceRecord(
    { ...base, nomorSpo: '', model: 'TOYOTA CALYA 1.2 G', tanggalSpo: '12/11/2026' },
    'newgen'
  );
  assert.equal(recWithoutSpo.noSpo, '-');
  assert.equal(recWithoutSpo.nomorSpo, '-');
  assert.equal(recWithoutSpo.modelKendaraan, 'TOYOTA CALYA 1.2 G');
  assert.equal(recWithoutSpo.tanggalSpo, '12/11/2026');

  // Legacy cloud record where top-level noSpo was polluted with SPK/... and model was '-'
  const corruptedCloudRow = {
    id: 'INV-LEGACY-1',
    savedAt: '2026-11-17T10:00:00.000Z',
    noInvoice: 'PMP20266975',
    tanggalInvoice: '17/11/2026',
    klien: 'SOLUSI MOBILITAS BANGSA',
    presetId: 'GOFLEET',
    noPolisi: 'B1415DOL',
    model: '-',
    noSpo: 'SPK/PMP/GR/6975',
    nomorSpo: 'SPK/PMP/GR/6975',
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
        model: 'TOYOTA CALYA 1.2 G',
      },
    }),
  };

  const [normalized] = normalizeCloudRecords({ ok: true, data: [corruptedCloudRow] });
  assert.equal(normalized.noSpo, 'PO-SMB-2611-010641');
  assert.equal(normalized.nomorSpo, 'PO-SMB-2611-010641');
  assert.equal(normalized.model, 'TOYOTA CALYA 1.2 G');
  assert.equal(normalized.modelKendaraan, 'TOYOTA CALYA 1.2 G');
  assert.equal(normalized.tanggalSpo, '12/11/2026');
});

test('computeRecapMembershipDiff and updateRecapMembershipLocally add and remove invoices from a billing recap accurately', () => {
  const r1 = buildSavedInvoiceRecord(
    updateNoInvoice(createInitialInvoiceData('2026-12-06'), 'PMP20269001'),
    'newgen',
    { existingStatusTagihan: 'Sudah direkap #95' }
  );
  const r2 = buildSavedInvoiceRecord(
    updateNoInvoice(createInitialInvoiceData('2026-12-06'), 'PMP20269002'),
    'newgen',
    { existingStatusTagihan: 'Sudah direkap #95' }
  );
  const r3 = buildSavedInvoiceRecord(
    updateNoInvoice(createInitialInvoiceData('2026-12-06'), 'PMP20269003'),
    'newgen'
  );
  const rOther = buildSavedInvoiceRecord(
    updateNoInvoice(createInitialInvoiceData('2026-12-06'), 'PMP20269004'),
    'newgen',
    { existingStatusTagihan: 'Sudah direkap #94' }
  );

  const diff = computeRecapMembershipDiff([r1.id, r2.id], [r1.id, r3.id]);
  assert.equal(diff.hasChanges, true);
  assert.deepEqual(diff.addedIds, [r3.id]);
  assert.deepEqual(diff.removedIds, [r2.id]);

  const noChange = computeRecapMembershipDiff([r1.id, r2.id], [r2.id, r1.id]);
  assert.equal(noChange.hasChanges, false);
  assert.deepEqual(noChange.addedIds, []);
  assert.deepEqual(noChange.removedIds, []);

  const updated = updateRecapMembershipLocally(
    [r1, r2, r3, rOther],
    '95',
    diff.addedIds,
    diff.removedIds
  );

  assert.equal(updated.find((r) => r.id === r1.id)?.statusTagihan, 'Sudah direkap #95');
  assert.equal(updated.find((r) => r.id === r2.id)?.statusTagihan, '-');
  assert.equal(updated.find((r) => r.id === r3.id)?.statusTagihan, 'Sudah direkap #95');
  assert.equal(updated.find((r) => r.id === rOther.id)?.statusTagihan, 'Sudah direkap #94');
});
