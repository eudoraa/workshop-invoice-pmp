import type {
  StempelSpoData,
  StempelSpoItem,
  StempelSpoParseReport,
} from '../types/stempelSpo';

let itemSeq = 0;

export function createStempelSpoItem(namaPart = ''): StempelSpoItem {
  itemSeq += 1;
  return {
    id: `stempel-item-${Date.now()}-${itemSeq}`,
    namaPart,
    jumlahPart: '',
    hargaSatuan: '',
    jumlah: '',
  };
}

export function createInitialStempelSpoData(): StempelSpoData {
  return {
    noFaktur: '',
    noSpkPo: '',
    pemilik: '',
    alamat: '',
    merkType: '',
    noPolisi: '',
    items: [],
    ongkosKerjaKeterangan: '',
    ongkosKerjaJumlah: '',
    total: '',
    terbilang: '',
    tanggalJakarta: '',
  };
}

export type StempelDownloadFormat = 'pdf' | 'jpeg';

function sanitizePlateForFilename(noPolisi?: string): string {
  return String(noPolisi ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '');
}

export function getTandaTerimaFilename(
  noPolisi?: string,
  format: StempelDownloadFormat = 'pdf'
): string {
  const ext = format === 'jpeg' ? 'jpeg' : 'pdf';
  const cleanPlate = sanitizePlateForFilename(noPolisi);
  if (!cleanPlate) {
    return `Tanda Terima - CV PERKASA MANDIRI PUTRA.${ext}`;
  }
  return `Tanda Terima ${cleanPlate} - CV PERKASA MANDIRI PUTRA.${ext}`;
}

export function getSpoStempFilename(
  noPolisi?: string,
  format: StempelDownloadFormat = 'pdf',
  pageSuffix = ''
): string {
  const ext = format === 'jpeg' ? 'jpeg' : 'pdf';
  const cleanPlate = sanitizePlateForFilename(noPolisi);
  const suffix = pageSuffix.trim() ? ` ${pageSuffix.trim()}` : '';
  if (!cleanPlate) {
    return `SPO Stemp - CV PERKASA MANDIRI PUTRA${suffix}.${ext}`;
  }
  return `SPO Stemp ${cleanPlate} - CV PERKASA MANDIRI PUTRA${suffix}.${ext}`;
}

export function getStempelSpoPdfFilename(noPolisi?: string): string {
  return getTandaTerimaFilename(noPolisi, 'pdf');
}

/**
 * Strips OLXMobbi item/part/service code prefixes (M88-..., SBNP..., SPRL..., SPRH..., SPRI..., JS-...,
 * and orphaned 4-digit zero-padded tails) while preserving pure item descriptions.
 */
function stripOlxItemCode(raw: string): string {
  let text = raw.replace(/\s+/g, ' ').trim();
  for (let pass = 0; pass < 6; pass++) {
    const before = text;
    text = text
      .replace(/^M88[-\s]*(?:[A-Z]{2,6}\d{0,4}[-\s]*\d{0,5})?\s*/i, '')
      .replace(/^(?:SBNP|SPRL|SPRH|SPRI|SPRO|SPRA|SB[A-Z]{1,3}|SP[A-Z]{1,3})\d{2,4}[-\s]*\d{0,5}\s*/i, '')
      .replace(/^JS[-\s]*\d{3,8}[-\s]*/i, '')
      .replace(/^0\d{3}\b[-\s]*/i, '')
      .replace(/^[-–—:/|]+\s*/, '')
      .trim();
    if (text === before) break;
  }
  return text.replace(/\s+/g, ' ').trim();
}

