import { jsPDF } from 'jspdf';
import { PMP_LOGO_BASE64 } from '../components/PmpMonogramLogo';
import { StempelSpoData } from '../types/stempelSpo';
import {
  getTandaTerimaFilename,
  StempelDownloadFormat,
} from './spoStempelParser';
import {
  renderPdfBytesToJpegDataUrls,
  triggerBlobDownload,
  triggerDataUrlDownload,
} from './spoStempRenderer';

const STAMP_ASSET_URL = '/assets/tanda-tangan-stamp.png';
let cachedStampDataUrl: string | null = null;

export async function preloadStampPngDataUrl(): Promise<string | null> {
  return loadStampPngDataUrl();
}

async function loadStampPngDataUrl(): Promise<string | null> {
  if (cachedStampDataUrl) return cachedStampDataUrl;
  if (typeof fetch === 'undefined') return null;
  try {
    const res = await fetch(STAMP_ASSET_URL);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('Gagal membaca gambar stempel.'));
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      cachedStampDataUrl = dataUrl;
      return dataUrl;
    }
    return null;
  } catch {
    return null;
  }
}

function drawDoubleHorizontalLine(doc: jsPDF, x1: number, x2: number, y: number): void {
  doc.setLineWidth(0.28);
  doc.line(x1, y, x2, y);
  doc.line(x1, y + 0.7, x2, y + 0.7);
}

function drawDoubleVerticalLine(doc: jsPDF, x: number, y1: number, y2: number): void {
  doc.setLineWidth(0.28);
  doc.line(x, y1, x, y2);
  doc.line(x + 0.7, y1, x + 0.7, y2);
}

/**
 * Draws a single hand-drawn vertical "S" paraf stroke inside the given column box
 * using native cubic Bezier curves. Called AFTER cell text so it ALWAYS paints ON TOP.
 */
function drawLargeSParaf(
  doc: jsPDF,
  colX: number,
  colW: number,
  startY: number,
  heightMm: number,
  topOffsetMm: number
): void {
  const sx = colX + colW * 0.64;
  const sy = startY + topOffsetMm;
  const w = colW;
  const h = heightMm;

  // Two smooth cubic Bezier segments forming a graceful vertical "S"
  const c1x = colX + w * 0.14 - sx;
  const c1y = sy + h * 0.16 - sy;
  const c2x = colX + w * 0.08 - sx;
  const c2y = sy + h * 0.34 - sy;
  const midX = colX + w * 0.44 - sx;
  const midY = sy + h * 0.48 - sy;

  const absMidX = sx + midX;
  const absMidY = sy + midY;

  const c3x = colX + w * 0.90 - absMidX;
  const c3y = sy + h * 0.62 - absMidY;
  const c4x = colX + w * 0.88 - absMidX;
  const c4y = sy + h * 0.78 - absMidY;
  const endX = colX + w * 0.42 - absMidX;
  const endY = sy + h * 1.0 - absMidY;

  doc.setDrawColor(24, 24, 24);
  doc.setLineWidth(0.35);
  doc.lines(
    [
      [c1x, c1y, c2x, c2y, midX, midY],
      [c3x, c3y, c4x, c4y, endX, endY],
    ],
    sx,
    sy,
    [1, 1],
    'S',
    false
  );
}

/**
 * Draws the smaller vertical wavy paraf inside the right cell of KETERANGAN ONGKOS KERJA.
 * Called AFTER cell text so it ALWAYS paints ON TOP.
 */
function drawSmallOngkosParaf(
  doc: jsPDF,
  colX: number,
  colW: number,
  boxY: number,
  boxH: number
): void {
  const sx = colX + colW * 0.52;
  const sy = boxY + boxH * 0.12;
  const h = boxH * 0.76;

  const midAbsX = colX + colW * 0.50;
  const midAbsY = sy + h * 0.52;

  doc.setDrawColor(24, 24, 24);
  doc.setLineWidth(0.35);
  doc.lines(
    [
      [
        colX + colW * 0.70 - sx,
        h * 0.18,
        colX + colW * 0.68 - sx,
        h * 0.42,
        midAbsX - sx,
        midAbsY - sy,
      ],
      [
        colX + colW * 0.34 - midAbsX,
        h * 0.12,
        colX + colW * 0.42 - midAbsX,
        h * 0.30,
        colX + colW * 0.62 - midAbsX,
        sy + h - midAbsY,
      ],
    ],
    sx,
    sy,
    [1, 1],
    'S',
    false
  );
}

