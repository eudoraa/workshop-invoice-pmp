import {
  ClientPresetId,
  InvoiceData,
  SavedInvoicePayload,
  SavedInvoiceRecord,
  TemplateStyle,
} from '../types/invoice';
import {
  calculateInvoiceTotals,
  createInitialInvoiceData,
  normalizeInvoiceData,
  parseTemplateStyle,
  resolveDisplaySpk,
} from './invoiceLogic';
import { requireSupabaseClient } from './supabaseClient';

export const GOOGLE_SHEET_URL_STORAGE_KEY = 'pmp_google_sheet_url';

export type SheetUrlSource = 'env' | 'localStorage' | 'none';

/**
 * Safely reads VITE_GOOGLE_SHEET_URL from Vite env (works in browser and Node tests).
 */
export function getEnvGoogleSheetUrl(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
    const raw = env?.VITE_GOOGLE_SHEET_URL;
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

/**
 * Safely reads fallback Google Sheets Web App URL from localStorage.
 */
export function getLocalGoogleSheetUrl(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return (localStorage.getItem(GOOGLE_SHEET_URL_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

/**
 * Validates that a Google Sheets Web App URL uses http/https protocol.
 */
export function validateSheetWebAppUrl(rawUrl: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        normalized: trimmed,
        error: 'URL Web App harus menggunakan protokol https:// atau http://.',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Format URL tidak valid. Pastikan Anda menyalin URL lengkap Web App Google Sheets.',
    };
  }
}

/**
 * Saves or clears the fallback Google Sheets Web App URL in localStorage.
 */
export function setLocalGoogleSheetUrl(rawUrl: string): {
  ok: boolean;
  normalized: string;
  error?: string;
} {
  const check = validateSheetWebAppUrl(rawUrl);
  if (!check.valid) {
    return { ok: false, normalized: check.normalized, error: check.error };
  }
  try {
    if (typeof localStorage !== 'undefined') {
      if (check.normalized) {
        localStorage.setItem(GOOGLE_SHEET_URL_STORAGE_KEY, check.normalized);
      } else {
        localStorage.removeItem(GOOGLE_SHEET_URL_STORAGE_KEY);
      }
    }
  } catch {
    return {
      ok: false,
      normalized: check.normalized,
      error: 'Gagal menyimpan pengaturan URL ke penyimpanan browser.',
    };
  }
  return { ok: true, normalized: check.normalized };
}

/**
 * Resolves the active Google Sheets Web App URL:
 * Primary: import.meta.env.VITE_GOOGLE_SHEET_URL
 * Fallback: localStorage key 'pmp_google_sheet_url'
 */
export function getConfiguredSheetUrl(): {
  url: string;
  source: SheetUrlSource;
} {
  const envUrl = getEnvGoogleSheetUrl();
  if (envUrl) {
    return { url: envUrl, source: 'env' };
  }
  const localUrl = getLocalGoogleSheetUrl();
  if (localUrl) {
    return { url: localUrl, source: 'localStorage' };
  }
  return { url: '', source: 'none' };
}

/**
 * Formats a billing status label for an archived invoice (e.g. "Sudah direkap #94").
 */
export function formatBillingStatus(tagihanNumber: string | number): string {
  const clean = String(tagihanNumber ?? '')
    .trim()
    .replace(/^#+/, '')
    .trim();
  if (!clean) return '-';
  return `Sudah direkap #${clean}`;
}

/**
 * Checks whether an invoice has a real billing recap status (non-empty and not '-').
 */
export function hasBillingStatus(statusTagihan?: string | null): boolean {
  const cleaned = String(statusTagihan ?? '').trim();
  return cleaned.length > 0 && cleaned !== '-';
}

/**
 * Returns only invoices that have not been billed yet (empty or '-' statusTagihan).
 */
export function filterUnbilledInvoices(records: SavedInvoiceRecord[]): SavedInvoiceRecord[] {
  return records.filter((rec) => !hasBillingStatus(rec.statusTagihan));
}

/**
 * Generates a unique archive record ID right at save time for Mode Buat Baru.
 */
export function generateUniqueInvoiceRecordId(): string {
  return `INV-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
}

export interface BuildSavedInvoiceOptions {
  nowIso?: string;
  isEdit?: boolean;
  existingId?: string;
  existingStatusTagihan?: string;
}

/**
 * Returns true if the given string looks like an internal workshop SPK code (e.g., "SPK/PMP/GR/6975").
 */
export function isSpkCode(value?: unknown): boolean {
  return /^SPK\//i.test(String(value ?? '').trim());
}

function cleanNonDashText(value: unknown): string {
  const str = String(value ?? '').trim();
  if (!str || str === '-') return '';
  return str;
}

/**
 * Extracts the inner invoiceData object (or root object) from payloadJson safely.
 */
export function extractPayloadInvoiceObject(
  payloadJson?: string | null
): Record<string, unknown> | null {
  if (!payloadJson || typeof payloadJson !== 'string') return null;
  const trimmed = payloadJson.trim();
  if (!trimmed || trimmed === '{}') return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.invoiceData && typeof obj.invoiceData === 'object') {
      return obj.invoiceData as Record<string, unknown>;
    }
    return obj;
  } catch {
    return null;
  }
}

/**
 * Resolves the authentic client Nomor SPO (e.g. PO-SMB-... or PO/B2C...) from a record/source object
 * and falls back to payloadJson if the top-level field is missing, '-', or erroneously holds an 'SPK/...' value.
 * NEVER returns a value from noSpk or starting with 'SPK/'.
 */
export function resolveRealNoSpo(
  source: Record<string, unknown>,
  payloadObj?: Record<string, unknown> | null
): string {
  const spoKeys = ['noSpo', 'nomorSpo', 'spoNumber', 'noPo'] as const;

  for (const key of spoKeys) {
    const val = cleanNonDashText(source[key]);
    if (val && !isSpkCode(val)) {
      return val;
    }
  }

  const payload =
    payloadObj !== undefined
      ? payloadObj
      : extractPayloadInvoiceObject(
          typeof source.payloadJson === 'string' ? source.payloadJson : null
        );

  if (payload) {
    for (const key of spoKeys) {
      const val = cleanNonDashText(payload[key]);
      if (val && !isSpkCode(val)) {
        return val;
      }
    }
    // Last-resort check: scan string values in payload for an explicit PO-... or PO/... token
    for (const [k, rawVal] of Object.entries(payload)) {
      if (/spk/i.test(k)) continue;
      if (typeof rawVal === 'string') {
        const match = rawVal.trim().match(/\b(PO[-/][A-Z0-9/-]+)\b/i);
        if (match && !isSpkCode(match[1])) {
          return match[1].toUpperCase();
        }
      }
    }
  }

  return '-';
}

/**
 * Resolves the vehicle model (Model Kendaraan) from top-level fields with fallback to payloadJson.
 */
export function resolveRealModelKendaraan(
  source: Record<string, unknown>,
  payloadObj?: Record<string, unknown> | null
): string {
  const modelKeys = ['modelKendaraan', 'model', 'jenisMobil', 'typeModel'] as const;

  for (const key of modelKeys) {
    const val = cleanNonDashText(source[key]);
    if (val) return val;
  }

  const payload =
    payloadObj !== undefined
      ? payloadObj
      : extractPayloadInvoiceObject(
          typeof source.payloadJson === 'string' ? source.payloadJson : null
        );

  if (payload) {
    for (const key of modelKeys) {
      const val = cleanNonDashText(payload[key]);
      if (val) return val;
    }
  }

  return '-';
}

/**
 * Resolves Tanggal SPO from top-level fields with fallback to payloadJson.
 * Returns '' if not present.
 */
export function resolveRealTanggalSpo(
  source: Record<string, unknown>,
  payloadObj?: Record<string, unknown> | null
): string {
  const dateKeys = ['tanggalSpo', 'tglSpo', 'tanggalSpoDmy', 'spoDate'] as const;

  for (const key of dateKeys) {
    const val = cleanNonDashText(source[key]);
    if (val) return val;
  }

  const payload =
    payloadObj !== undefined
      ? payloadObj
      : extractPayloadInvoiceObject(
          typeof source.payloadJson === 'string' ? source.payloadJson : null
        );

  if (payload) {
    for (const key of dateKeys) {
      const val = cleanNonDashText(payload[key]);
      if (val) return val;
    }
  }

  return '';
}

export function getRecordDisplayNoSpo(record: SavedInvoiceRecord): string {
  return resolveRealNoSpo(record as unknown as Record<string, unknown>);
}

export function getRecordDisplayModel(record: SavedInvoiceRecord): string {
  return resolveRealModelKendaraan(record as unknown as Record<string, unknown>);
}

export function getRecordDisplayTanggalSpo(record: SavedInvoiceRecord): string {
  return resolveRealTanggalSpo(record as unknown as Record<string, unknown>);
}

/**
 * Builds the standardized record for Google Sheets storage.
 * - Mode Buat Baru (isEdit = false): ALWAYS generates a fresh unique 'INV-...' ID.
 * - Mode Edit (isEdit = true): retains existingId and preserves existing statusTagihan.
 * - Strictly maps noSpo / nomorSpo from client Nomor SPO (NEVER from noSpk / 'SPK/...').
 */
export function buildSavedInvoiceRecord(
  invoiceData: InvoiceData,
  templateType: TemplateStyle,
  options: BuildSavedInvoiceOptions = {}
): SavedInvoiceRecord {
  const totals = calculateInvoiceTotals(invoiceData);
  const trimmedNoInv = (invoiceData.noInv || '').trim();
  const hasRealNoInv = trimmedNoInv.length > 0 && trimmedNoInv !== '-';
  const isEdit = Boolean(options.isEdit);
  const cleanExistingId = (options.existingId || '').trim();

  const id =
    isEdit && cleanExistingId
      ? cleanExistingId
      : generateUniqueInvoiceRecordId();

  const payload: SavedInvoicePayload = {
    invoiceData,
    templateType,
  };

  const normalizedStatus = hasBillingStatus(options.existingStatusTagihan)
    ? String(options.existingStatusTagihan).trim()
    : '-';

  const invoiceObj = invoiceData as unknown as Record<string, unknown>;
  const realNoSpo = resolveRealNoSpo(invoiceObj, invoiceObj);
  const realModel = resolveRealModelKendaraan(invoiceObj, invoiceObj);
  const realTanggalSpo = resolveRealTanggalSpo(invoiceObj, invoiceObj);

  return {
    id,
    savedAt: options.nowIso || new Date().toISOString(),
    noInvoice: hasRealNoInv ? trimmedNoInv : '-',
    tanggalInvoice: (invoiceData.tglInv || '').trim() || '-',
    klien: (invoiceData.namaKlien || '').trim() || '-',
    presetId: invoiceData.presetId,
    noPolisi: (invoiceData.noPolisi || '').trim() || '-',
    model: realModel,
    modelKendaraan: realModel,
    nomorSpo: realNoSpo,
    noSpo: realNoSpo,
    tanggalSpo: realTanggalSpo,
    templateType,
    subTotalJasa: totals.subTotalJasa,
    subTotalPart: totals.subTotalSparepart,
    grandTotal: totals.grandTotal,
    statusTagihan: normalizedStatus,
    payloadJson: JSON.stringify(payload),
  };
}

/**
 * Parses a saved record's payloadJson back into full InvoiceData and TemplateStyle,
 * normalizing legacy addresses and invoice year safely.
 */
export function parseSavedInvoicePayload(record: SavedInvoiceRecord): {
  invoiceData: InvoiceData;
  templateType: TemplateStyle;
} {
  const initial = createInitialInvoiceData();
  let parsedInvoice: Partial<InvoiceData> = {};
  let parsedTemplate: TemplateStyle = parseTemplateStyle(record.templateType);

  if (record.payloadJson) {
    try {
      const parsed = JSON.parse(record.payloadJson) as
        | Partial<SavedInvoicePayload>
        | Partial<InvoiceData>;
      if (parsed && typeof parsed === 'object') {
        if ('invoiceData' in parsed && parsed.invoiceData && typeof parsed.invoiceData === 'object') {
          parsedInvoice = parsed.invoiceData;
          if ('templateType' in parsed && typeof parsed.templateType === 'string') {
            parsedTemplate = parseTemplateStyle(parsed.templateType);
          }
        } else {
          parsedInvoice = parsed as Partial<InvoiceData>;
        }
      }
    } catch {
      // Fall back to summary fields from record below
    }
  }

  const resolvedNoSpo = getRecordDisplayNoSpo(record);
  const resolvedModel = getRecordDisplayModel(record);
  const resolvedTanggalSpo = getRecordDisplayTanggalSpo(record);

  const merged: InvoiceData = {
    ...initial,
    presetId: record.presetId || initial.presetId,
    noInv: record.noInvoice && record.noInvoice !== '-' ? record.noInvoice : '',
    tglInv: record.tanggalInvoice && record.tanggalInvoice !== '-' ? record.tanggalInvoice : initial.tglInv,
    namaKlien: record.klien && record.klien !== '-' ? record.klien : initial.namaKlien,
    noPolisi: record.noPolisi && record.noPolisi !== '-' ? record.noPolisi : '',
    model: resolvedModel !== '-' ? resolvedModel : '',
    nomorSpo: resolvedNoSpo !== '-' ? resolvedNoSpo : '',
    tanggalSpo: resolvedTanggalSpo,
    ...parsedInvoice,
    jasaList: Array.isArray(parsedInvoice.jasaList) ? parsedInvoice.jasaList : [],
    sparepartList: Array.isArray(parsedInvoice.sparepartList) ? parsedInvoice.sparepartList : [],
  };

  if (isSpkCode(merged.nomorSpo)) {
    merged.nomorSpo = resolvedNoSpo !== '-' ? resolvedNoSpo : '';
  }
  if (!merged.model && resolvedModel !== '-') {
    merged.model = resolvedModel;
  }
  if (!merged.tanggalSpo && resolvedTanggalSpo) {
    merged.tanggalSpo = resolvedTanggalSpo;
  }

  merged.noSpk = resolveDisplaySpk(merged.noSpk, merged.noInv);

  return {
    invoiceData: normalizeInvoiceData(merged),
    templateType: parsedTemplate,
  };
}

function inferPresetId(rawPreset: unknown, klien: string): ClientPresetId {
  const upperPreset = String(rawPreset || '').trim().toUpperCase();
  if (upperPreset === 'OLX' || upperPreset === 'OLXMOBBI') return 'OLX';
  if (upperPreset === 'GOFLEET') return 'GOFLEET';
  if (/OLX|SERASI/i.test(klien)) return 'OLX';
  return 'GOFLEET';
}

function toSafeNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
  const cleaned = String(val ?? '')
    .replace(/[^\d.-]/g, '')
    .trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

/**
 * Normalizes raw JSON returned by Google Apps Script Web App GET endpoint into SavedInvoiceRecord[].
 */
export function normalizeCloudRecords(rawResponse: unknown): SavedInvoiceRecord[] {
  let rows: unknown[] = [];

  if (Array.isArray(rawResponse)) {
    rows = rawResponse;
  } else if (rawResponse && typeof rawResponse === 'object') {
    const obj = rawResponse as Record<string, unknown>;
    if (Array.isArray(obj.data)) rows = obj.data;
    else if (Array.isArray(obj.records)) rows = obj.records;
    else if (Array.isArray(obj.items)) rows = obj.items;
    else if (Array.isArray(obj.invoices)) rows = obj.invoices;
  }

  const normalized: SavedInvoiceRecord[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;

    const noInvoice = String(item.noInvoice ?? item.noInv ?? '').trim() || '-';
    const id = String(item.id ?? (noInvoice !== '-' ? noInvoice : '')).trim();
    if (!id) continue;

    const klien = String(item.klien ?? item.namaKlien ?? '-').trim() || '-';
    const payloadJson =
      typeof item.payloadJson === 'string'
        ? item.payloadJson
        : item.payloadJson && typeof item.payloadJson === 'object'
        ? JSON.stringify(item.payloadJson)
        : '';

    const payloadObj = extractPayloadInvoiceObject(payloadJson);
    const resolvedNoSpo = resolveRealNoSpo(item, payloadObj);
    const resolvedModel = resolveRealModelKendaraan(item, payloadObj);
    const resolvedTanggalSpo = resolveRealTanggalSpo(item, payloadObj);

    normalized.push({
      id,
      savedAt: String(item.savedAt ?? item.updatedAt ?? item.createdAt ?? '').trim(),
      noInvoice,
      tanggalInvoice: String(item.tanggalInvoice ?? item.tglInv ?? '-').trim() || '-',
      klien,
      presetId: inferPresetId(item.presetId, klien),
      noPolisi: String(item.noPolisi ?? '-').trim() || '-',
      model: resolvedModel,
      modelKendaraan: resolvedModel,
      nomorSpo: resolvedNoSpo,
      noSpo: resolvedNoSpo,
      tanggalSpo: resolvedTanggalSpo,
      templateType: parseTemplateStyle(
        typeof item.templateType === 'string' ? item.templateType : null
      ),
      subTotalJasa: toSafeNumber(item.subTotalJasa),
      subTotalPart: toSafeNumber(item.subTotalPart ?? item.subTotalSparepart),
      grandTotal: toSafeNumber(item.grandTotal),
      statusTagihan:
        String(item.statusTagihan ?? item.status_tagihan ?? '-').trim() || '-',
      payloadJson,
    });
  }

  return normalized.sort((a, b) => {
    const tA = a.savedAt ? Date.parse(a.savedAt) : 0;
    const tB = b.savedAt ? Date.parse(b.savedAt) : 0;
    if (!Number.isNaN(tB) && !Number.isNaN(tA) && tB !== tA) {
      return tB - tA;
    }
    return b.noInvoice.localeCompare(a.noInvoice);
  });
}

/**
 * Filters saved invoices by client preset and search query across No. Invoice, No. Polisi, Model, No. SPO, and Tanggal SPO.
 */
export function filterSavedInvoices(
  records: SavedInvoiceRecord[],
  searchQuery: string,
  clientFilter: 'ALL' | ClientPresetId
): SavedInvoiceRecord[] {
  const q = (searchQuery || '').trim().toLowerCase();

  return records.filter((rec) => {
    if (clientFilter !== 'ALL' && rec.presetId !== clientFilter) {
      return false;
    }
    if (!q) return true;
    const displayNoSpo = getRecordDisplayNoSpo(rec);
    const displayModel = getRecordDisplayModel(rec);
    const displayTanggalSpo = getRecordDisplayTanggalSpo(rec);
    return (
      rec.noInvoice.toLowerCase().includes(q) ||
      rec.noPolisi.toLowerCase().includes(q) ||
      displayModel.toLowerCase().includes(q) ||
      displayNoSpo.toLowerCase().includes(q) ||
      displayTanggalSpo.toLowerCase().includes(q) ||
      rec.klien.toLowerCase().includes(q)
    );
  });
}

/**
 * Updates the in-memory archive list after saving:
 * - When isEdit is false (Mode Buat Baru): ALWAYS prepends the new record without overwriting previous items.
 * - When isEdit is true (Mode Edit): replaces ONLY the existing item matching record.id, preserving statusTagihan.
 */
export function upsertSavedRecordLocally(
  existing: SavedInvoiceRecord[],
  record: SavedInvoiceRecord,
  isEdit: boolean = false
): SavedInvoiceRecord[] {
  if (!isEdit) {
    return [record, ...existing];
  }

  let replaced = false;
  const updated = existing.map((item) => {
    if (item.id !== record.id) return item;
    replaced = true;
    const preservedStatus =
      !hasBillingStatus(record.statusTagihan) && hasBillingStatus(item.statusTagihan)
        ? item.statusTagihan
        : record.statusTagihan;
    return { ...record, statusTagihan: preservedStatus };
  });

  return replaced ? updated : [record, ...existing];
}

/**
 * Applies a billing recap status ("Sudah direkap #<number>") to all matching invoice IDs locally.
 */
export function applyBilledStatusLocally(
  records: SavedInvoiceRecord[],
  ids: string[],
  tagihanNumber: string | number
): SavedInvoiceRecord[] {
  const idSet = new Set(ids.map((id) => String(id).trim()).filter(Boolean));
  const statusLabel = formatBillingStatus(tagihanNumber);
  return records.map((rec) =>
    idSet.has(rec.id) ? { ...rec, statusTagihan: statusLabel } : rec
  );
}

/**
 * Computes added and removed invoice IDs when editing a billing recap's membership.
 */
export function computeRecapMembershipDiff(
  originalIds: string[],
  nextIds: string[]
): {
  addedIds: string[];
  removedIds: string[];
  hasChanges: boolean;
} {
  const origSet = new Set(originalIds.map((id) => String(id).trim()).filter(Boolean));
  const nextSet = new Set(nextIds.map((id) => String(id).trim()).filter(Boolean));

  const addedIds: string[] = [];
  for (const id of nextSet) {
    if (!origSet.has(id)) {
      addedIds.push(id);
    }
  }

  const removedIds: string[] = [];
  for (const id of origSet) {
    if (!nextSet.has(id)) {
      removedIds.push(id);
    }
  }

  return {
    addedIds,
    removedIds,
    hasChanges: addedIds.length > 0 || removedIds.length > 0,
  };
}

/**
 * Applies recap membership edits locally:
 * - Invoices in addedIds receive "Sudah direkap #<tagihanNumber>"
 * - Invoices in removedIds are reset back to "-" (unbilled)
 */
export function updateRecapMembershipLocally(
  records: SavedInvoiceRecord[],
  tagihanNumber: string | number,
  addedIds: string[],
  removedIds: string[]
): SavedInvoiceRecord[] {
  const addSet = new Set(addedIds.map((id) => String(id).trim()).filter(Boolean));
  const removeSet = new Set(removedIds.map((id) => String(id).trim()).filter(Boolean));
  if (addSet.size === 0 && removeSet.size === 0) return records;

  const statusLabel = formatBillingStatus(tagihanNumber);
  return records.map((rec) => {
    if (removeSet.has(rec.id)) {
      return { ...rec, statusTagihan: '-' };
    }
    if (addSet.has(rec.id)) {
      return { ...rec, statusTagihan: statusLabel };
    }
    return rec;
  });
}

function resolveActiveUrlOrThrow(customUrl?: string): string {
  const candidate = (customUrl ?? getConfiguredSheetUrl().url).trim();
  if (!candidate) {
    throw new Error(
      'URL Google Sheets Web App belum dikonfigurasi. Atur melalui menu Arsip -> Pengaturan URL Sheets.'
    );
  }
  const check = validateSheetWebAppUrl(candidate);
  if (!check.valid) {
    throw new Error(check.error || 'URL Google Sheets Web App tidak valid.');
  }
  return check.normalized;
}

async function parseJsonResponseSafely(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      'Respons dari Google Sheets Web App bukan JSON valid. Pastikan Deployment Web App mengizinkan akses "Anyone".'
    );
  }
}

export interface InvoiceDbRow {
  id: string;
  saved_at: string;
  no_invoice: string;
  tanggal_invoice: string;
  klien: string;
  preset_id: string;
  no_polisi: string;
  model: string;
  nomor_spo: string;
  tanggal_spo: string;
  template_type: string;
  sub_total_jasa: number | string;
  sub_total_part: number | string;
  grand_total: number | string;
  status_tagihan: string;
  payload_json: unknown;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

/**
 * Maps a Supabase `public.invoices` row into a normalized SavedInvoiceRecord.
 */
export function mapDbRowToSavedInvoiceRecord(row: InvoiceDbRow): SavedInvoiceRecord {
  const klien = String(row.klien ?? '-').trim() || '-';
  const payloadJson =
    typeof row.payload_json === 'string'
      ? row.payload_json
      : row.payload_json && typeof row.payload_json === 'object'
      ? JSON.stringify(row.payload_json)
      : '';

  const payloadObj = extractPayloadInvoiceObject(payloadJson);
  const source: Record<string, unknown> = {
    noSpo: row.nomor_spo,
    nomorSpo: row.nomor_spo,
    model: row.model,
    modelKendaraan: row.model,
    tanggalSpo: row.tanggal_spo,
    payloadJson,
  };
  const resolvedNoSpo = resolveRealNoSpo(source, payloadObj);
  const resolvedModel = resolveRealModelKendaraan(source, payloadObj);
  const resolvedTanggalSpo = resolveRealTanggalSpo(source, payloadObj);

  return {
    id: String(row.id ?? '').trim(),
    savedAt: String(row.saved_at ?? row.created_at ?? '').trim(),
    noInvoice: String(row.no_invoice ?? '-').trim() || '-',
    tanggalInvoice: String(row.tanggal_invoice ?? '-').trim() || '-',
    klien,
    presetId: inferPresetId(row.preset_id, klien),
    noPolisi: String(row.no_polisi ?? '-').trim() || '-',
    model: resolvedModel,
    modelKendaraan: resolvedModel,
    nomorSpo: resolvedNoSpo,
    noSpo: resolvedNoSpo,
    tanggalSpo: resolvedTanggalSpo,
    templateType: parseTemplateStyle(typeof row.template_type === 'string' ? row.template_type : null),
    subTotalJasa: toSafeNumber(row.sub_total_jasa),
    subTotalPart: toSafeNumber(row.sub_total_part),
    grandTotal: toSafeNumber(row.grand_total),
    statusTagihan: String(row.status_tagihan ?? '-').trim() || '-',
    payloadJson,
  };
}

/**
 * Maps a SavedInvoiceRecord into the column shape expected by Supabase `public.invoices`.
 */
export function mapSavedInvoiceRecordToDbRow(
  record: SavedInvoiceRecord,
  options: { userId?: string | null; isEdit?: boolean } = {}
): Omit<InvoiceDbRow, 'created_at' | 'updated_at'> {
  let parsedPayload: unknown = {};
  if (record.payloadJson) {
    try {
      parsedPayload = JSON.parse(record.payloadJson);
    } catch {
      parsedPayload = { raw: record.payloadJson };
    }
  }

  const base: Omit<InvoiceDbRow, 'created_at' | 'updated_at'> = {
    id: record.id,
    saved_at: record.savedAt || new Date().toISOString(),
    no_invoice: record.noInvoice || '-',
    tanggal_invoice: record.tanggalInvoice || '-',
    klien: record.klien || '-',
    preset_id: record.presetId === 'OLX' ? 'OLX' : 'GOFLEET',
    no_polisi: record.noPolisi || '-',
    model: record.model || record.modelKendaraan || '-',
    nomor_spo: record.nomorSpo || record.noSpo || '-',
    tanggal_spo: record.tanggalSpo || '',
    template_type: record.templateType === 'newgen' ? 'newgen' : 'default',
    sub_total_jasa: Math.round(Number(record.subTotalJasa) || 0),
    sub_total_part: Math.round(Number(record.subTotalPart) || 0),
    grand_total: Math.round(Number(record.grandTotal) || 0),
    status_tagihan: hasBillingStatus(record.statusTagihan) ? record.statusTagihan.trim() : '-',
    payload_json: parsedPayload,
  };

  if (options.userId) {
    if (!options.isEdit) {
      base.created_by = options.userId;
    }
    base.updated_by = options.userId;
  }

  return base;
}

/**
 * Fetches all saved invoices from Supabase `public.invoices`.
 */
export async function fetchSavedInvoices(_legacyCustomUrl?: string): Promise<SavedInvoiceRecord[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .order('saved_at', { ascending: false })
    .order('no_invoice', { ascending: false });

  if (error) {
    throw new Error(`Gagal memuat Arsip dari Supabase: ${error.message}`);
  }

  return ((data ?? []) as InvoiceDbRow[])
    .map(mapDbRowToSavedInvoiceRecord)
    .filter((rec) => rec.id.length > 0);
}

export interface SaveInvoiceCloudOptions {
  isEdit?: boolean;
  existingId?: string;
  existingStatusTagihan?: string;
  customUrl?: string;
}

/**
 * Saves an invoice record to Supabase `public.invoices`.
 * - Mode Buat Baru (`isEdit = false`): inserts a new row with a fresh unique ID.
 * - Mode Edit (`isEdit = true`): updates only the matching ID row while preserving billing status.
 */
export async function saveInvoiceToCloud(
  invoiceData: InvoiceData,
  templateType: TemplateStyle,
  options: SaveInvoiceCloudOptions = {}
): Promise<SavedInvoiceRecord> {
  const isEdit = Boolean(options.isEdit);
  const supabase = requireSupabaseClient();

  let statusToSave = options.existingStatusTagihan;
  if (isEdit && options.existingId && !hasBillingStatus(statusToSave)) {
    const { data: currentRow } = await supabase
      .from('invoices')
      .select('status_tagihan')
      .eq('id', options.existingId.trim())
      .maybeSingle();
    if (currentRow && hasBillingStatus(currentRow.status_tagihan)) {
      statusToSave = String(currentRow.status_tagihan);
    }
  }

  const record = buildSavedInvoiceRecord(invoiceData, templateType, {
    isEdit,
    existingId: options.existingId,
    existingStatusTagihan: statusToSave,
  });

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id ?? null;
  const dbRow = mapSavedInvoiceRecordToDbRow(record, { userId, isEdit });

  if (isEdit) {
    const { data, error } = await supabase
      .from('invoices')
      .update({
        saved_at: dbRow.saved_at,
        no_invoice: dbRow.no_invoice,
        tanggal_invoice: dbRow.tanggal_invoice,
        klien: dbRow.klien,
        preset_id: dbRow.preset_id,
        no_polisi: dbRow.no_polisi,
        model: dbRow.model,
        nomor_spo: dbRow.nomor_spo,
        tanggal_spo: dbRow.tanggal_spo,
        template_type: dbRow.template_type,
        sub_total_jasa: dbRow.sub_total_jasa,
        sub_total_part: dbRow.sub_total_part,
        grand_total: dbRow.grand_total,
        status_tagihan: dbRow.status_tagihan,
        payload_json: dbRow.payload_json,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', record.id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Gagal memperbarui invoice di Supabase: ${error?.message || 'Data tidak ditemukan.'}`);
    }
    return mapDbRowToSavedInvoiceRecord(data as InvoiceDbRow);
  }

  const { data, error } = await supabase
    .from('invoices')
    .insert({
      ...dbRow,
      updated_at: new Date().toISOString(),
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Gagal menyimpan invoice ke Supabase: ${error?.message || 'Terjadi kesalahan.'}`);
  }
  return mapDbRowToSavedInvoiceRecord(data as InvoiceDbRow);
}

export const saveInvoice = saveInvoiceToCloud;

/**
 * Deletes an archived invoice record from Supabase `public.invoices`.
 */
export async function deleteInvoiceFromCloud(id: string, _legacyCustomUrl?: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const targetId = (id || '').trim();
  if (!targetId) {
    throw new Error('ID dokumen invoice tidak valid untuk dihapus.');
  }

  const { error } = await supabase.from('invoices').delete().eq('id', targetId);
  if (error) {
    throw new Error(`Gagal menghapus invoice dari Supabase: ${error.message}`);
  }
}

/**
 * Marks selected archived invoices as billed ("Sudah direkap #<tagihanNumber>")
 * in Supabase `public.invoices`.
 */
export async function markInvoicesAsBilledInCloud(
  ids: string[],
  tagihanNumber: string | number,
  _legacyCustomUrl?: string
): Promise<string> {
  const supabase = requireSupabaseClient();
  const cleanIds = ids.map((id) => String(id).trim()).filter(Boolean);
  const cleanNumber = String(tagihanNumber ?? '')
    .trim()
    .replace(/^#+/, '')
    .trim();

  if (cleanIds.length === 0) {
    throw new Error('Pilih minimal 1 invoice untuk ditandai sudah direkap.');
  }
  if (!cleanNumber) {
    throw new Error('Nomor Tagihan wajib diisi.');
  }

  const statusLabel = formatBillingStatus(cleanNumber);
  const { data: userData } = await supabase.auth.getUser();

  const { error } = await supabase
    .from('invoices')
    .update({
      status_tagihan: statusLabel,
      updated_by: userData.user?.id ?? null,
      updated_at: new Date().toISOString(),
    })
    .in('id', cleanIds);

  if (error) {
    throw new Error(`Gagal memperbarui status tagihan di Supabase: ${error.message}`);
  }

  return statusLabel;
}

/**
 * Updates billing recap membership in Supabase `public.invoices` by adding
 * selected unbilled invoices to the recap and/or removing (taking out)
 * existing invoices back to unbilled status ("-").
 */
export async function updateBillingRecapInvoicesInCloud(
  tagihanNumber: string | number,
  addedIds: string[],
  removedIds: string[]
): Promise<{ statusLabel: string; addedCount: number; removedCount: number }> {
  const supabase = requireSupabaseClient();
  const cleanNumber = String(tagihanNumber ?? '')
    .trim()
    .replace(/^#+/, '')
    .trim();

  if (!cleanNumber) {
    throw new Error('Nomor Tagihan tidak valid.');
  }

  const cleanAdded = Array.from(
    new Set(addedIds.map((id) => String(id).trim()).filter(Boolean))
  );
  const cleanRemoved = Array.from(
    new Set(removedIds.map((id) => String(id).trim()).filter(Boolean))
  );

  const statusLabel = formatBillingStatus(cleanNumber);
  if (cleanAdded.length === 0 && cleanRemoved.length === 0) {
    return { statusLabel, addedCount: 0, removedCount: 0 };
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id ?? null;
  const nowIso = new Date().toISOString();

  if (cleanRemoved.length > 0) {
    const { error } = await supabase
      .from('invoices')
      .update({
        status_tagihan: '-',
        updated_by: userId,
        updated_at: nowIso,
      })
      .in('id', cleanRemoved);

    if (error) {
      throw new Error(
        `Gagal mengeluarkan invoice dari rekapan di Supabase: ${error.message}`
      );
    }
  }

  if (cleanAdded.length > 0) {
    const { error } = await supabase
      .from('invoices')
      .update({
        status_tagihan: statusLabel,
        updated_by: userId,
        updated_at: nowIso,
      })
      .in('id', cleanAdded);

    if (error) {
      throw new Error(
        `Gagal menambahkan invoice ke rekapan di Supabase: ${error.message}`
      );
    }
  }

  return {
    statusLabel,
    addedCount: cleanAdded.length,
    removedCount: cleanRemoved.length,
  };
}

export const APPS_SCRIPT_TEMPLATE = `function doGet() {
  var sheet = getOrCreateSheet_();
  var values = sheet.getDataRange().getValues();
  var headers = values[0] || [];
  var records = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue;
    var item = {};
    for (var c = 0; c < headers.length; c++) {
      item[headers[c]] = row[c];
    }
    records.push(item);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true, data: records }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body = JSON.parse(e.postData.contents || '{}');
  var sheet = getOrCreateSheet_();
  var headers = ensureHeaders_(sheet);

  if (body.action === 'save' && body.record) {
    var rec = body.record;
    var isEditMode = Boolean(body.isEdit);
    var targetRow = -1;
    if (isEditMode) {
      var data = sheet.getDataRange().getValues();
      var statusColIdx = headers.indexOf('statusTagihan');
      for (var i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(rec.id)) {
          targetRow = i + 1;
          if ((!rec.statusTagihan || rec.statusTagihan === '-') && statusColIdx >= 0 && data[i][statusColIdx]) {
            rec.statusTagihan = data[i][statusColIdx];
          }
          break;
        }
      }
    }
    var rowValues = headers.map(function (h) { return rec[h] !== undefined ? rec[h] : ''; });
    if (isEditMode && targetRow > 0) {
      sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true, id: rec.id, isEdit: isEditMode }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === 'mark_billed' && Array.isArray(body.ids)) {
    var statusText = 'Sudah direkap #' + String(body.tagihanNumber || '').replace(/^#+/, '').trim();
    var idMap = {};
    for (var k = 0; k < body.ids.length; k++) {
      idMap[String(body.ids[k])] = true;
    }
    var statusCol = headers.indexOf('statusTagihan') + 1;
    var allRows = sheet.getDataRange().getValues();
    for (var r = 1; r < allRows.length; r++) {
      if (idMap[String(allRows[r][0])]) {
        sheet.getRange(r + 1, statusCol).setValue(statusText);
      }
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true, statusTagihan: statusText }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === 'delete' && body.id) {
    var rows = sheet.getDataRange().getValues();
    for (var j = rows.length - 1; j >= 1; j--) {
      if (String(rows[j][0]) === String(body.id)) {
        sheet.deleteRow(j + 1);
        break;
      }
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Aksi tidak dikenali.' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function getHeaders_() {
  return ['id','savedAt','noInvoice','tanggalInvoice','klien','presetId','noPolisi','model','modelKendaraan','nomorSpo','noSpo','tanggalSpo','templateType','subTotalJasa','subTotalPart','grandTotal','statusTagihan','payloadJson'];
}

function ensureHeaders_(sheet) {
  var expected = getHeaders_();
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(expected);
    return expected;
  }
  var current = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  for (var i = 0; i < expected.length; i++) {
    if (current.indexOf(expected[i]) === -1) {
      current.push(expected[i]);
      sheet.getRange(1, current.length).setValue(expected[i]);
    }
  }
  return current;
}

function getOrCreateSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('ArsipInvoice') || ss.insertSheet('ArsipInvoice');
  ensureHeaders_(sheet);
  return sheet;
}`;