const TRIM_AND_SPEC_STOP_WORDS = new Set([
  'RS',
  'G',
  'V',
  'E',
  'X',
  'S',
  'Q',
  'R',
  'Z',
  'T',
  'L',
  'PRO',
  'ULTIMATE',
  'LUXURY',
  'PRESTIGE',
  'PRIME',
  'EXCEED',
  'SPORT',
  'TOURING',
  'LIMITED',
  'PLUS',
  'TURBO',
  'BENSIN',
  'DIESEL',
  'HYBRID',
  'EV',
  'ELECTRIC',
  'PHEV',
  'AT',
  'MT',
  'CVT',
  'DCT',
  'AMT',
  'AGS',
  'A/T',
  'M/T',
  'AUTOMATIC',
  'MANUAL',
  '4X2',
  '4X4',
  '2WD',
  '4WD',
  'AWD',
  'FWD',
  'RWD',
  'GL',
  'GX',
  'GLX',
  'SGX',
  'SE',
  'LE',
  'VL',
  'XV',
  'SV',
  'DLX',
  'DELUXE',
  'STD',
  'STANDARD',
  'MAGNIFY',
  'EXCLUSIVE',
  'ELEGANCE',
  'COMFORT',
  'SIGNATURE',
  'FLAGSHIP',
  'TITANIUM',
  'TREND',
  'STYLE',
  'ACTIVE',
  'SMART',
  'TRD',
  'GR',
  'EX',
  'LX',
  'DX',
  'EXI',
  'VTI',
  'VTEC',
  'VVTI',
  'DUAL',
  'DOHC',
  'SOHC',
  'CC',
  'TIPE',
  'TYPE',
]);

const TWO_WORD_MODELS = new Set([
  'GRAND LIVINA',
  'INNOVA REBORN',
  'INNOVA ZENIX',
  'KIJANG INNOVA',
  'LAND CRUISER',
  'PAJERO SPORT',
  'OUTLANDER SPORT',
  'SANTA FE',
  'COROLLA CROSS',
  'COROLLA ALTIS',
  'YARIS CROSS',
  'ECO SPORT',
  'GRAN MAX',
  'GRAND MAX',
  'GRAND VITARA',
  'GRAND AVEGA',
  'NEW CARRY',
  'MINI COOPER',
  'RANGE ROVER',
  'CITY HATCHBACK',
  'CIVIC HATCHBACK',
  'ACCORD TURBO',
  'ALMAZ RS',
  'CONFERO S',
  'CORTEZ CT',
  'AIR EV',
  'BINGUO EV',
  'CLOUD EV',
  'STARGAZER X',
  'XPANDER CROSS',
  'XL7 HYBRID',
]);

// Subset where the 2nd word is actually a trim we DO NOT want to keep as part of a 2-word model
const TWO_WORD_MODELS_STRICT = new Set(
  Array.from(TWO_WORD_MODELS).filter(
    (m) => !/\b(RS|S|X|CT|TURBO|HYBRID)$/i.test(m)
  )
);

/**
 * Extracts Brand + Model in UPPERCASE from the text following No. Polisi on "Keterangan Unit :".
 * Example: "Wuling Almaz RS 1.5 T Pro Bensin-" -> "WULING ALMAZ"
 */
