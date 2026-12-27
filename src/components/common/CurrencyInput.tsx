import React, { useState, useEffect } from 'react';
import { parseCurrencyInput, formatCurrency, formatCurrencyExtended } from '../../utils/formatters';

interface CurrencyInputProps {
  label?: string;
  value: number;
  onChange: (val: number) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  colorTheme?: 'emerald' | 'blue' | 'purple' | 'amber' | 'slate';
  id?: string;
  isDark?: boolean;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  label,
  value,
  onChange,
  placeholder = '0,00',
  required = false,
  className = '',
  colorTheme = 'emerald',
  id,
  isDark = true,
}) => {
  // Formata o número inicial para texto legível
  const formatInitial = (val: number): string => {
    if (!val || isNaN(val) || val === 0) return '';
    return new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: val % 1 !== 0 ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(val);
  };

  const [text, setText] = useState<string>(() => formatInitial(value));
  const [isFocused, setIsFocused] = useState(false);

  // Sincroniza se o valor numérico externo mudar (ex: ao abrir item para edição)
  useEffect(() => {
    if (!isFocused) {
      setText(formatInitial(value));
    }
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    setText(rawVal);
    const parsed = parseCurrencyInput(rawVal);
    onChange(parsed);
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = parseCurrencyInput(text);
    onChange(parsed);
    setText(formatInitial(parsed));
  };

  const handleFocus = () => {
    setIsFocused(true);
  };

  const themeColors = {
    emerald: {
      border: 'focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30',
      badge: isDark
        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    blue: {
      border: 'focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30',
      badge: isDark
        ? 'bg-blue-950/60 text-blue-300 border-blue-800/60'
        : 'bg-blue-50 text-blue-700 border-blue-200',
    },
    purple: {
      border: 'focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30',
      badge: isDark
        ? 'bg-purple-950/60 text-purple-300 border-purple-800/60'
        : 'bg-purple-50 text-purple-700 border-purple-200',
    },
    amber: {
      border: 'focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30',
      badge: isDark
        ? 'bg-amber-950/60 text-amber-300 border-amber-800/60'
        : 'bg-amber-50 text-amber-700 border-amber-200',
    },
    slate: {
      border: 'focus:border-slate-400 focus:ring-1 focus:ring-slate-400/30',
      badge: isDark
        ? 'bg-slate-800 text-slate-300 border-slate-700'
        : 'bg-slate-100 text-slate-700 border-slate-200',
    },
  }[colorTheme];

  const currentNumeric = parseCurrencyInput(text);
  const extendedText = formatCurrencyExtended(currentNumeric);

  return (
    <div className="w-full">
      {label && (
        <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
          {label}
        </label>
      )}

      <div className="relative">
        <span className={`absolute left-3 top-2.5 text-xs font-semibold select-none ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          R$
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          required={required}
          placeholder={placeholder}
          value={text}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className={`w-full text-sm font-bold pl-9 pr-3 py-2.5 rounded-xl border transition-all focus:outline-none ${
            isDark
              ? 'bg-slate-950 text-slate-100 border-slate-800'
              : 'bg-white text-slate-900 border-slate-300'
          } ${themeColors.border} ${className}`}
        />
      </div>

      {/* Badge de visualização do valor formatado em tempo real com extenso */}
      {currentNumeric > 0 && (
        <div className={`mt-1.5 flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${themeColors.badge} animate-in fade-in duration-150`}>
          <span className="font-bold">{formatCurrency(currentNumeric)}</span>
          {extendedText && (
            <span className="opacity-90 font-medium">
              ({extendedText})
            </span>
          )}
        </div>
      )}
    </div>
  );
};
