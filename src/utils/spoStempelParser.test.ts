import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractCleanMerkType,
  getSpoStempFilename,
  getStempelSpoPdfFilename,
  getTandaTerimaFilename,
  parseOlxSpoForStempel,
} from './spoStempelParser';
import { detectMenyetujuiStampAnchor } from './spoStempRenderer';

const SAMPLE_B1643VOZ_PDFJS_TEXT = `
PT.SERASI MITRA MOBIL
Service / Part Order
Jl. Radin Inten II No.1, RT.8/RW.14,
(SPO)
Klender, Kec. Duren Sawit, Kota Jakarta
Timur, Daerah Khusus Ibukota Jakarta
Nomor Spo : PO/B2C29/26/12/000130
Telp. 0
Tanggal Spo : 11.12.2026
Order Type : PM07
Kepada,
Dicetak Oleh : Achmad Zakie
CV PERKASA MANDIRI PUTRA (7200000312)
JL BALAI RAKYAT NO.101 CAKUNG TIMUR
JAKARTA TIMUR - 13910
081314456911
Bersama ini mohon dapat dilakukan perbaikan pada kendaraan
Keterangan Unit : B1643VOZ Wuling Almaz RS 1.5 T Pro Bensin-
Jenis Service : REKONDISI - B1643VOZ
Adapun pekerjaan dan pergantian part /bahan sebagai berikut:
Kode Pekerjaan dan Pergantian Part/Bahan Qty Harga Satuan (Rp) Tax (Rp) Jumlah (Rp)
M88-
SBNP002- SEAL PACKING 1.0 350,000.00 0.00 350,000.00
0003
JS-000804 JASA SERVICE TURBO CHARGER 1.0 350,000.00 0.00 350,000.00
Total (Rp) 700,000.00
Mulai Pekerjaan : 12.12.2026 Jam : 00:00:00 Alamat Faktur Pajak
Rencana Selesai : 19.12.2026 Jam : 00:00:00 PT. SERASI MITRA MOBIL GRHA SERA,
JL. MITRA SUNTER BOULEVARD KAV.
Main Workcenter : B2C29-OLXmobbi Buaran 90/C2, SUNTER JAYA, TANJUNG
PRIOK, JAKARTA UTARA 14350 NPWP:
03.052.066.2-046.000
Catatan :
Pemohon, Mengetahui Menyetujui
Dec 11, 2026 9:53:12
(_____________________) (_____________________) (_____________________)
Administrasi Rekondisi Penerima Order
Kepala Cabang OLXmobbi Buaran
December 11, 09:53 ASLI Achmad Zakie Sani Hal : 1 1
`;

test('parseOlxSpoForStempel accurately parses B1643VOZ OLXMobbi SPO sample', () => {
  const report = parseOlxSpoForStempel(SAMPLE_B1643VOZ_PDFJS_TEXT);
  const { data } = report;

  assert.equal(data.pemilik, 'OLX MOBBI BUARAN');
  assert.equal(data.alamat, 'JL. RADIN INTEN II NO. 1');
  assert.equal(data.noPolisi, 'B1643VOZ');
  assert.equal(data.merkType, 'WULING ALMAZ');

  assert.equal(data.items.length, 2);
  assert.equal(data.items[0].namaPart, 'SEAL PACKING');
  assert.equal(data.items[1].namaPart, 'JASA SERVICE TURBO CHARGER');

  for (const item of data.items) {
    assert.equal(item.jumlahPart, '');
    assert.equal(item.hargaSatuan, '');
    assert.equal(item.jumlah, '');
  }

  assert.equal(data.noFaktur, '');
  assert.equal(data.noSpkPo, '');
  assert.equal(data.ongkosKerjaKeterangan, '');
  assert.equal(data.ongkosKerjaJumlah, '');
  assert.equal(data.total, '');
  assert.equal(data.terbilang, '');
  assert.equal(data.tanggalJakarta, '');
});

test('parseOlxSpoForStempel leaves pemilik empty when Mengetahui / Kepala Cabang is absent even if Main Workcenter exists', () => {
  const withoutKepalaCabang = SAMPLE_B1643VOZ_PDFJS_TEXT.replace(
    'Kepala Cabang OLXmobbi Buaran',
    ''
  );
  const report = parseOlxSpoForStempel(withoutKepalaCabang);
  assert.equal(report.data.pemilik, '');
});