export function extractCleanMerkType(rawUnitRemainder: string): string {
  // Cut off if OCR merged next field (e.g. "\uFFFDREKONDISI..." or "Jenis Service")
  const cleaned = rawUnitRemainder
    .split(/[\r\n\uFFFD]|Jenis\s+Service|REKONDISI/i)[0]
    .replace(/[-–—/,\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const rawTokens = cleaned.split(/\s+/);
  const kept: string[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i].replace(/^[-–—,(]+|[-–—.,)]+$/g, '').toUpperCase();
    if (!token) continue;

    // Stop at engine displacement (e.g. 1.5, 1.5L, 2.0, 1500, 1.2T) or 4-digit year
    if (/^\d+\.\d+[A-Z]*$/.test(token) || /^(?:19|20)\d{2}$/.test(token)) {
      break;
    }

    // Stop at fuel/transmission suffixes attached with hyphen like "BENSIN-AT" or "BENSIN-"
    if (/^(?:BENSIN|DIESEL|HYBRID|AT|MT|CVT)(?:-|$)/i.test(token)) {
      break;
    }

    if (kept.length === 0) {
      kept.push(token);
      continue;
    }

    // Check if kept[1] + token forms a genuine 2-word model (e.g., GRAND LIVINA, INNOVA REBORN)
    if (kept.length === 2) {
      const candidateTwoWord = `${kept[1]} ${token}`;
      if (TWO_WORD_MODELS_STRICT.has(candidateTwoWord)) {
        kept.push(token);
      }
      break;
    }

    // Position 1 (model word 1): stop only if it's purely a spec/fuel word when we already have something,
    // otherwise keep model names like "CR-V", "HR-V", "BR-V", "CX-5", "H-1", "X-TRAIL", "ALMAZ", "SERENA"
    if (TRIM_AND_SPEC_STOP_WORDS.has(token) && !/^[A-Z]{1,2}-\d|^[A-Z]{2}-V$/i.test(token)) {
      break;
    }

    kept.push(token);
  }

  return kept.join(' ').trim();
}

/**
 * Extracts Pemilik ONLY from the "Mengetahui" approval area ("Kepala Cabang ...").
 * Never reads from "Main Workcenter". Returns "" if not found.
 */
function extractPemilikFromMengetahui(lines: string[]): string {
  const mengetahuiIdx = lines.findIndex((line) => /\bMengetahui\b/i.test(line));
  if (mengetahuiIdx < 0) return '';

  const signatureSlice = lines.slice(mengetahuiIdx);
  for (const line of signatureSlice) {
    const match = line.match(/Kepala\s+Cabang\s+(.+)/i);
    if (match && match[1]) {
      let branch = match[1]
        .replace(/\b(?:Penerima\s+Order|Administrasi\s+Rekondisi|Menyetujui|Pemohon)\b.*$/i, '')
        .replace(/[()_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!branch) return '';

      // Normalize "OLXmobbi" / "OLXMOBBI" / "OLX MOBBI" -> "OLX MOBBI"
      branch = branch.replace(/\bOLX\s*MOBBI\b/gi, 'OLX MOBBI');
      return branch.toUpperCase().replace(/\s+/g, ' ').trim();
    }
  }

  return '';
}

const TOP_RIGHT_HEADER_NOISE =
  /^(?:Service\s*\/\s*Part\s*Order|\(SPO\)|Nomor\s+Spo|Tanggal\s+Spo|Order\s+Type|Dicetak\s+Oleh|Telp\.?)/i;

/**
 * Extracts Alamat ONLY from the top-left branch address directly under "PT. SERASI MITRA MOBIL",
 * strictly ignoring "Alamat Faktur Pajak" / "GRHA SERA".
 * Keeps street name and number only, uppercased, with clean spacing after "NO.".
 */
function extractTopLeftBranchAddress(lines: string[]): string {
  const ptIdx = lines.findIndex(
    (line) =>
      /PT\.?\s*SERASI\s+MITRA\s+MOBIL/i.test(line) &&
      !/GRHA\s+SERA|ALAMAT\s+FAKTUR\s+PAJAK/i.test(line)
  );
  if (ptIdx < 0) return '';

  const addressCandidates: string[] = [];
  for (let i = ptIdx + 1; i < Math.min(lines.length, ptIdx + 14); i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (
      /^(?:Kepada\b|Bersama\s+ini|Keterangan\s+Unit|Alamat\s+Faktur\s+Pajak)/i.test(
        line
      )
    ) {
      break;
    }
    if (TOP_RIGHT_HEADER_NOISE.test(line)) {
      continue;
    }
    // Strip any inline right-column header noise if PDF.js merged two columns on one line
    const cleanedLine = line
      .replace(/\b(?:Service\s*\/\s*Part\s*Order|\(SPO\)|Nomor\s+Spo\s*:.*|Tanggal\s+Spo\s*:.*|Order\s+Type\s*:.*|Dicetak\s+Oleh\s*:.*|Telp\.?\s*.*$)/gi, '')
      .trim();
    if (!cleanedLine) continue;
    if (/GRHA\s+SERA|MITRA\s+SUNTER/i.test(cleanedLine)) continue;
    addressCandidates.push(cleanedLine);
  }

  if (addressCandidates.length === 0) return '';

  // Prefer the line that starts with or contains Jl. / Jalan
  const streetStartIdx = addressCandidates.findIndex((l) => /\b(?:Jl\.?|Jalan)\b/i.test(l));
  const combined = (
    streetStartIdx >= 0 ? addressCandidates.slice(streetStartIdx) : addressCandidates
  )
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Cut off at first comma, RT/RW, Kel/Kec, Kota/Kab, Daerah/DKI, Telp, or 5-digit postal code
  let streetOnly = combined
    .split(
      /,|\bRT\.?\s*\d|\bRW\.?\s*\d|\bKEL\.?\b|\bKEC\.?\b|\bKOTA\b|\bKAB\.?\b|\bDAERAH\b|\bDKI\b|\bPROVINSI\b|\bTELP\.?\b|\b\d{5}\b/i
    )[0]
    .trim();

  if (!streetOnly || /GRHA\s+SERA|MITRA\s+SUNTER/i.test(streetOnly)) {
    return '';
  }

  // Uppercase & normalize spacing after "NO." (e.g. "No.1" -> "NO. 1")
  streetOnly = streetOnly
    .toUpperCase()
    .replace(/\bNO\.?\s*(\d+[A-Z]?)\b/g, 'NO. $1')
    .replace(/\bJL\.?\s+/g, 'JL. ')
    .replace(/\s+/g, ' ')
    .trim();

  return streetOnly;
}

/**
 * Extracts No. Polisi and Merk/Type from "Keterangan Unit :".
 */
function extractUnitInfo(lines: string[]): { noPolisi: string; merkType: string } {
  let rawUnit = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const inlineMatch = line.match(/Keterangan\s+Unit\s*[:：]\s*(.+)/i);
    if (inlineMatch && inlineMatch[1].trim()) {
      rawUnit = inlineMatch[1].trim();
      break;
    }
    if (/^Keterangan\s+Unit\s*[:：]?$/i.test(line.trim())) {
      // Check nearby lines in case PDF.js/OCR separated label and value
      for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) {
        if (/^[A-Z]{1,2}\s?\d{1,4}\s?[A-Z]{1,3}\b/i.test(lines[j].trim())) {
          rawUnit = lines[j].trim();
          break;
        }
      }
      if (rawUnit) break;
    }
  }

  // Fallback for OCR text where value precedes the "Keterangan Unit :" label
  if (!rawUnit) {
    const plateLine = lines.find(
      (l) =>
        /^[A-Z]{1,2}\d{3,4}[A-Z]{1,3}\s+[A-Za-z]/i.test(l.trim()) &&
        !/REKONDISI\s*-/i.test(l.trim().slice(0, 14))
    );
    if (plateLine) rawUnit = plateLine.trim();
  }

  if (!rawUnit) {
    return { noPolisi: '', merkType: '' };
  }

  const plateMatch = rawUnit.match(/^([A-Z]{1,2}\s?\d{1,4}\s?[A-Z]{0,3})\b(.*)$/i);
  if (!plateMatch) {
    return { noPolisi: '', merkType: extractCleanMerkType(rawUnit) };
  }

  const noPolisi = plateMatch[1].replace(/\s+/g, '').toUpperCase();
  const merkType = extractCleanMerkType(plateMatch[2] || '');
  return { noPolisi, merkType };
}

