import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyClientPreset,
  calculateInvoiceTotals,
  calculatePkbTotals,
  CLIENT_PRESETS,
  createInitialInvoiceData,
  createInitialPkbData,
  extractYearFromInvoiceDate,
  formatCurrencyComma,
  formatDateIndonesian,
  formatNoPolisiSpaced,
  generateAutoPkbNo,
  generateAutoSpk,
  getPrintDocumentTitle,
  getTargetPdfFilename,
  getTargetPkbFilename,
  NEW_GEN_WORKSHOP_INFO,
  normalizeAddressText,
  normalizeInvoiceData,
  parseTemplateStyle,
  PKB_WORKSHOP_INFO,
  resolveSpoToInvoiceAndPkb,
  syncInvoiceYearFromDate,
  syncPkbNoFromInvoice,
  updateNoInvoice,
} from './invoiceLogic';
import {
  applyChSuffixToJasaList,
  convertGoFleetDateToDmy,
  formatChServiceSuffix,
  parseSpoTextLocally,
  sanitizeOlxItemDescription,
} from './spoParser';

test('generateAutoSpk and generateAutoPkbNo extract last 4 characters accurately', () => {
  assert.equal(generateAutoSpk('PMP20266922'), 'SPK/PMP/GR/6922');
  assert.equal(generateAutoSpk('SJM202602446'), 'SPK/PMP/GR/2446');
  assert.equal(generateAutoSpk(''), 'SPK/PMP/GR/-');

  assert.equal(generateAutoPkbNo('PMP20266909'), 'PMP6909');
  assert.equal(generateAutoPkbNo('PMP20266922'), 'PMP6922');
  assert.equal(generateAutoPkbNo(''), '');
});

test('formatNoPolisiSpaced and getTargetPkbFilename format PKB license plate and filename', () => {
  assert.equal(formatNoPolisiSpaced('B1550DOC'), 'B 1550 DOC');
  assert.equal(formatNoPolisiSpaced('B 1071 DOJ'), 'B 1071 DOJ');
  assert.equal(
    getTargetPkbFilename('PMP6909', 'B 1550 DOC'),
    'PKB_PMP6909_B1550DOC.pdf'
  );
});

test('convertGoFleetDateToDmy converts MM/DD/YYYY to DD/MM/YYYY and ISO', () => {
  assert.deepEqual(convertGoFleetDateToDmy('11/04/2026'), {
    dmy: '04/11/2026',
    iso: '2026-11-04',
  });
});

test('applyClientPreset switches between GoFleet and OLXMobbi accurately', () => {
  const initial = createInitialInvoiceData('2026-11-10');
  const withInv = updateNoInvoice(initial, 'PMP20266922');

  assert.equal(withInv.namaKlien, 'SOLUSI MOBILITAS BANGSA');
  assert.equal(withInv.includeSpk, true);
  assert.equal(withInv.noSpk, 'SPK/PMP/GR/6922');
  assert.equal(withInv.kategoriPekerjaan, 'SERVICE BERKALA');
  assert.equal(withInv.labelSubtotalSparepart, 'Sub. Total (Sparepart)');
  assert.equal(withInv.namaPenandatangan, 'Jesica Prameswari');
  assert.equal(withInv.jabatanPenandatangan, '(Kepala Administrasi)');

  const olxState = applyClientPreset(withInv, 'OLX');
  assert.equal(olxState.namaKlien, 'PT. SERASI MITRA MOBIL - OLXMOBBI');
  assert.equal(olxState.alamatBaris1, 'JL. TB SIMATUPANG NO. 25');
  assert.equal(olxState.alamatBaris2, 'CILANDAK BARAT, JAKARTA SELATAN');
  assert.equal(olxState.kategoriPekerjaan, 'GENERAL REPAIR CAR');
  assert.equal(olxState.includeSpk, false);
  assert.equal(olxState.labelSubtotalSparepart, 'Sub. Total (Part)');
  assert.equal(olxState.namaPenandatangan, '(Adi Bram Suryana)');
  assert.equal(olxState.jabatanPenandatangan, '');
});

test('formatDateIndonesian and formatCurrencyComma format accurately', () => {
  assert.equal(formatDateIndonesian('2026-11-10'), '10 November 2026');
  assert.equal(formatDateIndonesian('2026-01-05'), '5 Januari 2026');
  assert.equal(formatCurrencyComma(100000), '100,000');
  assert.equal(formatCurrencyComma(1250000), '1,250,000');
  assert.equal(
    getTargetPdfFilename('PMP20266922', 'B1071DOJ'),
    'Invoice_PMP20266922_B1071DOJ.pdf'
  );
});