test('parseOlxSpoForStempel never falls back to Alamat Faktur Pajak Sunter', () => {
  const withoutTopAddress = `
PT.SERASI MITRA MOBIL
Kepada,
CV PERKASA MANDIRI PUTRA
Keterangan Unit : B1060VOZ Honda BR-V E 1.5 CVT Bensin-
Alamat Faktur Pajak
PT. SERASI MITRA MOBIL GRHA SERA,
JL. MITRA SUNTER BOULEVARD KAV. 90/C2, JAKARTA UTARA
`;
  const report = parseOlxSpoForStempel(withoutTopAddress);
  assert.equal(report.data.alamat, '');
  assert.equal(report.data.noPolisi, 'B1060VOZ');
  assert.equal(report.data.merkType, 'HONDA BR-V');
});

test('extractCleanMerkType handles common 2-word and hyphenated models cleanly', () => {
  assert.equal(extractCleanMerkType('Wuling Almaz RS 1.5 T Pro Bensin-'), 'WULING ALMAZ');
  assert.equal(extractCleanMerkType('Nissan Grand Livina 1.5 XV AT Bensin'), 'NISSAN GRAND LIVINA');
  assert.equal(extractCleanMerkType('Toyota Innova Reborn 2.4 G Diesel AT'), 'TOYOTA INNOVA REBORN');
  assert.equal(extractCleanMerkType('Honda CR-V 1.5 Turbo Prestige'), 'HONDA CR-V');
  assert.equal(extractCleanMerkType('Mazda CX-5 2.5 Elite AT'), 'MAZDA CX-5');
  assert.equal(extractCleanMerkType('Hyundai H-1 2.5 XG Diesel'), 'HYUNDAI H-1');
  assert.equal(extractCleanMerkType('Nissan X-Trail 2.5 CVT'), 'NISSAN X-TRAIL');
});

test('filename helpers generate Tanda Terima and SPO Stemp names for PDF and JPEG', () => {
  assert.equal(
    getTandaTerimaFilename('B1643VOZ', 'pdf'),
    'Tanda Terima B1643VOZ - CV PERKASA MANDIRI PUTRA.pdf'
  );
  assert.equal(
    getTandaTerimaFilename('B1643VOZ', 'jpeg'),
    'Tanda Terima B1643VOZ - CV PERKASA MANDIRI PUTRA.jpeg'
  );
  assert.equal(
    getTandaTerimaFilename('', 'pdf'),
    'Tanda Terima - CV PERKASA MANDIRI PUTRA.pdf'
  );
  assert.equal(
    getSpoStempFilename('B1643VOZ', 'pdf'),
    'SPO Stemp B1643VOZ - CV PERKASA MANDIRI PUTRA.pdf'
  );
  assert.equal(
    getSpoStempFilename('B1643VOZ', 'jpeg'),
    'SPO Stemp B1643VOZ - CV PERKASA MANDIRI PUTRA.jpeg'
  );
  assert.equal(
    getSpoStempFilename('B1643VOZ', 'jpeg', 'Hal 2'),
    'SPO Stemp B1643VOZ - CV PERKASA MANDIRI PUTRA Hal 2.jpeg'
  );
  assert.equal(
    getStempelSpoPdfFilename('B1643VOZ'),
    'Tanda Terima B1643VOZ - CV PERKASA MANDIRI PUTRA.pdf'
  );
});

test('detectMenyetujuiStampAnchor locates rightmost Menyetujui / line column accurately', () => {
  const anchor = detectMenyetujuiStampAnchor(
    [
      { str: 'Pemohon,', x: 88.4, y: 244, width: 50.1, height: 11 },
      { str: '(_____________________)', x: 51.8, y: 144.5, width: 123.4, height: 10 },
      { str: 'Mengetahui', x: 267.4, y: 244.5, width: 52.3, height: 10 },
      { str: '(_____________________)', x: 234.3, y: 144.5, width: 123.4, height: 10 },
      { str: 'Menyetujui', x: 449.3, y: 244.5, width: 48.4, height: 10 },
      { str: '(_____________________)', x: 418.3, y: 144.5, width: 123.4, height: 10 },
      { str: 'Penerima Order', x: 442.9, y: 124.5, width: 71.1, height: 10 },
    ],
    595,
    842
  );

  assert.equal(anchor.detectedFromPdfText, true);
  assert.ok(Math.abs(anchor.centerXRatio - 0.8067) < 0.01);
  assert.ok(Math.abs(anchor.lineTopYRatio - 0.8283) < 0.01);
  assert.ok(Math.abs(anchor.menyetujuiTopYRatio - 0.7096) < 0.01);
});
