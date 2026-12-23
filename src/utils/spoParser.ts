import type { ClientPresetId, SpoExtractedItem, SpoExtractionResult } from '../types/invoice';

const SERVICE_KEYWORDS_REGEX =
  /\b(JASA|SERVICE|SERVIS|SPOORING|BALANCING|TUNE\s*UP|PERBAIKAN|ONGKOS|LABOR|PASANG|BONGKAR|OVERHAUL|INSTALL|INSTALASI|KURAS|FLUSHING|SCANNER|SCANNING|KALIBRASI|PENGGANTIAN\s+JASA|PERGANTIAN\s+OLI\s+MESIN)\b/i;

/**
 * Determines whether an item name or item code belongs to LIST JASA.
 */
export function isServiceItem(name: string, codePrefix = ''): boolean {
  const upperCode = codePrefix.trim().toUpperCase();
  const upperName = name.trim().toUpperCase();

  if (upperCode.startsWith('JS')) {
    return true;
  }
  if (upperCode.startsWith('M88') || /^(?:SP|SB)[A-Z]{1,4}\d/i.test(upperCode)) {
    return false;
  }
  if (upperName.startsWith('JASA ')) {
    return true;
  }
  return SERVICE_KEYWORDS_REGEX.test(upperName);
}

/**
 * Removes all OLXMobbi leading item/part/service codes (M88-..., SBNP..., SPRL..., SPRH..., SPRI...,
 * JS-..., orphaned 4-digit zero-padded code tails like 0000/0005, and stray leading separators)
 * iteratively until only the pure part or service name remains.
 */