test('calculateInvoiceTotals and calculatePkbTotals calculate subtotals accurately', () => {
  const totalsNoTax = calculateInvoiceTotals({
    jasaList: [{ id: '1', nama: 'JASA OLI', hargaSatuan: 100000, qty: 1 }],
    sparepartList: [
      { id: '2', nama: 'GASKET', hargaSatuan: 6000, qty: 1 },
      { id: '3', nama: 'OLI WIN', hargaSatuan: 60000, qty: 4 },
    ],
    enablePpn: false,
    ppnRate: 11,
    enablePph: false,
    pphRate: 2,
  });

  assert.equal(totalsNoTax.subTotalJasa, 100000);
  assert.equal(totalsNoTax.subTotalSparepart, 246000);
  assert.equal(totalsNoTax.grandTotal, 346000);

  const pkbTotals = calculatePkbTotals({
    jasaList: [{ id: '1', nama: 'JASA SERVICE KECIL', hargaSatuan: 20000, qty: 1 }],
    sparepartList: [
      { id: '2', nama: 'GASKET - CALYA/SIGRA', hargaSatuan: 6000, qty: 1 },
      { id: '3', nama: 'OIL FILTER CALYA SIGRA', hargaSatuan: 24000, qty: 1 },
      { id: '4', nama: 'OLI WIN 10W-30', hargaSatuan: 60000, qty: 4 },
    ],
  });
  assert.equal(pkbTotals.subTotalJasa, 20000);
  assert.equal(pkbTotals.subTotalPart, 270000);
  assert.equal(pkbTotals.grandTotal, 290000);
});

test('parseSpoTextLocally parses GoFleet SPO with Tanggal SPO, KM Unit, and items for PKB & Invoice', () => {
  const sampleGoFleetPkbSpo = `
    PT SOLUSI MOBILITAS BANGSA (gofleet)
    Nomor SPO : PO-SMB-2611-008836
    Tanggal SPO : 11/04/2026
    Nomor SPK : PR-SMB-2611-015696
    Keterangan Unit : B1550DOC / DAIHATSU/SIGRA/1.2 R MT/2023
    Jenis Service : CH. 220000 KM Unit : 220162
    1 MMD-001297 GASKET - CALYA/SIGRA 1 Units 6.000 6.000
    2 MMD-001332 OIL FILTER CALYA SIGRA 1 Units 24.000 24.000
    3 MMD-001054 OLI WIN 10W-30 4 Units 60.000 240.000
    4 MMD-001382 JASA SERVICE KECIL 1 Units 20.000 20.000
  `;

  const parsed = parseSpoTextLocally(sampleGoFleetPkbSpo);
  assert.equal(parsed.presetId, 'GOFLEET');
  assert.equal(parsed.nomorSpo, 'PO-SMB-2611-008836');
  assert.equal(parsed.tanggalSpoDmy, '04/11/2026');
  assert.equal(parsed.tanggalSpoIso, '2026-11-04');
  assert.equal(parsed.noPolisi, 'B1550DOC');
  assert.equal(parsed.model, 'DAIHATSU SIGRA');
  assert.equal(parsed.tahun, '');
  assert.equal(parsed.jenisService, 'CH. 220000');
  assert.equal(parsed.kmUnit, '220162');

  assert.equal(parsed.jasaList.length, 1);
  assert.deepEqual(parsed.jasaList[0], {
    nama: 'JASA SERVICE KECIL CH. 220.000',
    qty: 1,
    hargaSatuan: 20000,
  });

  assert.equal(parsed.sparepartList.length, 3);
  assert.deepEqual(parsed.sparepartList[0], {
    nama: 'GASKET - CALYA/SIGRA',
    qty: 1,
    hargaSatuan: 6000,
  });
  assert.deepEqual(parsed.sparepartList[1], {
    nama: 'OIL FILTER CALYA SIGRA',
    qty: 1,
    hargaSatuan: 24000,
  });
  assert.deepEqual(parsed.sparepartList[2], {
    nama: 'OLI WIN 10W-30',
    qty: 4,
    hargaSatuan: 60000,
  });
});

