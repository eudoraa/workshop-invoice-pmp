import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileUp,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { StempelSpoData, StempelSpoItem } from '../../types/stempelSpo';
import { extractTextFromPdfFile } from '../../utils/pdfReader';
import {
  createInitialStempelSpoData,
  createStempelSpoItem,
  parseOlxSpoForStempel,
  StempelDownloadFormat,
} from '../../utils/spoStempelParser';
import {
  downloadStampedSpoOutput,
  renderStampedSpoPdf,
  StampedSpoPage,
} from '../../utils/spoStempRenderer';
import { generateAndDownloadTandaTerima } from '../../utils/stempelSpoPdfGenerator';
import { ScaledA4Preview } from '../ScaledA4Preview';
import { StempelSpoPaperPreview } from '../StempelSpoPaperPreview';
import { SlidingSegmentedTabs, SwipeableDualPane } from './MobilePrimitives';

interface MobileStempelSpoEditorProps {
  onNotify: (msg: string) => void;
}

export const MobileStempelSpoEditor: React.FC<MobileStempelSpoEditorProps> = ({
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activePane, setActivePane] = useState<0 | 1>(0);
  const [data, setData] = useState<StempelSpoData>(() => createInitialStempelSpoData());
  const [selectedFileName, setSelectedFileName] = useState('');
  const [uploadedSpoBytes, setUploadedSpoBytes] = useState<Uint8Array | null>(null);
  const [stampedSpoPages, setStampedSpoPages] = useState<StampedSpoPage[]>([]);
  const [isReadingPdf, setIsReadingPdf] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [downloadFormat, setDownloadFormat] = useState<StempelDownloadFormat>('pdf');
  const [previewTab, setPreviewTab] = useState<0 | 1>(0); // 0 = TANDA_TERIMA, 1 = SPO_STEMP
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);

  useEffect(() => {
    if (!uploadedSpoBytes) {
      setStampedSpoPages([]);
      return;
    }
    let cancelled = false;
    renderStampedSpoPdf(uploadedSpoBytes, { scale: 2.4, offsetXMm: 0, offsetYMm: 0 })
      .then((res) => {
        if (!cancelled) setStampedSpoPages(res.pages);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Gagal menempelkan stempel pada file PDF SPO.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [uploadedSpoBytes]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMessage('Mohon unggah file dokumen SPO dalam format PDF (.pdf).');
      return;
    }
    setSelectedFileName(file.name);
    setErrorMessage('');
    setIsReadingPdf(true);
    try {
      const buf = await file.arrayBuffer();
      setUploadedSpoBytes(new Uint8Array(buf));
      const rawText = await extractTextFromPdfFile(file);
      const report = parseOlxSpoForStempel(rawText);
      setData(report.data);
      if (report.warning) {
        setErrorMessage(report.warning);
      } else {
        onNotify(`SPO terbaca (${report.data.items.length} item). Siap diunduh.`);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal membaca file PDF SPO.'
      );
    } finally {
      setIsReadingPdf(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReset = () => {
    setData(createInitialStempelSpoData());
    setSelectedFileName('');
    setUploadedSpoBytes(null);
    setStampedSpoPages([]);
    setErrorMessage('');
    onNotify('Form Tanda Terima & SPO Stemp direset.');
  };

  const updateField = <K extends keyof StempelSpoData>(k: K, v: StempelSpoData[K]) =>
    setData((prev) => ({ ...prev, [k]: v }));

  const updateItem = (id: string, field: keyof Omit<StempelSpoItem, 'id'>, value: string) =>
    setData((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, [field]: value } : it)),
    }));

  const handleDownloadAll = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setErrorMessage('');
    try {
      const tandaName = await generateAndDownloadTandaTerima(data, downloadFormat);
      let spoNames: string[] = [];
      if (uploadedSpoBytes) {
        let pages = stampedSpoPages;
        if (pages.length === 0) {
          const rendered = await renderStampedSpoPdf(uploadedSpoBytes, {
            scale: 2.4,
            offsetXMm: 0,
            offsetYMm: 0,
          });
          pages = rendered.pages;
          setStampedSpoPages(pages);
        }
        await new Promise((r) => window.setTimeout(r, 300));
        const res = await downloadStampedSpoOutput(pages, data.noPolisi, downloadFormat);
        spoNames = res.filenames;
      }
      setDownloadDone(true);
      onNotify(
        spoNames.length > 0
          ? `Mengunduh ${tandaName} & ${spoNames[0]}`
          : `Mengunduh ${tandaName}`
      );
      window.setTimeout(() => setDownloadDone(false), 1400);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal membuat file.');
    } finally {
      setIsDownloading(false);
    }
  };

  const formPane = (
    <div className="space-y-3 pb-24">
      {/* Upload SPO PDF with Scan Beam */}
      <section className="m-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold" style={{ color: 'var(--m-text-primary)' }}>
              Upload PDF SPO OLXMobbi
            </h2>
            <p className="text-[11.5px]" style={{ color: 'var(--m-text-muted)' }}>
              Otomatis buat Tanda Terima &amp; SPO Stemp
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="p-2 rounded-xl"
            aria-label="Reset form Tanda Terima"
            style={{ backgroundColor: 'var(--m-bg-subtle)', color: 'var(--m-text-secondary)' }}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          id="mobile-stempel-file-input"
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleFileChange}
          className="hidden"
        />

        <label
          htmlFor="mobile-stempel-file-input"
          className="relative overflow-hidden block rounded-2xl border-2 border-dashed p-5 text-center cursor-pointer"
          style={{
            borderColor: 'var(--m-border-strong)',
            backgroundColor: 'var(--m-bg-subtle)',
          }}
        >
          {isReadingPdf && <span className="m-scan-beam" aria-hidden="true" />}
          <div className="flex flex-col items-center gap-2">
            {isReadingPdf ? (
              <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--m-accent-text)' }} />
            ) : (
              <FileUp className="w-6 h-6" style={{ color: 'var(--m-accent-text)' }} />
            )}
            <span className="text-xs font-bold" style={{ color: 'var(--m-text-primary)' }}>
              {isReadingPdf ? 'Membaca PDF SPO & menyiapkan stempel...' : 'Pilih File PDF SPO OLXMobbi'}
            </span>
            {selectedFileName && (
              <span
                className="text-[11px] font-mono px-2.5 py-1 rounded-lg max-w-full truncate"
                style={{ backgroundColor: 'var(--m-bg-surface)', color: 'var(--m-text-secondary)' }}
              >
                {selectedFileName}
              </span>
            )}
          </div>
        </label>

        {errorMessage && (
          <div
            role="alert"
            className="p-3 rounded-xl text-xs flex items-start gap-2"
            style={{ backgroundColor: 'var(--m-badge-warning-bg)', color: 'var(--m-badge-warning-text)' }}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}
      </section>

      {/* Kendaraan & Pemilik */}
      <section className="m-card p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11.5px] font-semibold mb-1" style={{ color: 'var(--m-text-secondary)' }}>
              Pemilik (Cabang)
            </label>
            <input
              type="text"
              value={data.pemilik}
              onChange={(e) => updateField('pemilik', e.target.value.toUpperCase())}
              placeholder="OLX MOBBI BUARAN"
              className="w-full min-h-[42px] px-3 rounded-xl text-xs outline-none"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-hairline)',
                color: 'var(--m-text-primary)',
              }}
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-semibold mb-1" style={{ color: 'var(--m-text-secondary)' }}>
              No. Polisi
            </label>
            <input
              type="text"
              value={data.noPolisi}
              onChange={(e) => updateField('noPolisi', e.target.value.toUpperCase())}
              placeholder="B1643VOZ"
              className="w-full min-h-[42px] px-3 rounded-xl text-xs font-mono font-bold outline-none"
              style={{
                backgroundColor: 'var(--m-bg-subtle)',
                border: '1px solid var(--m-border-hairline)',
                color: 'var(--m-text-primary)',
              }}
            />
          </div>
        </div>

        <div>
          <label className="block text-[11.5px] font-semibold mb-1" style={{ color: 'var(--m-text-secondary)' }}>
            Merk / Type
          </label>
          <input
            type="text"
            value={data.merkType}
            onChange={(e) => updateField('merkType', e.target.value.toUpperCase())}
            placeholder="WULING ALMAZ"
            className="w-full min-h-[42px] px-3 rounded-xl text-xs outline-none"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              border: '1px solid var(--m-border-hairline)',
              color: 'var(--m-text-primary)',
            }}
          />
        </div>

        <div>
          <label className="block text-[11.5px] font-semibold mb-1" style={{ color: 'var(--m-text-secondary)' }}>
            Alamat Cabang
          </label>
          <input
            type="text"
            value={data.alamat}
            onChange={(e) => updateField('alamat', e.target.value.toUpperCase())}
            className="w-full min-h-[42px] px-3 rounded-xl text-xs outline-none"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              border: '1px solid var(--m-border-hairline)',
              color: 'var(--m-text-primary)',
            }}
          />
        </div>
      </section>

      {/* Daftar Item */}
      <section className="m-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold" style={{ color: 'var(--m-text-primary)' }}>
            Daftar Nama Part ({data.items.length})
          </span>
          <button
            type="button"
            onClick={() =>
              setData((prev) => ({ ...prev, items: [...prev.items, createStempelSpoItem('')] }))
            }
            className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1"
            style={{
              backgroundColor: 'var(--m-accent-primary)',
              color: 'var(--m-accent-on-primary)',
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>

        <div className="space-y-2">
          {data.items.map((item, idx) => (
            <div
              key={item.id}
              className="p-2.5 rounded-xl flex items-center gap-2"
              style={{ backgroundColor: 'var(--m-bg-subtle)' }}
            >
              <input
                type="text"
                value={item.namaPart}
                onChange={(e) => updateItem(item.id, 'namaPart', e.target.value.toUpperCase())}
                placeholder={`Item #${idx + 1}`}
                className="flex-1 min-h-[38px] px-2.5 rounded-lg text-xs outline-none"
                style={{
                  backgroundColor: 'var(--m-bg-surface)',
                  border: '1px solid var(--m-border-hairline)',
                  color: 'var(--m-text-primary)',
                }}
              />
              <button
                type="button"
                aria-label={`Hapus baris ${idx + 1}`}
                onClick={() =>
                  setData((prev) => ({
                    ...prev,
                    items: prev.items.filter((x) => x.id !== item.id),
                  }))
                }
                className="p-2 rounded-lg text-red-500"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  const previewPane = (
    <div className="space-y-3 pb-24">
      <SlidingSegmentedTabs
        leftLabel="Tanda Terima"
        rightLabel={stampedSpoPages.length > 0 ? 'SPO Stemp (Siap)' : 'SPO Stemp'}
        activeIndex={previewTab}
        onChange={setPreviewTab}
        ariaLabel="Pilih pratinjau Tanda Terima atau SPO Stemp"
        compact
      />

      <div className="m-card p-3">
        {previewTab === 0 ? (
          <div className="print-paper-surface rounded-xl overflow-hidden">
            <ScaledA4Preview>
              <StempelSpoPaperPreview data={data} />
            </ScaledA4Preview>
          </div>
        ) : stampedSpoPages.length > 0 ? (
          <div className="space-y-3">
            {stampedSpoPages.map((pg) => (
              <div key={pg.pageNumber} className="print-paper-surface rounded-xl overflow-hidden p-1">
                <img
                  src={pg.jpegDataUrl}
                  alt={`SPO Stemp halaman ${pg.pageNumber}`}
                  className="w-full h-auto block rounded-lg"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="py-10 text-center text-xs" style={{ color: 'var(--m-text-muted)' }}>
            Unggah file PDF SPO OLXMobbi di panel Isi Data untuk melihat preview SPO Stemp.
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-3 m-view-enter" data-testid="mobile-stempel-editor">
      <div className="pt-1">
        <h1 className="text-[20px] font-bold tracking-tight" style={{ color: 'var(--m-text-primary)' }}>
          Tanda Terima &amp; SPO Stemp
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--m-text-muted)' }}>
          Khusus mitra OLXMobbi
        </p>
      </div>

      <SwipeableDualPane
        activePane={activePane}
        onPaneChange={setActivePane}
        leftLabel="Isi Data"
        rightLabel="Preview A4"
        leftPane={formPane}
        rightPane={previewPane}
      />

      {/* Thumb-friendly Sticky Bottom Action Bar */}
      <div
        className="fixed left-0 right-0 z-30 px-4 py-3 m-sticky-action-bar"
        style={{ bottom: 'calc(66px + env(safe-area-inset-bottom))' }}
      >
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2.5">
          <select
            aria-label="Format download"
            value={downloadFormat}
            onChange={(e) => setDownloadFormat(e.target.value as StempelDownloadFormat)}
            className="min-h-[42px] px-3 rounded-xl text-xs font-bold outline-none"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              border: '1px solid var(--m-border-strong)',
              color: 'var(--m-text-primary)',
            }}
          >
            <option value="pdf">PDF</option>
            <option value="jpeg">JPEG</option>
          </select>

          <button
            type="button"
            disabled={isDownloading}
            onClick={handleDownloadAll}
            className="flex-1 min-h-[44px] rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            style={{
              backgroundColor: downloadDone ? '#16A34A' : 'var(--m-accent-primary)',
              color: '#FFFFFF',
            }}
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : downloadDone ? (
              <Check className="w-4 h-4" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {isDownloading
                ? 'Menyiapkan...'
                : downloadDone
                ? 'Berhasil Diunduh'
                : uploadedSpoBytes
                ? `Download Tanda Terima + SPO (${downloadFormat.toUpperCase()})`
                : `Download Tanda Terima (${downloadFormat.toUpperCase()})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