export function sanitizeOlxItemDescription(rawName: string): string {
  let cleaned = (rawName || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const stripPatterns: RegExp[] = [
    // 1) M88- + alphabetic+numeric prefix + optional trailing numeric groups + optional trailing hyphen
    //    e.g. "M88-SBNP002- ", "M88-SBNP002-0005 ", "M88-SPRL018-", "M88-SPRL01 0000 ", "M88-SPRH001-00 ", "M88-SPRI016-0000"
    /^M88\s*[-–]\s*[A-Z]{2,6}\d{1,5}(?:\s*[-–]\s*\d{1,5}|\s+\d{3,5})*\s*[-–]?\s*/i,

    // 2) General M88- fallback for digit-terminated code segments (never consumes pure-letter words like "COWL" after a hyphen)
    /^M88\s*[-–]\s*(?:(?:[A-Z]{0,6}\d{1,6})+(?:\s*[-–]\s*(?:[A-Z]{0,6}\d{1,6})+)*\s*[-–]?\s*)?/i,

    // 2b) M88- followed by pure-letter sub-code + hyphen + whitespace (e.g. "M88-SPRL- COWL PANEL")
    /^M88\s*[-–]\s*[A-Z]{2,6}\s*[-–]\s+/i,

    // 3) Orphaned OLX sparepart sub-codes if "M88-" was stripped or appeared on a previous PDF line
    //    e.g. "SBNP002-0005 ", "SPRL018-", "SPRL01 0000 ", "SPRH001-00 ", "SPRI016-0000"
    /^(?:SP|SB)[A-Z]{1,4}\d{2,5}(?:\s*[-–]\s*\d{2,5}|\s+\d{3,5})*\s*[-–]?\s*/i,

    // 4) OLX service code "JS-000737" (and GoFleet "MMD-..." if ever present)
    /^JS\s*[-–]\s*\d+\s*[-–]?\s*/i,
    /^MMD\s*[-–]\s*(?:[A-Z]{0,6}\d{1,6})+\s*[-–]?\s*/i,

    // 5) Leftover 4-digit zero-padded code fragments (e.g. "0000 ", "0005 ", "0000ROTOR") & stray leading separators
    /^(?:0\d{3}(?:\s*[-–]?\s*|(?=[A-Za-z]))|[-–:/.\s]+)/,
  ];

  for (let pass = 0; pass < 10; pass++) {
    let next = cleaned;
    for (const pattern of stripPatterns) {
      next = next.replace(pattern, '');
    }
    next = next.replace(/\s+/g, ' ').trim();
    if (next === cleaned) break;
    cleaned = next;
  }

  return cleaned;
}

/**
 * Parses Indonesian/dot thousand format ("6.000", "100.000") or international decimal ("850,000.00", "1,250,000.00")
 * into a rounded integer.
 */
export function parseFlexibleNumber(raw: string): number {
  const s = (raw || '').trim();
  if (!s) return 0;

  // Format with comma thousands and dot decimals: e.g. "1,250,000.00" or "850,000.00" or "1.0"
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    return Math.round(parseFloat(s.replace(/,/g, '')));
  }

  // Format with dot thousands and comma decimals: e.g. "1.250.000,00" or "100.000"
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    const withoutDots = s.replace(/\./g, '').replace(',', '.');
    return Math.round(parseFloat(withoutDots));
  }

  // Simple decimal like "1.0" or "2.0" or "0.00"
  if (/^\d+\.\d{1,2}$/.test(s)) {
    return Math.round(parseFloat(s));
  }

  // Fallback digits
  const cleaned = s.replace(/[^\d.-]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

/**
 * Formats integer with dot thousand separator (e.g. 160000 -> "160.000").
 */
function formatDotThousands(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Extracts and formats a GoFleet "CH. [number]" service suffix from Jenis Service.
 * Example: "CH. 160000" -> "CH. 160.000"
 * Returns "" when Jenis Service does not contain "CH." followed by digits.
 */
export function formatChServiceSuffix(jenisService?: string): string {
  const raw = (jenisService || '').trim();
  if (!raw) return '';

  const match = raw.match(/\bCH\.?\s*([0-9.,]+)/i);
  if (!match) return '';

  const numericValue = parseFlexibleNumber(match[1]);
  if (numericValue <= 0) return '';

  return `CH. ${formatDotThousands(numericValue)}`;
}

/**
 * Appends "CH. [dot-formatted number]" to a single jasa row (with 1 single space):
 * - Prioritizes a row containing "SERVICE BERKALA"; otherwise uses jasaList[0].
 * - Prevents duplication if the target description already ends with "CH. ...".
 */
export function applyChSuffixToJasaList(
  jasaList: SpoExtractedItem[],
  jenisService?: string
): SpoExtractedItem[] {
  const suffix = formatChServiceSuffix(jenisService);
  if (!suffix || jasaList.length === 0) {
    return jasaList;
  }

  const serviceBerkalaIdx = jasaList.findIndex((item) =>
    /SERVICE\s+BERKALA/i.test(item.nama)
  );
  const targetIdx = serviceBerkalaIdx >= 0 ? serviceBerkalaIdx : 0;

  return jasaList.map((item, idx) => {
    if (idx !== targetIdx) return item;
    const trimmedName = (item.nama || '').replace(/\s+/g, ' ').trim();
    if (!trimmedName) return item;
    // Prevent duplicate CH. suffix at the end
    if (/\bCH\.?(?:\s*[0-9.,]+)?\s*$/i.test(trimmedName)) {
      return { ...item, nama: trimmedName };
    }
    return {
      ...item,
      nama: `${trimmedName} ${suffix}`,
    };
  });
}

/**
 * Extracts only Brand + Main Model (first 2 words) for OLXMobbi vehicle description after license plate.
 * Example: "MG ZS 1.5 Magnify Bensin-AT" -> "MG ZS"
 * Example: "TOYOTA AVANZA 1.3 G MT" -> "TOYOTA AVANZA"
 */
export function extractMainModelTwoWords(rawModelText: string): string {
  const cleaned = rawModelText
    .replace(/^[\s/:-]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const tokens = cleaned.split(' ').filter(Boolean);
  return tokens.slice(0, 2).join(' ').toUpperCase();
}

export function convertGoFleetDateToDmy(rawDate: string): {
  dmy: string;
  iso: string;
} {
  const m = (rawDate || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return { dmy: '', iso: '' };
  const first = Number(m[1]);
  const second = Number(m[2]);
  const year = m[3];

  // GoFleet Tanggal SPO uses MM/DD/YYYY (e.g. 11/04/2026 -> 04/11/2026)
  let dayNum = second;
  let monthNum = first;
  if (first > 12 && second <= 12) {
    // Already DD/MM/YYYY
    dayNum = first;
    monthNum = second;
  }

  if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) {
    return { dmy: '', iso: '' };
  }

  const dd = String(dayNum).padStart(2, '0');
  const mm = String(monthNum).padStart(2, '0');
  return {
    dmy: `${dd}/${mm}/${year}`,
    iso: `${year}-${mm}-${dd}`,
  };
}

/**
 * Detects table headers, totals, page markers, document headers/footers, and metadata lines
 * that MUST NOT be appended as multi-line item description continuations.
 */
function isTableBoundaryOrMetaLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;

  // Separator lines or lone symbols/footnotes starting with *
  if (/^[-_=*.\s|/\\]+$/.test(trimmed)) return true;
  if (/^\*/.test(trimmed)) return true;

  // Standalone numbers / currency totals (e.g. "565.000", "Rp 565.000", "2")
  if (/^(?:Rp\.?\s*)?[\d.,]+(?:\s+(?:Rp\.?\s*)?[\d.,]+)*$/i.test(trimmed)) return true;

  // Page numbers / footers (Page 1/2, Page 1 of 2, Halaman 1/2, 1/2)
  if (/^(?:Page|Halaman|Hal\.?)\s*\d+(?:\s*(?:\/|of|dari)\s*\d+)?$/i.test(trimmed)) {
    return true;
  }
  if (/^\d+\s*\/\s*\d+$/.test(trimmed)) return true;

  // Summary / Total / Tax lines
  if (
    /^(?:Sub\s*\.?\s*Total|Total\b|Grand\s*Total|Net\s*Total|DPP\b|PPN\b|PPh\b|Tax\b|Diskon\b|Discount\b|Terbilang\b)/i.test(
      trimmed
    )
  ) {
    return true;
  }

  // Repeated table headers on page 1 or page 2+
  if (
    /^(?:No\.?\s+)?(?:Item\s*Code|Kode\s*(?:Item|Barang|Part|Pekerjaan)|Description|Deskripsi)\b/i.test(
      trimmed
    ) ||
    (/\bDescription\b/i.test(trimmed) && /\b(?:Qty|Unit|Price|Net\s*Price)\b/i.test(trimmed)) ||
    (/\bHarga\s+Satuan\b/i.test(trimmed) && /\bJumlah\b/i.test(trimmed))
  ) {
    return true;
  }

  // Document header/footer/metadata lines
  if (
    /^(?:PT\.?\s+SOLUSI|PT\.?\s+SERASI|CV\.?\s+PERKASA|Purchase\s+Order|Surat\s+Perintah|SERVICE\s+PURCHASE\s+ORDER|Nomor\s+(?:SPO|SPK|PO)|No\.?\s*(?:SPO|SPK|PO)|Tanggal\s+(?:SPO|PO|Cetak)|Keterangan\s+Unit|Jenis\s+Service|KM\s+Unit|Alamat|Telp|Phone|Email|NPWP|Catatan|Note|Notes|Remarks|Syarat|Terms|Approved|Approval|Disetujui|Dibuat|Mengetahui|Hormat\s+Kami|Vendor|Supplier|Workshop|Bengkel|Bill\s+To|Ship\s+To|Printed|Dicetak|Gedung\s+Pasaraya|Jl\.?\s+|Dokumen\s+ini|Powered\s+by|Generated)/i.test(
      trimmed
    )
  ) {
    return true;
  }

  // Known key-value metadata lines ("Label : Value")
  if (
    /^(?:Nomor|No\.?|Tanggal|Tgl\.?|Nama|Alamat|Telp|HP|Email|NPWP|Vendor|Bengkel|Workshop|Unit|Keterangan|Jenis|KM|Catatan|Note|Status|PIC|Driver|Cabang|Branch|Pool|Area|Region|Order|Payment|Term|Currency|Mata\s+Uang|Kepada|Attention|Attn)\b[^:]{0,25}:/i.test(
      trimmed
    )
  ) {
    return true;
  }

  // Email or URL lines
  if (/\bhttps?:\/\/|\bwww\.|@[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
    return true;
  }

  return false;
}

/**
 * Normalizes a raw table line for parsing: replaces pipe column delimiters with spaces
 * and collapses consecutive whitespace.
 */
function normalizeTableLine(rawLine: string): string {
  return rawLine
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Flexible GoFleet item row:
// [Optional No] [Code MMD-xxx] [Description] [Qty] [Any Unit incl. liter*, Units, Pcs, Set, etc.] [Price/Unit] [Net Price]
const GOFLEET_ITEM_START_REGEX = /^(?:\d+\s+)?(MMD-[A-Z0-9-]+)\b/i;
const GOFLEET_ITEM_FULL_REGEX =
  /^(?:\d+\s+)?(MMD-[A-Z0-9-]+)\s+(.+?)\s+(\d+(?:[.,]\d+)?)\s+([A-Za-z][A-Za-z0-9./*()-]*(?:\s*\*)?)\s+(?:Rp\.?\s*)?(\d[\d.,]*)\s+(?:Rp\.?\s*)?(\d[\d.,]*)$/i;

// Flexible OLXMobbi item row:
// [Optional No] [Optional Code JS-/M88-.../SBNP.../SPRL.../SPRH.../SPRI.../MMD-...] [Description] [Qty] [Optional Unit] [Harga Satuan] [Optional Tax] [Jumlah]
const OLX_ITEM_START_REGEX =
  /^(?:(\d+)\s+)?(?:JS\s*[-–]\s*\d+|M88\s*[-–]|(?:SP|SB)[A-Z]{1,4}\d{2,5}|MMD\s*[-–]\s*[A-Z0-9-]+)/i;
const OLX_ITEM_FULL_REGEX =
  /^(?:(\d+)\s+)?(JS\s*[-–]\s*\d+|M88\s*[-–]\s*[A-Z]{2,6}\d{1,5}(?:\s*[-–]\s*\d{1,5}|\s+\d{3,5})*\s*[-–]?|M88\s*[-–]\s*(?:[A-Z]{0,6}\d{1,6})+(?:\s*[-–]\s*(?:[A-Z]{0,6}\d{1,6})+)*\s*[-–]?|(?:SP|SB)[A-Z]{1,4}\d{2,5}(?:\s*[-–]\s*\d{2,5}|\s+\d{3,5})*\s*[-–]?|MMD\s*[-–]\s*[A-Z0-9-]+)?\s*(.+?)\s+(\d+(?:\.\d+)?)(?:\s+[A-Za-z][A-Za-z0-9./*()-]*(?:\s*\*)?)?\s+(?:Rp\.?\s*)?(\d[\d,]*(?:\.\d+)?)(?:\s+(?:Rp\.?\s*)?\d[\d,]*(?:\.\d+)?)?\s+(?:Rp\.?\s*)?(\d[\d,]*(?:\.\d+)?)$/i;
const OLX_CODE_ONLY_LINE_REGEX =
  /^(?:M88\s*[-–]?|JS\s*[-–]?|M88\s*[-–]\s*[A-Z]{2,6}\d{0,5}(?:\s*[-–]\s*\d{0,5}|\s+\d{3,5})*[-–]?|M88\s*[-–]\s*(?:[A-Z]{0,6}\d{1,6})+(?:\s*[-–]\s*(?:[A-Z]{0,6}\d{1,6})+)*[-–]?|JS\s*[-–]\s*\d+[-–]?|(?:SP|SB)[A-Z]{1,4}\d{2,5}(?:\s*[-–]\s*\d{0,5}|\s+\d{3,5})*[-–]?)$/i;

/**
 * Local multi-format Regex parser for SPO GoFleet (PT SOLUSI MOBILITAS BANGSA)
 * and SPO OLXMobbi (PT. SERASI MITRA MOBIL).
 * Never returns static/dummy fallback data.
 */
export function parseSpoTextLocally(rawText: string): SpoExtractionResult {
  const result: SpoExtractionResult = {
    presetId: null,
    nomorSpo: '',
    tanggalSpoDmy: '',
    tanggalSpoIso: '',
    noPolisi: '',
    model: '',
    tahun: '',
    kmUnit: '',
    jenisService: '',
    jasaList: [],
    sparepartList: [],
  };

  if (!rawText || !rawText.trim()) {
    return result;
  }

  const normalizedText = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // 1. Detect Format A (GoFleet) vs Format B (OLXMobbi)
  const isGoFleet =
    /gofleet/i.test(normalizedText) ||
    /SOLUSI\s+MOBILITAS\s+BANGSA/i.test(normalizedText) ||
    /PO-SMB-\d+/i.test(normalizedText) ||
    /MMD-\d{4,}/i.test(normalizedText);

  const isOlx =
    /SERASI\s+MITRA\s+MOBIL/i.test(normalizedText) ||
    /OLXMOBBI/i.test(normalizedText) ||
    /PO\/[A-Z0-9]+\//i.test(normalizedText) ||
    /JS-\d{4,}/i.test(normalizedText) ||
    /M88-\s*SPRI/i.test(normalizedText);

  let detectedPreset: ClientPresetId | null = null;
  if (isGoFleet) {
    detectedPreset = 'GOFLEET';
  } else if (isOlx) {
    detectedPreset = 'OLX';
  }
  result.presetId = detectedPreset;

  // =========================================================================
  // FORMAT A: SPO GoFleet (PT SOLUSI MOBILITAS BANGSA)
  // =========================================================================
  if (detectedPreset === 'GOFLEET') {
    // Nomor SPO: PO-SMB-\d{4}-\d+ (ignore PR-SMB-...)
    const spoMatch = normalizedText.match(/\b(PO-SMB-\d{4}-\d+)\b/i);
    if (spoMatch) {
      result.nomorSpo = spoMatch[1].toUpperCase();
    }

    // Tanggal SPO: Tanggal SPO : 11/04/2026 (MM/DD/YYYY -> DD/MM/YYYY)
    const tglSpoMatch = normalizedText.match(
      /Tanggal\s*SPO\s*:\s*(\d{1,2}\/\d{1,2}\/\d{4})/i
    );
    if (tglSpoMatch) {
      const converted = convertGoFleetDateToDmy(tglSpoMatch[1]);
      result.tanggalSpoDmy = converted.dmy;
      result.tanggalSpoIso = converted.iso;
    }

    // Jenis Service: e.g. "Jenis Service : CH. 160000 KM Unit : 160450" or standalone line
    const jenisServiceMatch = normalizedText.match(
      /Jenis\s*Service\s*:\s*([^\n]+?)(?=\s+KM\s*Unit\s*:|$)/im
    );
    if (jenisServiceMatch) {
      result.jenisService = jenisServiceMatch[1].replace(/\s+/g, ' ').trim();
    }

    // KM Unit: KM Unit : 220162
    const kmMatch = normalizedText.match(/KM\s*Unit\s*:\s*([0-9.,]+)/i);
    if (kmMatch) {
      result.kmUnit = kmMatch[1].replace(/[.,\s]/g, '');
    }

    // Data Kendaraan: Keterangan Unit : B1071DOJ / DAIHATSU/SIGRA/1.2 R MT/2023
    // Note: Do NOT extract vehicle production year into result.tahun (Tahun follows Invoice Date).
    const ketUnitMatch = normalizedText.match(/Keterangan\s*Unit\s*:\s*([^\n]+)/i);
    if (ketUnitMatch) {
      const unitLine = ketUnitMatch[1].trim();
      const segments = unitLine
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean);

      if (segments.length >= 1) {
        result.noPolisi = segments[0].replace(/\s+/g, '').toUpperCase();
      }
      if (segments.length >= 3) {
        // Combine 2nd and 3rd segments: Merk + Tipe Utama (e.g. DAIHATSU SIGRA)
        result.model = `${segments[1]} ${segments[2]}`
          .replace(/\s+/g, ' ')
          .trim()
          .toUpperCase();
      } else if (segments.length === 2) {
        result.model = extractMainModelTwoWords(segments[1]);
      }
    }

    // Tabel Item GoFleet (supports 2+ line wrapped descriptions, any unit such as liter*,
    // pipe-delimited text, and multi-page PDFs with Page 1/2 & Page 2/2).
    const collectedItems: Array<{
      code: string;
      nama: string;
      qty: number;
      hargaSatuan: number;
    }> = [];

    let pendingIncompleteLine: string | null = null;
    let pendingLineCount = 0;
    let canAcceptContinuation = false;

    const lines = normalizedText.split('\n');
    for (const rawLine of lines) {
      const line = normalizeTableLine(rawLine);
      if (!line) continue;

      // Any boundary, page marker, header, footer, or total stops multi-line continuation
      if (isTableBoundaryOrMetaLine(line)) {
        pendingIncompleteLine = null;
        pendingLineCount = 0;
        canAcceptContinuation = false;
        continue;
      }

      // Case 1: Line starts a new MMD-... item
      if (GOFLEET_ITEM_START_REGEX.test(line)) {
        pendingIncompleteLine = null;
        pendingLineCount = 0;

        const match = line.match(GOFLEET_ITEM_FULL_REGEX);
        if (match) {
          const code = match[1];
          const description = match[2].replace(/\s+/g, ' ').trim();
          const qty = parseFlexibleNumber(match[3]);
          const pricePerUnit = parseFlexibleNumber(match[5]);

          collectedItems.push({
            code,
            nama: description,
            qty: qty > 0 ? qty : 1,
            hargaSatuan: pricePerUnit,
          });
          canAcceptContinuation = true;
        } else {
          // Wrapped before qty/unit/price columns (numbers appear on subsequent line)
          pendingIncompleteLine = line;
          pendingLineCount = 1;
          canAcceptContinuation = false;
        }
        continue;
      }

      // Case 2: Completing an incomplete MMD-... row whose numbers were on line 2+
      if (pendingIncompleteLine !== null) {
        const combined = `${pendingIncompleteLine} ${line}`.replace(/\s+/g, ' ').trim();
        const match = combined.match(GOFLEET_ITEM_FULL_REGEX);
        if (match) {
          const code = match[1];
          const description = match[2].replace(/\s+/g, ' ').trim();
          const qty = parseFlexibleNumber(match[3]);
          const pricePerUnit = parseFlexibleNumber(match[5]);

          collectedItems.push({
            code,
            nama: description,
            qty: qty > 0 ? qty : 1,
            hargaSatuan: pricePerUnit,
          });
          pendingIncompleteLine = null;
          pendingLineCount = 0;
          canAcceptContinuation = true;
        } else if (pendingLineCount < 4) {
          pendingIncompleteLine = combined;
          pendingLineCount += 1;
        } else {
          pendingIncompleteLine = null;
          pendingLineCount = 0;
        }
        continue;
      }

      // Case 3: Multi-line description continuation after an already-matched item row
      if (canAcceptContinuation && collectedItems.length > 0 && /[A-Za-z]/.test(line)) {
        const lastItem = collectedItems[collectedItems.length - 1];
        lastItem.nama = `${lastItem.nama} ${line}`.replace(/\s+/g, ' ').trim();
      }
    }

    // Classify assembled multi-line items into jasaList vs sparepartList
    for (const item of collectedItems) {
      const extractedItem: SpoExtractedItem = {
        nama: item.nama,
        qty: item.qty,
        hargaSatuan: item.hargaSatuan,
      };
      if (isServiceItem(item.nama, item.code)) {
        result.jasaList.push(extractedItem);
      } else {
        result.sparepartList.push(extractedItem);
      }
    }

    // Apply CH. [dot-formatted number] suffix to a single jasa row when Jenis Service contains CH.
    if (result.jenisService && result.jasaList.length > 0) {
      result.jasaList = applyChSuffixToJasaList(result.jasaList, result.jenisService);
    }

    return result;
  }

  // =========================================================================
  // FORMAT B: SPO OLXMobbi (PT. SERASI MITRA MOBIL) or General PO
  // =========================================================================
  // Nomor SPO: PO/B2C27/26/10/000002
  const olxSpoMatch = normalizedText.match(/\b(PO\/[A-Z0-9/-]+)\b/i);
  if (olxSpoMatch) {
    result.nomorSpo = olxSpoMatch[1].toUpperCase();
  } else {
    const genericPoMatch = normalizedText.match(/\b(PO-[A-Z0-9-]+)\b/i);
    if (genericPoMatch) {
      result.nomorSpo = genericPoMatch[1].toUpperCase();
    }
  }

  // Data Kendaraan OLXMobbi:
  // Example: Keterangan Unit : B1640DFM MG ZS 1.5 Magnify Bensin-AT
  // Note: Do NOT populate result.tahun with vehicle production year (Tahun follows Invoice Date).
  const olxKetMatch = normalizedText.match(/Keterangan\s*Unit\s*:\s*([^\n]+)/i);
  if (olxKetMatch) {
    const unitLine = olxKetMatch[1].trim();
    if (unitLine.includes('/')) {
      const segments = unitLine
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean);
      if (segments.length >= 1) {
        result.noPolisi = segments[0].replace(/\s+/g, '').toUpperCase();
      }
      if (segments.length >= 3) {
        result.model = `${segments[1]} ${segments[2]}`
          .replace(/\s+/g, ' ')
          .trim()
          .toUpperCase();
      } else if (segments.length === 2) {
        result.model = extractMainModelTwoWords(segments[1]);
      }
    } else {
      // Match license plate at start: e.g. B1640DFM or B 1640 DFM
      const plateMatch = unitLine.match(/^([A-Z]{1,2}\s*\d{1,4}\s*[A-Z]{1,3})\b\s*(.*)$/i);
      if (plateMatch) {
        result.noPolisi = plateMatch[1].replace(/\s+/g, '').toUpperCase();
        const restOfUnit = plateMatch[2].trim();
        result.model = extractMainModelTwoWords(restOfUnit);
      }
    }
  }

  // Pre-process OLXMobbi combined table lines:
  // Join broken multi-line codes (2-line or 3-line) using a SINGLE SPACE so horizontal
  // columns (Code + Part Name) are never glued together with hyphens before sanitization.
  const rawLines = normalizedText
    .split('\n')
    .map((l) => normalizeTableLine(l))
    .filter(Boolean);
  const mergedLines: string[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    let current = rawLines[i];
    let mergeCount = 0;
    while (
      OLX_CODE_ONLY_LINE_REGEX.test(current) &&
      i + 1 < rawLines.length &&
      mergeCount < 3
    ) {
      const nextLine = rawLines[i + 1];
      const isCodeContinuation =
        OLX_CODE_ONLY_LINE_REGEX.test(nextLine) ||
        /^0\d{3}\b/.test(nextLine) ||
        (/^M88\s*[-–]?$/i.test(current) && /^(?:SP|SB)[A-Z]{1,4}\d{2,5}/i.test(nextLine));
      if (
        !isCodeContinuation &&
        (isTableBoundaryOrMetaLine(nextLine) || OLX_ITEM_START_REGEX.test(nextLine))
      ) {
        break;
      }
      current = `${current} ${nextLine}`.replace(/\s+/g, ' ').trim();
      i++;
      mergeCount++;
    }
    mergedLines.push(current);
  }

  const collectedOlxItems: Array<{
    codePrefix: string;
    nama: string;
    qty: number;
    hargaSatuan: number;
  }> = [];

  const parseOlxMatchedRow = (
    match: RegExpMatchArray
  ): { codePrefix: string; nama: string; qty: number; hargaSatuan: number } | null => {
    let codePrefix = (match[2] || '').replace(/\s+/g, '');
    const rawItemName = (match[3] || '').trim();

    if (!codePrefix) {
      const detectedCodeMatch = rawItemName.match(
        /^(JS\s*[-–]\s*\d+|M88\s*[-–]\s*[A-Z0-9-]+|(?:SP|SB)[A-Z]{1,4}\d{2,5}(?:\s*[-–]\s*\d{1,5})*|MMD\s*[-–]\s*[A-Z0-9-]+)/i
      );
      if (detectedCodeMatch) {
        codePrefix = detectedCodeMatch[1].replace(/\s+/g, '');
      }
    }

    const itemName = sanitizeOlxItemDescription(rawItemName);

    if (
      !itemName ||
      /^(Kode|Pekerjaan|Sub\s*\.?\s*Total|Total|DPP|PPN|Grand\s*Total)/i.test(itemName)
    ) {
      return null;
    }

    const qty = parseFlexibleNumber(match[4]);
    const hargaSatuan = parseFlexibleNumber(match[5]);
    if (hargaSatuan <= 0 && qty <= 0) return null;

    return {
      codePrefix,
      nama: itemName,
      qty: qty > 0 ? qty : 1,
      hargaSatuan,
    };
  };

  let olxPendingLine: string | null = null;
  let olxPendingCount = 0;
  let olxCanAcceptContinuation = false;

  for (const line of mergedLines) {
    if (isTableBoundaryOrMetaLine(line)) {
      olxPendingLine = null;
      olxPendingCount = 0;
      olxCanAcceptContinuation = false;
      continue;
    }

    const startsNewCodedItem = OLX_ITEM_START_REGEX.test(line);

    // If a previous coded line is waiting for its wrapped description + numbers,
    // combine it with this non-coded line first before trying an uncoded directMatch.
    if (olxPendingLine !== null && !startsNewCodedItem) {
      const combined = `${olxPendingLine} ${line}`.replace(/\s+/g, ' ').trim();
      const combinedMatch = combined.match(OLX_ITEM_FULL_REGEX);
      if (combinedMatch) {
        const parsedItem = parseOlxMatchedRow(combinedMatch);
        if (parsedItem) {
          collectedOlxItems.push(parsedItem);
          olxPendingLine = null;
          olxPendingCount = 0;
          olxCanAcceptContinuation = true;
          continue;
        }
      }
      if (olxPendingCount < 4) {
        olxPendingLine = combined;
        olxPendingCount += 1;
      } else {
        olxPendingLine = null;
        olxPendingCount = 0;
      }
      continue;
    }

    const directMatch = line.match(OLX_ITEM_FULL_REGEX);
    if (directMatch) {
      const parsedItem = parseOlxMatchedRow(directMatch);
      if (parsedItem) {
        collectedOlxItems.push(parsedItem);
        olxPendingLine = null;
        olxPendingCount = 0;
        olxCanAcceptContinuation = true;
        continue;
      }
    }

    if (startsNewCodedItem) {
      olxPendingLine = line;
      olxPendingCount = 1;
      olxCanAcceptContinuation = false;
      continue;
    }

    if (olxCanAcceptContinuation && collectedOlxItems.length > 0 && /[A-Za-z]/.test(line)) {
      const cleanedContinuation = sanitizeOlxItemDescription(line);
      if (cleanedContinuation) {
        const lastItem = collectedOlxItems[collectedOlxItems.length - 1];
        lastItem.nama = `${lastItem.nama} ${cleanedContinuation}`.replace(/\s+/g, ' ').trim();
      }
    }
  }

  for (const item of collectedOlxItems) {
    const cleanName = sanitizeOlxItemDescription(item.nama);
    if (!cleanName) continue;
    const extractedItem: SpoExtractedItem = {
      nama: cleanName,
      qty: item.qty,
      hargaSatuan: item.hargaSatuan,
    };
    if (isServiceItem(cleanName, item.codePrefix)) {
      result.jasaList.push(extractedItem);
    } else {
      result.sparepartList.push(extractedItem);
    }
  }

  return result;
}
