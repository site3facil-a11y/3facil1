import React, { useRef, useState } from 'react';
import { Upload, Trash2, AlertCircle, RefreshCw } from 'lucide-react';

export const ALLOWED_LOGO_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const LOGO_UPLOAD_HELPER_TEXT =
  'Use uma imagem quadrada, de preferência 400×400 pixels, em PNG, JPG ou WebP, com até 5 MB. PNG com fundo transparente fica melhor.';

const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

export function validateLogoFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const lowerName = (file.name || '').toLowerCase();
  const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

  if (!ALLOWED_LOGO_MIME_TYPES.includes(mime as any) || (!hasAllowedExt && lowerName.includes('.'))) {
    return 'Formato inválido. Envie apenas uma imagem em PNG, JPG ou WebP.';
  }

  if (file.size > MAX_LOGO_SIZE_BYTES) {
    return 'A imagem ultrapassa o limite de 5 MB. Escolha um arquivo menor.';
  }

  return null;
}

interface StoreLogoUploadFieldProps {
  currentLogoUrl?: string | null;
  pendingPreviewUrl?: string | null;
  isMarkedForRemoval?: boolean;
  storeName: string;
  isDark?: boolean;
  disabled?: boolean;
  onSelectFile: (file: File) => void;
  onRemoveLogo: () => void;
  onCancelNewFile?: () => void;
  errorMessage?: string | null;
  onValidationError?: (message: string | null) => void;
}

export const StoreLogoUploadField: React.FC<StoreLogoUploadFieldProps> = ({
  currentLogoUrl,
  pendingPreviewUrl,
  isMarkedForRemoval = false,
  storeName,
  isDark = true,
  disabled = false,
  onSelectFile,
  onRemoveLogo,
  onCancelNewFile,
  errorMessage,
  onValidationError,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const visibleError = errorMessage || localError;
  const hasCurrentLogo = Boolean(currentLogoUrl && currentLogoUrl.trim());
  const hasPendingLogo = Boolean(pendingPreviewUrl);
  const showingAnyLogo = hasPendingLogo || (hasCurrentLogo && !isMarkedForRemoval);

  const handleOpenPicker = () => {
    if (disabled) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so choosing the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    const validationError = validateLogoFile(file);
    if (validationError) {
      setLocalError(validationError);
      onValidationError?.(validationError);
      return;
    }

    setLocalError(null);
    onValidationError?.(null);
    onSelectFile(file);
  };

  const handleRemove = () => {
    setLocalError(null);
    onValidationError?.(null);
    onRemoveLogo();
  };

  const handleCancelPending = () => {
    setLocalError(null);
    onValidationError?.(null);
    onCancelNewFile?.();
  };

  const initials = (storeName.trim() || 'SL').slice(0, 2).toUpperCase();

  return (
    <div className="space-y-2.5">
      <label
        className={`block text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
      >
        Logotipo da Loja
      </label>

      {/* Previews: atual e novo antes de salvar */}
      <div className="flex flex-wrap items-start gap-3">
        {/* Atual */}
        <div className="flex flex-col items-center gap-1">
          <div
            className={`w-16 h-16 rounded-2xl border overflow-hidden flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-slate-400'
                : 'bg-white border-slate-300 text-slate-500'
            } ${isMarkedForRemoval && !hasPendingLogo ? 'opacity-40 grayscale' : ''}`}
          >
            {hasCurrentLogo ? (
              <img
                src={currentLogoUrl!}
                alt="Logotipo atual da loja"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-xs font-bold">{initials}</span>
            )}
          </div>
          <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {hasPendingLogo ? 'Atual' : isMarkedForRemoval ? 'Será removido' : hasCurrentLogo ? 'Atual' : 'Sem logo'}
          </span>
        </div>

        {/* Novo (prévia antes de salvar) */}
        {hasPendingLogo && (
          <div className="flex flex-col items-center gap-1">
            <div
              className="w-16 h-16 rounded-2xl border-2 border-emerald-500 overflow-hidden flex items-center justify-center shrink-0 bg-white/90"
              data-testid="new-logo-preview"
            >
              <img
                src={pendingPreviewUrl!}
                alt="Prévia do novo logotipo"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="text-[10px] font-semibold text-emerald-500">Novo (prévia)</span>
          </div>
        )}

        {/* Botões */}
        <div className="flex-1 min-w-[160px] space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            data-testid="logo-file-input"
            onChange={handleFileChange}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={handleOpenPicker}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition disabled:opacity-50 ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                  : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs'
              }`}
            >
              {showingAnyLogo ? (
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Upload className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{hasPendingLogo ? 'Trocar logotipo' : 'Enviar logotipo'}</span>
            </button>

            {showingAnyLogo && (
              <button
                type="button"
                disabled={disabled}
                onClick={handleRemove}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition disabled:opacity-50 ${
                  isDark
                    ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border-rose-500/30'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                <span>Remover logotipo</span>
              </button>
            )}

            {hasPendingLogo && onCancelNewFile && (
              <button
                type="button"
                disabled={disabled}
                onClick={handleCancelPending}
                className={`text-[11px] font-medium underline ${
                  isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Manter atual
              </button>
            )}
          </div>

          <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {LOGO_UPLOAD_HELPER_TEXT}
          </p>
        </div>
      </div>

      {visibleError && (
        <div
          role="alert"
          className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs font-medium ${
            isDark
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{visibleError}</span>
        </div>
      )}
    </div>
  );
};
