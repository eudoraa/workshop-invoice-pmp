import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  Loader2,
  Move,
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
  getSpoStempFilename,
  getTandaTerimaFilename,
  parseOlxSpoForStempel,
  StempelDownloadFormat,
} from '../utils/spoStempelParser';
import {
  downloadSingleStampedSpoPageJpeg,
  downloadStampedSpoOutput,
  renderStampedSpoPdf,
  StampedSpoPage,
} from '../utils/spoStempRenderer';
import {
  generateAndDownloadTandaTerima,
  preloadStampPngDataUrl,
} from '../utils/stempelSpoPdfGenerator';
import { ScaledA4Preview } from './ScaledA4Preview';
import { StempelSpoPaperPreview } from './StempelSpoPaperPreview';

interface StempelSpoViewProps {
  onNotify?: (message: string) => void;
}

export const StempelSpoView: React.FC<StempelSpoViewProps> = ({ onNotify }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [data, setData] = useState<StempelSpoData>(() => createInitialStempelSpoData());
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [uploadedSpoBytes, setUploadedSpoBytes] = useState<Uint8Array | null>(null);
  const [stampedSpoPages, setStampedSpoPages] = useState<StampedSpoPage[]>([]);
  const [isRenderingSpoStemp, setIsRenderingSpoStemp] = useState<boolean>(false);
  const [stampOffsetXMm, setStampOffsetXMm] = useState<number>(0);
  const [stampOffsetYMm, setStampOffsetYMm] = useState<number>(0);

  const [parseReport, setParseReport] = useState<StempelSpoParseReport | null>(null);
  const [isReadingPdf, setIsReadingPdf] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const [downloadFormat, setDownloadFormat] = useState<StempelDownloadFormat>('pdf');
  const [isDownloadingTandaTerima, setIsDownloadingTandaTerima] = useState<boolean>(false);
  const [isDownloadingSpoStemp, setIsDownloadingSpoStemp] = useState<boolean>(false);
  const [previewTab, setPreviewTab] = useState<'TANDA_TERIMA' | 'SPO_STEMP'>('TANDA_TERIMA');
  const [previewScalePercent, setPreviewScalePercent] = useState<number>(100);
  const [mobileTab, setMobileTab] = useState<'FORM' | 'PREVIEW'>('FORM');

  const tandaTerimaFilename = getTandaTerimaFilename(data.noPolisi, downloadFormat);
  const spoStempFilename = getSpoStempFilename(data.noPolisi, downloadFormat);
  const hasSpoStemp = stampedSpoPages.length > 0;

  // Preload stamp PNG on mount so iOS Safari PDF downloads stay inside the immediate tap gesture
  useEffect(() => {
    preloadStampPngDataUrl().catch(() => {});
  }, []);

  // Render stamped SPO preview whenever uploaded PDF bytes or fine-tune offsets change
  useEffect(() => {
    if (!uploadedSpoBytes) {
      setStampedSpoPages([]);
      return;
    }
    let cancelled = false;
    setIsRenderingSpoStemp(true);

    renderStampedSpoPdf(uploadedSpoBytes, {
      scale: 2.4,
      offsetXMm: stampOffsetXMm,
      offsetYMm: stampOffsetYMm,
    })
      .then((res) => {
        if (!cancelled) {
          setStampedSpoPages(res.pages);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Gagal menempelkan stempel pada file PDF SPO.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsRenderingSpoStemp(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [uploadedSpoBytes, stampOffsetXMm, stampOffsetYMm]);

  const processPdfFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMessage('Mohon unggah file dokumen SPO dalam format PDF (.pdf).');
      return;
    }

    setSelectedFileName(file.name);
    setErrorMessage('');
    setParseReport(null);
    setStampOffsetXMm(0);
    setStampOffsetYMm(0);
    setIsReadingPdf(true);

    try {
      const arrayBuf = await file.arrayBuffer();
      setUploadedSpoBytes(new Uint8Array(arrayBuf));

      const rawText = await extractTextFromPdfFile(file);
      const report = parseOlxSpoForStempel(rawText);
      setData(report.data);
      setParseReport(report);
      if (report.warning) {
        setErrorMessage(report.warning);
      } else {
        onNotify?.(
          `SPO terbaca (${report.data.items.length} item). Tanda Terima & SPO Stemp siap diunduh.`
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
    setUploadedSpoBytes(null);
    setStampedSpoPages([]);
    setStampOffsetXMm(0);
    setStampOffsetYMm(0);
    setParseReport(null);
    setErrorMessage('');
    setPreviewTab('TANDA_TERIMA');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onNotify?.('Form Tanda Terima & SPO Stemp telah direset.');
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

  const handleDownloadTandaTerima = async () => {
    if (isDownloadingTandaTerima) return;
    setIsDownloadingTandaTerima(true);
    setErrorMessage('');
    try {
      const tandaName = await generateAndDownloadTandaTerima(data, downloadFormat);
      onNotify?.(`Mengunduh ${tandaName}`);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal membuat file Tanda Terima.'
      );
    } finally {
      setIsDownloadingTandaTerima(false);
    }
  };

  const handleDownloadSpoStemp = async () => {
    if (isDownloadingSpoStemp || !uploadedSpoBytes) return;
    setIsDownloadingSpoStemp(true);
    setErrorMessage('');
    try {
      let pagesToExport = stampedSpoPages;
      if (pagesToExport.length === 0) {
        const rendered = await renderStampedSpoPdf(uploadedSpoBytes, {
          scale: 2.4,
          offsetXMm: stampOffsetXMm,
          offsetYMm: stampOffsetYMm,
        });
        pagesToExport = rendered.pages;
        setStampedSpoPages(pagesToExport);
      }
      const result = await downloadStampedSpoOutput(
        pagesToExport,
        data.noPolisi,
        downloadFormat
      );
      if (result.cancelled) {
        return;
      }
      if (result.filenames.length > 0) {
        onNotify?.(
          result.usedNativeShare
            ? `Membuka menu simpan/bagikan ${result.filenames.length} halaman SPO Stemp (${downloadFormat.toUpperCase()}).`
            : `Mengunduh ${result.filenames.length > 1 ? `${result.filenames.length} halaman: ` : ''}${result.filenames.join(', ')}`
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal membuat file SPO Stemp.'
      );
    } finally {
      setIsDownloadingSpoStemp(false);
    }
  };

  return (
    <div className="space-y-5 max-w-[1520px] mx-auto" data-testid="stempel-spo-view">
      {/* Mobile Tab Switcher */}
      <div
        className="xl:hidden grid grid-cols-2 gap-2 p-1 rounded-xl bg-white border border-slate-200 shadow-xs"
        role="tablist"
        aria-label="Tampilan Mobile Buat Tanda Terima"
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
                  <span>Upload SPO OLXMobbi</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Otomatis membuat <strong>Tanda Terima</strong> &amp; menempel stempel pada{' '}
                  <strong>SPO Stemp</strong>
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
                  ? 'Membaca teks PDF SPO & menyiapkan stempel...'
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
              Informasi Tanda Terima &amp; Kendaraan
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

          {/* Card 4: Ongkos Kerja, Total & Terbilang */}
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

        {/* PANEL KANAN: Live Preview (2 Tab: Tanda Terima & SPO Stemp) + Dropdown Format & Download */}
        <div
          className={`min-w-0 xl:col-span-7 ${
            mobileTab === 'PREVIEW' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="bg-[#E8EDF3] rounded-2xl p-3 sm:p-4 border border-slate-200 space-y-3">
            {/* Top Bar: Preview Tabs + Format Dropdown + Download Button */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
              {/* 2 Tab Switch: Preview Tanda Terima vs Preview SPO Stemp */}
              <div
                className="inline-flex items-center p-1 rounded-xl bg-white border border-slate-200 shadow-2xs"
                role="tablist"
                aria-label="Pilih Pratinjau Dokumen"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'TANDA_TERIMA'}
                  onClick={() => setPreviewTab('TANDA_TERIMA')}
                  data-testid="preview-tab-tanda-terima"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    previewTab === 'TANDA_TERIMA'
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tanda Terima</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === 'SPO_STEMP'}
                  onClick={() => setPreviewTab('SPO_STEMP')}
                  data-testid="preview-tab-spo-stemp"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    previewTab === 'SPO_STEMP'
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Stamp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>SPO Stemp</span>
                  {hasSpoStemp && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        previewTab === 'SPO_STEMP'
                          ? 'bg-emerald-400/25 text-emerald-200'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      Siap
                    </span>
                  )}
                </button>
              </div>

              {/* Format Dropdown (PDF / JPEG) + Separate Download Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[42px] sm:min-h-0 bg-white border border-slate-300 rounded-lg">
                  <span className="text-[11px] font-medium text-slate-500">Format:</span>
                  <select
                    aria-label="Format Download"
                    data-testid="stempel-format-select"
                    value={downloadFormat}
                    onChange={(e) =>
                      setDownloadFormat(e.target.value === 'jpeg' ? 'jpeg' : 'pdf')
                    }
                    className="text-xs font-bold text-slate-900 bg-transparent cursor-pointer pr-1"
                  >
                    <option value="pdf">PDF (.pdf)</option>
                    <option value="jpeg">JPEG (.jpeg)</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={isDownloadingTandaTerima}
                  onClick={handleDownloadTandaTerima}
                  data-testid="download-tanda-terima-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                >
                  {isDownloadingTandaTerima ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isDownloadingTandaTerima
                      ? 'Menyiapkan...'
                      : `Download Tanda Terima`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!hasSpoStemp || isDownloadingSpoStemp || isRenderingSpoStemp}
                  onClick={handleDownloadSpoStemp}
                  title={
                    hasSpoStemp
                      ? `Download ${spoStempFilename}`
                      : 'Upload file PDF SPO terlebih dahulu untuk mengunduh SPO Stemp'
                  }
                  data-testid="download-spo-stemp-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isDownloadingSpoStemp || isRenderingSpoStemp ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isDownloadingSpoStemp
                      ? 'Menyiapkan...'
                      : stampedSpoPages.length > 1 && downloadFormat === 'jpeg'
                      ? `Download SPO Stemp (${stampedSpoPages.length} Hal)`
                      : 'Download SPO Stemp'}
                  </span>
                </button>
              </div>
            </div>

            {/* Output Filenames Strip */}
            <div className="px-2.5 py-2 rounded-xl bg-white/80 border border-slate-200 text-[11px] text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div className="font-mono truncate" title={tandaTerimaFilename}>
                <strong className="font-sans text-slate-800">Tanda Terima:</strong>{' '}
                {tandaTerimaFilename}
              </div>
              {hasSpoStemp ? (
                <div className="font-mono truncate text-emerald-800" title={spoStempFilename}>
                  <strong className="font-sans text-emerald-900">SPO Stemp:</strong>{' '}
                  {spoStempFilename}
                </div>
              ) : (
                <span className="text-slate-500 shrink-0">
                  {previewScalePercent}% · Upload SPO PDF untuk mengaktifkan Download SPO Stemp
                </span>
              )}
            </div>

            {/* Active Preview Canvas */}
            {previewTab === 'TANDA_TERIMA' ? (
              <ScaledA4Preview onScaleChange={setPreviewScalePercent}>
                <StempelSpoPaperPreview data={data} />
              </ScaledA4Preview>
            ) : (
              <div className="space-y-3" data-testid="spo-stemp-preview-panel">
                {isRenderingSpoStemp ? (
                  <div className="bg-white rounded-xl border border-slate-200 py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-600">
                    <Loader2 className="w-5 h-5 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                    <span>Menempelkan stempel &amp; tanda tangan pada PDF SPO...</span>
                  </div>
                ) : stampedSpoPages.length === 0 ? (
                  <div className="bg-white rounded-xl border border-dashed border-slate-300 py-16 px-6 text-center space-y-2">
                    <Stamp className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                    <div className="text-xs font-bold text-slate-800">
                      Belum Ada File PDF SPO yang Diunggah
                    </div>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Unggah file PDF SPO OLXMobbi di panel kiri untuk melihat pratinjau{' '}
                      <strong>SPO Stemp</strong> dengan stempel &amp; nama Adi Bram Suryana di
                      kolom Menyetujui.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Optional Fine-Tune Stamp Position Bar */}
                    <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                        <Move className="w-3.5 h-3.5 text-[#1E3A5F]" aria-hidden="true" />
                        <span>Geser Posisi Stempel (mm):</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-1.5">
                          <span>Kiri/Kanan</span>
                          <input
                            type="number"
                            step={1}
                            min={-30}
                            max={30}
                            value={stampOffsetXMm}
                            onChange={(e) => setStampOffsetXMm(Number(e.target.value) || 0)}
                            className="w-14 px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-300 rounded"
                          />
                        </label>
                        <label className="inline-flex items-center gap-1.5">
                          <span>Atas/Bawah</span>
                          <input
                            type="number"
                            step={1}
                            min={-30}
                            max={30}
                            value={stampOffsetYMm}
                            onChange={(e) => setStampOffsetYMm(Number(e.target.value) || 0)}
                            className="w-14 px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-300 rounded"
                          />
                        </label>
                        {(stampOffsetXMm !== 0 || stampOffsetYMm !== 0) && (
                          <button
                            type="button"
                            onClick={() => {
                              setStampOffsetXMm(0);
                              setStampOffsetYMm(0);
                            }}
                            className="text-xs font-semibold text-[#1E3A5F] hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      {stampedSpoPages.map((p) => (
                        <div
                          key={p.pageNumber}
                          className="bg-white rounded-sm shadow-md border border-slate-300 overflow-hidden"
                        >
                          {stampedSpoPages.length > 1 && (
                            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-700">
                                Halaman {p.pageNumber} dari {stampedSpoPages.length}
                                {p.pageNumber === stampedSpoPages.length ? ' (Dengan Stempel)' : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const name = downloadSingleStampedSpoPageJpeg(
                                    p,
                                    stampedSpoPages.length,
                                    data.noPolisi
                                  );
                                  onNotify?.(`Mengunduh ${name}`);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer"
                              >
                                <Download className="w-3 h-3" aria-hidden="true" />
                                <span>Download Hal {p.pageNumber} (JPEG)</span>
                              </button>
                            </div>
                          )}
                          <img
                            src={p.jpegDataUrl}
                            alt={`Pratinjau SPO Stemp Halaman ${p.pageNumber}`}
                            data-testid={`spo-stemp-page-img-${p.pageNumber}`}
                            className="w-full h-auto block"
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