const ITEM_TABLE_END_REGEX =
  /^(?:Total\s*\(Rp\)|Mulai\s+Pekerjaan|Rencana\s+Selesai|Main\s+Workcenter|Catatan\s*:|Alamat\s+Faktur\s+Pajak|Pemohon\b|Mengetahui\b)/i;

const ITEM_NUMERIC_TAIL_REGEX =
  /\s+\d+(?:[.,]\d+)?\s+[\d.,]+(?:\s+[\d.,]+){1,3}\s*$/;

const PURE_CODE_FRAGMENT_REGEX =
  /^(?:M88-?|(?:SBNP|SPRL|SPRH|SPRI|SPRO|SPRA)\d{2,4}-?|JS-\d{3,8}-?|\d{3,6})$/i;

/**
 * Extracts ALL work & sparepart rows (including JS-... service rows) in order from the SPO table.
 * Leaves jumlahPart, hargaSatuan, and jumlah strictly empty ("").
 */
function extractAllSpoItems(lines: string[]): StempelSpoItem[] {
  const headerIdx = lines.findIndex(
    (l) =>
      /Kode\s+Pekerjaan/i.test(l) ||
      /Pekerjaan\s+dan\s+Pergantian\s+Part/i.test(l)
  );
  if (headerIdx < 0) return [];

  const tableLines: string[] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (ITEM_TABLE_END_REGEX.test(line)) break;
    // Skip repeated multi-page table headers or page footers
    if (
      /^(?:Kode\s+Pekerjaan|Page\s+\d+|Hal\s*:)/i.test(line) ||
      /Pekerjaan\s+dan\s+Pergantian\s+Part/i.test(line)
    ) {
      continue;
    }
    tableLines.push(line);
  }

  const items: StempelSpoItem[] = [];
  let pendingDescParts: string[] = [];

  for (const line of tableLines) {
    if (PURE_CODE_FRAGMENT_REGEX.test(line)) {
      continue;
    }

    if (ITEM_NUMERIC_TAIL_REGEX.test(line)) {
      const withoutNumbers = line.replace(ITEM_NUMERIC_TAIL_REGEX, '').trim();
      const cleanSegment = stripOlxItemCode(withoutNumbers);
      const combinedName = [...pendingDescParts, cleanSegment]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
      pendingDescParts = [];

      if (combinedName && !PURE_CODE_FRAGMENT_REGEX.test(combinedName)) {
        items.push(createStempelSpoItem(combinedName));
      }
      continue;
    }

    // Continuation line (either before or after the numeric line of a wrapped description)
    const cleanedCont = stripOlxItemCode(line);
    if (!cleanedCont || PURE_CODE_FRAGMENT_REGEX.test(cleanedCont)) {
      continue;
    }

    // If a standalone code like "M88-" preceded a wrapped line, buffer for the upcoming row;
    // otherwise if there is already a completed item and this looks like a trailing wrapped word,
    // attach it only if we haven't started a new code block.
    if (/^(?:M88-|JS-|SB|SP)/i.test(line)) {
      pendingDescParts.push(cleanedCont);
    } else if (items.length > 0 && pendingDescParts.length === 0) {
      // Guard against non-description stray text
      if (/^[A-Za-z][A-Za-z0-9\s/().-]+$/.test(cleanedCont) && cleanedCont.length <= 60) {
        items[items.length - 1].namaPart = `${items[items.length - 1].namaPart} ${cleanedCont.toUpperCase()}`
          .replace(/\s+/g, ' ')
          .trim();
      }
    } else {
      pendingDescParts.push(cleanedCont);
    }
  }

  return items;
}