test('parseSpoTextLocally parses Format B (SPO OLXMobbi) with split M88- codes and JS- codes accurately', () => {
  const sampleOlxSpo = `
    PT. SERASI MITRA MOBIL - OLXMOBBI
    Nomor PO : PO/B2C27/26/10/000002
    Tanggal Cetak : 28 Oktober 2026
    Keterangan Unit : B1640DFM MG ZS 1.5 Magnify Bensin-AT
    Kode Pekerjaan dan Pergantian Part/Bahan Qty Harga Satuan (Rp) Tax (Rp) Jumlah (Rp)
    JS-000737JASA SERVICE STEERING RACK 1.0 850,000.00 0.00 850,000.00
    JS-000461JASA SPOORING 1.0 180,000.00 0.00 180,000.00
    M88-
    SPRI016-0000ROTOR DISC BRAKE 2.0 1,250,000.00 0.00 2,500,000.00
    M88-
    SPRI001-0002BRAKE PAD FR 1.0 1,250,000.00 0.00 1,250,000.00
  `;

  const parsed = parseSpoTextLocally(sampleOlxSpo);
  assert.equal(parsed.presetId, 'OLX');
  assert.equal(parsed.nomorSpo, 'PO/B2C27/26/10/000002');
  assert.equal(parsed.noPolisi, 'B1640DFM');
  assert.equal(parsed.model, 'MG ZS');
  assert.equal(parsed.tahun, '');

  assert.equal(parsed.jasaList.length, 2);
  assert.deepEqual(parsed.jasaList[0], {
    nama: 'JASA SERVICE STEERING RACK',
    qty: 1,
    hargaSatuan: 850000,
  });
  assert.deepEqual(parsed.jasaList[1], {
    nama: 'JASA SPOORING',
    qty: 1,
    hargaSatuan: 180000,
  });

  assert.equal(parsed.sparepartList.length, 2);
  assert.deepEqual(parsed.sparepartList[0], {
    nama: 'ROTOR DISC BRAKE',
    qty: 2,
    hargaSatuan: 1250000,
  });
  assert.deepEqual(parsed.sparepartList[1], {
    nama: 'BRAKE PAD FR',
    qty: 1,
    hargaSatuan: 1250000,
  });
});

test('parseTemplateStyle defaults safely and NEW_GEN_WORKSHOP_INFO has official contact info', () => {
  assert.equal(parseTemplateStyle(null), 'default');
  assert.equal(parseTemplateStyle(''), 'default');
  assert.equal(parseTemplateStyle('invalid'), 'default');
  assert.equal(parseTemplateStyle('default'), 'default');
  assert.equal(parseTemplateStyle('newgen'), 'newgen');

  assert.equal(NEW_GEN_WORKSHOP_INFO.phone, '081314456911');
  assert.equal(NEW_GEN_WORKSHOP_INFO.email, 'putramandiriperkasa97@gmail.com');
  assert.equal(NEW_GEN_WORKSHOP_INFO.npwp, '76.435.446.0-452.000');
  assert.equal(PKB_WORKSHOP_INFO.addressLine1, 'Jl. Balai Rakyat No. 101,');
});

test('syncPkbNoFromInvoice syncs No PKB only when active preset is GoFleet', () => {
  const emptyPkb = createInitialPkbData('2026-11-17');

  // When OLXMobbi is active, typing SJM202602446 MUST NOT fill No PKB
  const afterOlxInv = syncPkbNoFromInvoice(emptyPkb, 'OLX', 'SJM202602446');
  assert.equal(afterOlxInv.noPkb, '');

  // When GoFleet is active, typing PMP20266909 auto-fills PMP6909
  const afterGoFleetInv = syncPkbNoFromInvoice(emptyPkb, 'GOFLEET', 'PMP20266909');
  assert.equal(afterGoFleetInv.noPkb, 'PMP6909');

  // Switching to OLX when PKB had only auto-synced noPkb (no GoFleet vehicle/items) keeps PKB clean
  const switchedToOlx = syncPkbNoFromInvoice(afterGoFleetInv, 'OLX', 'SJM202602446');
  assert.equal(switchedToOlx.noPkb, '');
});

