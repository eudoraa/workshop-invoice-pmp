import { jsPDF } from 'jspdf';
import { getSpoStempFilename, StempelDownloadFormat } from './spoStempelParser';

const STAMP_ASSET_URL = '/assets/tanda-tangan-stamp.png';

export interface PdfTextPositionItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MenyetujuiStampAnchor {
  centerXRatio: number;
  menyetujuiTopYRatio: number;
  lineTopYRatio: number;
  detectedFromPdfText: boolean;
}

export interface StampedSpoPage {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  jpegDataUrl: string;
}

export interface StampedSpoRenderResult {
  pages: StampedSpoPage[];
  anchor: MenyetujuiStampAnchor;
}

const DEFAULT_MENYETUJUI_ANCHOR: MenyetujuiStampAnchor = {
  centerXRatio: 0.805,
  menyetujuiTopYRatio: 0.7096,
  lineTopYRatio: 0.8283,
  detectedFromPdfText: false,
};

let pdfJsPromise: Promise<typeof import('pdfjs-dist')> | null = null;
let cachedStampImage: HTMLImageElement | null = null;

async function getPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([pdfjsLib, workerModule]) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
      return pdfjsLib;
    });
  }
  return pdfJsPromise;
}

async function loadStampHtmlImage(): Promise<HTMLImageElement> {
  if (cachedStampImage && cachedStampImage.complete && cachedStampImage.naturalWidth > 0) {
    return cachedStampImage;
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal memuat gambar stempel /assets/tanda-tangan-stamp.png'));
    el.src = STAMP_ASSET_URL;
  });
  cachedStampImage = img;
  return img;
}

/**
 * Detects the normalized anchor of the right-hand "Menyetujui" / "(_____)" / "Penerima Order"
 * signature column on an OLXMobbi SPO page. Pure & unit-testable.
 */
export function detectMenyetujuiStampAnchor(
  items: PdfTextPositionItem[],
  pageWidthPt: number,
  pageHeightPt: number
): MenyetujuiStampAnchor {
  if (!items.length || pageWidthPt <= 0 || pageHeightPt <= 0) {
    return { ...DEFAULT_MENYETUJUI_ANCHOR };
  }

  const toTopYRatio = (pdfY: number) =>
    Math.max(0.05, Math.min(0.95, (pageHeightPt - pdfY) / pageHeightPt));
  const toCenterXRatio = (x: number, w: number) =>
    Math.max(0.1, Math.min(0.92, (x + w / 2) / pageWidthPt));

  // Locate rightmost "Menyetujui"
  const menyetujuiItems = items
    .filter((it) => /\bMenyetujui\b/i.test(it.str))
    .sort((a, b) => b.x - a.x);
  const menyetujui = menyetujuiItems[0];

  // Locate rightmost "Penerima Order"
  const penerimaItems = items
    .filter((it) => /Penerima\s+Order/i.test(it.str))
    .sort((a, b) => b.x - a.x);
  const penerima = penerimaItems[0];

  // Locate rightmost underscore signature line "(________)" on the right half of the page
  const rightLines = items
    .filter((it) => /_{5,}/.test(it.str) && it.x > pageWidthPt * 0.55)
    .sort((a, b) => b.x - a.x);
  const rightLine = rightLines[0];

  if (!menyetujui && !penerima && !rightLine) {
    return { ...DEFAULT_MENYETUJUI_ANCHOR };
  }

  const centerXRatio = rightLine
    ? toCenterXRatio(rightLine.x, rightLine.width)
    : penerima
    ? toCenterXRatio(penerima.x, penerima.width)
    : menyetujui
    ? toCenterXRatio(menyetujui.x, menyetujui.width)
    : DEFAULT_MENYETUJUI_ANCHOR.centerXRatio;

  let lineTopYRatio = DEFAULT_MENYETUJUI_ANCHOR.lineTopYRatio;
  if (rightLine) {
    lineTopYRatio = toTopYRatio(rightLine.y);
  } else if (penerima) {
    lineTopYRatio = Math.max(0.1, toTopYRatio(penerima.y) - 0.024);
  } else if (menyetujui) {
    lineTopYRatio = Math.min(0.92, toTopYRatio(menyetujui.y) + 0.118);
  }

  const menyetujuiTopYRatio = menyetujui
    ? toTopYRatio(menyetujui.y)
    : Math.max(0.05, lineTopYRatio - 0.118);

  return {
    centerXRatio,
    menyetujuiTopYRatio,
    lineTopYRatio,
    detectedFromPdfText: true,
  };
}

/**
 * Converts a base64 Data URL into a real Blob so iOS Safari can download large
 * JPEG/PDF files reliably via Blob URL (avoiding iOS Data URL silent failures).
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64Data] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const binary = atob(base64Data || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Triggers an iOS Safari & desktop safe file download using a Blob URL whose
 * lifetime stays alive for 60s so iOS confirmation dialogs ("Do you want to download...?")
 * never lose the underlying Blob before the user taps Download.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 60_000);
}

/**
 * Triggers a browser file download from a Data URL via iOS-safe Blob conversion.
 */
