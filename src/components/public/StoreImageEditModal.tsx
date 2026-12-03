import React, { useState, useRef, useEffect } from 'react';
import { X, Upload, Link2, RotateCcw, Loader2, AlertCircle, Image as ImageIcon, Check } from 'lucide-react';
import { StoreProfile } from '../../types/store';
import { apiService } from '../../services/apiService';

export type BrandingEditTarget = 'banner' | 'logo';

interface StoreImageEditModalProps {
  isOpen: boolean;
  target: BrandingEditTarget | null;
  store: StoreProfile;
  currentImageUrl: string;
  isDark: boolean;
  onClose: () => void;
  onSaveUrl: (nextUrl: string) => Promise<{ success: boolean; error?: string }>;
}

const isSafeImageInputUrl = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

export const StoreImageEditModal: React.FC<StoreImageEditModalProps> = ({
  isOpen,
  target,
  store,
  currentImageUrl,
  isDark,
  onClose,
  onSaveUrl,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && target) {
      const existing = target === 'banner' ? store.bannerUrl || '' : store.logoUrl || '';
      setUrlInput(existing);
      setPreviewUrl(existing || currentImageUrl || '');
      setErrorMsg(null);
      setIsProcessing(false);
    }
  }, [isOpen, target, store.bannerUrl, store.logoUrl, currentImageUrl]);

  if (!isOpen || !target) return null;

  const isBanner = target === 'banner';
  const title = isBanner ? 'Alterar Fundo do Banner' : 'Alterar Imagem da Logo';
  const recommendation = isBanner
    ? 'Recomendado: imagem horizontal (ex: 1600×600px), até 5MB.'
    : 'Recomendado: imagem quadrada (ex: 400×400px), até 5MB.';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('A imagem excede o limite máximo de 5MB.');
      return;
    }

    setErrorMsg(null);
    setIsProcessing(true);

    try {
      const uploadRes = await apiService.uploadStoreImage(file, store.id);
      if (!uploadRes.success || !uploadRes.url) {
        setErrorMsg(uploadRes.error || 'Falha ao enviar a imagem.');
        setIsProcessing(false);
        return;
      }

      const saveRes = await onSaveUrl(uploadRes.url);
      if (!saveRes.success) {
        setErrorMsg(saveRes.error || 'Imagem enviada, mas não foi possível salvar na loja.');
        setIsProcessing(false);
        return;
      }

      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro inesperado ao enviar a imagem.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSaveTypedUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = urlInput.trim();
    if (!clean) {
      setErrorMsg('Informe o endereço (URL) da imagem ou clique em "Escolher do dispositivo".');
      return;
    }
    if (!isSafeImageInputUrl(clean)) {
      setErrorMsg('Informe uma URL válida começando com https://, http:// ou /uploads/.');
      return;
    }

    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const res = await onSaveUrl(clean);
      if (!res.success) {
        setErrorMsg(res.error || 'Não foi possível atualizar a imagem.');
        return;
      }
      onClose();
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestoreDefault = async () => {
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const res = await onSaveUrl('');
      if (!res.success) {
        setErrorMsg(res.error || 'Não foi possível restaurar a imagem padrão.');
        return;
      }
      onClose();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => !isProcessing && onClose()}
    >
      <div
        className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`px-5 py-4 border-b flex items-center justify-between ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-500">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">{title}</h3>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {store.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            aria-label="Fechar editor de imagem"
            className={`p-2 rounded-xl transition ${
              isDark
                ? 'bg-slate-800 text-slate-400 hover:text-white'
                : 'bg-slate-100 text-slate-500 hover:text-slate-900'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Preview */}
          <div className="flex flex-col items-center">
            {isBanner ? (
              <div
                className={`w-full h-32 rounded-2xl overflow-hidden border ${
                  isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Prévia do banner"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                    Sem imagem personalizada
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`w-28 h-28 rounded-2xl overflow-hidden border-2 p-1 shadow ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-white border-slate-200'
                }`}
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Prévia da logo"
                    className="w-full h-full object-cover rounded-xl"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                    Logo padrão
                  </div>
                )}
              </div>
            )}
            <p className={`text-[11px] mt-2 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {recommendation}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Botão principal de upload de arquivo */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              data-testid="store-image-file-input"
            />
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-md transition"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Enviando e salvando...</span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  <span>Escolher imagem do dispositivo</span>
                </>
              )}
            </button>
          </div>

          {/* Opção de colar URL */}
          <form onSubmit={handleSaveTypedUrl} className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <label
              htmlFor="store-image-url-input"
              className={`block text-xs font-medium flex items-center gap-1.5 ${
                isDark ? 'text-slate-300' : 'text-slate-700'
              }`}
            >
              <Link2 className="h-3.5 w-3.5 text-slate-400" />
              <span>Ou informe o link (URL) da imagem</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="store-image-url-input"
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (isSafeImageInputUrl(e.target.value)) {
                    setPreviewUrl(e.target.value.trim() || currentImageUrl);
                  }
                }}
                placeholder="https://exemplo.com/imagem.jpg"
                className={`flex-1 text-xs px-3 py-2 rounded-xl border focus:outline-none focus:border-blue-500 ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 text-slate-100'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
              <button
                type="submit"
                disabled={isProcessing}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition flex items-center gap-1 whitespace-nowrap ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                }`}
              >
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>Salvar URL</span>
              </button>
            </div>
          </form>

          {/* Restaurar padrão */}
          {(isBanner ? Boolean(store.bannerUrl) : Boolean(store.logoUrl)) && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleRestoreDefault}
              className={`w-full py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                isDark
                  ? 'border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  : 'border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restaurar imagem padrão</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