test('resolveSpoToInvoiceAndPkb isolates OLXMobbi SPO to Invoice only and syncs GoFleet SPO to both', () => {
  const initialInv = createInitialInvoiceData('2026-11-17');
  const initialPkb = createInitialPkbData('2026-11-17');

  // 1. OLXMobbi SPO extracted while on PKB page -> fills Invoice ONLY, keeps PKB empty, returns GoFleet-only toast
  const olxExtracted = parseSpoTextLocally(`
    PT. SERASI MITRA MOBIL - OLXMOBBI
    Nomor PO : PO/B2C27/26/10/000002
    Keterangan Unit : B1640DFM MG ZS 1.5 Magnify Bensin-AT
    JS-000737JASA SERVICE STEERING RACK 1.0 850,000.00 0.00 850,000.00
    M88-SPRI001-0002BRAKE PAD FR 1.0 1,250,000.00 0.00 1,250,000.00
  `);

  const olxPlan = resolveSpoToInvoiceAndPkb({
    currentInvoice: initialInv,
    currentPkb: initialPkb,
    extracted: olxExtracted,
    activePage: 'PKB',
  });

  assert.equal(olxPlan.syncedToPkb, false);
  assert.equal(olxPlan.nextInvoice.presetId, 'OLX');
  assert.equal(olxPlan.nextInvoice.noPolisi, 'B1640DFM');
  assert.equal(olxPlan.nextInvoice.jasaList.length, 1);
  assert.equal(olxPlan.nextInvoice.sparepartList.length, 1);

  // PKB remains completely empty (no OLX vehicle/items/No PKB)
  assert.equal(olxPlan.nextPkb.noPkb, '');
  assert.equal(olxPlan.nextPkb.noPolisi, '');
  assert.equal(olxPlan.nextPkb.typeModel, '');
  assert.equal(olxPlan.nextPkb.km, '');
  assert.equal(olxPlan.nextPkb.jasaList.length, 0);
  assert.equal(olxPlan.nextPkb.sparepartList.length, 0);
  assert.match(olxPlan.toastMessage, /hanya berlaku untuk klien GoFleet/i);

  // 2. GoFleet SPO extracted -> fills BOTH Invoice and PKB
  const goFleetInv = updateNoInvoice(initialInv, 'PMP20266909');
  const goFleetExtracted = parseSpoTextLocally(`
    PT SOLUSI MOBILITAS BANGSA (gofleet)
    Nomor SPO : PO-SMB-2611-008836
    Tanggal SPO : 11/04/2026
    Keterangan Unit : B1550DOC / DAIHATSU/SIGRA/1.2 R MT/2023
    KM Unit : 220162
    1 MMD-001297 GASKET - CALYA/SIGRA 1 Units 6.000 6.000
    2 MMD-001382 JASA SERVICE KECIL 1 Units 20.000 20.000
  `);

  const goFleetPlan = resolveSpoToInvoiceAndPkb({
    currentInvoice: goFleetInv,
    currentPkb: initialPkb,
    extracted: goFleetExtracted,
    activePage: 'INVOICE',
  });

  assert.equal(goFleetPlan.syncedToPkb, true);
  assert.equal(goFleetPlan.nextInvoice.presetId, 'GOFLEET');
  assert.equal(goFleetPlan.nextInvoice.noPolisi, 'B1550DOC');
  assert.equal(goFleetPlan.nextInvoice.tahun, '2026');
  assert.equal(goFleetPlan.nextPkb.noPkb, 'PMP6909');
  assert.equal(goFleetPlan.nextPkb.tanggalPkb, '04/11/2026');
  assert.equal(goFleetPlan.nextPkb.noPolisi, 'B 1550 DOC');
  assert.equal(goFleetPlan.nextPkb.typeModel, 'DAIHATSU SIGRA');
  assert.equal(goFleetPlan.nextPkb.km, '220162');
  assert.equal(goFleetPlan.nextPkb.jasaList.length, 1);
  assert.equal(goFleetPlan.nextPkb.sparepartList.length, 1);

  // 3. If GoFleet PKB already exists and user later extracts OLX SPO, existing GoFleet PKB is NOT overwritten by OLX data
  const olxAfterGoFleet = resolveSpoToInvoiceAndPkb({
    currentInvoice: goFleetPlan.nextInvoice,
    currentPkb: goFleetPlan.nextPkb,
    extracted: olxExtracted,
    activePage: 'PKB',
  });
  assert.equal(olxAfterGoFleet.syncedToPkb, false);
  assert.equal(olxAfterGoFleet.nextPkb.noPolisi, 'B 1550 DOC');
  assert.equal(olxAfterGoFleet.nextPkb.typeModel, 'DAIHATSU SIGRA');
});

