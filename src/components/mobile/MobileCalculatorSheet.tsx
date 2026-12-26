import React, { useState } from 'react';
import { Check, Copy, Delete } from 'lucide-react';
import {
  applyPercent,
  backspace,
  CalculatorState,
  CalcOperator,
  clearAll,
  clearEntry,
  evaluateEquals,
  formatDisplayNumber,
  getRawCopyValue,
  inputDecimal,
  inputDigit,
  inputOperator,
  toggleSign,
} from '../../utils/calculatorLogic';
import { MobileSheet } from './MobilePrimitives';

interface MobileCalculatorSheetProps {
  isOpen: boolean;
  onClose: () => void;
  state: CalculatorState;
  onStateChange: React.Dispatch<React.SetStateAction<CalculatorState>>;
}

export const MobileCalculatorSheet: React.FC<MobileCalculatorSheetProps> = ({
  isOpen,
  onClose,
  state,
  onStateChange,
}) => {
  const [copied, setCopied] = useState(false);

  const displayStr = formatDisplayNumber(state.displayValue);

  const handleCopy = () => {
    const raw = getRawCopyValue(state);
    navigator.clipboard?.writeText(raw).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const op = (operator: CalcOperator) => onStateChange((prev) => inputOperator(prev, operator));

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Kalkulator Bengkel"
      subtitle="Hitung cepat jasa, sparepart & potongan"
      testId="mobile-calculator-sheet"
    >
      <div className="space-y-3">
        {/* Display */}
        <div
          className="p-4 rounded-2xl text-right relative"
          style={{
            backgroundColor: 'var(--m-bg-subtle)',
            border: '1px solid var(--m-border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Salin angka kalkulator"
            className="absolute left-3 top-3 p-2 rounded-lg text-xs inline-flex items-center gap-1"
            style={{
              backgroundColor: 'var(--m-bg-surface)',
              color: 'var(--m-text-secondary)',
            }}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <div
            className="text-xs tabular-nums min-h-[18px] pl-10 truncate"
            style={{ color: 'var(--m-text-muted)' }}
          >
            {state.expression || '\u00A0'}
          </div>
          <div
            className="text-[28px] font-bold tabular-nums tracking-tight mt-1 truncate"
            style={{ color: 'var(--m-text-primary)' }}
          >
            {displayStr}
          </div>
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: 'C', kind: 'op', onClick: () => onStateChange((p) => clearAll(p)) },
            { label: 'CE', kind: 'op', onClick: () => onStateChange((p) => clearEntry(p)) },
            { label: '%', kind: 'op', onClick: () => onStateChange((p) => applyPercent(p)) },
            { label: '÷', kind: 'op', onClick: () => op('/') },

            { label: '7', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '7')) },
            { label: '8', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '8')) },
            { label: '9', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '9')) },
            { label: '×', kind: 'op', onClick: () => op('*') },

            { label: '4', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '4')) },
            { label: '5', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '5')) },
            { label: '6', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '6')) },
            { label: '−', kind: 'op', onClick: () => op('-') },

            { label: '1', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '1')) },
            { label: '2', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '2')) },
            { label: '3', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '3')) },
            { label: '+', kind: 'op', onClick: () => op('+') },

            { label: '+/−', kind: 'num', onClick: () => onStateChange((p) => toggleSign(p)) },
            { label: '0', kind: 'num', onClick: () => onStateChange((p) => inputDigit(p, '0')) },
            { label: ',', kind: 'num', onClick: () => onStateChange((p) => inputDecimal(p)) },
            { label: '=', kind: 'eq', onClick: () => onStateChange((p) => evaluateEquals(p)) },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              className="min-h-[48px] rounded-[13px] text-base font-bold transition-transform active:scale-95"
              style={
                btn.kind === 'eq'
                  ? {
                      backgroundColor: 'var(--m-accent-primary)',
                      color: 'var(--m-accent-on-primary)',
                    }
                  : btn.kind === 'op'
                  ? {
                      backgroundColor: 'var(--m-accent-soft)',
                      color: 'var(--m-accent-text)',
                    }
                  : {
                      backgroundColor: 'var(--m-bg-subtle)',
                      color: 'var(--m-text-primary)',
                      border: '1px solid var(--m-border-hairline)',
                    }
              }
            >
              {btn.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onStateChange((p) => backspace(p))}
          className="w-full min-h-[42px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          style={{
            backgroundColor: 'var(--m-bg-subtle)',
            color: 'var(--m-text-secondary)',
          }}
        >
          <Delete className="w-4 h-4" aria-hidden="true" />
          <span>Hapus 1 Digit</span>
        </button>
      </div>
    </MobileSheet>
  );
};
