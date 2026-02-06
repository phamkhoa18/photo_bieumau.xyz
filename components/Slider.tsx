import React from 'react';

interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (val: number) => void;
  disabled?: boolean;
}

export const Slider: React.FC<SliderProps> = ({ 
  label, 
  value, 
  min = 0, 
  max = 100, 
  onChange,
  disabled = false
}) => {
  return (
    <div className="mb-5">
      <div className="flex justify-between items-center mb-2">
        <label className="text-[13px] font-medium text-[#1d1d1f]">{label}</label>
        <span className="text-[12px] font-medium text-[#6e6e73] tabular-nums">{value}</span>
      </div>
      <div className="relative pt-1 py-2 -my-2">
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onTouchStart={(e) => e.stopPropagation()}
          disabled={disabled}
          className="w-full h-2 sm:h-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        />
      </div>
    </div>
  );
};