test('GoFleet preset address uses ISKANDARSYAH and legacy localStorage typo is normalized', () => {
  assert.equal(
    CLIENT_PRESETS.GOFLEET.alamatBaris1,
    'GEDUNG PASARAYA BLOK M GEDUNG B LT. 4, JL. ISKANDARSYAH II'
  );
  assert.equal(
    CLIENT_PRESETS.GOFLEET.alamatBaris2,
    'NO. 02 RT 02 RW 01, MELAWAI KEBAYORAN BARU'
  );
  assert.equal(CLIENT_PRESETS.GOFLEET.alamatBaris1.includes('INSKANDARSYAH'), false);

  assert.equal(
    normalizeAddressText('GEDUNG PASARAYA BLOK M GEDUNG B LT. 4, JL. INSKANDARSYAH II'),
    'GEDUNG PASARAYA BLOK M GEDUNG B LT. 4, JL. ISKANDARSYAH II'
  );

  const legacyInvoice = {
    ...createInitialInvoiceData('2026-11-20'),
    alamatBaris1: 'GEDUNG PASARAYA BLOK M GEDUNG B LT. 4, JL. INSKANDARSYAH II',
    alamatBaris2: 'JL. INSKANDARSYAH II NO. 02',
  };
  const normalized = normalizeInvoiceData(legacyInvoice);
  assert.equal(
    normalized.alamatBaris1,
    'GEDUNG PASARAYA BLOK M GEDUNG B LT. 4, JL. ISKANDARSYAH II'
  );
  assert.equal(normalized.alamatBaris2, 'JL. ISKANDARSYAH II NO. 02');
});

test('getPrintDocumentTitle strips .pdf extension for browser print job title', () => {
  assert.equal(
    getPrintDocumentTitle(getTargetPdfFilename('PMP20266922', 'B1071DOJ')),
    'Invoice_PMP20266922_B1071DOJ'
  );
  assert.equal(
    getPrintDocumentTitle(getTargetPkbFilename('PMP6909', 'B 1550 DOC')),
    'PKB_PMP6909_B1550DOC'
  );
});

test('parseSpoTextLocally merges 2+ line GoFleet descriptions, supports liter* & flexible units, and handles 2-page SPOs cleanly', () => {
  const multiPageGoFleetSpo = `
    PT SOLUSI MOBILITAS BANGSA (gofleet)
    Nomor SPO : PO-SMB-2611-009123
    Tanggal SPO : 11/12/2026
    Nomor SPK : PR-SMB-2611-019001
    Keterangan Unit : B1415DOL / TOYOTA/CALYA/1.2 E MT/2023
    Jenis Service : CH. 160000 KM Unit : 160450
    No Code Description Qty Unit Price Total
    1 MMD-001507 JASA PERGANTIAN OLI 1 Units 100.000 100.000
    LENGKAP
    2 MMD-001290 ELEMENT SUB-ASSY, AIR
    CLEANER FILTER - CALYA/SIGRA 1 Units 85.000 85.000
    3 | MMD-001282 | MANUAL TRANSMISSION FLUID | 2 | liter* | 70.000 | 140.000
    Page 1/2
    PT SOLUSI MOBILITAS BANGSA (gofleet)
    No Code Description Qty Unit Price Total
    4 MMD-001311 BRAKE FLUID DOT 3
    BOTOL ORIGINAL TOYOTA 1 Botol 55.000 55.000
    5 MMD-001420 MINYAK REM & PEMBERSIH
    SISTEM PENGEREMAN
    PAKET HEMAT 1 Pack 45.000 45.000
    Total 425.000
    * Harga dapat berubah sewaktu-waktu
    Page 2/2
  `;

  const parsed = parseSpoTextLocally(multiPageGoFleetSpo);
  assert.equal(parsed.presetId, 'GOFLEET');
  assert.equal(parsed.noPolisi, 'B1415DOL');
  assert.equal(parsed.model, 'TOYOTA CALYA');
  assert.equal(parsed.tahun, '');
  assert.equal(parsed.jenisService, 'CH. 160000');
  assert.equal(parsed.kmUnit, '160450');

  assert.equal(parsed.jasaList.length, 1);
  assert.deepEqual(parsed.jasaList[0], {
    nama: 'JASA PERGANTIAN OLI LENGKAP CH. 160.000',
    qty: 1,
    hargaSatuan: 100000,
  });

  assert.equal(parsed.sparepartList.length, 4);
  assert.deepEqual(parsed.sparepartList[0], {
    nama: 'ELEMENT SUB-ASSY, AIR CLEANER FILTER - CALYA/SIGRA',
    qty: 1,
    hargaSatuan: 85000,
  });
  assert.deepEqual(parsed.sparepartList[1], {
    nama: 'MANUAL TRANSMISSION FLUID',
    qty: 2,
    hargaSatuan: 70000,
  });
  assert.deepEqual(parsed.sparepartList[2], {
    nama: 'BRAKE FLUID DOT 3 BOTOL ORIGINAL TOYOTA',
    qty: 1,
    hargaSatuan: 55000,
  });
  assert.deepEqual(parsed.sparepartList[3], {
    nama: 'MINYAK REM & PEMBERSIH SISTEM PENGEREMAN PAKET HEMAT',
    qty: 1,
    hargaSatuan: 45000,
  });
});

