export type ClientPresetId = 'GOFLEET' | 'OLX';

export type ActivePage =
  | 'DASHBOARD'
  | 'INVOICE'
  | 'PKB'
  | 'BILLING'
  | 'STEMPEL_SPO'
  | 'ARCHIVE'
  | 'ADMIN_USERS'
  | 'PROFILE';

export type SheetsConnectionStatus = 'ok' | 'offline';

export type TemplateStyle = 'default' | 'newgen';

export interface LineItem {
  id: string;
  nama: string;
  hargaSatuan: number;
  qty: number;
}

export interface ClientPresetConfig {
  id: ClientPresetId;
  shortLabel: string;
  badgeText: string;
  namaKlien: string;
  alamatBaris1: string;
  alamatBaris2: string;
  kategoriPekerjaan: string;
  includeSpk: boolean;
  labelSubtotalSparepart: string;
  namaPenandatangan: string;
  jabatanPenandatangan: string;
}

export interface InvoiceData {
  presetId: ClientPresetId;
  noInv: string;
  noSpk: string;
  includeSpk: boolean;
  spkManualOverride: boolean;
  tglInv: string;
  tglInvIso: string;
  kategoriPekerjaan: string;
  hal: string;
  noPolisi: string;
  model: string;
  tahun: string;
  nomorSpo: string;
  tanggalSpo?: string;
  namaKlien: string;
  alamatBaris1: string;
  alamatBaris2: string;
  labelSubtotalSparepart: string;
  namaPenandatangan: string;
  jabatanPenandatangan: string;
  jasaList: LineItem[];
  sparepartList: LineItem[];
  enablePpn: boolean;
  ppnRate: number;
  enablePph: boolean;
  pphRate: number;
}

export interface PkbData {
  noPkb: string;
  pkbManualOverride: boolean;
  tanggalPkb: string;
  tanggalPkbIso: string;
  noPolisi: string;
  typeModel: string;
  km: string;
  jasaList: LineItem[];
  sparepartList: LineItem[];
}

export interface SpoExtractedItem {
  nama: string;
  hargaSatuan: number;
  qty: number;
}

export interface SpoExtractionResult {
  presetId: ClientPresetId | null;
  nomorSpo: string;
  tanggalSpoDmy: string;
  tanggalSpoIso: string;
  noPolisi: string;
  model: string;
  tahun: string;
  kmUnit: string;
  jenisService?: string;
  jasaList: SpoExtractedItem[];
  sparepartList: SpoExtractedItem[];
}

export interface SavedInvoicePayload {
  invoiceData: InvoiceData;
  templateType: TemplateStyle;
}

export interface SavedInvoiceRecord {
  id: string;
  savedAt: string;
  noInvoice: string;
  tanggalInvoice: string;
  klien: string;
  presetId: ClientPresetId;
  noPolisi: string;
  model: string;
  modelKendaraan: string;
  nomorSpo: string;
  noSpo: string;
  tanggalSpo: string;
  templateType: TemplateStyle;
  subTotalJasa: number;
  subTotalPart: number;
  grandTotal: number;
  statusTagihan: string;
  payloadJson: string;
}

