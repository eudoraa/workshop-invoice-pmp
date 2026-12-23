import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mapDbProfileRow,
  validateFullName,
  validatePassword,
  validateUsername,
} from './authService';
import {
  mapDbRowToSavedInvoiceRecord,
  mapSavedInvoiceRecordToDbRow,
} from './invoiceStorage';

test('validateUsername accepts valid usernames and rejects invalid ones', () => {
  assert.equal(validateUsername('Bastian').valid, true);
  assert.equal(validateUsername('jesica.pmp_1').valid, true);
  assert.equal(validateUsername('  admin-01  ').normalized, 'admin-01');
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('ada spasi').valid, false);
  assert.equal(validateUsername('user@mail.com').valid, false);
  assert.equal(validateUsername('').valid, false);
});

test('validateFullName and validatePassword enforce length limits', () => {
  assert.equal(validateFullName('Bastian Mangatur Dabutar').valid, true);
  assert.equal(validateFullName('A').valid, false);
  assert.equal(validateFullName('   ').valid, false);
  assert.equal(validatePassword('12345').valid, false);
  assert.equal(validatePassword('123456').valid, true);
});

test('mapDbProfileRow normalizes snake_case columns safely', () => {
  const mapped = mapDbProfileRow({
    id: 'uuid-123',
    username: 'Bastian',
    full_name: 'Bastian Mangatur Dabutar',
    role: 'admin',
    status: 'approved',
    failed_login_attempts: 2,
    is_locked: false,
    locked_at: null,
    must_change_password: true,
    approved_at: '2026-12-23T00:00:00Z',
    approved_by: null,
    created_at: '2026-12-23T00:00:00Z',
    updated_at: '2026-12-23T00:00:00Z',
  });
  assert.equal(mapped.fullName, 'Bastian Mangatur Dabutar');
  assert.equal(mapped.role, 'admin');
  assert.equal(mapped.status, 'approved');
  assert.equal(mapped.failedLoginAttempts, 2);
  assert.equal(mapped.mustChangePassword, true);
});

test('invoice DB row mapping round-trips cleanly without losing SPO or totals', () => {
  const row = mapDbRowToSavedInvoiceRecord({
    id: 'INV-TEST-001',
    saved_at: '2026-12-23T10:00:00.000Z',
    no_invoice: 'SJM202602599',
    tanggal_invoice: '23 Desember 2026',
    klien: 'PT. SERASI MITRA MOBIL - OLXMOBBI',
    preset_id: 'OLX',
    no_polisi: 'B1234XYZ',
    model: 'HONDA BR-V',
    nomor_spo: 'PO/B2C/26/12/000099',
    tanggal_spo: '20/12/2026',
    template_type: 'newgen',
    sub_total_jasa: '250000',
    sub_total_part: '450000',
    grand_total: '700000',
    status_tagihan: 'Sudah direkap #96',
    payload_json: {
      templateType: 'newgen',
      invoiceData: {
        noInv: 'SJM202602599',
        nomorSpo: 'PO/B2C/26/12/000099',
        model: 'HONDA BR-V',
        tanggalSpo: '20/12/2026',
        jasaList: [],
        sparepartList: [],
      },
    },
  });

  assert.equal(row.presetId, 'OLX');
  assert.equal(row.nomorSpo, 'PO/B2C/26/12/000099');
  assert.equal(row.grandTotal, 700000);
  assert.equal(row.statusTagihan, 'Sudah direkap #96');
  assert.equal(row.templateType, 'newgen');

  const back = mapSavedInvoiceRecordToDbRow(row, { userId: 'u-1', isEdit: false });
  assert.equal(back.id, 'INV-TEST-001');
  assert.equal(back.preset_id, 'OLX');
  assert.equal(back.grand_total, 700000);
  assert.equal(back.created_by, 'u-1');
  assert.equal(back.updated_by, 'u-1');
  assert.equal(typeof back.payload_json, 'object');
});