test('formatChServiceSuffix and applyChSuffixToJasaList prioritize SERVICE BERKALA, avoid duplicates, and propagate to Invoice & PKB', () => {
  assert.equal(formatChServiceSuffix('CH. 160000'), 'CH. 160.000');
  assert.equal(formatChServiceSuffix('CH.180.000'), 'CH. 180.000');
  assert.equal(formatChServiceSuffix('CH 220000'), 'CH. 220.000');
  assert.equal(formatChServiceSuffix('GENERAL REPAIR'), '');
  assert.equal(formatChServiceSuffix(''), '');

  // Prioritizes SERVICE BERKALA over jasaList[0] and appends to ONLY 1 row
  const withBerkala = applyChSuffixToJasaList(
    [
      { nama: 'JASA TUNE UP', qty: 1, hargaSatuan: 50000 },
      { nama: 'JASA SERVICE BERKALA', qty: 1, hargaSatuan: 150000 },
    ],
    'CH. 160000'
  );
  assert.equal(withBerkala[0].nama, 'JASA TUNE UP');
  assert.equal(withBerkala[1].nama, 'JASA SERVICE BERKALA CH. 160.000');

  // Calling again does NOT duplicate CH. suffix
  const idempotent = applyChSuffixToJasaList(withBerkala, 'CH. 160000');
  assert.equal(idempotent[1].nama, 'JASA SERVICE BERKALA CH. 160.000');

  // Non-CH jenisService leaves list untouched
  const nonCh = applyChSuffixToJasaList(
    [{ nama: 'JASA PERGANTIAN OLI LENGKAP', qty: 1, hargaSatuan: 100000 }],
    'GENERAL REPAIR'
  );
  assert.equal(nonCh[0].nama, 'JASA PERGANTIAN OLI LENGKAP');

  // resolveSpoToInvoiceAndPkb applies CH. suffix to BOTH Invoice and PKB even when given raw AI-style extraction
  const initialInv = updateNoInvoice(createInitialInvoiceData('2026-11-17'), 'PMP20266999');
  const initialPkb = createInitialPkbData('2026-11-17');
  const plan = resolveSpoToInvoiceAndPkb({
    currentInvoice: initialInv,
    currentPkb: initialPkb,
    activePage: 'INVOICE',
    extracted: {
      presetId: 'GOFLEET',
      nomorSpo: 'PO-SMB-2611-009123',
      tanggalSpoDmy: '12/11/2026',
      tanggalSpoIso: '2026-11-12',
      noPolisi: 'B1415DOL',
      model: 'TOYOTA CALYA',
      tahun: '2023', // even if stale AI/manual input passes vehicle year, Invoice Tahun must follow Tanggal Invoice
      kmUnit: '160450',
      jenisService: 'CH. 160000',
      jasaList: [{ nama: 'JASA PERGANTIAN OLI LENGKAP', qty: 1, hargaSatuan: 100000 }],
      sparepartList: [{ nama: 'MANUAL TRANSMISSION FLUID', qty: 2, hargaSatuan: 70000 }],
    },
  });

  assert.equal(plan.nextInvoice.tahun, '2026');
  assert.equal(plan.nextInvoice.jasaList[0].nama, 'JASA PERGANTIAN OLI LENGKAP CH. 160.000');
  assert.equal(plan.nextPkb.jasaList[0].nama, 'JASA PERGANTIAN OLI LENGKAP CH. 160.000');
  assert.equal(plan.nextPkb.sparepartList[0].nama, 'MANUAL TRANSMISSION FLUID');
  assert.equal(plan.nextPkb.sparepartList[0].qty, 2);
});