/**
 * Builds the 1-page A4 Portrait Native Vector PDF matching Dokumen Kosong Stemple SPO.pdf
 * and CONTOH STEMPLE SPO YANG SUDAH JADI.jpeg.
 */
export function createStempelSpoPdfDocument(
  data: StempelSpoData,
  stampPngDataUrl?: string | null
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const marginX = 14;
  const contentW = 182; // 14mm to 196mm
  const rightEdge = marginX + contentW; // 196mm
  const topY = 14;

  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  // =========================================================================
  // 1. KOP KIRI ATAS
  // =========================================================================
  doc.addImage(PMP_LOGO_BASE64, 'PNG', marginX + 2, topY, 22, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  let kopY = topY + 15.2;
  doc.text('CV PERKASA MANDIRI PUTRA', marginX, kopY);
  kopY += 4.0;
  doc.text('JL. BALAI RAKYAT NO. 101, RT 012 RW 001 KEL. CAKUNG TIMUR,', marginX, kopY);
  kopY += 4.0;
  doc.text('KEC. CAKUNG, KOTA JAKARTA TIMUR, DKI JAKARTA - 13910', marginX, kopY);
  kopY += 4.0;
  doc.text('Telp 081314456911', marginX, kopY);

  // =========================================================================
  // 2. BLOK METADATA KIRI (No. Faktur & No. SPK/PO) & KANAN (Pemilik..No. Polisi)
  // =========================================================================
  doc.setLineWidth(0.28);
  doc.setFontSize(9.2);

  // Left Metadata Table (2 rows x 2 cols)
  const leftBoxX = marginX;
  const leftBoxY = kopY + 5.2;
  const leftLabelW = 28;
  const leftValW = 36;
  const metaRowH = 5.8;

  doc.rect(leftBoxX, leftBoxY, leftLabelW + leftValW, metaRowH * 2);
  doc.line(leftBoxX + leftLabelW, leftBoxY, leftBoxX + leftLabelW, leftBoxY + metaRowH * 2);
  doc.line(leftBoxX, leftBoxY + metaRowH, leftBoxX + leftLabelW + leftValW, leftBoxY + metaRowH);

  doc.text('No. Faktur', leftBoxX + 1.8, leftBoxY + 4.1);
  if (data.noFaktur.trim()) {
    doc.text(data.noFaktur.trim(), leftBoxX + leftLabelW + leftValW / 2, leftBoxY + 4.1, {
      align: 'center',
    });
  }
  doc.text('No. SPK/PO', leftBoxX + 1.8, leftBoxY + metaRowH + 4.1);
  if (data.noSpkPo.trim()) {
    doc.text(
      data.noSpkPo.trim(),
      leftBoxX + leftLabelW + leftValW / 2,
      leftBoxY + metaRowH + 4.1,
      { align: 'center' }
    );
  }

  // Right Metadata Table (4 rows x 2 cols; Alamat row taller)
  const rightBoxW = 76;
  const rightLabelW = 25;
  const rightValW = rightBoxW - rightLabelW;
  const rightBoxX = rightEdge - rightBoxW;
  const rightBoxY = topY + 21.5;
  const alamatRowH = 12.2;

  const r1Y = rightBoxY;
  const r2Y = r1Y + metaRowH;
  const r3Y = r2Y + alamatRowH;
  const r4Y = r3Y + metaRowH;
  const rightTotalH = metaRowH * 3 + alamatRowH;

  doc.rect(rightBoxX, rightBoxY, rightBoxW, rightTotalH);
  doc.line(rightBoxX + rightLabelW, rightBoxY, rightBoxX + rightLabelW, rightBoxY + rightTotalH);
  doc.line(rightBoxX, r2Y, rightEdge, r2Y);
  doc.line(rightBoxX, r3Y, rightEdge, r3Y);
  doc.line(rightBoxX, r4Y, rightEdge, r4Y);

  const rightValCenterX = rightBoxX + rightLabelW + rightValW / 2;

  doc.text('Pemilik', rightBoxX + 1.8, r1Y + 4.1);
  if (data.pemilik.trim()) {
    doc.text(data.pemilik.trim().toUpperCase(), rightValCenterX, r1Y + 4.1, {
      align: 'center',
      maxWidth: rightValW - 3,
    });
  }

  doc.text('Alamat', rightBoxX + 1.8, r2Y + 4.2);
  if (data.alamat.trim()) {
    const addrLines = doc.splitTextToSize(data.alamat.trim().toUpperCase(), rightValW - 4);
    const lineHeight = 3.9;
    const blockH = addrLines.length * lineHeight;
    const addrStartY = r2Y + (alamatRowH - blockH) / 2 + 3.0;
    doc.text(addrLines, rightValCenterX, addrStartY, { align: 'center' });
  }

  doc.text('Merk/Type', rightBoxX + 1.8, r3Y + 4.1);
  if (data.merkType.trim()) {
    doc.text(data.merkType.trim().toUpperCase(), rightValCenterX, r3Y + 4.1, {
      align: 'center',
      maxWidth: rightValW - 3,
    });
  }

  doc.text('No. Polisi', rightBoxX + 1.8, r4Y + 4.1);
  if (data.noPolisi.trim()) {
    doc.text(data.noPolisi.trim().toUpperCase(), rightValCenterX, r4Y + 4.1, {
      align: 'center',
      maxWidth: rightValW - 3,
    });
  }

  // =========================================================================
  // 3. TABEL UTAMA NAMA PART (5 KOLOM)
  // =========================================================================
  const tableTopY = Math.max(leftBoxY + metaRowH * 2, rightBoxY + rightTotalH) + 5.0;
  const headerH = 10.5;
  const bodyTopY = tableTopY + headerH;
  const rowStepMm = 6.8;
  const maxBodyRows = Math.max(15, data.items.length);
  const bodyH = Math.min(118, Math.max(106, maxBodyRows * rowStepMm));
  const bodyBottomY = bodyTopY + bodyH;

  // Column widths summing to 182mm
  const colNoW = 10;
  const colPartW = 95;
  const colQtyW = 25;
  const colPriceW = 26;
  const colAmountW = 26;

  const colNoX = marginX;
  const colPartX = colNoX + colNoW;
  const colQtyX = colPartX + colPartW;
  const colPriceX = colQtyX + colQtyW;
  const colAmountX = colPriceX + colPriceW;

  // Sub-table KETERANGAN ONGKOS KERJA geometry
  const ongkosHeaderH = 6.2;
  const ongkosBodyH = 16.5;
  const ongkosTopY = bodyBottomY;
  const ongkosBodyTopY = ongkosTopY + ongkosHeaderH;
  const ongkosBottomY = ongkosBodyTopY + ongkosBodyH;

  // Outer double borders for entire main + ongkos table
  drawDoubleHorizontalLine(doc, marginX, rightEdge, tableTopY);
  drawDoubleHorizontalLine(doc, marginX, rightEdge, bodyTopY);
  drawDoubleHorizontalLine(doc, marginX, rightEdge, bodyBottomY);
  drawDoubleHorizontalLine(doc, marginX, rightEdge, ongkosBottomY);

  drawDoubleVerticalLine(doc, marginX, tableTopY, ongkosBottomY + 0.7);
  drawDoubleVerticalLine(doc, rightEdge - 0.7, tableTopY, ongkosBottomY + 0.7);

  // Inner vertical dividers for NAMA PART table
  doc.setLineWidth(0.28);
  doc.line(colPartX, tableTopY, colPartX, bodyBottomY);
  doc.line(colQtyX, tableTopY, colQtyX, bodyBottomY);
  doc.line(colPriceX, tableTopY, colPriceX, bodyBottomY);
  doc.line(colAmountX, tableTopY, colAmountX, ongkosBottomY);

  // Column Headers (Bold Centered)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text('No', colNoX + colNoW / 2, tableTopY + 6.4, { align: 'center' });
  doc.text('NAMA PART', colPartX + colPartW / 2, tableTopY + 6.4, { align: 'center' });

  doc.text('Jumlah', colQtyX + colQtyW / 2, tableTopY + 4.4, { align: 'center' });
  doc.text('Part', colQtyX + colQtyW / 2, tableTopY + 8.6, { align: 'center' });

  doc.text('Harga Satuan', colPriceX + colPriceW / 2, tableTopY + 4.4, { align: 'center' });
  doc.text('(Rp.)', colPriceX + colPriceW / 2, tableTopY + 8.6, { align: 'center' });

  doc.text('Jumlah', colAmountX + colAmountW / 2, tableTopY + 4.4, { align: 'center' });
  doc.text('(Rp.)', colAmountX + colAmountW / 2, tableTopY + 8.6, { align: 'center' });

  // Item rows (DRAWN FIRST so paraf overlays paint ON TOP)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.0);

  let rowY = bodyTopY + 6.2;
  const effectiveRowStep =
    data.items.length > 15 ? Math.max(4.6, (bodyH - 4) / data.items.length) : rowStepMm;

  data.items.forEach((item, idx) => {
    const hasAnyContent = Boolean(
      item.namaPart.trim() ||
        item.jumlahPart.trim() ||
        item.hargaSatuan.trim() ||
        item.jumlah.trim()
    );
    if (rowY > bodyBottomY - 2) return;

    if (hasAnyContent) {
      doc.text(String(idx + 1), colNoX + colNoW / 2, rowY, { align: 'center' });
    }
    if (item.namaPart.trim()) {
      const partLines = doc.splitTextToSize(item.namaPart.trim().toUpperCase(), colPartW - 4);
      doc.text(partLines, colPartX + 2.2, rowY);
      if (partLines.length > 1) {
        rowY += (partLines.length - 1) * 3.8;
      }
    }
    if (item.jumlahPart.trim()) {
      doc.text(item.jumlahPart.trim(), colQtyX + colQtyW / 2, rowY, {
        align: 'center',
        maxWidth: colQtyW - 2.5,
      });
    }
    if (item.hargaSatuan.trim()) {
      doc.text(item.hargaSatuan.trim(), colPriceX + colPriceW - 2, rowY, {
        align: 'right',
        maxWidth: colPriceW - 3,
      });
    }
    if (item.jumlah.trim()) {
      doc.text(item.jumlah.trim(), colAmountX + colAmountW - 2, rowY, {
        align: 'right',
        maxWidth: colAmountW - 3,
      });
    }
    rowY += effectiveRowStep;
  });

  // =========================================================================
  // 4. SUB-TABEL KETERANGAN ONGKOS KERJA + TOTAL
  // =========================================================================
  // Inner lines for Ongkos Kerja (left No divider + double line below header spanning left+middle only)
  doc.setLineWidth(0.28);
  doc.line(colPartX, ongkosTopY, colPartX, ongkosBottomY);
  drawDoubleHorizontalLine(doc, marginX, colAmountX, ongkosBodyTopY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.0);
  doc.text('No', colNoX + colNoW / 2, ongkosTopY + 4.4, { align: 'center' });
  doc.text(
    'KETERANGAN ONGKOS KERJA',
    colPartX + (colAmountX - colPartX) / 2,
    ongkosTopY + 4.4,
    { align: 'center' }
  );

  // Optional manual Ongkos Kerja text (DRAWN FIRST so small paraf paints ON TOP)
  doc.setFont('helvetica', 'normal');
  const hasOngkos = Boolean(
    data.ongkosKerjaKeterangan.trim() || data.ongkosKerjaJumlah.trim()
  );
  if (hasOngkos) {
    doc.text('1', colNoX + colNoW / 2, ongkosBodyTopY + 5.6, { align: 'center' });
  }
  if (data.ongkosKerjaKeterangan.trim()) {
    const ongkosLines = doc.splitTextToSize(
      data.ongkosKerjaKeterangan.trim().toUpperCase(),
      colAmountX - colPartX - 4
    );
    doc.text(ongkosLines, colPartX + 2.2, ongkosBodyTopY + 5.6);
  }
  if (data.ongkosKerjaJumlah.trim()) {
    doc.text(
      data.ongkosKerjaJumlah.trim(),
      colAmountX + colAmountW - 2,
      ongkosTopY + (ongkosHeaderH + ongkosBodyH) / 2 + 1.5,
      { align: 'right', maxWidth: colAmountW - 3 }
    );
  }

  // =========================================================================
  // WAJIB: LAYER PALING ATAS — 3 PARAF "S" BESAR + 1 PARAF ONGKOS KERJA
  // Drawn AFTER all table text/numbers so strokes ALWAYS overlay typed numbers!
  // =========================================================================
  drawLargeSParaf(doc, colQtyX, colQtyW, bodyTopY, 44, 4.5);
  drawLargeSParaf(doc, colPriceX, colPriceW, bodyTopY, 44, 3.0);
  drawLargeSParaf(doc, colAmountX, colAmountW, bodyTopY, 44, 3.0);
  drawSmallOngkosParaf(doc, colAmountX, colAmountW, ongkosTopY, ongkosHeaderH + ongkosBodyH);

  // =========================================================================
  // 5. BARIS TOTAL
  // =========================================================================
  const totalTopY = ongkosBottomY + 0.7;
  const totalH = 7.5;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.28);
  doc.line(colAmountX, totalTopY, colAmountX, totalTopY + totalH);
  doc.line(rightEdge, totalTopY, rightEdge, totalTopY + totalH);
  drawDoubleHorizontalLine(doc, colAmountX, rightEdge, totalTopY + totalH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('T O T A L', colAmountX - 5, totalTopY + 5.2, { align: 'right' });

  if (data.total.trim()) {
    doc.text(data.total.trim(), rightEdge - 2, totalTopY + 5.2, {
      align: 'right',
      maxWidth: colAmountW - 3,
    });
  }

  // =========================================================================
  // 6. TERBILANG
  // =========================================================================
  const terbilangLabelY = totalTopY + totalH + 7.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text('Terbilang :', marginX, terbilangLabelY);

  const terbilangBoxY = terbilangLabelY + 1.8;
  const terbilangBoxH = 7.5;
  const terbilangBoxW = colAmountX - marginX;
  doc.setLineWidth(0.28);
  doc.rect(marginX, terbilangBoxY, terbilangBoxW, terbilangBoxH);

  if (data.terbilang.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.text(data.terbilang.trim().toUpperCase(), marginX + 2.5, terbilangBoxY + 5.0, {
      maxWidth: terbilangBoxW - 5,
    });
  }

  // =========================================================================
  // 7. REKENING BANK, PENERIMA, DAN TANDA TANGAN + STEMPEL TRANSPARAN
  // =========================================================================
  const footerY = terbilangBoxY + terbilangBoxH + 5.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.text('NOREK : MANDIRI (1270012686075)', marginX, footerY);
  doc.text('A/N : CV. PERKASA MANDIRI PUTRA', marginX, footerY + 4.8);
  doc.text('Penerima :', marginX + 68, footerY + 10.5);

  // Right Signature Block
  const sigX = colPriceX - 6;
  const jakartaText = data.tanggalJakarta.trim()
    ? `Jakarta, ${data.tanggalJakarta.trim()}`
    : 'Jakarta,';
  doc.text(jakartaText, sigX, footerY + 4.8);

  if (stampPngDataUrl) {
    // Aspect ratio 600 x 202 (~2.97:1) -> width 54mm, height 18.2mm
    doc.addImage(stampPngDataUrl, 'PNG', sigX - 5, footerY + 6.5, 54, 18.2);
  }

  doc.text('Adi Bram Suryana', sigX, footerY + 28.5);

  return doc;
}

/**
 * Loads the transparent stamp PNG and downloads the 1-page A4 Tanda Terima
 * in either PDF (native vector) or JPEG (2.5x high-DPI raster of the exact vector PDF).
 */
export async function generateAndDownloadTandaTerima(
  data: StempelSpoData,
  format: StempelDownloadFormat = 'pdf'
): Promise<string> {
  const stampDataUrl = await loadStampPngDataUrl();
  const doc = createStempelSpoPdfDocument(data, stampDataUrl);
  const filename = getTandaTerimaFilename(data.noPolisi, format);

  if (format === 'jpeg') {
    const bytes = doc.output('arraybuffer');
    const jpegUrls = await renderPdfBytesToJpegDataUrls(bytes, 2.5);
    if (!jpegUrls[0]) {
      throw new Error('Gagal merender Tanda Terima ke format JPEG.');
    }
    triggerDataUrlDownload(jpegUrls[0], filename);
    return filename;
  }

  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, filename);
  return filename;
}

export async function generateAndDownloadStempelSpoPdf(data: StempelSpoData): Promise<string> {
  return generateAndDownloadTandaTerima(data, 'pdf');
}
