import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
  Plus,
  RotateCcw,
  Stamp,
  Trash2,
} from 'lucide-react';
import { StempelSpoData, StempelSpoItem, StempelSpoParseReport } from '../types/stempelSpo';
import { extractTextFromPdfFile } from '../utils/pdfReader';
import {
  createInitialStempelSpoData,
  createStempelSpoItem,
  getStempelSpoPdfFilename,
  parseOlxSpoForStempel,
} from '../utils/spoStempelParser';
import { generateAndDownloadStempelSpoPdf } from '../utils/stempelSpoPdfGenerator';
import { ScaledA4Preview } from './ScaledA4Preview';
import { StempelSpoPaperPreview } from './StempelSpoPaperPreview';

interface StempelSpoViewProps {
  onNotify?: (message: string) => void;
}

export const StempelSpoView: React.FC<StempelSpoViewProps> = ({ onNotify }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [data, setData] = useState<StempelSpoData>(() => createInitialStempelSpoData());
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [parseReport, setParseReport] = useState<StempelSpoParseReport | null>(null);
  const [isReadingPdf, setIsReadingPdf] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [previewScalePercent, setPreviewScalePercent] = useState<number>(100);
  const [mobileTab, setMobileTab] = useState<'FORM' | 'PREVIEW'>('FORM');

  const targetFilename = getStempelSpoPdfFilename(data.noPolisi);

  const processPdfFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMessage('Mohon unggah file dokumen SPO dalam format PDF (.pdf).');
      return;
    }

    setSelectedFileName(file.name);
    setErrorMessage('');
    setParseReport(null);
    setIsReadingPdf(true);

    try {
      const rawText = await extractTextFromPdfFile(file);
      const report = parseOlxSpoForStempel(rawText);
      setData(report.data);
      setParseReport(report);
      if (report.warning) {
        setErrorMessage(report.warning);
      } else {
        onNotify?.(
          `SPO berhasil dibaca (${report.data.items.length} item). Silakan periksa sebelum download PDF.`
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file PDF SPO. Anda tetap dapat mengisi formulir secara manual.'
      );
    } finally {
      setIsReadingPdf(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processPdfFile(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processPdfFile(file);
  };

  const handleReset = () => {
    setData(createInitialStempelSpoData());
    setSelectedFileName('');
    setParseReport(null);
    setErrorMessage('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onNotify?.('Form Stempel SPO telah direset.');
  };

  const handleUpdateField = <K extends keyof StempelSpoData>(
    key: K,
    value: StempelSpoData[K]
  ) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const handleAddItem = () => {
    setData((prev) => ({
      ...prev,
      items: [...prev.items, createStempelSpoItem('')],
    }));
  };

  const handleUpdateItem = (
    id: string,
    field: keyof Omit<StempelSpoItem, 'id'>,
    value: string
  ) => {
    setData((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      ),
    }));
  };

  const handleRemoveItem = (id: string) => {
    setData((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  };

  const handleDownloadPdf = async () => {
    if (isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      const savedName = await generateAndDownloadStempelSpoPdf(data);
      onNotify?.(`Mengunduh ${savedName}`);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal membuat file PDF Stempel SPO.'
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-5 max-w-[1520px] mx-auto" data-testid="stempel-spo-view">
      {/* Mobile Tab Switcher */}
      <div
        className="xl:hidden grid grid-cols-2 gap-2 p-1 rounded-xl bg-white border border-slate-200 shadow-xs"
        role="tablist"
        aria-label="Tampilan Mobile Stempel SPO"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'FORM'}
          onClick={() => setMobileTab('FORM')}
          className={`px-3 py-2.5 min-h-[44px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            mobileTab === 'FORM'
              ? 'bg-[#1E3A5F] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Upload &amp; Form Input
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'PREVIEW'}
          onClick={() => setMobileTab('PREVIEW')}
          className={`px-3 py-2.5 min-h-[44px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            mobileTab === 'PREVIEW'
              ? 'bg-[#1E3A5F] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Live Preview A4
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* PANEL KIRI: Upload SPO + Form Editable */}
        <div
          className={`min-w-0 xl:col-span-5 space-y-4 ${
            mobileTab === 'FORM' ? 'block' : 'hidden xl:block'
          }`}
        >
          {/* Card 1: Upload PDF SPO OLXMobbi */}
          <section className="pmp-card rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Stamp className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
                  <span>Upload Dokumen SPO OLXMobbi</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Khusus klien OLXMobbi · Parsing otomatis tanpa menyimpan ke Arsip/Cloud
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                data-testid="stempel-reset-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Reset Form</span>
              </button>
            </div>

            {/* Drag & Drop Upload Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                isDragging
                  ? 'border-[#1E3A5F] bg-blue-50/70'
                  : 'border-slate-300 bg-slate-50 hover:border-[#1E3A5F]/60'
              }`}
            >
              <input
                ref={fileInputRef}
                id="stempel-spo-file-input"
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileInputChange}
                data-testid="stempel-file-input"
                className="hidden"
              />
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-[#1E3A5F] flex items-center justify-center mx-auto mb-2.5 shadow-2xs">
                {isReadingPdf ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <FileUp className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <p className="text-xs font-semibold text-slate-800">
                {isReadingPdf
                  ? 'Membaca teks PDF SPO...'
                  : 'Tarik & lepas file PDF SPO OLXMobbi di sini'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                atau klik tombol di bawah untuk memilih file PDF
              </p>
              <label
                htmlFor="stempel-spo-file-input"
                className="mt-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] sm:min-h-0 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pilih File PDF SPO</span>
              </label>
              {selectedFileName && (
                <div
                  data-testid="stempel-selected-filename"
                  className="mt-3 text-[11px] font-mono text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-1.5 truncate"
                  title={selectedFileName}
                >
                  File: {selectedFileName}
                </div>
              )}
            </div>

            {/* Parse Status Indicators */}
            {parseReport && (
              <div
                data-testid="stempel-parse-status"
                className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs"
              >
                {parseReport.matchedFields.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 mr-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Terbaca:</span>
                    </span>
                    {parseReport.matchedFields.map((field) => (
                      <span
                        key={field}
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                      >
                        {field}
                      </span>
                    ))}
                  </div>
                )}

                {parseReport.emptyFields.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-800 mr-1">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                      <span>Kosong (cek manual):</span>
                    </span>
                    {parseReport.emptyFields.map((field) => (
                      <span
                        key={field}
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200"
                      >
                        {field}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                data-testid="stempel-error-banner"
                className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2 text-xs text-amber-950"
              >
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}
          </section>

          {/* Card 2: Data Header & Klien */}
          <section className="pmp-card rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Informasi Dokumen &amp; Kendaraan
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="stempel-no-faktur"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  No. Faktur (Opsional)
                </label>
                <input
                  id="stempel-no-faktur"
                  type="text"
                  value={data.noFaktur}
                  onChange={(e) => handleUpdateField('noFaktur', e.target.value)}
                  placeholder="Default kosong"
                  data-testid="stempel-input-no-faktur"
                  className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label
                  htmlFor="stempel-no-spk-po"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  No. SPK/PO (Opsional)
                </label>
                <input
                  id="stempel-no-spk-po"
                  type="text"
                  value={data.noSpkPo}
                  onChange={(e) => handleUpdateField('noSpkPo', e.target.value)}
                  placeholder="Default kosong"
                  data-testid="stempel-input-no-spk-po"
                  className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label
                  htmlFor="stempel-pemilik"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Pemilik (Cabang OLXMobbi)
                </label>
                <input
                  id="stempel-pemilik"
                  type="text"
                  value={data.pemilik}
                  onChange={(e) => handleUpdateField('pemilik', e.target.value.toUpperCase())}
                  placeholder="Contoh: OLX MOBBI BUARAN"
                  data-testid="stempel-input-pemilik"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label
                  htmlFor="stempel-no-polisi"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  No. Polisi
                </label>
                <input
                  id="stempel-no-polisi"
                  type="text"
                  value={data.noPolisi}
                  onChange={(e) => handleUpdateField('noPolisi', e.target.value.toUpperCase())}
                  placeholder="Contoh: B1643VOZ"
                  data-testid="stempel-input-no-polisi"
                  className="w-full px-3 py-2 text-xs font-mono font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="stempel-alamat"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Alamat Cabang
                </label>
                <input
                  id="stempel-alamat"
                  type="text"
                  value={data.alamat}
                  onChange={(e) => handleUpdateField('alamat', e.target.value.toUpperCase())}
                  placeholder="Contoh: JL. RADIN INTEN II NO. 1"
                  data-testid="stempel-input-alamat"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label
                  htmlFor="stempel-merk-type"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Merk/Type
                </label>
                <input
                  id="stempel-merk-type"
                  type="text"
                  value={data.merkType}
                  onChange={(e) => handleUpdateField('merkType', e.target.value.toUpperCase())}
                  placeholder="Contoh: WULING ALMAZ"
                  data-testid="stempel-input-merk-type"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label
                  htmlFor="stempel-tanggal-jakarta"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Tanggal setelah &quot;Jakarta,&quot; (Opsional)
                </label>
                <input
                  id="stempel-tanggal-jakarta"
                  type="text"
                  value={data.tanggalJakarta}
                  onChange={(e) => handleUpdateField('tanggalJakarta', e.target.value)}
                  placeholder="Kosongkan agar tercetak Jakarta,"
                  data-testid="stempel-input-tanggal"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>
            </div>
          </section>

          {/* Card 3: Daftar NAMA PART (Sparepart + Jasa) */}
          <section className="pmp-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Daftar NAMA PART ({data.items.length} Baris)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Kolom angka default kosong. Paraf S selalu berada di lapisan paling atas.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddItem}
                data-testid="stempel-add-item-btn"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah Baris</span>
              </button>
            </div>

            {data.items.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                Belum ada item. Unggah file PDF SPO OLXMobbi atau klik &quot;Tambah Baris&quot;.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.items.map((item, idx) => (
                  <div
                    key={item.id}
                    data-testid={`stempel-form-item-${idx}`}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-slate-600">
                        Baris #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        aria-label={`Hapus baris ${idx + 1}`}
                        className="p-1 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={item.namaPart}
                      onChange={(e) =>
                        handleUpdateItem(item.id, 'namaPart', e.target.value.toUpperCase())
                      }
                      placeholder="NAMA PART / PEKERJAAN"
                      data-testid={`stempel-item-nama-${idx}`}
                      className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:border-[#1E3A5F]"
                    />

                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={item.jumlahPart}
                        onChange={(e) =>
                          handleUpdateItem(item.id, 'jumlahPart', e.target.value)
                        }
                        placeholder="Jumlah Part"
                        data-testid={`stempel-item-qty-${idx}`}
                        className="w-full px-2.5 py-1.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:border-[#1E3A5F]"
                      />
                      <input
                        type="text"
                        value={item.hargaSatuan}
                        onChange={(e) =>
                          handleUpdateItem(item.id, 'hargaSatuan', e.target.value)
                        }
                        placeholder="Harga Satuan"
                        data-testid={`stempel-item-harga-${idx}`}
                        className="w-full px-2.5 py-1.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:border-[#1E3A5F]"
                      />
                      <input
                        type="text"
                        value={item.jumlah}
                        onChange={(e) =>
                          handleUpdateItem(item.id, 'jumlah', e.target.value)
                        }
                        placeholder="Jumlah (Rp.)"
                        data-testid={`stempel-item-jumlah-${idx}`}
                        className="w-full px-2.5 py-1.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:border-[#1E3A5F]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Card 4: Ongkos Kerja, Total & Terbilang (Semua Opsional / Default Kosong) */}
          <section className="pmp-card rounded-2xl p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Ongkos Kerja, Total &amp; Terbilang (Opsional)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="stempel-ongkos-ket"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Keterangan Ongkos Kerja
                </label>
                <input
                  id="stempel-ongkos-ket"
                  type="text"
                  value={data.ongkosKerjaKeterangan}
                  onChange={(e) =>
                    handleUpdateField('ongkosKerjaKeterangan', e.target.value.toUpperCase())
                  }
                  placeholder="Default kosong"
                  data-testid="stempel-input-ongkos-ket"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label
                  htmlFor="stempel-ongkos-jml"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nominal Ongkos
                </label>
                <input
                  id="stempel-ongkos-jml"
                  type="text"
                  value={data.ongkosKerjaJumlah}
                  onChange={(e) => handleUpdateField('ongkosKerjaJumlah', e.target.value)}
                  placeholder="Default kosong"
                  data-testid="stempel-input-ongkos-jml"
                  className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div>
                <label
                  htmlFor="stempel-total"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  TOTAL
                </label>
                <input
                  id="stempel-total"
                  type="text"
                  value={data.total}
                  onChange={(e) => handleUpdateField('total', e.target.value)}
                  placeholder="Default kosong"
                  data-testid="stempel-input-total"
                  className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="stempel-terbilang"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Terbilang
                </label>
                <input
                  id="stempel-terbilang"
                  type="text"
                  value={data.terbilang}
                  onChange={(e) =>
                    handleUpdateField('terbilang', e.target.value.toUpperCase())
                  }
                  placeholder="Default kosong"
                  data-testid="stempel-input-terbilang"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-[#1E3A5F]"
                />
              </div>
            </div>
          </section>
        </div>

        {/* PANEL KANAN: Live Preview Kertas A4 + Download PDF */}
        <div
          className={`min-w-0 xl:col-span-7 ${
            mobileTab === 'PREVIEW' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="bg-[#E8EDF3] rounded-2xl p-3 sm:p-4 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">
                  Live Preview A4 — Stempel SPO OLXMobbi
                </div>
                <div
                  className="text-[11px] font-mono text-slate-600 truncate tabular-nums"
                  title={targetFilename}
                >
                  {targetFilename} · {previewScalePercent}% · 210mm × 297mm
                </div>
              </div>

              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={handleDownloadPdf}
                data-testid="stempel-download-pdf-btn"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {isDownloadingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{isDownloadingPdf ? 'Membuat PDF...' : 'Download PDF'}</span>
              </button>
            </div>

            <ScaledA4Preview onScaleChange={setPreviewScalePercent}>
              <StempelSpoPaperPreview data={data} />
            </ScaledA4Preview>
          </div>
        </div>
      </div>
    </div>
  );
};