test('parseSpoTextLocally merges multi-line OLXMobbi descriptions and leaves tahun empty', () => {
  const sampleOlxMultiline = `
    PT. SERASI MITRA MOBIL - OLXMOBBI
    Nomor PO : PO/B2C27/26/11/000019
    Tanggal Cetak : 15 November 2026
    Keterangan Unit : B1640DFM / TOYOTA/AVANZA/1.5 G AT/2021
    Kode Pekerjaan dan Pergantian Part/Bahan Qty Harga Satuan (Rp) Tax (Rp) Jumlah (Rp)
    JS-000737JASA SERVICE STEERING 1.0 850,000.00 0.00 850,000.00
    RACK LENGKAP
    M88-SPRI001-0002ELEMENT SUB-ASSY, AIR
    CLEANER FILTER AVANZA 1.0 120,000.00 0.00 120,000.00
    Total 970,000.00
    Page 1/1
  `;

  const parsed = parseSpoTextLocally(sampleOlxMultiline);
  assert.equal(parsed.presetId, 'OLX');
  assert.equal(parsed.tahun, '');
  assert.equal(parsed.jasaList.length, 1);
  assert.equal(parsed.jasaList[0].nama, 'JASA SERVICE STEERING RACK LENGKAP');
  assert.equal(parsed.sparepartList.length, 1);
  assert.equal(parsed.sparepartList[0].nama, 'ELEMENT SUB-ASSY, AIR CLEANER FILTER AVANZA');
});

test('Tahun always follows 4-digit year from Tanggal Invoice across init, preset switch, manual edit, and normalization', () => {
  assert.equal(extractYearFromInvoiceDate('17 November 2026', '2026-11-17'), '2026');
  assert.equal(extractYearFromInvoiceDate('30 November 2027', '2026-11-17'), '2027');
  assert.equal(extractYearFromInvoiceDate('', '2028-03-01'), '2028');

  const init = createInitialInvoiceData('2026-11-17');
  assert.equal(init.tahun, '2026');

  // Switching preset preserves invoice date year
  const olx = applyClientPreset(init, 'OLX');
  assert.equal(olx.tahun, '2026');

  // Manual Tanggal Invoice edit updates tahun via syncInvoiceYearFromDate
  const afterManualEdit = syncInvoiceYearFromDate({
    ...olx,
    tglInv: '05 Januari 2028',
  });
  assert.equal(afterManualEdit.tahun, '2028');

  // Stale localStorage tahun (e.g. old vehicle year 2023) is normalized to Tanggal Invoice year
  const normalized = normalizeInvoiceData({
    ...init,
    tglInv: '17 November 2026',
    tglInvIso: '2026-11-17',
    tahun: '2023',
  });
  assert.equal(normalized.tahun, '2026');
});

test('sanitizeOlxItemDescription strips all M88, SBNP, SPRL, SPRH, SPRI, JS, and 4-digit code prefixes without truncating normal names', () => {
  // Mandatory verification cases
  assert.equal(
    sanitizeOlxItemDescription('M88-SBNP002- SEAL COVER VALVE'),
    'SEAL COVER VALVE'
  );
  assert.equal(
    sanitizeOlxItemDescription('M88-SBNP002-0005 SEAL COVER VALVE'),
    'SEAL COVER VALVE'
  );
  assert.equal(
    sanitizeOlxItemDescription('M88-SPRL018-COWL PANEL'),
    'COWL PANEL'
  );
  assert.equal(
    sanitizeOlxItemDescription('M88-SPRL01 0000 COWL PANEL'),
    'COWL PANEL'
  );
  assert.equal(
    sanitizeOlxItemDescription('M88-SPRH001-00 SHOCK ABSORBER RR LH'),
    'SHOCK ABSORBER RR LH'
  );
  assert.equal(
    sanitizeOlxItemDescription('JS-000737 JASA SERVICE STEERING RACK'),
    'JASA SERVICE STEERING RACK'
  );

  // Orphaned sub-codes & 3-line PDF fragments
  assert.equal(
    sanitizeOlxItemDescription('SBNP002-0005 SEAL COVER VALVE'),
    'SEAL COVER VALVE'
  );
  assert.equal(
    sanitizeOlxItemDescription('SPRL018-COWL PANEL'),
    'COWL PANEL'
  );
  assert.equal(
    sanitizeOlxItemDescription('SPRH001-00 SHOCK ABSORBER RR LH'),
    'SHOCK ABSORBER RR LH'
  );
  assert.equal(
    sanitizeOlxItemDescription('0000 COWL PANEL'),
    'COWL PANEL'
  );
  assert.equal(
    sanitizeOlxItemDescription('0005 SEAL COVER VALVE'),
    'SEAL COVER VALVE'
  );
  assert.equal(
    sanitizeOlxItemDescription('M88- SBNP002- 0005 SEAL COVER VALVE'),
    'SEAL COVER VALVE'
  );

  // Normal part names without codes MUST NOT be truncated
  assert.equal(sanitizeOlxItemDescription('OLI WIN 10W-30'), 'OLI WIN 10W-30');
  assert.equal(sanitizeOlxItemDescription('SEAL COVER VALVE'), 'SEAL COVER VALVE');
  assert.equal(sanitizeOlxItemDescription('0W-20 SYNTHETIC OIL'), '0W-20 SYNTHETIC OIL');
  assert.equal(sanitizeOlxItemDescription('SPARK PLUG IRIDIUM'), 'SPARK PLUG IRIDIUM');
});

