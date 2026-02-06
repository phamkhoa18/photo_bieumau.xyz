import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronsLeftRight } from 'lucide-react';

interface CompareSliderProps {
  original: string;
  processed: string;
}

export const CompareSlider: React.FC<CompareSliderProps> = ({ original, processed }) => {
  const [sliderPosition, setSliderPosition] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMove = useCallback((clientX: number) => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
      const percent = (x / rect.width) * 100;
      setSliderPosition(percent);
    }
  }, []);

  useEffect(() => {
    const onMouseUp = () => setIsDragging(false);
    const onMouseMove = (e: MouseEvent) => {
      if (isDragging) handleMove(e.clientX);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (isDragging) handleMove(e.touches[0].clientX);
    };

    if (isDragging) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      window.addEventListener('touchmove', onTouchMove);
      window.addEventListener('touchend', onMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onMouseUp);
    };
  }, [isDragging, handleMove]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full select-none overflow-hidden cursor-crosshair group touch-none rounded-xl"
      onMouseDown={(e) => {
          setIsDragging(true);
          handleMove(e.clientX);
      }}
      onTouchStart={(e) => {
          setIsDragging(true);
          handleMove(e.touches[0].clientX);
      }}
    >
      <img
        src={original}
        alt="Original"
        className="absolute top-0 left-0 w-full h-full object-contain pointer-events-none select-none"
        draggable={false}
      />
      <div
        className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none select-none"
        style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
      >
        <img
          src={processed}
          alt="Processed"
          className="w-full h-full object-contain"
          draggable={false}
        />
      </div>
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-white/80 backdrop-blur-md z-20 pointer-events-none shadow-lg"
        style={{ left: `${sliderPosition}%` }}
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 bg-white rounded-full shadow-[0_2px_12px_rgba(0,0,0,0.15)] flex items-center justify-center text-[#1d1d1f] border border-[rgba(0,0,0,0.06)]">
          <ChevronsLeftRight className="w-5 h-5 text-[#6e6e73]" strokeWidth={1.5} />
        </div>
      </div>
      <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur text-[#1d1d1f] px-3 py-1.5 rounded-full text-[11px] font-semibold pointer-events-none shadow-sm border border-[rgba(0,0,0,0.06)]">
        TRƯỚC
      </div>
      <div className="absolute bottom-3 right-3 bg-[#0071e3] text-white px-3 py-1.5 rounded-full text-[11px] font-semibold pointer-events-none shadow-sm">
        SAU
      </div>
    </div>
  );
};
