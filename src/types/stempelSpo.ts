export interface StempelSpoItem {
  id: string;
  namaPart: string;
  jumlahPart: string;
  hargaSatuan: string;
  jumlah: string;
}

export interface StempelSpoData {
  noFaktur: string;
  noSpkPo: string;
  pemilik: string;
  alamat: string;
  merkType: string;
  noPolisi: string;
  items: StempelSpoItem[];
  ongkosKerjaKeterangan: string;
  ongkosKerjaJumlah: string;
  total: string;
  terbilang: string;
  tanggalJakarta: string;
}

export interface StempelSpoParseReport {
  data: StempelSpoData;
  matchedFields: string[];
  emptyFields: string[];
  warning?: string;
}
