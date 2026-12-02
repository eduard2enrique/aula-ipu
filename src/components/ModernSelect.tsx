import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface ModernSelectOption {
  value: string;
  label: string;
}

interface ModernSelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: ModernSelectOption[];
  disabled?: boolean;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
  placeholder?: string;
}

export const ModernSelect: React.FC<ModernSelectProps> = ({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  disabled = false,
  size = 'md',
  align = 'left',
  className = '',
  placeholder = 'Seleccionar...',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const sizeClasses =
    size === 'sm'
      ? 'min-h-[38px] px-3 py-1.5 text-xs'
      : 'min-h-[44px] px-3.5 py-2 text-sm';

  const optionSizeClasses =
    size === 'sm' ? 'px-3 py-2 text-xs' : 'px-3 py-2.5 text-sm';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white text-left font-medium transition-all duration-150 ${sizeClasses} ${
          disabled
            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
            : open
            ? 'border-[#0F6CBF] text-[#1D2125] ring-3 ring-[#0F6CBF]/15'
            : 'border-[#CED4DA] text-[#1D2125] hover:border-slate-400 focus:border-[#0F6CBF] focus:ring-3 focus:ring-[#0F6CBF]/15 focus:outline-hidden'
        }`}
      >
        <span className="truncate">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#0F6CBF]' : 'text-slate-400'
          }`}
          aria-hidden="true"
        />
      </button>

      {open && !disabled && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute top-full z-50 mt-1.5 max-h-64 min-w-full w-max max-w-[min(92vw,360px)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2.5 rounded-lg text-left transition-colors ${optionSizeClasses} ${
                  isSelected
                    ? 'bg-[#EBF4FD] font-semibold text-[#0F6CBF]'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="leading-snug">{opt.label}</span>
                {isSelected && (
                  <Check className="h-4 w-4 shrink-0 text-[#0F6CBF]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
