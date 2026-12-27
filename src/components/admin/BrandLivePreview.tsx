import React from 'react';
import { MessageCircle, Send, Sparkles, ShieldCheck } from 'lucide-react';
import { buildBrandThemeTokens, getBrandBadgeStyle, getBrandButtonStyle } from '../../utils/brandTheme';

interface BrandLivePreviewProps {
  storeName: string;
  themeColor: string;
  logoPreviewUrl?: string | null;
  isDark?: boolean;
}

export const BrandLivePreview: React.FC<BrandLivePreviewProps> = ({
  storeName,
  themeColor,
  logoPreviewUrl,
  isDark = true,
}) => {
  const tokens = buildBrandThemeTokens(themeColor);
  const displayName = storeName.trim() || 'Sua Loja';
  const initials = displayName.slice(0, 2).toUpperCase();

  const barStyle = tokens ? { backgroundColor: tokens.color } : undefined;
  const badgeStyle = getBrandBadgeStyle(tokens);
  const buttonStyle = getBrandButtonStyle(tokens);

  return (
    <div
      data-testid="brand-live-preview"
      className={`rounded-2xl border overflow-hidden transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
      }`}
    >
      {/* Faixa superior da vitrine */}
      <div
        data-testid="brand-preview-strip"
        className="h-2.5 w-full transition-colors"
        style={barStyle || { backgroundColor: '#2563eb' }}
      />

      <div className="p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-[10px] font-bold uppercase tracking-wider ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Prévia ao vivo da vitrine
          </span>
          {tokens?.isLight && (
            <span
              className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300'
                  : 'bg-slate-100 border-slate-200 text-slate-600'
              }`}
            >
              Texto escuro automático
            </span>
          )}
        </div>

        {/* Topo simulado da loja */}
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-xl border overflow-hidden shrink-0 flex items-center justify-center font-bold text-xs ${
              isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200'
            }`}
            style={!logoPreviewUrl && tokens ? { backgroundColor: tokens.color, color: tokens.textColor } : undefined}
          >
            {logoPreviewUrl ? (
              <img
                src={logoPreviewUrl}
                alt={`Prévia do logotipo de ${displayName}`}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {displayName}
              </p>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                data-testid="brand-preview-badge"
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border transition-colors"
                style={badgeStyle}
              >
                <Sparkles className="h-2.5 w-2.5" />
                Destaque
              </span>
            </div>
          </div>
        </div>

        {/* Botões simulados (principal + proposta na cor da marca; WhatsApp sempre verde) */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <span
            data-testid="brand-preview-primary-btn"
            className="inline-flex items-center justify-center px-2 py-1.5 rounded-xl text-[10px] font-bold border text-center transition-colors"
            style={buttonStyle}
          >
            Ver anúncio
          </span>
          <span
            data-testid="brand-preview-proposal-btn"
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[10px] font-bold border text-center transition-colors"
            style={buttonStyle}
          >
            <Send className="h-2.5 w-2.5 shrink-0" />
            Proposta
          </span>
          <span
            data-testid="brand-preview-whatsapp-btn"
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[10px] font-bold bg-emerald-600 text-white text-center"
          >
            <MessageCircle className="h-2.5 w-2.5 shrink-0" />
            WhatsApp
          </span>
        </div>
      </div>
    </div>
  );
};
