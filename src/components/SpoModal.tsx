import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SpoExtractedItem, SpoExtractionResult } from '../types/invoice';
import { dmyToIso, formatCurrencyComma } from '../utils/invoiceLogic';
import { extractTextFromPdfFile, fileToBase64 } from '../utils/pdfReader';
import {
  applyChSuffixToJasaList,
  parseSpoTextLocally,
  sanitizeOlxItemDescription,
} from '../utils/spoParser';
import { getCurrentAccessToken } from '../utils/authService';

interface SpoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyExtraction: (extracted: SpoExtractionResult) => void;
  invoiceYear?: string;
}

/**
 * Modal "Ekstraksi Otomatis Dokumen SPO / PO"
 * Strictly adheres to rules:
 * - No word "Contoh" anywhere in this modal
 * - No hardcoded fallback data
 * - Resets state cleanly on open/close/file change using useRef on <input type="file">
 */
export const SpoModal: React.FC<SpoModalProps> = ({
  isOpen,
  onClose,
  onApplyExtraction,
  invoiceYear = '',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [fileBase64, setFileBase64] = useState<string>('');
  const [fileMimeType, setFileMimeType] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [parsedResult, setParsedResult] = useState<SpoExtractionResult | null>(null);
  const [isReadingPdf, setIsReadingPdf] = useState<boolean>(false);
  const [isExtractingAi, setIsExtractingAi] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const resetModalState = () => {
    setSelectedFileName('');
    setFileBase64('');
    setFileMimeType('');
    setRawText('');
    setParsedResult(null);
    setIsReadingPdf(false);
    setIsExtractingAi(false);
    setErrorMessage('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (isOpen) {
      resetModalState();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isReadingPdf && !isExtractingAi) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isReadingPdf, isExtractingAi, onClose]);

  if (!isOpen) return null;

  const runGeminiExtraction = async (
    textToProcess: string,
    b64Data: string,
    mime: string
  ) => {
    setIsExtractingAi(true);
    setErrorMessage('');
    try {
      const accessToken = await getCurrentAccessToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }
      const response = await fetch('/api/extract-spo', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          rawText: textToProcess,
          fileBase64: b64Data || undefined,
          mimeType: mime || undefined,
        }),
      });
      const payload = await response.json();
      if (!response.ok || payload.error) {
        throw new Error(payload.error || 'Gagal mengekstrak dokumen menggunakan AI.');
      }
      if (payload.result) {
        const aiRes = payload.result;
        const tanggalDmy = typeof aiRes.tanggalSpo === 'string' ? aiRes.tanggalSpo : '';
        const detectedPreset =
          aiRes.presetId === 'GOFLEET' || aiRes.presetId === 'OLX'
            ? aiRes.presetId
            : null;
        const jenisService =
          typeof aiRes.jenisService === 'string'
            ? aiRes.jenisService.replace(/\s+/g, ' ').trim()
            : '';

        const shouldSanitizeOlx = detectedPreset !== 'GOFLEET';
        const normalizeItems = (rawItems: unknown): SpoExtractedItem[] => {
          if (!Array.isArray(rawItems)) return [];
          return rawItems
            .map((item) => {
              const obj = item as Partial<SpoExtractedItem>;
              const rawName = String(obj.nama || '').replace(/\s+/g, ' ').trim();
              const cleanName = shouldSanitizeOlx
                ? sanitizeOlxItemDescription(rawName)
                : rawName;
              return {
                nama: cleanName,
                hargaSatuan: Math.max(0, Math.round(Number(obj.hargaSatuan) || 0)),
                qty: Math.max(1, Math.round(Number(obj.qty) || 1)),
              };
            })
            .filter((item) => item.nama.length > 0);
        };

        const rawJasaList = normalizeItems(aiRes.jasaList);
        const jasaList =
          detectedPreset === 'GOFLEET'
            ? applyChSuffixToJasaList(rawJasaList, jenisService)
            : rawJasaList;
        const sparepartList = normalizeItems(aiRes.sparepartList);

        setParsedResult({
          presetId: detectedPreset,
          nomorSpo: aiRes.nomorSpo || '',
          tanggalSpoDmy: tanggalDmy,
          tanggalSpoIso: dmyToIso(tanggalDmy),
          noPolisi: aiRes.noPolisi || '',
          model: aiRes.model || '',
          tahun: '',
          kmUnit: aiRes.kmUnit ? String(aiRes.kmUnit).replace(/[.,\s]/g, '') : '',
          jenisService,
          jasaList,
          sparepartList,
        });
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mengekstrak dengan Gemini API.';
      setErrorMessage(msg);
    } finally {
      setIsExtractingAi(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Clean previous state immediately before reading new file
    setSelectedFileName(file.name);
    setFileBase64('');
    setFileMimeType(file.type || 'application/pdf');
    setRawText('');
    setParsedResult(null);
    setErrorMessage('');

    try {
      setIsReadingPdf(true);
      const b64 = await fileToBase64(file);
      setFileBase64(b64);

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const extractedText = await extractTextFromPdfFile(file);
        setRawText(extractedText);

        const localParsed = parseSpoTextLocally(extractedText);
        const hasLocalItems =
          localParsed.jasaList.length > 0 || localParsed.sparepartList.length > 0;

        if (hasLocalItems || localParsed.nomorSpo || localParsed.noPolisi) {
          setParsedResult(localParsed);
        }

        // Automatically invoke Gemini API fallback if local parser finds no line items
        if (!hasLocalItems) {
          setIsReadingPdf(false);
          await runGeminiExtraction(extractedText, b64, 'application/pdf');
          return;
        }
      } else {
        // Image/scan uploaded: immediately extract using multimodal Gemini API
        setIsReadingPdf(false);
        await runGeminiExtraction('', b64, file.type || 'image/png');
        return;
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca file dokumen SPO/PO.';
      setErrorMessage(msg);
    } finally {
      setIsReadingPdf(false);
    }
  };

  const handleRawTextChange = (newText: string) => {
    setRawText(newText);
    setErrorMessage('');
    if (!newText.trim()) {
      setParsedResult(null);
      return;
    }
    const localParsed = parseSpoTextLocally(newText);
    setParsedResult(localParsed);
  };

  const handleApply = () => {
    if (!parsedResult) return;
    onApplyExtraction(parsedResult);
    onClose();
  };

  const hasValidExtraction =
    parsedResult &&
    (parsedResult.nomorSpo ||
      parsedResult.noPolisi ||
      parsedResult.jasaList.length > 0 ||
      parsedResult.sparepartList.length > 0);

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#213448]/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spo-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#547792]/30 shadow-2xl w-full max-w-3xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-[#1B2B3C] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#EAE0CF]" aria-hidden="true" />
            <h2 id="spo-modal-title" className="text-base font-bold">
              Ekstraksi Otomatis Dokumen SPO / PO
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Modal Ekstraksi SPO"
            className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center rounded-lg text-[#B7CDD9] hover:text-white hover:bg-white/10 transition-colors duration-200 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* File Upload Dropzone */}
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-dashed border-[#547792]/50 hover:border-[#213448] transition-colors duration-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#EAE0CF] text-[#213448] flex items-center justify-center shrink-0">
                <FileUp className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#213448]">
                  Unggah File PDF atau Gambar SPO / PO
                </div>
                <p className="text-xs text-[#3E5C73] mt-0.5">
                  Mendukung format dokumen SPO GoFleet (PT Solusi Mobilitas Bangsa) &
                  SPO OLXMobbi (PT. Serasi Mitra Mobil)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,image/*"
                onChange={handleFileChange}
                className="hidden"
                id="spo-file-upload"
              />
              <label
                htmlFor="spo-file-upload"
                className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] rounded-lg cursor-pointer transition-colors whitespace-nowrap"
              >
                Pilih File SPO
              </label>
              {(selectedFileName || rawText) && (
                <button
                  type="button"
                  onClick={resetModalState}
                  aria-label="Bersihkan File SPO"
                  className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-[#3E5C73] hover:text-red-700 hover:bg-red-50 rounded-lg border border-[#547792]/45 transition-colors cursor-pointer"
                  title="Bersihkan File & Teks"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {selectedFileName && (
            <div className="flex items-center justify-between px-3.5 py-2 rounded-lg bg-[#EAE0CF]/55 border border-[#547792]/40 text-xs text-[#213448]">
              <span className="font-medium truncate">
                File terpilih: <strong>{selectedFileName}</strong>
              </span>
              {(isReadingPdf || isExtractingAi) && (
                <span className="inline-flex items-center gap-1.5 text-[#3E5C73] font-semibold">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  {isReadingPdf ? 'Membaca baris PDF...' : 'Mengekstrak dengan AI...'}
                </span>
              )}
            </div>
          )}

          {/* Raw Text Area for Instant Local Parsing or Inspection */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="spo-raw-textarea"
                className="text-xs font-semibold text-[#213448]"
              >
                Teks Dokumen SPO / PO (Otomatis dari PDF atau Tempel Teks SPO)
              </label>
              <button
                type="button"
                disabled={isExtractingAi || (!rawText.trim() && !fileBase64)}
                onClick={() => runGeminiExtraction(rawText, fileBase64, fileMimeType)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 sm:py-1 text-xs font-semibold text-[#213448] bg-[#94B4C1]/25 hover:bg-[#94B4C1]/40 border border-[#547792]/45 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
              >
                {isExtractingAi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Ekstrak Cerdas AI</span>
              </button>
            </div>
            <textarea
              id="spo-raw-textarea"
              rows={5}
              value={rawText}
              onChange={(e) => handleRawTextChange(e.target.value)}
              placeholder="Tempelkan teks dari dokumen SPO GoFleet atau OLXMobbi di sini, atau unggah file PDF di atas..."
              className="w-full p-3 text-xs font-mono text-[#213448] bg-[#F7F5F0] border border-[#547792]/50 rounded-lg focus:bg-white focus:border-[#547792] focus:ring-2 focus:ring-[#547792]/40"
            />
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Preview Hasil Pembacaan SPO */}
          {hasValidExtraction && parsedResult && (
            <div
              className="p-4 rounded-xl bg-[#F7F5F0] border border-[#547792]/40 space-y-4"
              data-testid="spo-extraction-preview"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE0CF] pb-2.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span className="text-xs font-bold text-[#213448]">
                    Hasil Pembacaan Dokumen SPO
                  </span>
                </div>
                <span className="text-xs font-semibold text-[#3E5C73]">
                  Preset Terdeteksi:{' '}
                  {parsedResult.presetId === 'GOFLEET'
                    ? 'SOLUSI MOBILITAS BANGSA (GoFleet)'
                    : parsedResult.presetId === 'OLX'
                    ? 'PT. SERASI MITRA MOBIL - OLXMOBBI'
                    : 'Belum Terdeteksi'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 bg-white rounded-lg border border-[#547792]/35">
                  <div className="text-[11px] text-[#3E5C73]">No. Polisi</div>
                  <div className="font-bold text-[#213448] mt-0.5">
                    {parsedResult.noPolisi || '-'}
                  </div>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-[#547792]/35">
                  <div className="text-[11px] text-[#3E5C73]">Model Kendaraan</div>
                  <div className="font-bold text-[#213448] mt-0.5">
                    {parsedResult.model || '-'}
                  </div>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-[#547792]/35">
                  <div className="text-[11px] text-[#3E5C73]">Tahun</div>
                  <div className="font-bold text-[#213448] mt-0.5">
                    {invoiceYear || '(Ikuti Tahun Invoice)'}
                  </div>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-[#547792]/35">
                  <div className="text-[11px] text-[#3E5C73]">Nomor SPO</div>
                  <div className="font-bold text-[#213448] mt-0.5 break-all">
                    {parsedResult.nomorSpo || '-'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {/* Jasa Preview */}
                <div className="p-3 bg-white rounded-lg border border-[#547792]/35">
                  <div className="font-bold text-[#213448] mb-2">
                    List Jasa ({parsedResult.jasaList.length} item)
                  </div>
                  {parsedResult.jasaList.length === 0 ? (
                    <div className="text-[#526A7E]">Tidak ada item jasa</div>
                  ) : (
                    <ul className="space-y-1.5">
                      {parsedResult.jasaList.map((it, idx) => (
                        <li
                          key={idx}
                          className="flex items-center justify-between gap-2 text-[11px] text-[#213448]"
                        >
                          <span className="truncate">{it.nama}</span>
                          <span className="font-mono shrink-0 tabular-nums">
                            {it.qty}x Rp {formatCurrencyComma(it.hargaSatuan)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Sparepart Preview */}
                <div className="p-3 bg-white rounded-lg border border-[#547792]/35">
                  <div className="font-bold text-[#213448] mb-2">
                    List Sparepart ({parsedResult.sparepartList.length} item)
                  </div>
                  {parsedResult.sparepartList.length === 0 ? (
                    <div className="text-[#526A7E]">Tidak ada item sparepart</div>
                  ) : (
                    <ul className="space-y-1.5">
                      {parsedResult.sparepartList.map((it, idx) => (
                        <li
                          key={idx}
                          className="flex items-center justify-between gap-2 text-[11px] text-[#213448]"
                        >
                          <span className="truncate">{it.nama}</span>
                          <span className="font-mono shrink-0 tabular-nums">
                            {it.qty}x Rp {formatCurrencyComma(it.hargaSatuan)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-[#F7F5F0] border-t border-[#547792]/30 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-[#213448] bg-white hover:bg-[#EAE0CF]/40 border border-[#547792]/55 rounded-lg transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!hasValidExtraction}
            onClick={handleApply}
            className="px-5 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-[#547792] hover:bg-[#213448] disabled:bg-[#94B4C1]/40 disabled:text-[#213448]/60 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
          >
            Terapkan ke Form Invoice
          </button>
        </div>
      </div>
    </div>
  );
};
