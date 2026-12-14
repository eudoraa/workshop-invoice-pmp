import React, { useEffect, useRef, useState } from 'react';

interface ScaledA4PreviewProps {
  children: React.ReactNode;
  onScaleChange?: (percent: number) => void;
}

const A4_BASE_WIDTH_PX = 794;

/**
 * Automatically scales a fixed 794px A4 preview sheet down to fit narrower containers
 * without horizontal scrolling, while keeping actual print output untouched.
 */
export const ScaledA4Preview: React.FC<ScaledA4PreviewProps> = ({
  children,
  onScaleChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(1);
  const [contentHeight, setContentHeight] = useState<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const measure = () => {
      const availableWidth = container.clientWidth;
      const nextScale =
        availableWidth > 0 ? Math.min(1, availableWidth / A4_BASE_WIDTH_PX) : 1;
      const measuredHeight = content.scrollHeight || content.offsetHeight;

      setScale((prev) => (Math.abs(prev - nextScale) > 0.002 ? nextScale : prev));
      if (measuredHeight > 0) {
        setContentHeight((prev) => (prev !== measuredHeight ? measuredHeight : prev));
      }
      onScaleChange?.(Math.round(nextScale * 100));
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(container);
    observer.observe(content);

    return () => observer.disconnect();
  }, [onScaleChange]);

  const scaledHeight =
    contentHeight !== null ? Math.ceil(contentHeight * scale) : undefined;

  return (
    <div ref={containerRef} className="w-full min-w-0 overflow-hidden">
      <div
        className="mx-auto"
        style={{
          width: `${Math.floor(A4_BASE_WIDTH_PX * scale)}px`,
          height: scaledHeight !== undefined ? `${scaledHeight}px` : 'auto',
          overflow: 'hidden',
        }}
      >
        <div
          ref={contentRef}
          style={{
            width: `${A4_BASE_WIDTH_PX}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};
