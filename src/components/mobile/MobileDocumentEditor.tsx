import React, { useState } from 'react';
import {
  Check,
  Download,
  LayoutTemplate,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { InvoiceData, PkbData, TemplateStyle } from '../../types/invoice';
import { formatCurrencyComma, parseTemplateStyle } from '../../utils/invoiceLogic';
import { InvoiceFormPanel } from '../InvoiceFormPanel';
import { InvoicePaperPreview } from '../InvoicePaperPreview';
import { PkbFormPanel } from '../PkbFormPanel';
import { PkbPaperPreview } from '../PkbPaperPreview';
import { ScaledA4Preview } from '../ScaledA4Preview';
import { SwipeableDualPane } from './MobilePrimitives';

interface MobileDocumentEditorProps {
  mode: 'INVOICE' | 'PKB';
  invoiceData: InvoiceData;
  pkbData: PkbData;
  invoiceGrandTotal: number;
  templateStyle: TemplateStyle;
  editingInvoiceNo: string | null;
  targetFilename: string;
  isSavingAndDownloading: boolean;
  onChangeTemplateStyle: (style: TemplateStyle) => void;
  onInvoiceChange: React.Dispatch<React.SetStateAction<InvoiceData>>;
  onPkbChange: React.Dispatch<React.SetStateAction<PkbData>>;
  onExitEditMode: () => void;
  onOpenSpoModal: () => void;
  onRequestReset: () => void;
  onPrimaryDownloadClick: () => void;
}

export const MobileDocumentEditor: React.FC<MobileDocumentEditorProps> = ({
  mode,
  invoiceData,
  pkbData,
  invoiceGrandTotal,
  templateStyle,
  editingInvoiceNo,
  targetFilename,
  isSavingAndDownloading,
  onChangeTemplateStyle,
  onInvoiceChange,
  onPkbChange,
  onExitEditMode,
  onOpenSpoModal,
  onRequestReset,
  onPrimaryDownloadClick,
}) => {
  const [activePane, setActivePane] = useState<0 | 1>(0);
  const [scalePercent, setScalePercent] = useState<number>(100);
  const [justClickedPkb, setJustClickedPkb] = useState(false);

  const handlePrimaryClick = () => {
    onPrimaryDownloadClick();
    if (mode === 'PKB') {
      setJustClickedPkb(true);
      window.setTimeout(() => setJustClickedPkb(false), 1200);
    }
  };

  const formPane = (
    <div className="pmp-mobile-form-adapt pb-24">
      {mode === 'INVOICE' ? (
        <InvoiceFormPanel
          data={invoiceData}
          onChange={onInvoiceChange}
          editingInvoiceNo={editingInvoiceNo}
          onExitEditMode={onExitEditMode}
          onOpenSpoModal={onOpenSpoModal}
        />
      ) : (
        <PkbFormPanel
          data={pkbData}
          linkedNoInv={invoiceData.noInv}
          activeInvoicePreset={invoiceData.presetId}
          onChange={onPkbChange}
          onOpenSpoModal={onOpenSpoModal}
        />
      )}
    </div>
  );

  const previewPane = (
    <div className="pb-24 space-y-2.5">
      <div className="m-card p-3">
        <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
          <span className="text-xs font-bold" style={{ color: 'var(--m-text-secondary)' }}>
            {mode === 'INVOICE' ? 'Live Preview Kertas A4 Invoice' : 'Live Preview Kertas A4 PKB'}
          </span>
          <span
            className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-full"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              color: 'var(--m-text-muted)',
            }}
          >
            {scalePercent}%
          </span>
        </div>
        {/* Pure White A4 Paper Surface Guard */}
        <div className="print-paper-surface rounded-xl overflow-hidden">
          <ScaledA4Preview onScaleChange={setScalePercent}>
            {mode === 'INVOICE' ? (
              <InvoicePaperPreview data={invoiceData} templateStyle={templateStyle} />
            ) : (
              <PkbPaperPreview data={pkbData} templateStyle={templateStyle} />
            )}
          </ScaledA4Preview>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3 m-view-enter" data-testid={`mobile-editor-${mode.toLowerCase()}`}>
      {/* Editor Header */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="min-w-0">
          <h1 className="text-[20px] font-bold tracking-tight" style={{ color: 'var(--m-text-primary)' }}>
            {mode === 'INVOICE' ? 'Buat Invoice' : 'Buat PKB'}
          </h1>
          <p
            className="text-[11.5px] font-mono truncate mt-0.5"
            style={{ color: 'var(--m-text-muted)' }}
          >
            {targetFilename}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <label
            className="inline-flex items-center gap-1 px-2.5 min-h-[38px] rounded-xl text-xs font-semibold"
            style={{
              backgroundColor: 'var(--m-bg-surface)',
              border: '1px solid var(--m-border-hairline)',
              color: 'var(--m-text-primary)',
            }}
          >
            <LayoutTemplate className="w-3.5 h-3.5" style={{ color: 'var(--m-text-muted)' }} aria-hidden="true" />
            <select
              aria-label="Template Desain"
              value={templateStyle}
              onChange={(e) => onChangeTemplateStyle(parseTemplateStyle(e.target.value))}
              className="bg-transparent outline-none text-xs font-semibold"
            >
              <option value="default">Default</option>
              <option value="newgen">New Gen</option>
            </select>
          </label>

          <button
            type="button"
            onClick={onRequestReset}
            aria-label="Reset Form"
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor: 'var(--m-bg-surface)',
              border: '1px solid var(--m-border-hairline)',
              color: 'var(--m-text-secondary)',
            }}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Swipeable Dual Pane */}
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
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div
              className="text-[10.5px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--m-text-muted)' }}
            >
              {mode === 'INVOICE' ? 'Grand Total' : 'Status Dokumen'}
            </div>
            <div
              className="text-sm font-bold tabular-nums truncate"
              style={{ color: 'var(--m-text-primary)' }}
            >
              {mode === 'INVOICE' ? `Rp ${formatCurrencyComma(invoiceGrandTotal)}` : 'Siap Unduh PDF'}
            </div>
          </div>

          <button
            type="button"
            disabled={isSavingAndDownloading}
            onClick={handlePrimaryClick}
            data-testid="mobile-editor-primary-cta"
            className="min-h-[44px] px-4 rounded-[13px] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-all active:scale-95"
            style={{
              backgroundColor: justClickedPkb ? '#16A34A' : 'var(--m-accent-primary)',
              color: '#FFFFFF',
            }}
          >
            {isSavingAndDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : justClickedPkb ? (
              <Check className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {mode === 'INVOICE'
                ? 'Simpan & Download'
                : justClickedPkb
                ? 'Mengunduh!'
                : 'Download PDF'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
