import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import {
  Package,
  DollarSign,
  Sparkles,
  Plus,
  Search,
  Edit,
  Trash2,
  ExternalLink,
  MessageCircle,
  Mail,
  Eye,
  CheckCircle2,
  Clock,
  Download,
  Upload,
  RefreshCw,
  Settings,
  Car,
  Home,
  ShoppingBag,
  Briefcase,
  Key,
  Phone,
  Lock,
  Globe,
  Palette,
  MapPin,
  Save,
  ShieldCheck,
  Building,
  Store as StoreIcon,
  Calendar,
  Kanban,
  Instagram,
  X,
  AlertTriangle,
  BarChart3,
  ArrowRight,
  TrendingUp
} from 'lucide-react';
import { LeadStatus, StoreItem, StoreProfile } from '../../types/store';
import { useStoreContext } from '../../context/StoreContext';
import { SafeImage } from '../common/SafeImage';
import { VirtualAttendantAvatar } from '../common/VirtualAttendantAvatar';
import { PanelSkeleton, ModalSkeleton } from '../common/SuspenseFallbacks';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { formatTrialDateBr } from '../../utils/trial';
import { getBelemCurrentMonth, getBelemMonthFromDate } from '../../utils/billing';
import {
  getAddressSuggestions,
  getMetroNeighborhoodPlaceholder,
  getMetroStreetPlaceholder,
  getNeighborhoodSuggestions,
} from '../../data/belemAddresses';

import { AdminPanelTab } from '../../utils/urlRouting';
import { apiService } from '../../services/apiService';
import {
  normalizeHexColor,
  buildBrandThemeTokens,
} from '../../utils/brandTheme';
import { BrandLivePreview } from './BrandLivePreview';
import { StoreLogoUploadField } from './StoreLogoUploadField';
import { DEMO_DISABLED_BUTTON_CLASS, DEMO_READONLY_TITLE } from '../../utils/demoMode';
import {
  ASSISTANT_WELCOME_FEATURES,
  ASSISTANT_WELCOME_MESSAGE,
  buildAssistantSummary,
  buildPopularItemsRanking,
  getSegmentFunnelLabels,
  hasSeenAssistantWelcome,
  markAssistantWelcomeSeen,
  PopularItemsRankingResult,
} from '../../utils/merchantAssistant';

const CRMKanban = lazy(() =>
  import('./CRMKanban').then((m) => ({ default: m.CRMKanban }))
);
const InstagramPostModal = lazy(() =>
  import('./InstagramPostModal').then((m) => ({ default: m.InstagramPostModal }))
);

