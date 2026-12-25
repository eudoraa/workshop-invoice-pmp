import React from 'react';
import { StempelSpoData } from '../types/stempelSpo';
import { PMP_LOGO_BASE64 } from './PmpMonogramLogo';

interface StempelSpoPaperPreviewProps {
  data: StempelSpoData;
  isPrintMode?: boolean;
}

const STAMP_IMAGE_SRC = '/assets/tanda-tangan-stamp.png';

/**
 * Hand-drawn vertical "S" paraf SVG rendered on the topmost layer (z-20, pointer-events-none)
 * so it ALWAYS overlays typed text/numbers inside Jumlah Part, Harga Satuan, and Jumlah columns.
 */
const LargeSParafSvg: React.FC<{ variant: 1 | 2 | 3 }> = ({ variant }) => {
  const pathD =
    variant === 1
      ? 'M 64 14 C 36 30, 14 48, 22 66 C 30 82, 82 94, 84 114 C 86 134, 62 158, 44 176'
      : variant === 2
      ? 'M 62 8 C 34 24, 12 42, 20 60 C 28 76, 82 88, 84 108 C 86 128, 60 152, 42 170'
      : 'M 66 8 C 36 24, 14 42, 22 60 C 30 76, 82 88, 84 108 C 86 128, 62 152, 44 170';

  return (
    <svg
      viewBox="0 0 100 188"
      className="w-full h-full overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={pathD}
        stroke="#181818"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/**
 * Small vertical wavy paraf SVG for the right-hand cell of KETERANGAN ONGKOS KERJA.
 */
const SmallOngkosParafSvg: React.FC = () => (
  <svg
    viewBox="0 0 100 84"
    className="w-full h-full overflow-visible"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M 52 8 C 58 20, 66 28, 62 36 C 58 43, 40 46, 42 54 C 44 62, 56 68, 62 76"
      stroke="#181818"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const StempelSpoPaperPreview: React.FC<StempelSpoPaperPreviewProps> = ({
  data,
  isPrintMode = false,
}) => {
  const filledItems = data.items;
  const visibleRowCount = Math.max(15, filledItems.length);
  const hasOngkosRow = Boolean(
    data.ongkosKerjaKeterangan.trim() || data.ongkosKerjaJumlah.trim()
  );

  return (
    <div
      data-testid="stempel-spo-paper-preview"
      className={`a4-invoice-sheet bg-white text-black select-text ${
        isPrintMode ? '' : 'shadow-md border border-slate-300'
      }`}
      style={{
        width: '794px',
        minHeight: '1123px',
        padding: '46px 52px 44px 52px',
        fontFamily: 'Calibri, "Segoe UI", Arial, Helvetica, sans-serif',
        fontSize: '12.5px',
        lineHeight: 1.35,
        boxSizing: 'border-box',
      }}
    >
      {/* 1. KOP KIRI ATAS + BLOK METADATA KIRI & KANAN */}
      <div className="flex items-start justify-between gap-6">
        {/* Kiri: Logo + Identitas CV + Tabel No. Faktur / No. SPK/PO */}
        <div className="w-[340px] shrink-0">
          <img
            src={PMP_LOGO_BASE64}
            alt="Logo CV Perkasa Mandiri Putra"
            className="h-[34px] w-auto object-contain mb-1.5"
          />
          <div className="text-[11px] leading-[1.45] text-black">
            <div>CV PERKASA MANDIRI PUTRA</div>
            <div>JL. BALAI RAKYAT NO. 101, RT 012 RW 001 KEL. CAKUNG TIMUR,</div>
            <div>KEC. CAKUNG, KOTA JAKARTA TIMUR, DKI JAKARTA - 13910</div>
            <div>Telp 081314456911</div>
          </div>

          {/* Blok Metadata Kiri: 2 baris x 2 kolom */}
          <table className="w-[238px] border-collapse mt-4 text-[12px]">
            <tbody>
              <tr>
                <td className="border border-black px-2 py-[3px] w-[104px] whitespace-nowrap">
                  No. Faktur
                </td>
                <td className="border border-black px-2 py-[3px] text-center font-medium">
                  {data.noFaktur}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-[3px] whitespace-nowrap">
                  No. SPK/PO
                </td>
                <td className="border border-black px-2 py-[3px] text-center font-medium">
                  {data.noSpkPo}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Kanan: Blok Metadata Pemilik / Alamat / Merk/Type / No. Polisi */}
        <div className="w-[288px] shrink-0 pt-[48px]">
          <table className="w-full border-collapse text-[12px]">
            <tbody>
              <tr>
                <td className="border border-black px-2 py-[3px] w-[96px] whitespace-nowrap">
                  Pemilik
                </td>
                <td className="border border-black px-2 py-[3px] text-center font-medium break-words">
                  {data.pemilik}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-[4px] align-top whitespace-nowrap h-[46px]">
                  Alamat
                </td>
                <td className="border border-black px-2 py-[4px] text-center align-middle font-medium break-words leading-snug h-[46px]">
                  {data.alamat}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-[3px] whitespace-nowrap">
                  Merk/Type
                </td>
                <td className="border border-black px-2 py-[3px] text-center font-medium break-words">
                  {data.merkType}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-[3px] whitespace-nowrap">
                  No. Polisi
                </td>
                <td className="border border-black px-2 py-[3px] text-center font-medium break-words">
                  {data.noPolisi}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. TABEL UTAMA NAMA PART + OVERLAY PARAF S */}
      <div className="mt-4">
        <div
          className="relative"
          style={{
            borderTop: '3px double #000',
            borderLeft: '3px double #000',
            borderRight: '3px double #000',
            borderBottom: '3px double #000',
          }}
        >
          {/* Header Tabel */}
          <div
            className="grid text-[12px] font-bold text-center"
            style={{
              gridTemplateColumns: '38px 1fr 94px 98px 98px',
              borderBottom: '3px double #000',
            }}
          >
            <div className="border-r border-black py-1.5 flex items-center justify-center">
              No
            </div>
            <div className="border-r border-black py-1.5 flex items-center justify-center">
              NAMA PART
            </div>
            <div className="border-r border-black py-1 px-1 leading-tight flex flex-col items-center justify-center">
              <span>Jumlah</span>
              <span>Part</span>
            </div>
            <div className="border-r border-black py-1 px-1 leading-tight flex flex-col items-center justify-center">
              <span>Harga Satuan</span>
              <span>(Rp.)</span>
            </div>
            <div className="py-1 px-1 leading-tight flex flex-col items-center justify-center">
              <span>Jumlah</span>
              <span>(Rp.)</span>
            </div>
          </div>

          {/* Body Tabel (tanpa garis horizontal baris dalam, persis Dokumen Kosong Stemple SPO.pdf) */}
          <div
            className="relative"
            style={{ minHeight: `${visibleRowCount * 26}px` }}
          >
            {/* Garis pemisah kolom vertikal penuh */}
            <div
              className="absolute inset-0 grid pointer-events-none"
              style={{ gridTemplateColumns: '38px 1fr 94px 98px 98px' }}
              aria-hidden="true"
            >
              <div className="border-r border-black" />
              <div className="border-r border-black" />
              <div className="border-r border-black" />
              <div className="border-r border-black" />
              <div />
            </div>

            {/* Baris Item (Layer bawah z-10) */}
            <div className="relative z-10 py-1.5">
              {filledItems.map((item, idx) => {
                const hasAnyContent = Boolean(
                  item.namaPart.trim() ||
                    item.jumlahPart.trim() ||
                    item.hargaSatuan.trim() ||
                    item.jumlah.trim()
                );
                return (
                  <div
                    key={item.id}
                    data-testid={`stempel-preview-row-${idx}`}
                    className="grid text-[12px] leading-[24px] min-h-[25px]"
                    style={{ gridTemplateColumns: '38px 1fr 94px 98px 98px' }}
                  >
                    <div className="text-center px-1">{hasAnyContent ? idx + 1 : ''}</div>
                    <div className="px-2 uppercase break-words">{item.namaPart}</div>
                    <div className="text-center px-1.5 font-mono tabular-nums break-words">
                      {item.jumlahPart}
                    </div>
                    <div className="text-right px-2 font-mono tabular-nums break-words">
                      {item.hargaSatuan}
                    </div>
                    <div className="text-right px-2 font-mono tabular-nums break-words">
                      {item.jumlah}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* WAJIB: Paraf Gelombang "S" di Lapisan Paling Atas (z-20, menimpa angka jika diisi) */}
            <div
              data-testid="stempel-paraf-s-overlay"
              className="absolute inset-x-0 top-1 grid pointer-events-none z-20"
              style={{
                gridTemplateColumns: '38px 1fr 94px 98px 98px',
                height: '176px',
              }}
              aria-hidden="true"
            >
              <div />
              <div />
              <div className="px-1.5 h-full">
                <LargeSParafSvg variant={1} />
              </div>
              <div className="px-1.5 h-full">
                <LargeSParafSvg variant={2} />
              </div>
              <div className="px-1.5 h-full">
                <LargeSParafSvg variant={3} />
              </div>
            </div>
          </div>

          {/* 3. SUB-TABEL KETERANGAN ONGKOS KERJA */}
          <div
            className="relative grid"
            style={{
              gridTemplateColumns: '38px 1fr 98px',
              borderTop: '3px double #000',
            }}
          >
            {/* Kiri + Tengah: Header No | KETERANGAN ONGKOS KERJA + Ruang 2 Baris */}
            <div className="col-span-2 border-r border-black">
              <div
                className="grid text-[12px] font-bold text-center"
                style={{
                  gridTemplateColumns: '38px 1fr',
                  borderBottom: '3px double #000',
                }}
              >
                <div className="border-r border-black py-1">No</div>
                <div className="py-1">KETERANGAN ONGKOS KERJA</div>
              </div>
              <div
                className="grid text-[12px] min-h-[62px]"
                style={{ gridTemplateColumns: '38px 1fr' }}
              >
                <div className="border-r border-black text-center py-1.5">
                  {hasOngkosRow ? '1' : ''}
                </div>
                <div className="px-2 py-1.5 uppercase break-words">
                  {data.ongkosKerjaKeterangan}
                </div>
              </div>
            </div>

            {/* Kolom Kanan sejajar Jumlah (Rp.) + Paraf Gelombang Kecil di Layer Atas (z-20) */}
            <div className="relative min-h-[86px] flex items-center justify-end px-2">
              <div
                data-testid="stempel-ongkos-jumlah-value"
                className="relative z-10 text-[12px] font-mono tabular-nums text-right break-words w-full"
              >
                {data.ongkosKerjaJumlah}
              </div>
              <div
                data-testid="stempel-paraf-ongkos-overlay"
                className="absolute inset-0 px-2 py-1.5 pointer-events-none z-20"
                aria-hidden="true"
              >
                <SmallOngkosParafSvg />
              </div>
            </div>
          </div>
        </div>

        {/* Baris TOTAL di bawah tabel utama */}
        <div
          className="grid items-stretch text-[12.5px]"
          style={{ gridTemplateColumns: '1fr 98px' }}
        >
          <div className="text-right font-bold tracking-[0.22em] pr-5 py-1.5">
            TOTAL
          </div>
          <div
            className="px-2 py-1.5 text-right font-mono font-bold tabular-nums min-h-[30px]"
            style={{
              borderLeft: '1px solid #000',
              borderRight: '1px solid #000',
              borderBottom: '3px double #000',
            }}
          >
            {data.total}
          </div>
        </div>
      </div>

      {/* 4. TERBILANG */}
      <div className="mt-4">
        <div className="text-[12px] font-bold mb-1">Terbilang :</div>
        <div
          className="border border-black px-2.5 py-1.5 min-h-[30px] text-[12px] uppercase"
          style={{ width: 'calc(100% - 98px)' }}
        >
          {data.terbilang}
        </div>
      </div>

      {/* 5. REKENING & TANDA TANGAN + STEMPEL TRANSPARAN */}
      <div className="mt-2.5 flex items-start justify-between gap-4 text-[12px]">
        {/* Kiri: NOREK, A/N, dan Penerima */}
        <div className="w-[410px]">
          <div>NOREK : MANDIRI (1270012686075)</div>
          <div className="mt-0.5">A/N : CV. PERKASA MANDIRI PUTRA</div>
          <div className="mt-1 pl-[252px]">Penerima :</div>
        </div>

        {/* Kanan: Jakarta, + Stempel Biru & TTD + Adi Bram Suryana */}
        <div className="w-[210px] mr-[14px]">
          <div className="mb-1">
            Jakarta,{data.tanggalJakarta.trim() ? ` ${data.tanggalJakarta.trim()}` : ''}
          </div>
          <div className="relative h-[74px] flex items-center justify-start -ml-4">
            <img
              src={STAMP_IMAGE_SRC}
              alt="Stempel CV Perkasa Mandiri Putra dan Tanda Tangan Adi Bram Suryana"
              data-testid="stempel-stamp-image"
              className="h-[68px] w-auto object-contain select-none pointer-events-none"
            />
          </div>
          <div className="mt-0.5">Adi Bram Suryana</div>
        </div>
      </div>
    </div>
  );
};