test('parseSpoTextLocally and resolveSpoToInvoiceAndPkb return clean OLXMobbi descriptions across single-line and multi-line M88/JS codes', () => {
  const sampleOlxComplex = `
    PT. SERASI MITRA MOBIL - OLXMOBBI
    Nomor PO : PO/B2C27/26/11/000088
    Tanggal Cetak : 20 November 2026
    Keterangan Unit : B1888KLM HONDA HR-V 1.5 E CVT
    Kode Pekerjaan dan Pergantian Part/Bahan Qty Harga Satuan (Rp) Tax (Rp) Jumlah (Rp)
    JS-000737 JASA SERVICE STEERING RACK 1.0 850,000.00 0.00 850,000.00
    M88-SBNP002- SEAL COVER VALVE 1.0 185,000.00 0.00 185,000.00
    0005
    M88-SPRL018-COWL PANEL 1.0 420,000.00 0.00 420,000.00
    M88-SPRL01 0000
    COWL PANEL FRONT 1.0 310,000.00 0.00 310,000.00
    M88-
    SPRH001-00
    SHOCK ABSORBER RR LH 2.0 650,000.00 0.00 1,300,000.00
    Total 3,065,000.00
  `;

  const parsed = parseSpoTextLocally(sampleOlxComplex);
  assert.equal(parsed.presetId, 'OLX');
  assert.equal(parsed.jasaList.length, 1);
  assert.equal(parsed.jasaList[0].nama, 'JASA SERVICE STEERING RACK');

  assert.equal(parsed.sparepartList.length, 4);
  assert.deepEqual(
    parsed.sparepartList.map((i) => i.nama),
    [
      'SEAL COVER VALVE',
      'COWL PANEL',
      'COWL PANEL FRONT',
      'SHOCK ABSORBER RR LH',
    ]
  );

  // Also verify resolveSpoToInvoiceAndPkb sanitizes dirty AI-style OLX output as post-processing safety net
  const initInv = createInitialInvoiceData('2026-11-20');
  const initPkb = createInitialPkbData('2026-11-20');
  const resolved = resolveSpoToInvoiceAndPkb({
    currentInvoice: initInv,
    currentPkb: initPkb,
    activePage: 'INVOICE',
    extracted: {
      presetId: 'OLX',
      nomorSpo: 'PO/B2C27/26/11/000088',
      tanggalSpoDmy: '20/11/2026',
      tanggalSpoIso: '2026-11-20',
      noPolisi: 'B1888KLM',
      model: 'HONDA HR-V',
      tahun: '',
      kmUnit: '',
      jasaList: [{ nama: 'JS-000737 JASA SERVICE STEERING RACK', qty: 1, hargaSatuan: 850000 }],
      sparepartList: [
        { nama: 'M88-SBNP002-0005 SEAL COVER VALVE', qty: 1, hargaSatuan: 185000 },
        { nama: 'M88-SPRL018-COWL PANEL', qty: 1, hargaSatuan: 420000 },
        { nama: 'M88-SPRH001-00 SHOCK ABSORBER RR LH', qty: 2, hargaSatuan: 650000 },
      ],
    },
  });

  assert.equal(resolved.nextInvoice.jasaList[0].nama, 'JASA SERVICE STEERING RACK');
  assert.deepEqual(
    resolved.nextInvoice.sparepartList.map((i) => i.nama),
    ['SEAL COVER VALVE', 'COWL PANEL', 'SHOCK ABSORBER RR LH']
  );
});