export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  triggerBlobDownload(dataUrlToBlob(dataUrl), filename);
}

/**
 * Renders every page of any PDF ArrayBuffer into high-DPI JPEG data URLs via PDF.js.
 * Used to export Tanda Terima as a pixel-identical JPEG matching its vector PDF.
 */
export async function renderPdfBytesToJpegDataUrls(
  pdfBytes: ArrayBuffer | Uint8Array,
  scale = 2.5
): Promise<string[]> {
  const pdfjsLib = await getPdfJs();
  const byteCopy =
    pdfBytes instanceof Uint8Array
      ? new Uint8Array(pdfBytes)
      : new Uint8Array(pdfBytes.slice(0));

  const pdfDoc = await pdfjsLib.getDocument({ data: byteCopy }).promise;
  const urls: string[] = [];

  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    urls.push(canvas.toDataURL('image/jpeg', 0.94));
  }

  return urls;
}

/**
 * Renders an uploaded OLXMobbi SPO PDF onto high-DPI canvases and stamps
 * `/assets/tanda-tangan-stamp.png` + "Adi Bram Suryana" right above the
 * `(_____________________)` line under the right-hand "Menyetujui" column on the last page.
 */
export async function renderStampedSpoPdf(
  spoPdfBytes: ArrayBuffer | Uint8Array,
  options: {
    scale?: number;
    offsetXMm?: number;
    offsetYMm?: number;
  } = {}
): Promise<StampedSpoRenderResult> {
  const scale = options.scale ?? 2.4;
  const offsetXMm = options.offsetXMm ?? 0;
  const offsetYMm = options.offsetYMm ?? 0;

  const pdfjsLib = await getPdfJs();
  const stampImg = await loadStampHtmlImage();
  const byteCopy =
    spoPdfBytes instanceof Uint8Array
      ? new Uint8Array(spoPdfBytes)
      : new Uint8Array(spoPdfBytes.slice(0));

  const pdfDoc = await pdfjsLib.getDocument({ data: byteCopy }).promise;
  const totalPages = pdfDoc.numPages;
  const pages: StampedSpoPage[] = [];
  let detectedAnchor: MenyetujuiStampAnchor = { ...DEFAULT_MENYETUJUI_ANCHOR };

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;

    // Stamp on the LAST page (where Menyetujui / Penerima Order lives)
    if (pageNum === totalPages) {
      const tc = await page.getTextContent();
      const positioned: PdfTextPositionItem[] = [];
      for (const raw of tc.items) {
        if ('str' in raw && typeof raw.str === 'string' && raw.str.trim()) {
          const t = Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
          positioned.push({
            str: raw.str,
            x: Number(t[4]) || 0,
            y: Number(t[5]) || 0,
            width: Number((raw as { width?: number }).width) || 0,
            height: Number((raw as { height?: number }).height) || 10,
          });
        }
      }

      detectedAnchor = detectMenyetujuiStampAnchor(
        positioned,
        baseViewport.width,
        baseViewport.height
      );

      // Convert mm fine-tuning offsets into canvas px (1 mm = 72/25.4 pt)
      const ptPerMm = 72 / 25.4;
      const dxPx = offsetXMm * ptPerMm * scale;
      const dyPx = offsetYMm * ptPerMm * scale;

      const centerX = detectedAnchor.centerXRatio * canvas.width + dxPx;
      const lineY = detectedAnchor.lineTopYRatio * canvas.height + dyPx;
      const menyetujuiY = detectedAnchor.menyetujuiTopYRatio * canvas.height + dyPx;

      // 1. Name "Adi Bram Suryana" right above the "(_____________________)" line
      const fontSizePx = Math.round(9.5 * scale);
      const nameBaselineY = lineY - 4.5 * scale;

      // 2. Blue stamp + Adi Bram Suryana signature cleanly above the name
      const aspect =
        stampImg.naturalWidth > 0 && stampImg.naturalHeight > 0
          ? stampImg.naturalWidth / stampImg.naturalHeight
          : 600 / 202;

      const availableVerticalGap = Math.max(36 * scale, nameBaselineY - fontSizePx - menyetujuiY - 8 * scale);
      const targetStampW = Math.min(144 * scale, canvas.width * 0.255);
      let stampW = targetStampW;
      let stampH = stampW / aspect;
      if (stampH > availableVerticalGap) {
        stampH = availableVerticalGap;
        stampW = stampH * aspect;
      }

      // Clamp X so stamp never clips past right edge of page
      const maxRight = canvas.width - 10 * scale;
      let stampLeftX = centerX - stampW / 2;
      if (stampLeftX + stampW > maxRight) {
        stampLeftX = maxRight - stampW;
      }
      const stampTopY = nameBaselineY - fontSizePx - stampH - 2 * scale;

      ctx.drawImage(stampImg, stampLeftX, stampTopY, stampW, stampH);

      // Draw crisp name directly below stamp and above "(_____________________)"
      ctx.save();
      ctx.font = `500 ${fontSizePx}px Helvetica, Arial, sans-serif`;
      ctx.fillStyle = '#111111';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('Adi Bram Suryana', centerX, nameBaselineY);
      ctx.restore();
    }

    pages.push({
      pageNumber: pageNum,
      widthPt: baseViewport.width,
      heightPt: baseViewport.height,
      jpegDataUrl: canvas.toDataURL('image/jpeg', 0.94),
    });
  }

  return {
    pages,
    anchor: detectedAnchor,
  };
}

function isMobileOrIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  return isIos || isAndroid;
}

export interface StampedSpoDownloadResult {
  filenames: string[];
  usedNativeShare: boolean;
  cancelled?: boolean;
}

/**
 * Downloads a single stamped SPO page as JPEG (used by per-page fallback buttons).
 */
export function downloadSingleStampedSpoPageJpeg(
  page: StampedSpoPage,
  totalPages: number,
  noPolisi: string
): string {
  const suffix = totalPages > 1 ? `Hal ${page.pageNumber}` : '';
  const filename = getSpoStempFilename(noPolisi, 'jpeg', suffix);
  triggerDataUrlDownload(page.jpegDataUrl, filename);
  return filename;
}

/**
 * Downloads the rendered SPO Stemp pages in either PDF (single multi-page file)
 * or JPEG format (all pages):
 * - Multi-page JPEG on iPhone/Android uses the native Web Share Sheet synchronously
 *   so ALL pages can be saved at once ("Save N Images" / "Save to Files") without
 *   iOS Safari cancelling earlier downloads.
 * - Multi-page JPEG on desktop downloads every page sequentially with a short stagger.
 */
export async function downloadStampedSpoOutput(
  pages: StampedSpoPage[],
  noPolisi: string,
  format: StempelDownloadFormat
): Promise<StampedSpoDownloadResult> {
  if (!pages.length) {
    return { filenames: [], usedNativeShare: false };
  }

  if (format === 'jpeg') {
    // 1-page JPEG: single direct Blob download works everywhere (iPhone + Desktop)
    if (pages.length === 1) {
      const filename = getSpoStempFilename(noPolisi, 'jpeg');
      triggerDataUrlDownload(pages[0].jpegDataUrl, filename);
      return { filenames: [filename], usedNativeShare: false };
    }

    // Multi-page JPEG on mobile/iOS: use native Share Sheet so ALL pages save in 1 tap
    const fileEntries = pages.map((p, idx) => {
      const filename = getSpoStempFilename(noPolisi, 'jpeg', `Hal ${idx + 1}`);
      const blob = dataUrlToBlob(p.jpegDataUrl);
      return { filename, blob };
    });

    if (
      isMobileOrIosDevice() &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof File !== 'undefined'
    ) {
      const shareFiles = fileEntries.map(
        ({ filename, blob }) => new File([blob], filename, { type: 'image/jpeg' })
      );
      const canShareFiles =
        typeof navigator.canShare !== 'function' ||
        navigator.canShare({ files: shareFiles });

      if (canShareFiles) {
        try {
          await navigator.share({
            files: shareFiles,
            title: `SPO Stemp ${noPolisi || ''}`.trim(),
          });
          return {
            filenames: fileEntries.map((f) => f.filename),
            usedNativeShare: true,
          };
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AbortError') {
            return { filenames: [], usedNativeShare: true, cancelled: true };
          }
          // Fall through to sequential download if share fails
        }
      }
    }

    // Desktop (or fallback): sequential staggered Blob downloads so Page 1 isn't overwritten
    const downloaded: string[] = [];
    for (let i = 0; i < fileEntries.length; i++) {
      if (i > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
      triggerBlobDownload(fileEntries[i].blob, fileEntries[i].filename);
      downloaded.push(fileEntries[i].filename);
    }
    return { filenames: downloaded, usedNativeShare: false };
  }

  const first = pages[0];
  const doc = new jsPDF({
    orientation: first.widthPt > first.heightPt ? 'landscape' : 'portrait',
    unit: 'pt',
    format: [first.widthPt, first.heightPt],
  });

  pages.forEach((p, idx) => {
    if (idx > 0) {
      doc.addPage([p.widthPt, p.heightPt], p.widthPt > p.heightPt ? 'landscape' : 'portrait');
    }
    doc.addImage(p.jpegDataUrl, 'JPEG', 0, 0, p.widthPt, p.heightPt, undefined, 'FAST');
  });

  const filename = getSpoStempFilename(noPolisi, 'pdf');
  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, filename);
  return { filenames: [filename], usedNativeShare: false };
}