/**
 * Parses extracted text from an OLXMobbi SPO PDF into StempelSpoData following all mandatory rules.
 */
export function parseOlxSpoForStempel(rawText: string): StempelSpoParseReport {
  const normalizedText = String(rawText ?? '').replace(/\r\n/g, '\n');
  const lines = normalizedText
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      data: createInitialStempelSpoData(),
      matchedFields: [],
      emptyFields: ['Pemilik', 'Alamat', 'Merk/Type', 'No. Polisi', 'Daftar Part/Jasa'],
      warning:
        'PDF tidak memiliki teks terbaca (kemungkinan hasil scan gambar). Silakan isi kolom formulir secara manual.',
    };
  }

  const pemilik = extractPemilikFromMengetahui(lines);
  const alamat = extractTopLeftBranchAddress(lines);
  const { noPolisi, merkType } = extractUnitInfo(lines);
  const items = extractAllSpoItems(lines);

  const data: StempelSpoData = {
    noFaktur: '',
    noSpkPo: '',
    pemilik,
    alamat,
    merkType,
    noPolisi,
    items,
    ongkosKerjaKeterangan: '',
    ongkosKerjaJumlah: '',
    total: '',
    terbilang: '',
    tanggalJakarta: '',
  };

  const matchedFields: string[] = [];
  const emptyFields: string[] = [];

  const checkField = (label: string, filled: boolean) => {
    if (filled) matchedFields.push(label);
    else emptyFields.push(label);
  };

  checkField('Pemilik', Boolean(pemilik));
  checkField('Alamat', Boolean(alamat));
  checkField('Merk/Type', Boolean(merkType));
  checkField('No. Polisi', Boolean(noPolisi));
  checkField(`Nama Part (${items.length} item)`, items.length > 0);

  const warning =
    matchedFields.length === 0
      ? 'Format teks SPO OLXMobbi tidak terdeteksi otomatis. Silakan periksa atau lengkapi kolom secara manual.'
      : undefined;

  return {
    data,
    matchedFields,
    emptyFields,
    warning,
  };
}