interface AdminDashboardProps {
  activeTab?: AdminPanelTab;
  onTabChange?: (tab: AdminPanelTab) => void;
  onOpenNewItemModal: () => void;
  onEditItem: (item: StoreItem) => void;
  onOpenSettingsModal: () => void;
  onOpenNewStoreModal: () => void;
  onViewPublicStore: () => void;
  lastSavedItemNotice?: { item: StoreItem; isEdit: boolean } | null;
  onDismissSavedItemNotice?: () => void;
  onViewSavedItemInStore?: (item: StoreItem) => void;
  readOnly?: boolean;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  activeTab: controlledActiveTab,
  onTabChange,
  onOpenNewItemModal,
  onEditItem,
  onOpenSettingsModal,
  onOpenNewStoreModal,
  onViewPublicStore,
  lastSavedItemNotice,
  onDismissSavedItemNotice,
  onViewSavedItemInStore,
  readOnly = false,
}) => {
  const { 
    activeStore, 
    currentStoreItems, 
    currentStoreLeads, 
    deleteItem, 
    toggleItemFeatured, 
    updateItemStatus,
    updateLeadStatus,
    updateLeadSchedule,
    deleteLead,
    updateStore,
    exportDataJSON,
    importDataJSON,
    resetToDefaults,
    theme
  } = useStoreContext();

  const isDark = theme === 'dark';

  const [internalActiveTab, setInternalActiveTab] = useState<AdminPanelTab>('items');
  const activeTab = controlledActiveTab ?? internalActiveTab;
  const setActiveTab = (tab: AdminPanelTab) => {
    setInternalActiveTab(tab);
    onTabChange?.(tab);
  };
  const [searchTerm, setSearchTerm] = useState('');
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [instagramModalItem, setInstagramModalItem] = useState<StoreItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<StoreItem | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [crmFocusTarget, setCrmFocusTarget] = useState<{ status: LeadStatus; nonce: number } | null>(null);
  const [showAllPopularItems, setShowAllPopularItems] = useState(false);
  const evaluatedWelcomeStoreRef = useRef<string | null>(null);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState<boolean>(() =>
    !readOnly && Boolean(activeStore?.id) && !hasSeenAssistantWelcome(activeStore?.id)
  );

  useEffect(() => {
    if (readOnly || !activeStore?.id) {
      evaluatedWelcomeStoreRef.current = null;
      setShowWelcomeBanner(false);
      return;
    }
    if (evaluatedWelcomeStoreRef.current !== activeStore.id) {
      evaluatedWelcomeStoreRef.current = activeStore.id;
      const firstAccess = !hasSeenAssistantWelcome(activeStore.id);
      setShowWelcomeBanner(firstAccess);
      if (firstAccess) {
        markAssistantWelcomeSeen(activeStore.id);
      }
    }
  }, [activeStore?.id, readOnly]);

  // Estados para edição direta das configurações da loja
  const [storeName, setStoreName] = useState(activeStore?.name || '');
  const [storeSlogan, setStoreSlogan] = useState(activeStore?.slogan || '');
  const [storeDescription, setStoreDescription] = useState(activeStore?.description || '');
  const [storePhone, setStorePhone] = useState(activeStore?.phone || '');
  const [storeWhatsapp, setStoreWhatsapp] = useState(activeStore?.whatsapp || '');
  const [storeEmail, setStoreEmail] = useState(activeStore?.email || activeStore?.ownerEmail || '');
  const [storeNeighborhood, setStoreNeighborhood] = useState(activeStore?.neighborhood || '');
  const [storeCity, setStoreCity] = useState(activeStore?.city || '');
  const [storeState, setStoreState] = useState(activeStore?.state || '');
  const [storeAddress, setStoreAddress] = useState(activeStore?.address || '');
  const [storeInstagram, setStoreInstagram] = useState(activeStore?.instagram || '');
  const [storeLogoUrl, setStoreLogoUrl] = useState(activeStore?.logoUrl || '');
  const [storeBannerUrl, setStoreBannerUrl] = useState(activeStore?.bannerUrl || '');
  const [storeThemeColor, setStoreThemeColor] = useState(activeStore?.themeColor || '#2563eb');
  const [storeThemeColorDirty, setStoreThemeColorDirty] = useState(false);
  const [storeOwnerName, setStoreOwnerName] = useState(activeStore?.ownerName || '');
  const [storeOwnerDocument, setStoreOwnerDocument] = useState(activeStore?.ownerDocument || '');
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingLogoPreviewUrl, setPendingLogoPreviewUrl] = useState<string | null>(null);
  const [logoMarkedForRemoval, setLogoMarkedForRemoval] = useState(false);
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSaveError, setSettingsSaveError] = useState<string | null>(null);
  const [settingsSavedSuccess, setSettingsSavedSuccess] = useState(false);

  // Visitas da vitrine via Google Analytics 4 (somente dados desta loja)
  const [storeVisitsState, setStoreVisitsState] = useState<{
    loading: boolean;
    configured: boolean;
    visits: number | null;
    periodLabel: string;
    reason?: string;
  }>({
    loading: false,
    configured: false,
    visits: null,
    periodLabel: 'Últimos 30 dias',
  });

  useEffect(() => {
    if (readOnly || !activeStore?.id || typeof apiService.getStoreAnalyticsVisits !== 'function') return;
    let cancelled = false;
    setStoreVisitsState((prev) => ({ ...prev, loading: true }));
    apiService
      .getStoreAnalyticsVisits(activeStore.id, 30)
      .then((res) => {
        if (cancelled) return;
        setStoreVisitsState({
          loading: false,
          configured: res.configured,
          visits: res.visits,
          periodLabel: res.periodLabel || 'Últimos 30 dias',
          reason: res.reason,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setStoreVisitsState({
          loading: false,
          configured: false,
          visits: null,
          periodLabel: 'Últimos 30 dias',
          reason: 'Não foi possível consultar o Google Analytics no momento.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [activeStore?.id, readOnly]);

  // Ranking real de anúncios mais procurados (somente dados reais desta loja; não consulta API autenticada em readOnly)
  const [serverPopularState, setServerPopularState] = useState<{
    loaded: boolean;
    periodLabel: string;
    opensByItemId: Record<string, number>;
    lastOpenedAtByItemId: Record<string, string | null>;
  }>({
    loaded: false,
    periodLabel: 'Últimos 30 dias',
    opensByItemId: {},
    lastOpenedAtByItemId: {},
  });

  useEffect(() => {
    setShowAllPopularItems(false);
    if (readOnly || !activeStore?.id || typeof apiService.getStorePopularItems !== 'function') {
      setServerPopularState({
        loaded: false,
        periodLabel: 'Últimos 30 dias',
        opensByItemId: {},
        lastOpenedAtByItemId: {},
      });
      return;
    }
    let cancelled = false;
    apiService
      .getStorePopularItems(activeStore.id, 30)
      .then((res) => {
        if (cancelled) return;
        if (!res.success) {
          setServerPopularState({
            loaded: false,
            periodLabel: res.periodLabel || 'Últimos 30 dias',
            opensByItemId: {},
            lastOpenedAtByItemId: {},
          });
          return;
        }
        const opensMap: Record<string, number> = {};
        const lastMap: Record<string, string | null> = {};
        for (const row of res.items) {
          if (row.opens > 0) opensMap[row.itemId] = row.opens;
          if (row.lastOpenedAt) lastMap[row.itemId] = row.lastOpenedAt;
        }
        setServerPopularState({
          loaded: true,
          periodLabel: res.periodLabel || 'Últimos 30 dias',
          opensByItemId: opensMap,
          lastOpenedAtByItemId: lastMap,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setServerPopularState({
          loaded: false,
          periodLabel: 'Últimos 30 dias',
          opensByItemId: {},
          lastOpenedAtByItemId: {},
        });
      });
    return () => {
      cancelled = true;
    };
  }, [activeStore?.id, readOnly]);

  // Sincroniza estados caso a loja ativa mude
  useEffect(() => {
    if (activeStore) {
      setStoreName(activeStore.name || '');
      setStoreSlogan(activeStore.slogan || '');
      setStoreDescription(activeStore.description || '');
      setStorePhone(activeStore.phone || '');
      setStoreWhatsapp(activeStore.whatsapp || '');
      setStoreEmail(activeStore.email || activeStore.ownerEmail || '');
      setStoreNeighborhood(activeStore.neighborhood || '');
      setStoreCity(activeStore.city || '');
      setStoreState(activeStore.state || '');
      setStoreAddress(activeStore.address || '');
      setStoreInstagram(activeStore.instagram || '');
      setStoreLogoUrl(activeStore.logoUrl || '');
      setStoreBannerUrl(activeStore.bannerUrl || '');
      setStoreThemeColor(activeStore.themeColor || '#2563eb');
      setStoreThemeColorDirty(false);
      setStoreOwnerName(activeStore.ownerName || '');
      setStoreOwnerDocument(activeStore.ownerDocument || '');
      setPendingLogoFile(null);
      setPendingLogoPreviewUrl(null);
      setLogoMarkedForRemoval(false);
      setLogoUploadError(null);
      setSettingsSaveError(null);
    }
  }, [activeStore]);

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

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !activeStore || settingsSaving) return;

    setSettingsSaving(true);
    setSettingsSaveError(null);
    setLogoUploadError(null);
    setSettingsSavedSuccess(false);

    try {
      let nextLogoUrl = logoMarkedForRemoval ? '' : storeLogoUrl.trim();

      if (pendingLogoFile) {
        const uploadRes = await apiService.uploadStoreImage(pendingLogoFile, activeStore.id);
        if (!uploadRes.success || !uploadRes.url) {
          const errMsg = uploadRes.error || 'Não foi possível enviar o logotipo. O logotipo atual foi mantido.';
          setLogoUploadError(errMsg);
          setSettingsSaveError(errMsg);
          return;
        }
        nextLogoUrl = uploadRes.url;
      }

      const normalizedNext = normalizeHexColor(storeThemeColor);
      const normalizedPrev = normalizeHexColor(activeStore.themeColor);
      const colorChanged = Boolean(normalizedNext && normalizedNext !== normalizedPrev);
      const nextThemeColorCustomized =
        Boolean(activeStore.themeColorCustomized) || storeThemeColorDirty || colorChanged;

      const updatedStore: StoreProfile = {
        ...activeStore,
        name: storeName.trim(),
        slogan: storeSlogan.trim(),
        description: storeDescription.trim(),
        phone: storePhone.trim(),
        whatsapp: storeWhatsapp.replace(/\D/g, ''),
        email: storeEmail.trim(),
        neighborhood: storeNeighborhood.trim(),
        city: storeCity.trim(),
        state: storeState.trim(),
        address: storeAddress.trim(),
        instagram: storeInstagram.trim(),
        logoUrl: nextLogoUrl,
        bannerUrl: storeBannerUrl.trim(),
        themeColor: normalizedNext || storeThemeColor,
        themeColorCustomized: nextThemeColorCustomized,
        ownerName: storeOwnerName.trim(),
        ownerDocument: storeOwnerDocument.trim(),
        ownerEmail: storeEmail.trim(),
        ownerPhone: storeWhatsapp.trim()
      };

      const saved = await updateStore(updatedStore);
      if (!saved) {
        setSettingsSaveError('Não foi possível salvar as configurações da loja no servidor. Tente novamente.');
        return;
      }

      setStoreLogoUrl(nextLogoUrl);
      setPendingLogoFile(null);
      setPendingLogoPreviewUrl(null);
      setLogoMarkedForRemoval(false);
      setStoreThemeColorDirty(false);
      setSettingsSavedSuccess(true);
      setTimeout(() => {
        setSettingsSavedSuccess(false);
      }, 4000);
    } finally {
      setSettingsSaving(false);
    }
  };

  // Cálculos de Métricas
  const totalItems = currentStoreItems.length;
  const activeItems = currentStoreItems.filter((i) => (i.status === 'disponivel' || i.status === 'ativo')).length;
  const totalValue = currentStoreItems.reduce((acc, item) => acc + (item.price || 0), 0);
  const totalLeads = currentStoreLeads.length;
  const newLeads = currentStoreLeads.filter((l) => l.status === 'novo').length;

  // Propostas concluídas do CRM ("Finalizado") no mês corrente
  const currentMonthKey = getBelemCurrentMonth();
  const closedMonthLeads = currentStoreLeads.filter(
    (l) => l.status === 'fechado' && getBelemMonthFromDate(l.createdAt) === currentMonthKey
  );
  const closedMonthCount = closedMonthLeads.length;
  const closedMonthValue = closedMonthLeads.reduce(
    (acc, l) => acc + Number(l.proposalValue || l.itemPrice || 0),
    0
  );

  // Cor da marca escolhida pelo lojista aplicada apenas nos ícones dos cartões (fundo branco limpo)
  const merchantBrandTokens = buildBrandThemeTokens(activeStore?.themeColor || '#2563eb');
  const brandIconColor = isDark
    ? merchantBrandTokens?.accentTextOnDark || '#60a5fa'
    : merchantBrandTokens?.accentTextOnLight || '#2563eb';

  // Regras determinísticas do assistente e ranking de anúncios mais procurados (zero IA, só dados reais)
  const storeSegmentType = activeStore?.type || activeStore?.storeType || 'produto';
  const segmentLabels = getSegmentFunnelLabels(storeSegmentType);
  const popularRanking: PopularItemsRankingResult = buildPopularItemsRanking({
    items: currentStoreItems,
    leads: currentStoreLeads,
    opensByItemId: serverPopularState.opensByItemId,
    lastOpenedAtByItemId: serverPopularState.lastOpenedAtByItemId,
    periodDays: 30,
  });
  const assistantSummary = buildAssistantSummary({
    storeType: storeSegmentType,
    leads: currentStoreLeads,
    topItem: popularRanking.topItem,
  });

  const handleOpenAssistantTarget = (targetStatus: LeadStatus) => {
    setCrmFocusTarget({ status: targetStatus, nonce: Date.now() });
    setActiveTab('leads');
  };

  // Filtragem de Itens
  const filteredItems = currentStoreItems.filter((item) => {
    const matchText = item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.itemType === 'veiculo' && `${item.brand} ${item.model}`.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (item.itemType === 'imovel' && `${item.neighborhood} ${item.city}`.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (item.itemType === 'produto' && (item.sku || '').toLowerCase().includes(searchTerm.toLowerCase())) ||
      (item.itemType === 'servico' && (item.category || '').toLowerCase().includes(searchTerm.toLowerCase()));
    return matchText;
  });

  const handleExport = () => {
    if (readOnly) return;
    const data = exportDataJSON();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `3facil-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const handleImport = () => {
    if (readOnly || !importText.trim()) return;
    const ok = importDataJSON(importText.trim());
    if (ok) {
      setImportStatus('Backup restaurado com sucesso!');
      setImportText('');
      setTimeout(() => setImportStatus(null), 3000);
    } else {
      setImportStatus('Erro: Arquivo JSON inválido.');
    }
  };

  if (!activeStore) return null;

  const isImovel = activeStore.type === 'imovel';
  const isProduto = activeStore.type === 'produto';
  const isServico = activeStore.type === 'servico';
  const isVeiculo = activeStore.type === 'veiculo';

  return (
    <div className="space-y-6 pb-12">

      {/* Aviso claro de Modo Demonstração Somente Leitura */}
      {readOnly && (
        <div
          role="status"
          data-testid="demo-admin-readonly-banner"
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark
              ? 'bg-amber-950/35 border-amber-500/35 text-amber-100'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className={`p-2 rounded-xl shrink-0 ${
              isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-700'
            }`}>
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold">
                Painel Administrativo — Demonstração somente leitura
              </p>
              <p className={`text-[11px] sm:text-xs ${isDark ? 'text-amber-200/85' : 'text-amber-900'}`}>
                Navegue livremente entre todas as telas do painel. Todos os botões de ação ficam desativados: sem salvar, sem excluir, sem enviar e sem gerar registros.
              </p>
            </div>
          </div>
          <span className={`shrink-0 px-3 py-1.5 rounded-xl border text-[11px] font-bold ${
            isDark
              ? 'bg-slate-900/70 border-amber-500/35 text-amber-300'
              : 'bg-white border-amber-300 text-amber-800'
          }`}>
            Somente leitura
          </span>
        </div>
      )}
      
      {/* Top Banner de Boas-Vindas do Painel */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl border transition shadow-sm ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        <div className="flex items-center space-x-3.5">
          <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
            isDark ? 'bg-blue-600/10 border-blue-500/20 text-blue-400' : 'bg-blue-50 border-blue-200 text-blue-600'
          }`}>
            {activeStore.type === 'veiculo' && <Car className="h-5 w-5 text-red-500" />}
            {activeStore.type === 'imovel' && <Home className="h-5 w-5 text-emerald-500" />}
            {activeStore.type === 'produto' && <ShoppingBag className="h-5 w-5 text-blue-500" />}
            {activeStore.type === 'servico' && <Briefcase className="h-5 w-5 text-purple-500" />}
            {!['veiculo', 'imovel', 'produto', 'servico'].includes(activeStore.type) && (
              <StoreIcon className="h-5 w-5 text-blue-500" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Painel da Loja: {activeStore.name}</h2>
              <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}>
                {activeStore.type}
              </span>
            </div>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Gerencie seus anúncios, propostas de clientes recebidas e configurações da vitrine.
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={onViewPublicStore}
            className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition ${
              isDark 
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border-slate-700' 
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border-slate-200'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Ver Vitrine Pública</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition ${
              activeTab === 'settings'
                ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                : isDark 
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border-slate-700' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border-slate-200'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Configurações & Senha</span>
          </button>

          <button
            type="button"
            disabled={readOnly}
            aria-disabled={readOnly || undefined}
            title={readOnly ? DEMO_READONLY_TITLE : undefined}
            onClick={() => {
              if (readOnly) return;
              onOpenNewItemModal();
            }}
            className={`flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md transition ${DEMO_DISABLED_BUTTON_CLASS}`}
          >
            <Plus className="h-4 w-4" />
            <span>Novo Anúncio</span>
          </button>
        </div>
      </div>

      {/* Faixa do Assistente do Lojista (somente regra sobre dados reais, fundo branco limpo, nunca popup) */}
      <div
        role="region"
        aria-label="Assistente da loja"
        data-testid="merchant-assistant-banner"
        className={`p-4 rounded-2xl border shadow-sm transition ${
          isDark
            ? 'bg-slate-900/60 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {showWelcomeBanner && !readOnly ? (
          <div className="flex flex-col sm:flex-row sm:items-start gap-3.5" data-testid="merchant-assistant-welcome">
            <VirtualAttendantAvatar className="w-14 h-14 sm:w-16 sm:h-16" />
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-semibold leading-snug ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {ASSISTANT_WELCOME_MESSAGE}
              </p>
              <ul className={`mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {ASSISTANT_WELCOME_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: brandIconColor }} />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    markAssistantWelcomeSeen(activeStore.id);
                    setShowWelcomeBanner(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                  }`}
                >
                  <span>Ver avisos do painel</span>
                  <ArrowRight className="h-3 w-3 shrink-0" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (assistantSummary.hasPending) {
                  handleOpenAssistantTarget(assistantSummary.primaryTargetStatus);
                }
              }}
              className={`flex items-center gap-3.5 text-left flex-1 min-w-0 ${
                assistantSummary.hasPending ? 'cursor-pointer group' : 'cursor-default'
              }`}
            >
              <VirtualAttendantAvatar className="w-12 h-12 sm:w-14 sm:h-14" />
              <div className="min-w-0">
                <p className={`text-sm font-semibold leading-snug ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {assistantSummary.message}
                </p>
                {assistantSummary.topItemNote && (
                  <p className={`text-xs mt-1 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {assistantSummary.topItemNote}
                  </p>
                )}
              </div>
            </button>

            {assistantSummary.hasPending && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {assistantSummary.actions.map((action) => (
                  <button
                    key={action.key}
                    type="button"
                    onClick={() => handleOpenAssistantTarget(action.targetStatus)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      isDark
                        ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                    }`}
                  >
                    <span>{action.stageLabel}</span>
                    <span className={`font-bold tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      ({action.count})
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Aviso de Degustação de 3 Meses (somente para contas com degustação registrada) */}
      {activeStore.trialStatus === 'em_degustacao' && activeStore.trialEndsAt && (
        <div
          role="status"
          data-testid="trial-active-banner"
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark
              ? 'bg-emerald-950/35 border-emerald-500/30 text-emerald-100'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className={`p-2 rounded-xl shrink-0 ${
              isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-700'
            }`}>
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold">
                Você está em degustação gratuita de 3 meses até {formatTrialDateBr(activeStore.trialEndsAt)}
              </p>
              <p className={`text-[11px] sm:text-xs ${isDark ? 'text-emerald-200/80' : 'text-emerald-800'}`}>
                Sem cartão de crédito e sem cobrança automática. Ao término, você receberá o contrato por e-mail para decidir continuar por R$ 30,00/mês, sem comissão.
              </p>
            </div>
          </div>
          <div className={`shrink-0 px-3 py-1.5 rounded-xl border text-[11px] font-bold ${
            isDark
              ? 'bg-slate-900/70 border-emerald-500/30 text-emerald-300'
              : 'bg-white border-emerald-200 text-emerald-800'
          }`}>
            Término: {formatTrialDateBr(activeStore.trialEndsAt)}
          </div>
        </div>
      )}

      {activeStore.trialStatus === 'aguardando_decisao' && (
        <div
          role="status"
          data-testid="trial-ended-banner"
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDark
              ? 'bg-amber-950/35 border-amber-500/30 text-amber-100'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className={`p-2 rounded-xl shrink-0 ${
              isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-700'
            }`}>
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold">
                Sua degustação gratuita de 3 meses terminou{activeStore.trialEndsAt ? ` em ${formatTrialDateBr(activeStore.trialEndsAt)}` : ''}
              </p>
              <p className={`text-[11px] sm:text-xs ${isDark ? 'text-amber-200/80' : 'text-amber-900'}`}>
                Nenhuma cobrança automática foi feita. Para continuar por R$ 30,00/mês sem comissão, confirme pelo contrato enviado ao seu e-mail ou fale com site3facil@gmail.com.
              </p>
            </div>
          </div>
          <a
            href="mailto:site3facil@gmail.com?subject=Continuar%20plano%203facil.com%20(R%24%2030%2Fm%C3%AAs)"
            className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
              isDark
                ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/40 text-amber-200'
                : 'bg-white hover:bg-amber-100 border-amber-300 text-amber-900'
            }`}
          >
            Falar sobre o contrato
          </a>
        </div>
      )}

      {/* Confirmação Visível Pós-Publicação / Edição de Anúncio */}
      {lastSavedItemNotice && (
        <div
          role="status"
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-200 ${
            isDark
              ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-100'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-500 shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold">
                Anúncio “{lastSavedItemNotice.item.title}” {lastSavedItemNotice.isEdit ? 'atualizado' : 'publicado'} com sucesso!
              </p>
              <p className={`text-[11px] ${isDark ? 'text-emerald-200/80' : 'text-emerald-800'}`}>
                Ele já está salvo no catálogo da loja. Você pode conferir na vitrine pública ou editar os detalhes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onViewSavedItemInStore
                  ? onViewSavedItemInStore(lastSavedItemNotice.item)
                  : onViewPublicStore()
              }
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Ver na vitrine</span>
            </button>
            <button
              type="button"
              onClick={() => onEditItem(lastSavedItemNotice.item)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                isDark
                  ? 'bg-slate-900 hover:bg-slate-800 border-emerald-700/50 text-emerald-200'
                  : 'bg-white hover:bg-emerald-100/60 border-emerald-300 text-emerald-900'
              }`}
            >
              <Edit className="h-3.5 w-3.5" />
              <span>Editar anúncio</span>
            </button>
            {onDismissSavedItemNotice && (
              <button
                type="button"
                onClick={onDismissSavedItemNotice}
                aria-label="Fechar aviso de anúncio salvo"
                className="p-1.5 rounded-lg opacity-70 hover:opacity-100 transition"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navegação em Grade Compacta de Ícones do Painel */}
      <div
        data-testid="merchant-nav-grid"
        className={`grid grid-cols-2 sm:grid-cols-4 gap-2 border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('items')}
          aria-pressed={activeTab === 'items'}
          className={`flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl border text-center transition active:scale-[0.98] min-h-[78px] ${
            activeTab === 'items'
              ? isDark
                ? 'bg-slate-800 border-slate-700 text-white shadow-sm'
                : 'bg-slate-100 border-slate-300 text-slate-900 shadow-sm'
              : isDark
                ? 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <div className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition ${
            activeTab === 'items'
              ? 'bg-blue-600 text-white shadow-sm'
              : isDark ? 'bg-blue-500/15 text-blue-400' : 'bg-blue-50 text-blue-600'
          }`}>
            <Package className="h-4 w-4" />
            <span className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center shadow-sm ${
              isDark ? 'bg-slate-700 text-slate-100' : 'bg-slate-900 text-white'
            }`}>
              {totalItems}
            </span>
          </div>
          <span className="text-[11px] font-bold leading-tight">
            Gerenciar Anúncios
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('leads')}
          aria-pressed={activeTab === 'leads'}
          className={`flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl border text-center transition active:scale-[0.98] min-h-[78px] ${
            activeTab === 'leads'
              ? isDark
                ? 'bg-slate-800 border-slate-700 text-white shadow-sm'
                : 'bg-slate-100 border-slate-300 text-slate-900 shadow-sm'
              : isDark
                ? 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <div className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition ${
            activeTab === 'leads'
              ? 'bg-blue-600 text-white shadow-sm'
              : isDark ? 'bg-blue-500/15 text-blue-400' : 'bg-blue-50 text-blue-600'
          }`}>
            <Kanban className="h-4 w-4" />
            {newLeads > 0 ? (
              <span
                data-testid="crm-new-leads-badge"
                className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm"
                title={`${newLeads} ${newLeads === 1 ? 'lead novo' : 'leads novos'}`}
              >
                {newLeads}
              </span>
            ) : (
              <span className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center shadow-sm ${
                isDark ? 'bg-slate-700 text-slate-100' : 'bg-slate-900 text-white'
              }`}>
                {totalLeads}
              </span>
            )}
          </div>
          <span className="text-[11px] font-bold leading-tight">
            CRM & Funil de Vendas
            <span className={`block text-[10px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              ({totalLeads})
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          aria-pressed={activeTab === 'settings'}
          className={`flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl border text-center transition active:scale-[0.98] min-h-[78px] ${
            activeTab === 'settings'
              ? isDark
                ? 'bg-slate-800 border-slate-700 text-white shadow-sm'
                : 'bg-slate-100 border-slate-300 text-slate-900 shadow-sm'
              : isDark
                ? 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <div className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition ${
            activeTab === 'settings'
              ? 'bg-blue-600 text-white shadow-sm'
              : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
          }`}>
            <Settings className="h-4 w-4" />
          </div>
          <span className="text-[11px] font-bold leading-tight">
            Configurações, Senha & Perfil
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('backup')}
          aria-pressed={activeTab === 'backup'}
          className={`flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl border text-center transition active:scale-[0.98] min-h-[78px] ${
            activeTab === 'backup'
              ? isDark
                ? 'bg-slate-800 border-slate-700 text-white shadow-sm'
                : 'bg-slate-100 border-slate-300 text-slate-900 shadow-sm'
              : isDark
                ? 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <div className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition ${
            activeTab === 'backup'
              ? 'bg-blue-600 text-white shadow-sm'
              : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
          }`}>
            <Download className="h-4 w-4" />
          </div>
          <span className="text-[11px] font-bold leading-tight">
            Backup & JSON
          </span>
        </button>
      </div>

      {/* Cards de Métricas Principais (brancos e limpos, ícones na cor da marca sem quadro, borda neutra) */}
      <div
        data-testid="merchant-kpi-cards"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4"
      >
        
        {/* Card 1: Itens Anunciados */}
        <div
          className={`p-4 rounded-2xl border transition shadow-sm ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Itens Anunciados</span>
            <Package className="h-4 w-4 shrink-0" style={{ color: brandIconColor }} />
          </div>
          <div className={`text-[26px] sm:text-3xl leading-tight font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>{totalItems}</div>
          <div className={`text-xs sm:text-sm mt-1.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            <strong className="font-bold text-emerald-600 dark:text-emerald-400">{activeItems}</strong> disponíveis para venda
          </div>
        </div>

        {/* Card 2: Valor do Inventário */}
        <div
          className={`p-4 rounded-2xl border transition shadow-sm ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Valor do Inventário</span>
            <DollarSign className="h-4 w-4 shrink-0" style={{ color: brandIconColor }} />
          </div>
          <div className={`text-[26px] sm:text-3xl leading-tight font-bold truncate tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {formatCurrency(totalValue)}
          </div>
          <div className={`text-xs sm:text-sm mt-1.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Soma dos preços anunciados
          </div>
        </div>

        {/* Card 3: Propostas Recebidas */}
        <div
          className={`p-4 rounded-2xl border transition shadow-sm ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {isProduto ? 'Pedidos Recebidos' : isServico ? 'Agendamentos Recebidos' : 'Propostas Recebidas'}
            </span>
            {isProduto ? (
              <ShoppingBag className="h-4 w-4 shrink-0" style={{ color: brandIconColor }} />
            ) : isServico ? (
              <Calendar className="h-4 w-4 shrink-0" style={{ color: brandIconColor }} />
            ) : (
              <Mail className="h-4 w-4 shrink-0" style={{ color: brandIconColor }} />
            )}
          </div>
          <div className={`text-[26px] sm:text-3xl leading-tight font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>{totalLeads}</div>
          <div className={`text-xs sm:text-sm mt-1.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            <strong className="font-bold text-rose-600 dark:text-rose-400">{newLeads} novos</strong> {isProduto ? 'pedidos pendentes' : isServico ? 'agendamentos pendentes' : 'leads pendentes'}
          </div>
        </div>

        {/* Card 4: Finalizado (Propostas Concluídas do CRM no mês) */}
        <div
          data-testid="merchant-closed-card"
          className={`p-4 rounded-2xl border transition shadow-sm ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Finalizado</span>
            <Key className="h-4 w-4 shrink-0" style={{ color: brandIconColor }} />
          </div>
          <div className={`text-[26px] sm:text-3xl leading-tight font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {closedMonthCount}
          </div>
          <div className={`text-xs sm:text-sm mt-1.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {closedMonthCount === 1 ? 'fechada no mês' : 'fechadas no mês'} ·{' '}
            <strong className={`font-semibold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {formatCurrency(closedMonthValue)}
            </strong>
          </div>
        </div>

        {/* Card 5: Visitas à Loja (Google Analytics somente desta loja) */}
        <div
          data-testid="merchant-visits-card"
          className={`p-4 rounded-2xl border transition shadow-sm col-span-2 md:col-span-1 ${
            isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Visitas à Loja</span>
            <BarChart3 className="h-4 w-4 shrink-0" style={{ color: brandIconColor }} />
          </div>
          <div className={`text-[26px] sm:text-3xl leading-tight font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {storeVisitsState.loading
              ? '...'
              : storeVisitsState.visits !== null
                ? formatNumber(storeVisitsState.visits)
                : '—'}
          </div>
          <div className={`text-xs sm:text-sm mt-1.5 leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {storeVisitsState.periodLabel}
            {!storeVisitsState.loading && !storeVisitsState.configured && (
              <span className="block opacity-80">Integração GA4 pendente</span>
            )}
            {!storeVisitsState.loading && storeVisitsState.configured && storeVisitsState.visits === null && (
              <span className="block opacity-80">Leitura indisponível agora</span>
            )}
          </div>
        </div>

      </div>

      {/* ABA 1: GERENCIAR ITENS */}
      {activeTab === 'items' && (
        <>
          {/* Ranking simples dos anúncios mais procurados (dados reais, fundo branco limpo) */}
          {currentStoreItems.length > 0 && (
            <div
              data-testid="popular-items-section"
              className={`p-4 sm:p-5 rounded-2xl border shadow-sm transition space-y-3 ${
                isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 shrink-0" style={{ color: brandIconColor }} />
                  <div>
                    <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Anúncios mais procurados
                    </h3>
                    <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {serverPopularState.periodLabel} · aberturas e {segmentLabels.proposalNounPlural} reais
                    </p>
                  </div>
                </div>
                {popularRanking.items.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPopularItems((prev) => !prev)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-xl border transition self-start sm:self-auto ${
                      isDark
                        ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    {showAllPopularItems ? 'Mostrar menos' : `Ver todos (${popularRanking.items.length})`}
                  </button>
                )}
              </div>

              {popularRanking.totalOpens === 0 && popularRanking.totalProposals === 0 ? (
                <p className={`text-xs sm:text-sm py-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Nenhuma abertura ou {segmentLabels.proposalNounSingular} registrada nos últimos 30 dias ainda.
                </p>
              ) : (
                <div className={`divide-y rounded-xl border ${
                  isDark ? 'divide-slate-800 border-slate-800' : 'divide-slate-200 border-slate-200'
                }`}>
                  {(showAllPopularItems ? popularRanking.items : popularRanking.items.slice(0, 5)).map((stat, idx) => {
                    const matchedItem = currentStoreItems.find((i) => i.id === stat.itemId);
                    const isStale = stat.opens === 0 && stat.proposals === 0;
                    return (
                      <div
                        key={stat.itemId}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className={`w-5 text-xs font-bold tabular-nums shrink-0 ${
                            isDark ? 'text-slate-400' : 'text-slate-500'
                          }`}>
                            {idx + 1}.
                          </span>
                          {matchedItem && !readOnly ? (
                            <button
                              type="button"
                              onClick={() => onEditItem(matchedItem)}
                              className={`font-semibold truncate text-left hover:underline ${
                                isDark ? 'text-white' : 'text-slate-900'
                              }`}
                            >
                              {stat.title}
                            </button>
                          ) : (
                            <span className={`font-semibold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {stat.title}
                            </span>
                          )}
                          {isStale && (
                            <span className={`text-[11px] font-medium shrink-0 ${
                              isDark ? 'text-slate-500' : 'text-slate-500'
                            }`}>
                              sem procura
                            </span>
                          )}
                        </div>
                        <div className={`flex items-center gap-4 shrink-0 tabular-nums text-xs sm:text-sm ${
                          isDark ? 'text-slate-300' : 'text-slate-700'
                        }`}>
                          <span>
                            <strong className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {stat.opens}
                            </strong>{' '}
                            {stat.opens === 1 ? 'abertura' : 'aberturas'}
                          </span>
                          <span>
                            <strong className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {stat.proposals}
                            </strong>{' '}
                            {stat.proposals === 1 ? segmentLabels.proposalNounSingular : segmentLabels.proposalNounPlural}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {popularRanking.staleItems.length > 0 && (
                <div
                  data-testid="stale-items-summary"
                  className={`pt-2 border-t text-xs ${
                    isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                    Parados sem procura ({popularRanking.staleItems.length}):
                  </strong>{' '}
                  {popularRanking.staleItems.slice(0, 5).map((item) => item.title).join(', ')}
                  {popularRanking.staleItems.length > 5
                    ? ` e mais ${popularRanking.staleItems.length - 5}.`
                    : '.'}
                </div>
              )}
            </div>
          )}

          <div className={`border rounded-3xl overflow-hidden shadow-sm transition ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}>
          
          {/* Barra de Filtro e Busca */}
          <div className={`p-4 border-b flex flex-col sm:flex-row items-center justify-between gap-3 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}>
            <div className="relative w-full sm:w-80">
              <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${isDark ? 'text-slate-400' : 'text-slate-400'}`} />
              <input
                type="text"
                placeholder="Buscar anúncio cadastrado..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`w-full text-xs pl-10 pr-4 py-2 rounded-xl border focus:outline-none focus:border-blue-500 ${
                  isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              />
            </div>

            <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Mostrando <strong className={isDark ? 'text-white' : 'text-slate-900'}>{filteredItems.length}</strong> itens de {totalItems}
            </div>
          </div>

          {/* Banner Promocional do Criador de Instagram */}
          {filteredItems.length > 0 && (
            <div className={`mx-4 mt-3 mb-1 p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
              isDark
                ? 'bg-gradient-to-r from-purple-950/60 via-slate-900 to-rose-950/50 border-purple-900/50 text-slate-100'
                : 'bg-gradient-to-r from-purple-50 via-white to-pink-50 border-purple-200 text-slate-900'
            }`}>
              <div className="flex items-start sm:items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 flex items-center justify-center text-white shrink-0 shadow-sm shadow-rose-500/20">
                  <Instagram className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Gerador de Posts Instagram & Status
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isDark
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                        : 'bg-rose-100 text-rose-700 border-rose-200'
                    }`}>
                      Ativo
                    </span>
                  </div>
                  <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Gere artes em Feed 4:5, Stories/Status 9:16 e Quadrado 1:1 prontas para compartilhar.
                  </p>
                </div>
              </div>

              <div className={`text-[11px] font-semibold shrink-0 ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                Toque no botão{' '}
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded border ${
                  isDark
                    ? 'bg-rose-500/20 border-rose-500/30 text-rose-200'
                    : 'bg-rose-100 border-rose-200 text-rose-800'
                }`}>
                  <Instagram className="h-3 w-3 mr-1 inline" /> Post
                </span>
              </div>
            </div>
          )}

          {/* Tabela / Lista de Itens */}
          {filteredItems.length === 0 ? (
            <div className={`p-12 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <Package className={`h-10 w-10 mx-auto mb-3 ${isDark ? 'text-slate-600' : 'text-slate-400'}`} />
              <p className={`text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>Nenhum anúncio encontrado</p>
              <p className="text-xs text-slate-400 mt-1">
                Clique no botão "Novo Anúncio" acima para cadastrar o primeiro item.
              </p>
            </div>
          ) : (
            <>
              {/* Visualização em Cards no Celular (miniatura + nome + preço sempre visíveis) */}
              <div className={`md:hidden divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                {filteredItems.map((item) => {
                  const img = item.images?.[0] || '';
                  const hasPromo =
                    typeof item.promotionalPrice === 'number' &&
                    item.promotionalPrice > 0 &&
                    typeof item.price === 'number' &&
                    item.promotionalPrice < item.price;
                  const priceLabel =
                    item.itemType === 'servico' && item.priceType === 'sob_consulta'
                      ? 'Sob Consulta'
                      : formatCurrency(hasPromo ? item.promotionalPrice : item.price);
                  return (
                    <div key={item.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start gap-3">
                        <SafeImage
                          src={img}
                          alt={item.title}
                          compact
                          className={`w-16 h-16 rounded-xl object-cover shrink-0 border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className={`font-semibold text-sm leading-snug line-clamp-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {item.title}
                          </div>
                          <div className={`text-[11px] capitalize truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {item.itemType === 'veiculo' && `${item.brand} • ${item.yearFab}/${item.yearModel}`}
                            {item.itemType === 'imovel' && `${item.propertyType} • ${item.neighborhood}`}
                            {item.itemType === 'produto' && (item.category || 'Produto')}
                            {item.itemType === 'servico' && (item.category || 'Serviço')}
                          </div>
                          <div className="flex flex-wrap items-baseline gap-1.5 pt-0.5">
                            {hasPromo && (
                              <span className={`text-[11px] line-through ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                                {formatCurrency(item.price)}
                              </span>
                            )}
                            <span className={`text-sm font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                              {priceLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <select
                          disabled={readOnly}
                          title={readOnly ? DEMO_READONLY_TITLE : undefined}
                          value={item.status as any}
                          onChange={(e) => {
                            if (readOnly) return;
                            updateItemStatus(item.id, e.target.value);
                          }}
                          className={`text-[11px] px-2 py-1.5 rounded-lg border capitalize focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                            isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                          }`}
                        >
                          <option value="disponivel">Disponível</option>
                          <option value="ativo">Ativo</option>
                          <option value="reservado">Reservado</option>
                          <option value="vendido">Vendido</option>
                          <option value="alugado">Alugado</option>
                          <option value="esgotado">Esgotado</option>
                          <option value="pausado">Pausado</option>
                        </select>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={readOnly}
                            aria-disabled={readOnly || undefined}
                            onClick={() => {
                              if (readOnly) return;
                              setInstagramModalItem(item);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-gradient-to-r from-rose-500 to-purple-600 shadow-sm ${DEMO_DISABLED_BUTTON_CLASS}`}
                            title={readOnly ? DEMO_READONLY_TITLE : 'Criar Post / Story para Instagram e Status'}
                          >
                            <Instagram className="h-3.5 w-3.5" />
                            <span>Post</span>
                          </button>
                          <button
                            type="button"
                            disabled={readOnly}
                            aria-disabled={readOnly || undefined}
                            onClick={() => {
                              if (readOnly) return;
                              toggleItemFeatured(item.id);
                            }}
                            className={`p-1.5 rounded-lg border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                              item.featured
                                ? 'bg-amber-500/20 border-amber-500/40 text-amber-500'
                                : isDark ? 'bg-slate-800 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-500'
                            }`}
                            title={readOnly ? DEMO_READONLY_TITLE : 'Alternar Destaque na Home'}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={readOnly}
                            aria-disabled={readOnly || undefined}
                            onClick={() => {
                              if (readOnly) return;
                              onEditItem(item);
                            }}
                            className={`p-1.5 rounded-lg border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                              isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
                            }`}
                            title={readOnly ? DEMO_READONLY_TITLE : 'Editar Anúncio'}
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={readOnly}
                            aria-disabled={readOnly || undefined}
                            onClick={() => {
                              if (readOnly) return;
                              setItemToDelete(item);
                            }}
                            className={`p-1.5 rounded-lg border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                              isDark ? 'bg-slate-800 border-slate-700 text-rose-400' : 'bg-white border-slate-200 text-rose-600'
                            }`}
                            title={readOnly ? DEMO_READONLY_TITLE : 'Excluir Anúncio'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tabela Completa no Desktop */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className={`font-semibold border-b ${
                    isDark ? 'bg-slate-950 text-slate-400 border-slate-800' : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}>
                    <tr>
                      <th className="p-3.5 pl-5">Item / Título</th>
                      <th className="p-3.5">Categoria / Tipo</th>
                      <th className="p-3.5">Preço</th>
                      <th className="p-3.5">Destaque</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 pr-5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-slate-800/60 text-slate-300' : 'divide-slate-200 text-slate-700'}`}>
                    {filteredItems.map((item) => {
                      const img = item.images?.[0] || '';
                      return (
                        <tr key={item.id} className={`transition ${isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}>
                          <td className="p-3.5 pl-5">
                            <div className="flex items-center space-x-3">
                              <SafeImage
                                src={img}
                                alt={item.title}
                                compact
                                className={`w-12 h-12 rounded-xl object-cover shrink-0 border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}
                              />
                              <div className="min-w-0 max-w-xs">
                                <div className={`font-semibold truncate text-xs sm:text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                  {item.title}
                                </div>
                                <div className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                  {item.itemType === 'veiculo' && `${item.yearFab}/${item.yearModel} • ${formatNumber(item.mileage)} km`}
                                  {item.itemType === 'imovel' && `${item.areaUtil}m² • ${item.bedrooms} qtos • ${item.neighborhood}`}
                                  {item.itemType === 'produto' && `SKU: ${item.sku || 'N/A'}`}
                                  {item.itemType === 'servico' && `Duração: ${item.estimatedDuration || 'A combinar'}`}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className={`p-3.5 capitalize ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {item.itemType === 'veiculo' && `${item.brand} • ${item.fuel}`}
                            {item.itemType === 'imovel' && `${item.propertyType} (${item.transactionType})`}
                            {item.itemType === 'produto' && item.category}
                            {item.itemType === 'servico' && item.category}
                          </td>

                          <td className={`p-3.5 font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {item.itemType === 'servico' && item.priceType === 'sob_consulta'
                              ? 'Sob Consulta'
                              : formatCurrency(item.price)}
                          </td>

                          <td className="p-3.5">
                            <button
                              type="button"
                              disabled={readOnly}
                              aria-disabled={readOnly || undefined}
                              onClick={() => {
                                if (readOnly) return;
                                toggleItemFeatured(item.id);
                              }}
                              className={`p-1.5 rounded-lg border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                item.featured
                                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-500'
                                  : isDark ? 'bg-slate-800 border-slate-700 text-slate-500 hover:text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-400 hover:text-slate-700'
                              }`}
                              title={readOnly ? DEMO_READONLY_TITLE : 'Alternar Destaque na Home'}
                            >
                              <Sparkles className="h-4 w-4" />
                            </button>
                          </td>

                          <td className="p-3.5">
                            <select
                              disabled={readOnly}
                              title={readOnly ? DEMO_READONLY_TITLE : undefined}
                              value={item.status as any}
                              onChange={(e) => {
                                if (readOnly) return;
                                updateItemStatus(item.id, e.target.value);
                              }}
                              className={`text-xs px-2.5 py-1 rounded-lg border capitalize focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                                isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                              }`}
                            >
                              <option value="disponivel">Disponível</option>
                              <option value="ativo">Ativo</option>
                              <option value="reservado">Reservado</option>
                              <option value="vendido">Vendido</option>
                              <option value="alugado">Alugado</option>
                              <option value="esgotado">Esgotado</option>
                              <option value="pausado">Pausado</option>
                            </select>
                          </td>

                          <td className="p-3.5 pr-5 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                type="button"
                                disabled={readOnly}
                                aria-disabled={readOnly || undefined}
                                onClick={() => {
                                  if (readOnly) return;
                                  setInstagramModalItem(item);
                                }}
                                className={`p-1.5 rounded-lg border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                  isDark 
                                    ? 'bg-slate-800 hover:bg-gradient-to-r hover:from-rose-500 hover:to-purple-600 text-rose-400 hover:text-white border-slate-700' 
                                    : 'bg-white hover:bg-gradient-to-r hover:from-rose-500 hover:to-purple-600 text-rose-600 hover:text-white border-slate-200 shadow-sm'
                                }`}
                                title={readOnly ? DEMO_READONLY_TITLE : 'Criar Post / Story para Instagram'}
                              >
                                <Instagram className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={readOnly}
                                aria-disabled={readOnly || undefined}
                                onClick={() => {
                                  if (readOnly) return;
                                  onEditItem(item);
                                }}
                                className={`p-1.5 rounded-lg border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                  isDark 
                                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border-slate-700' 
                                    : 'bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 shadow-sm'
                                }`}
                                title={readOnly ? DEMO_READONLY_TITLE : 'Editar Anúncio'}
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={readOnly}
                                aria-disabled={readOnly || undefined}
                                onClick={() => {
                                  if (readOnly) return;
                                  setItemToDelete(item);
                                }}
                                className={`p-1.5 rounded-lg border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                  isDark 
                                    ? 'bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border-slate-700' 
                                    : 'bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border-slate-200 shadow-sm'
                                }`}
                                title={readOnly ? DEMO_READONLY_TITLE : 'Excluir Anúncio'}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

        </div>
        </>
      )}

      {/* ABA 2: PROPOSTAS, PEDIDOS & CRM KANBAN */}
      {activeTab === 'leads' && (
        <Suspense fallback={<PanelSkeleton isDark={isDark} />}>
          <CRMKanban
            leads={currentStoreLeads}
            activeStore={activeStore}
            onUpdateLeadStatus={updateLeadStatus}
            onUpdateLeadSchedule={updateLeadSchedule}
            onDeleteLead={deleteLead}
            isDark={isDark}
            readOnly={readOnly}
            focusTarget={crmFocusTarget}
            onClearFocus={() => setCrmFocusTarget(null)}
          />
        </Suspense>
      )}

      {/* ABA 3: CONFIGURAÇÕES DA LOJA, SENHA & PERFIL */}
      {activeTab === 'settings' && (
        <div className={`border rounded-3xl p-6 shadow-sm space-y-6 transition animate-in fade-in ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          
          {/* Header da Aba */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4 border-slate-800/80">
            <div>
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  <Building className="h-5 w-5" />
                </div>
                <div>
                  <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Configurações da Loja, Contatos & Senha
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Altere sua senha de acesso, telefones comerciais, logotipo, cores e dados cadastrais.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onViewPublicStore}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition flex items-center space-x-1.5 ${
                  isDark ? 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Ver Vitrine</span>
              </button>
            </div>
          </div>

          {/* Notificação de Sucesso / Erro */}
          {settingsSavedSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center space-x-2 animate-in fade-in duration-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>✅ Informações, senha e dados da loja salvos e sincronizados com sucesso!</span>
            </div>
          )}
          {settingsSaveError && (
            <div
              role="alert"
              className={`p-4 rounded-2xl border text-xs font-bold flex items-center space-x-2 ${
                isDark
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{settingsSaveError}</span>
            </div>
          )}

          <form onSubmit={handleSaveStoreSettings} className="space-y-6">
            <fieldset disabled={readOnly} className={`space-y-6 ${readOnly ? 'opacity-75' : ''}`}>
            
            {/* Bloco 1: Credenciais de Acesso & Segurança */}
            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center space-x-2 mb-4">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  Acesso ao Painel & Senha
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    E-mail de Login *
                  </label>
                  <div className="relative">
                    <Mail className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="email"
                      required
                      value={storeEmail}
                      onChange={(e) => setStoreEmail(e.target.value)}
                      placeholder={
                        isImovel
                          ? 'ex: contato@suaimobiliaria.com'
                          : isServico
                            ? 'ex: atendimento@seuservico.com'
                            : isVeiculo
                              ? 'ex: vendas@suaconcessionaria.com'
                              : 'ex: contato@sualoja.com'
                      }
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                        isDark 
                          ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                          : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Este e-mail é utilizado para entrar no painel desta loja.
                  </span>
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Segurança da Conta & Senha
                  </label>
                  <div className="relative">
                    <Key className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="text"
                      disabled
                      value="••••••••••••"
                      className={`w-full pl-9 pr-24 py-2.5 rounded-xl text-xs font-mono border transition outline-none cursor-not-allowed opacity-75 ${
                        isDark 
                          ? 'bg-slate-900 border-slate-800 text-slate-400' 
                          : 'bg-slate-100 border-slate-300 text-slate-500'
                      }`}
                    />
                    {readOnly ? (
                      <button
                        type="button"
                        disabled
                        title={DEMO_READONLY_TITLE}
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                          isDark ? 'bg-slate-800 text-blue-400 border-slate-700' : 'bg-white text-blue-600 border-slate-200'
                        }`}
                      >
                        Redefinir
                      </button>
                    ) : (
                      <a
                        href="/?reset=true"
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition ${
                          isDark ? 'bg-slate-800 text-blue-400 border-slate-700 hover:text-blue-300' : 'bg-white text-blue-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Redefinir
                      </a>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Por segurança, as senhas são armazenadas com hash e redefinidas via e-mail.
                  </span>
                </div>
              </div>
            </div>

            {/* Bloco 2: Contatos Comerciais & WhatsApp */}
            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center space-x-2 mb-4">
                <Phone className="h-4 w-4 text-blue-400" />
                <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-blue-400' : 'text-blue-700'}`}>
                  Contatos & WhatsApp de Vendas
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    WhatsApp de Vendas *
                  </label>
                  <div className="relative">
                    <MessageCircle className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="text"
                      required
                      value={storeWhatsapp}
                      onChange={(e) => setStoreWhatsapp(e.target.value)}
                      placeholder="Ex: 91985931012"
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                        isDark 
                          ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                          : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Os botões "Conversar no WhatsApp" abrirão direto neste número.
                  </span>
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Telefone Fixo / Alternativo
                  </label>
                  <div className="relative">
                    <Phone className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="text"
                      value={storePhone}
                      onChange={(e) => setStorePhone(e.target.value)}
                      placeholder="Ex: (91) 3222-0000"
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                        isDark 
                          ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                          : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Instagram (@)
                  </label>
                  <div className="relative">
                    <Globe className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="text"
                      value={storeInstagram}
                      onChange={(e) => setStoreInstagram(e.target.value)}
                      placeholder={isImovel ? '@suaimobiliaria' : isServico ? '@seuservico' : '@sualoja'}
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                        isDark 
                          ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                          : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Bloco 3: Identidade Visual & Dados da Empresa */}
            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center space-x-2 mb-4">
                <Palette className="h-4 w-4 text-purple-400" />
                <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                  Identidade Visual & Cadastro
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {isImovel
                      ? 'Nome da Imobiliária / Corretora *'
                      : isServico
                        ? 'Nome da Empresa / Prestador *'
                        : isVeiculo
                          ? 'Nome da Loja / Concessionária *'
                          : 'Nome da Loja / Empresa *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                      isDark 
                        ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                        : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                    }`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Slogan / Subtítulo
                  </label>
                  <input
                    type="text"
                    value={storeSlogan}
                    onChange={(e) => setStoreSlogan(e.target.value)}
                    placeholder={
                      isImovel
                        ? 'Ex: Os melhores imóveis da região'
                        : isServico
                          ? 'Ex: Soluções rápidas e garantidas para você'
                          : isVeiculo
                            ? 'Ex: Seminovos revisados com garantia'
                            : 'Ex: Qualidade e entrega rápida para todo o Brasil'
                    }
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                      isDark 
                        ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                        : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                    }`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {isImovel ? 'Nome do Responsável / Corretor' : 'Nome do Responsável'}
                  </label>
                  <input
                    type="text"
                    value={storeOwnerName}
                    onChange={(e) => setStoreOwnerName(e.target.value)}
                    placeholder="Ex: Carlos Eduardo Silva"
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                      isDark 
                        ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                        : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                    }`}
                  />
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {isImovel ? 'CRECI / CPF / CNPJ' : 'CPF / CNPJ'}
                  </label>
                  <input
                    type="text"
                    value={storeOwnerDocument}
                    onChange={(e) => setStoreOwnerDocument(e.target.value)}
                    placeholder={isImovel ? 'Ex: CRECI 10016 ou CPF' : 'Ex: 00.000.000/0001-00'}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                      isDark 
                        ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                        : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                    }`}
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-2">
                  <StoreLogoUploadField
                    currentLogoUrl={storeLogoUrl}
                    pendingPreviewUrl={pendingLogoPreviewUrl}
                    isMarkedForRemoval={logoMarkedForRemoval}
                    storeName={storeName}
                    isDark={isDark}
                    disabled={settingsSaving}
                    onSelectFile={handleSelectLogoFile}
                    onRemoveLogo={handleRemoveLogo}
                    onCancelNewFile={handleCancelPendingLogo}
                    errorMessage={logoUploadError}
                    onValidationError={setLogoUploadError}
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-1 space-y-3">
                  <div>
                    <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Cor Primária da Marca
                    </label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="color"
                        aria-label="Cor Primária da Marca"
                        value={normalizeHexColor(storeThemeColor) || '#2563eb'}
                        onChange={(e) => {
                          setStoreThemeColor(e.target.value);
                          setStoreThemeColorDirty(true);
                        }}
                        className="w-10 h-9 rounded-xl cursor-pointer border-0 bg-transparent p-0"
                      />
                      <input
                        type="text"
                        aria-label="Código hexadecimal da cor primária"
                        value={storeThemeColor}
                        onChange={(e) => {
                          setStoreThemeColor(e.target.value);
                          setStoreThemeColorDirty(true);
                        }}
                        className={`flex-1 px-3.5 py-2 rounded-xl text-xs font-mono border transition outline-none ${
                          isDark 
                            ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                            : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <BrandLivePreview
                    storeName={storeName}
                    themeColor={storeThemeColor}
                    logoPreviewUrl={
                      pendingLogoPreviewUrl || (logoMarkedForRemoval ? null : storeLogoUrl || null)
                    }
                    isDark={isDark}
                  />
                </div>
              </div>
            </div>

            {/* Bloco 4: Endereço & Localização */}
            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center space-x-2 mb-4">
                <MapPin className="h-4 w-4 text-rose-400" />
                <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
                  Localização & Endereço
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Endereço Completo
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    list="admin-store-address-suggestions"
                    value={storeAddress}
                    onChange={(e) => setStoreAddress(e.target.value)}
                    placeholder={getMetroStreetPlaceholder(storeCity)}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                      isDark 
                        ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                        : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                    }`}
                  />
                  <datalist id="admin-store-address-suggestions">
                    {getAddressSuggestions(storeCity, storeState).map((suggestion) => (
                      <option key={suggestion} value={suggestion} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    Bairro
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    list="admin-store-neighborhood-suggestions"
                    value={storeNeighborhood}
                    onChange={(e) => setStoreNeighborhood(e.target.value)}
                    placeholder={getMetroNeighborhoodPlaceholder(storeCity)}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                      isDark 
                        ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                        : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                    }`}
                  />
                  <datalist id="admin-store-neighborhood-suggestions">
                    {getNeighborhoodSuggestions(storeCity, storeState).map((suggestion) => (
                      <option key={suggestion} value={suggestion} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Cidade
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      list="admin-store-city-suggestions"
                      value={storeCity}
                      onChange={(e) => setStoreCity(e.target.value)}
                      placeholder="Belém"
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs border transition outline-none ${
                        isDark 
                          ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                          : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      }`}
                    />
                    <datalist id="admin-store-city-suggestions">
                      <option value="Belém" />
                      <option value="Ananindeua" />
                      <option value="Icoaraci" />
                      <option value="Marituba" />
                      <option value="Benevides" />
                    </datalist>
                  </div>
                  <div>
                    <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      UF
                    </label>
                    <input
                      type="text"
                      value={storeState}
                      onChange={(e) => setStoreState(e.target.value.toUpperCase())}
                      placeholder="PA"
                      maxLength={2}
                      className={`w-full px-2 py-2.5 rounded-xl text-xs uppercase text-center border transition outline-none ${
                        isDark 
                          ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                          : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                      }`}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Descrição da Empresa / Sobre
                </label>
                <textarea
                  rows={3}
                  value={storeDescription}
                  onChange={(e) => setStoreDescription(e.target.value)}
                  placeholder="Conte um pouco sobre sua atuação no mercado, diferenciais e experiência..."
                  className={`w-full p-3 rounded-xl text-xs border transition outline-none ${
                    isDark 
                      ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500' 
                      : 'bg-white border-slate-300 text-slate-900 focus:border-blue-500'
                  }`}
                />
              </div>
            </div>

            {/* Botão de Salvar Alterações */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                As alterações são salvas e sincronizadas instantaneamente no servidor.
              </span>

              <button
                type="submit"
                disabled={readOnly || settingsSaving}
                title={readOnly ? DEMO_READONLY_TITLE : undefined}
                className={`w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 text-white font-bold text-xs shadow-xl shadow-blue-600/30 transition active:scale-95 flex items-center justify-center space-x-2 ${DEMO_DISABLED_BUTTON_CLASS}`}
              >
                <Save className="h-4 w-4" />
                <span>{readOnly ? 'Salvar (desativado no modo demo)' : settingsSaving ? 'Salvando...' : 'Salvar Todas as Configurações'}</span>
              </button>
            </div>

            </fieldset>
          </form>

        </div>
      )}

      {/* ABA 4: BACKUP & RESTAURAÇÃO JSON */}
      {activeTab === 'backup' && (
        <div className={`border rounded-3xl p-6 shadow-sm space-y-6 transition ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div>
            <h3 className={`text-base font-bold mb-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>Backup & Restauração dos Dados</h3>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Todos os seus dados (as 4 lojas, itens cadastrados e propostas de clientes) ficam salvos no seu próprio navegador e podem ser exportados para um arquivo JSON seguro a qualquer momento.
            </p>
          </div>

          <fieldset disabled={readOnly} className={`space-y-6 ${readOnly ? 'opacity-75' : ''}`}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Exportar */}
            <div className={`p-5 rounded-2xl border space-y-3 ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center space-x-2.5 text-blue-500 font-semibold text-sm">
                <Download className="h-5 w-5" />
                <span>Exportar Dados (Download JSON)</span>
              </div>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Baixe uma cópia completa de segurança contendo todas as lojas, anúncios e leads recebidos.
              </p>
              <button
                type="button"
                disabled={readOnly}
                title={readOnly ? DEMO_READONLY_TITLE : undefined}
                onClick={handleExport}
                className={`w-full flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md transition ${DEMO_DISABLED_BUTTON_CLASS}`}
              >
                <Download className="h-4 w-4" />
                <span>Baixar Arquivo JSON de Backup</span>
              </button>
            </div>

            {/* Importar */}
            <div className={`p-5 rounded-2xl border space-y-3 ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center space-x-2.5 text-emerald-500 font-semibold text-sm">
                <Upload className="h-5 w-5" />
                <span>Restaurar / Importar JSON</span>
              </div>
              <textarea
                rows={3}
                disabled={readOnly}
                placeholder="Cole o código JSON do seu backup aqui..."
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                className={`w-full text-xs font-mono p-2.5 rounded-xl border focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${
                  isDark ? 'bg-slate-900 text-slate-200 border-slate-800' : 'bg-white text-slate-900 border-slate-300'
                }`}
              />
              {importStatus && (
                <div className={`text-xs ${importStatus.includes('sucesso') ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {importStatus}
                </div>
              )}
              <button
                type="button"
                disabled={readOnly}
                title={readOnly ? DEMO_READONLY_TITLE : undefined}
                onClick={handleImport}
                className={`w-full flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md transition ${DEMO_DISABLED_BUTTON_CLASS}`}
              >
                <Upload className="h-4 w-4" />
                <span>Restaurar Backup</span>
              </button>
            </div>

          </div>

          <div className={`pt-4 border-t flex items-center justify-between ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}>
            <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
              Precisa resetar para os 4 modelos de demonstração originais?
            </span>
            <button
              type="button"
              disabled={readOnly}
              title={readOnly ? DEMO_READONLY_TITLE : undefined}
              onClick={() => {
                if (readOnly) return;
                setConfirmResetOpen(true);
              }}
              className={`flex items-center space-x-1.5 text-xs transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                isDark ? 'text-slate-400 hover:text-rose-400' : 'text-slate-600 hover:text-rose-600'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Restaurar Modelos Padrão</span>
            </button>
          </div>
          </fieldset>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão de Anúncio */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className={`w-full max-w-sm rounded-3xl border p-5 shadow-2xl space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-500 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold">Excluir anúncio?</h4>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Tem certeza que deseja excluir “{itemToDelete.title}”? Esta ação remove o anúncio da vitrine pública.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                  isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteItem(itemToDelete.id);
                  setItemToDelete(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Restauração de Padrões */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className={`w-full max-w-sm rounded-3xl border p-5 shadow-2xl space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-500 shrink-0">
                <RefreshCw className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold">Restaurar lojas padrão?</h4>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Tem certeza que deseja restaurar as lojas de demonstração padrão?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                  isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  resetToDefaults();
                  setConfirmResetOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-sm transition"
              >
                Restaurar Padrão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal do Gerador de Posts e Stories para Instagram */}
      {instagramModalItem && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Carregando estúdio de post..." />}>
          <InstagramPostModal
            item={instagramModalItem}
            store={activeStore}
            isOpen={!!instagramModalItem}
            onClose={() => setInstagramModalItem(null)}
            isDark={isDark}
          />
        </Suspense>
      )}

    </div>
  );
};
