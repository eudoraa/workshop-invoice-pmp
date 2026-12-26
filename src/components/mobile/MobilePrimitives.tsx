import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { formatCurrencyComma } from '../../utils/invoiceLogic';

/* ============================================================================
   1. MobileSheet — Spring Bottom Sheet with Backdrop & Escape support
============================================================================ */
interface MobileSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  testId?: string;
}

export const MobileSheet: React.FC<MobileSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  testId,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      style={{ backgroundColor: 'var(--m-backdrop)', backdropFilter: 'blur(4px)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={testId}
    >
      <div
        className="w-full max-w-lg rounded-t-[24px] px-4 pt-2.5 pb-6 max-h-[85dvh] overflow-y-auto m-view-enter"
        style={{
          backgroundColor: 'var(--m-bg-elevated)',
          borderTop: '1px solid var(--m-border-hairline)',
          boxShadow: 'var(--m-shadow-elevated)',
          paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
        }}
      >
        <div
          className="w-10 h-1 rounded-full mx-auto mb-3.5"
          style={{ backgroundColor: 'var(--m-border-strong)' }}
          aria-hidden="true"
        />
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2
              className="text-[15px] font-bold leading-snug"
              style={{ color: 'var(--m-text-primary)' }}
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--m-text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Tutup ${title}`}
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors"
            style={{
              backgroundColor: 'var(--m-bg-subtle)',
              color: 'var(--m-text-secondary)',
            }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

/* ============================================================================
   2. SlidingSegmentedTabs — Two-option pill with smooth synchronized transform
============================================================================ */
interface SlidingSegmentedTabsProps {
  leftLabel: string;
  rightLabel: string;
  activeIndex: 0 | 1;
  onChange: (idx: 0 | 1) => void;
  dragProgress?: number | null; // 0..1 when user is actively swiping
  ariaLabel: string;
  compact?: boolean;
}

export const SlidingSegmentedTabs: React.FC<SlidingSegmentedTabsProps> = ({
  leftLabel,
  rightLabel,
  activeIndex,
  onChange,
  dragProgress = null,
  ariaLabel,
  compact = false,
}) => {
  const pillOffset = dragProgress !== null ? dragProgress * 100 : activeIndex * 100;
  const isDragging = dragProgress !== null;

  return (
    <div
      className="relative grid grid-cols-2 p-1 rounded-[14px] select-none"
      style={{
        backgroundColor: 'var(--m-bg-subtle)',
        border: '1px solid var(--m-border-hairline)',
      }}
      role="tablist"
      aria-label={ariaLabel}
    >
      <div
        aria-hidden="true"
        className="absolute top-1 bottom-1 left-1 rounded-[10px] pointer-events-none"
        style={{
          width: 'calc(50% - 4px)',
          backgroundColor: 'var(--m-bg-surface)',
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.10)',
          transform: `translateX(${pillOffset}%)`,
          transition: isDragging ? 'none' : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
      <button
        type="button"
        role="tab"
        aria-selected={activeIndex === 0}
        onClick={() => onChange(0)}
        className={`relative z-10 rounded-[10px] font-semibold transition-colors ${
          compact ? 'min-h-[34px] text-[11.5px]' : 'min-h-[40px] text-xs'
        }`}
        style={{
          color: activeIndex === 0 ? 'var(--m-text-primary)' : 'var(--m-text-secondary)',
          fontWeight: activeIndex === 0 ? 700 : 600,
        }}
      >
        {leftLabel}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeIndex === 1}
        onClick={() => onChange(1)}
        className={`relative z-10 rounded-[10px] font-semibold transition-colors ${
          compact ? 'min-h-[34px] text-[11.5px]' : 'min-h-[40px] text-xs'
        }`}
        style={{
          color: activeIndex === 1 ? 'var(--m-text-primary)' : 'var(--m-text-secondary)',
          fontWeight: activeIndex === 1 ? 700 : 600,
        }}
      >
        {rightLabel}
      </button>
    </div>
  );
};

/* ============================================================================
   3. CountUpRupiah — Smooth KPI count-up respecting prefers-reduced-motion
============================================================================ */
export const CountUpRupiah: React.FC<{ value: number; className?: string }> = ({
  value,
  className = '',
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const prevValueRef = useRef<number>(value);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }

    const from = prevValueRef.current === value ? Math.round(value * 0.78) : prevValueRef.current;
    const start = performance.now();
    const duration = 520;
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(from + (value - from) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevValueRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span className={`tabular-nums ${className}`}>
      Rp {formatCurrencyComma(displayValue)}
    </span>
  );
};

/* ============================================================================
   4. SwipeableDualPane — Horizontal Swipe Left/Right with Axis Lock
============================================================================ */
interface SwipeableDualPaneProps {
  activePane: 0 | 1;
  onPaneChange: (nextPane: 0 | 1) => void;
  leftLabel?: string;
  rightLabel?: string;
  leftPane: React.ReactNode;
  rightPane: React.ReactNode;
}

export const SwipeableDualPane: React.FC<SwipeableDualPaneProps> = ({
  activePane,
  onPaneChange,
  leftLabel = 'Isi Data',
  rightLabel = 'Preview A4',
  leftPane,
  rightPane,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [dragOffsetPx, setDragOffsetPx] = useState<number | null>(null);
  const [dragProgress, setDragProgress] = useState<number | null>(null);

  const gestureRef = useRef({
    active: false,
    axis: null as 'x' | 'y' | null,
    startX: 0,
    startY: 0,
    startTime: 0,
    dx: 0,
  });

  const isIgnoredTarget = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(
      target.closest('input, textarea, select, button, a, [data-no-swipe="true"]')
    );
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || isIgnoredTarget(e.target)) return;
    const t = e.touches[0];
    gestureRef.current = {
      active: true,
      axis: null,
      startX: t.clientX,
      startY: t.clientY,
      startTime: Date.now(),
      dx: 0,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || e.touches.length !== 1) return;
    const t = e.touches[0];
    const cdx = t.clientX - g.startX;
    const cdy = t.clientY - g.startY;

    if (!g.axis) {
      if (Math.abs(cdx) < 8 && Math.abs(cdy) < 8) return;
      g.axis = Math.abs(cdx) > Math.abs(cdy) ? 'x' : 'y';
      if (g.axis === 'y') {
        g.active = false;
        return;
      }
    }

    g.dx = cdx;
    const width = viewportRef.current?.clientWidth || 360;
    let nextPx = -activePane * width + cdx;
    if (nextPx > 0) nextPx *= 0.22;
    if (nextPx < -width) nextPx = -width + (nextPx + width) * 0.22;
    setDragOffsetPx(nextPx);
    setDragProgress(Math.max(0, Math.min(1, -nextPx / width)));
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    if (!g.active) return;
    g.active = false;
    const wasHorizontal = g.axis === 'x';
    const dx = g.dx;
    const elapsed = Math.max(1, Date.now() - g.startTime);
    setDragOffsetPx(null);
    setDragProgress(null);
    if (!wasHorizontal) return;

    const width = viewportRef.current?.clientWidth || 360;
    const velocity = Math.abs(dx) / elapsed;
    const threshold = width * 0.22;

    if (dx < -threshold || (dx < -28 && velocity > 0.45)) {
      onPaneChange(1);
    } else if (dx > threshold || (dx > 28 && velocity > 0.45)) {
      onPaneChange(0);
    }
  };

  const isDragging = dragOffsetPx !== null;
  const trackTransform = isDragging
    ? `translateX(${dragOffsetPx}px)`
    : `translateX(${-activePane * 50}%)`;

  return (
    <div className="space-y-3">
      <div
        className="sticky top-0 z-20 pt-1 pb-2"
        style={{ backgroundColor: 'var(--m-bg-canvas)' }}
      >
        <SlidingSegmentedTabs
          leftLabel={leftLabel}
          rightLabel={rightLabel}
          activeIndex={activePane}
          onChange={onPaneChange}
          dragProgress={dragProgress}
          ariaLabel={`Beralih ${leftLabel} dan ${rightLabel}`}
        />
        <p
          className="text-[11px] text-center mt-1.5"
          style={{ color: 'var(--m-text-muted)' }}
        >
          Geser layar kiri / kanan untuk berpindah panel
        </p>
      </div>

      <div
        ref={viewportRef}
        className="overflow-hidden w-full"
        style={{ touchAction: 'pan-y' }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        data-testid="mobile-swipe-viewport"
      >
        <div
          className="flex w-[200%] will-change-transform items-start"
          style={{
            transform: trackTransform,
            transition: isDragging
              ? 'none'
              : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <div className="w-1/2 shrink-0 min-w-0 pr-0.5">{leftPane}</div>
          <div className="w-1/2 shrink-0 min-w-0 pl-0.5">{rightPane}</div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   5. MobileToastPill — Floating top capsule notification
============================================================================ */
export const MobileToastPill: React.FC<{ message: string }> = ({ message }) => {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="mobile-toast-pill"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] px-4 py-2.5 rounded-full text-xs font-semibold shadow-lg flex items-center gap-2 m-view-enter"
      style={{
        backgroundColor: '#0F172A',
        color: '#F8FAFC',
        border: '1px solid rgba(255,255,255,0.14)',
      }}
    >
      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
      <span className="truncate">{message}</span>
    </div>
  );
};
