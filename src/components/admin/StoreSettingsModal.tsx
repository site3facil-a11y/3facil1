import React, { useState, useEffect } from 'react';
import { X, Save, Store, Trash2, Eye, EyeOff, ShieldCheck, Phone, Mail, MapPin, Palette } from 'lucide-react';
import { StoreProfile } from '../../types/store';
import { useStoreContext } from '../../context/StoreContext';
import {
  getMetroNeighborhoodPlaceholder,
  getNeighborhoodSuggestions,
} from '../../data/belemAddresses';
import { apiService } from '../../services/apiService';
import { normalizeHexColor } from '../../utils/brandTheme';
import { BrandLivePreview } from './BrandLivePreview';
import { StoreLogoUploadField } from './StoreLogoUploadField';

interface StoreSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: StoreProfile;
}

export const StoreSettingsModal: React.FC<StoreSettingsModalProps> = ({
  isOpen,
  onClose,
  store,
}) => {
  const { updateStore, deleteStore, stores } = useStoreContext();

  const [name, setName] = useState(store?.name || '');
  const [slogan, setSlogan] = useState(store?.slogan || '');
  const [description, setDescription] = useState(store?.description || '');
  const [phone, setPhone] = useState(store?.phone || '');
  const [whatsapp, setWhatsapp] = useState(store?.whatsapp || '');
  const [email, setEmail] = useState(store?.email || store?.ownerEmail || '');
  const [address, setAddress] = useState(store?.address || '');
  const [neighborhood, setNeighborhood] = useState(store?.neighborhood || '');
  const [city, setCity] = useState(store?.city || '');
  const [state, setState] = useState(store?.state || '');
  const [instagram, setInstagram] = useState(store?.instagram || '');
  const [logoUrl, setLogoUrl] = useState(store?.logoUrl || '');
  const [bannerUrl, setBannerUrl] = useState(store?.bannerUrl || '');
  const [themeColor, setThemeColor] = useState(store?.themeColor || '#2563eb');
  const [themeColorDirty, setThemeColorDirty] = useState(false);
  const [ownerName, setOwnerName] = useState(store?.ownerName || '');
  const [ownerDocument, setOwnerDocument] = useState(store?.ownerDocument || '');
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingLogoPreviewUrl, setPendingLogoPreviewUrl] = useState<string | null>(null);
  const [logoMarkedForRemoval, setLogoMarkedForRemoval] = useState(false);
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (store) {
      setName(store.name || '');
      setSlogan(store.slogan || '');
      setDescription(store.description || '');
      setPhone(store.phone || '');
      setWhatsapp(store.whatsapp || '');
      setEmail(store.email || store.ownerEmail || '');
      setAddress(store.address || '');
      setNeighborhood(store.neighborhood || '');
      setCity(store.city || '');
      setState(store.state || '');
      setInstagram(store.instagram || '');
      setLogoUrl(store.logoUrl || '');
      setBannerUrl(store.bannerUrl || '');
      setThemeColor(store.themeColor || '#2563eb');
      setThemeColorDirty(false);
      setOwnerName(store.ownerName || '');
      setOwnerDocument(store.ownerDocument || '');
      setPendingLogoFile(null);
      setPendingLogoPreviewUrl(null);
      setLogoMarkedForRemoval(false);
      setLogoUploadError(null);
      setSaveError(null);
    }
  }, [store, isOpen]);

  if (!isOpen || !store) return null;

  const isImovel = store.type === 'imovel';

  const handleSelectLogoFile = (file: File) => {
    setLogoUploadError(null);
    setLogoMarkedForRemoval(false);
    setPendingLogoFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setPendingLogoPreviewUrl(ev.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoUploadError(null);
    if (pendingLogoFile) {
      setPendingLogoFile(null);
      setPendingLogoPreviewUrl(null);
      return;
    }
    setLogoMarkedForRemoval(true);
  };

  const handleCancelPendingLogo = () => {
    setPendingLogoFile(null);
    setPendingLogoPreviewUrl(null);
    setLogoUploadError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    setLogoUploadError(null);

    try {
      let nextLogoUrl = logoMarkedForRemoval ? '' : logoUrl.trim();
      if (pendingLogoFile) {
        const uploadRes = await apiService.uploadStoreImage(pendingLogoFile, store.id);
        if (!uploadRes.success || !uploadRes.url) {
          const errMsg = uploadRes.error || 'Não foi possível enviar o logotipo. O logotipo atual foi mantido.';
          setLogoUploadError(errMsg);
          setSaveError(errMsg);
          return;
        }
        nextLogoUrl = uploadRes.url;
      }

      const normalizedNext = normalizeHexColor(themeColor);
      const normalizedPrev = normalizeHexColor(store.themeColor);
      const colorChanged = Boolean(normalizedNext && normalizedNext !== normalizedPrev);
      const nextThemeColorCustomized =
        Boolean(store.themeColorCustomized) || themeColorDirty || colorChanged;

      const saved = await updateStore({
        ...store,
        name: name.trim(),
        slogan: slogan.trim(),
        description: description.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.replace(/\D/g, ''),
        email: email.trim(),
        address: address.trim(),
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: state.trim(),
        instagram: instagram.trim(),
        logoUrl: nextLogoUrl,
        bannerUrl: bannerUrl.trim(),
        themeColor: normalizedNext || themeColor,
        themeColorCustomized: nextThemeColorCustomized,
        ownerName: ownerName.trim(),
        ownerDocument: ownerDocument.trim(),
      });

      if (!saved) {
        setSaveError('Não foi possível salvar as alterações da loja no servidor.');
        return;
      }

      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    if (confirm(`Tem certeza que deseja excluir a loja "${store.name}" e todos os seus itens cadastrados?`)) {
      deleteStore(store.id);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200">
      
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Store className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-white">
                Configurações da Loja, Contatos & Senha
              </h3>
              <p className="text-xs text-slate-400">
                Altere a senha de login, WhatsApp, e-mail comercial e dados cadastrais
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {saveError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium"
            >
              {saveError}
            </div>
          )}
          
          {/* Senha e Acesso */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="flex items-center space-x-2 text-emerald-400 font-bold text-xs">
              <ShieldCheck className="h-4 w-4" />
              <span>Acesso & Senha da Loja</span>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">E-mail de Login da Loja *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-900 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Senha de Acesso ao Painel</label>
                <div className="relative">
                  <input
                    type="text"
                    disabled
                    value="••••••••••••"
                    className="w-full bg-slate-900 text-slate-500 text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-800 pr-20 cursor-not-allowed opacity-75"
                  />
                  <a
                    href="/?reset=true"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-blue-400 hover:text-blue-300 bg-slate-800 px-2 py-1 rounded-lg"
                  >
                    Redefinir
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Dados Principais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Nome da Empresa / Loja *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Slogan / Subtítulo</label>
              <input
                type="text"
                value={slogan}
                onChange={(e) => setSlogan(e.target.value)}
                className="w-full bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">WhatsApp de Vendas *</label>
              <input
                type="text"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ex: 91985931012"
                className="w-full bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Telefone Fixo / Adicional</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isImovel ? 'Responsável / Corretor' : 'Responsável pela Loja'}
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Ex: Carlos Eduardo"
                className="w-full bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isImovel ? 'CRECI / CPF / CNPJ' : 'CPF / CNPJ'}
              </label>
              <input
                type="text"
                value={ownerDocument}
                onChange={(e) => setOwnerDocument(e.target.value)}
                placeholder={isImovel ? 'Ex: CRECI 10016' : 'Ex: 00.000.000/0001-00'}
                className="w-full bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Bairro</label>
              <input
                type="text"
                autoComplete="off"
                list="store-settings-neighborhood-suggestions"
                placeholder={getMetroNeighborhoodPlaceholder(city)}
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
              />
              <datalist id="store-settings-neighborhood-suggestions">
                {getNeighborhoodSuggestions(city, state).map((suggestion) => (
                  <option key={suggestion} value={suggestion} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Cidade / UF</label>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  autoComplete="off"
                  list="store-settings-city-suggestions"
                  placeholder="Belém"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="col-span-2 bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
                />
                <datalist id="store-settings-city-suggestions">
                  <option value="Belém" />
                  <option value="Ananindeua" />
                  <option value="Icoaraci" />
                  <option value="Marituba" />
                  <option value="Benevides" />
                </datalist>
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value.toUpperCase())}
                  maxLength={2}
                  placeholder="PA"
                  className="col-span-1 bg-slate-950 text-slate-200 text-xs uppercase text-center px-2 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Instagram (@)</label>
              <input
                type="text"
                placeholder="@sua_loja"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                className="w-full bg-slate-950 text-slate-200 text-xs px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Cor Primária</label>
              <div className="flex items-center space-x-2">
                <input
                  type="color"
                  aria-label="Cor Primária"
                  value={normalizeHexColor(themeColor) || '#2563eb'}
                  onChange={(e) => {
                    setThemeColor(e.target.value);
                    setThemeColorDirty(true);
                  }}
                  className="w-9 h-9 rounded-xl cursor-pointer border-0 bg-transparent p-0"
                />
                <input
                  type="text"
                  aria-label="Código hexadecimal da cor primária"
                  value={themeColor}
                  onChange={(e) => {
                    setThemeColor(e.target.value);
                    setThemeColorDirty(true);
                  }}
                  className="flex-1 bg-slate-950 text-slate-200 text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Seção de Identidade Visual: Logo e Banner */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
            <div className="flex items-center space-x-2 text-blue-400 font-bold text-xs">
              <Palette className="h-4 w-4" />
              <span>Identidade Visual: Banner e Logomarca</span>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {/* Logo */}
              <StoreLogoUploadField
                currentLogoUrl={logoUrl}
                pendingPreviewUrl={pendingLogoPreviewUrl}
                isMarkedForRemoval={logoMarkedForRemoval}
                storeName={name}
                isDark={true}
                disabled={isSaving}
                onSelectFile={handleSelectLogoFile}
                onRemoveLogo={handleRemoveLogo}
                onCancelNewFile={handleCancelPendingLogo}
                errorMessage={logoUploadError}
                onValidationError={setLogoUploadError}
              />

              {/* Prévia ao vivo */}
              <BrandLivePreview
                storeName={name}
                themeColor={themeColor}
                logoPreviewUrl={
                  pendingLogoPreviewUrl || (logoMarkedForRemoval ? null : logoUrl || null)
                }
                isDark={true}
              />

              {/* Banner */}
              <div className="space-y-2">
                <label className="block text-xs text-slate-300 font-medium">Banner de Fundo do Topo</label>
                <div className="space-y-1.5">
                  <div className="h-14 rounded-xl border border-slate-700 bg-slate-900 overflow-hidden relative">
                    {bannerUrl ? (
                      <img src={bannerUrl} alt="Banner" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                        Banner Padrão Ativo
                      </div>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="text"
                      placeholder="URL do banner (https://...)"
                      value={bannerUrl}
                      onChange={(e) => setBannerUrl(e.target.value)}
                      className="flex-1 bg-slate-900 text-slate-200 text-xs px-3 py-1.5 rounded-lg border border-slate-800 focus:outline-none focus:border-blue-500"
                    />
                    <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium px-2.5 py-1.5 rounded-md transition shrink-0">
                      <span>📁 Subir</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              if (typeof ev.target?.result === 'string') {
                                setBannerUrl(ev.target.result);
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <span className="block text-[10px] text-slate-500">Recomendado: 1600x600px, formato paisagem</span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Sobre a Empresa / Bio</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-950 text-slate-200 text-xs p-3 rounded-xl border border-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
            {stores.length > 1 ? (
              <button
                type="button"
                onClick={handleDelete}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-medium border border-rose-500/20 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Excluir Loja</span>
              </button>
            ) : <div />}

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold shadow-md transition"
              >
                <Save className="h-4 w-4" />
                <span>{isSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
              </button>
            </div>
          </div>

        </form>

      </div>

    </div>
  );
};
