import React, { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import {
  StoreHero
} from './StoreHero';
import {
  StoreFilters,
  FilterState
} from './StoreFilters';
import {
  ItemCard
} from './ItemCard';
import {
  StoreItem
} from '../../types/store';
import { useStoreContext } from '../../context/StoreContext';
import { ModalSkeleton } from '../common/SuspenseFallbacks';
import {
  MessageCircle,
  PackageSearch,
  ShoppingBag,
  QrCode,
  ShieldCheck,
  Lock,
  FileText,
  PackageCheck
} from 'lucide-react';
import { generateWhatsAppLeadLink, formatCurrency } from '../../utils/formatters';
import { useStoreCart } from '../../hooks/useStoreCart';
import {
  trackItemOpen,
  trackProposalSent,
  recordServerAnalyticsEvent,
} from '../../utils/analytics';
import {
  isOfficialDemoStore,
  DEMO_DISABLED_BUTTON_CLASS,
  DEMO_READONLY_TITLE,
} from '../../utils/demoMode';

const ItemDetailModal = lazy(() =>
  import('./ItemDetailModal').then((m) => ({ default: m.ItemDetailModal }))
);
const EmailProposalModal = lazy(() =>
  import('./EmailProposalModal').then((m) => ({ default: m.EmailProposalModal }))
);
const WhatsAppLeadModal = lazy(() =>
  import('./WhatsAppLeadModal').then((m) => ({ default: m.WhatsAppLeadModal }))
);
const StoreQRCodeModal = lazy(() =>
  import('../modals/StoreQRCodeModal').then((m) => ({ default: m.StoreQRCodeModal }))
);
const TermsAndPrivacyModal = lazy(() =>
  import('../modals/TermsAndPrivacyModal').then((m) => ({ default: m.TermsAndPrivacyModal }))
);
const CartDrawer = lazy(() =>
  import('./CartDrawer').then((m) => ({ default: m.CartDrawer }))
);
const OrderTrackingModal = lazy(() =>
  import('./OrderTrackingModal').then((m) => ({ default: m.OrderTrackingModal }))
);

interface PublicStoreViewProps {
  onOpenAdmin: () => void;
  onOpenDemoAdmin?: (storeId: string) => void;
}

export const PublicStoreView: React.FC<PublicStoreViewProps> = ({
  onOpenAdmin,
  onOpenDemoAdmin,
}) => {
  const { activeStore, currentStoreItems, theme, submitProposal, submitCartOrder } = useStoreContext();
  const isDark = theme === 'dark';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemForDetails, setSelectedItemForDetails] = useState<StoreItem | null>(null);
  const [selectedItemForProposal, setSelectedItemForProposal] = useState<StoreItem | null>(null);
  const [whatsAppLeadItem, setWhatsAppLeadItem] = useState<StoreItem | null>(null);
  const [isWhatsAppLeadOpen, setIsWhatsAppLeadOpen] = useState(false);
  const [isQRCodeOpen, setIsQRCodeOpen] = useState(false);
  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<'terms' | 'privacy'>('terms');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isTrackingModalOpen, setIsTrackingModalOpen] = useState(false);
  const [trackingInitialCode, setTrackingInitialCode] = useState('');

  const cart = useStoreCart(activeStore?.id, activeStore?.type, currentStoreItems);
  const isProductStore = activeStore?.type === 'produto';
  const isDemoReadOnly = isOfficialDemoStore(activeStore);

  const handleOpenItemDetails = (item: StoreItem) => {
    setSelectedItemForDetails(item);
    if (activeStore?.slug) {
      trackItemOpen({
        loja: activeStore.slug,
        segmento: item.itemType,
        anuncio: item.id,
      });
      if (!isDemoReadOnly) {
        recordServerAnalyticsEvent({
          event: 'abertura_anuncio',
          storeSlug: activeStore.slug,
          itemId: item.id,
        });
      }
    }
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `${window.location.pathname}?item=${item.id}`);
    }
  };

  const handleCloseItemDetails = () => {
    setSelectedItemForDetails(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  const handleOpenTrackingModal = (code?: string) => {
    if (isDemoReadOnly) return;
    const clean = code ? code.replace(/^#/, '').toUpperCase() : '';
    setTrackingInitialCode(clean);
    setIsTrackingModalOpen(true);
    if (typeof window !== 'undefined' && clean) {
      window.history.replaceState(null, '', `${window.location.pathname}?pedido=${encodeURIComponent(clean)}`);
    }
  };

  const handleCloseTrackingModal = () => {
    setIsTrackingModalOpen(false);
    setTrackingInitialCode('');
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('pedido')) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
  };

  // Se por algum motivo a loja ativa ainda estiver sendo carregada
  if (!activeStore) {
    return (
      <div className="py-12 flex flex-col items-center justify-center text-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-4"></div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Carregando dados da vitrine...</p>
      </div>
    );
  }

  // Abre modal de captura de lead para o WhatsApp
  const handleOpenWhatsAppModal = (item: StoreItem | null) => {
    if (isDemoReadOnly) return;
    setWhatsAppLeadItem(item);
    setIsWhatsAppLeadOpen(true);
  };

  const handleConfirmWhatsAppLead = (clientName: string, clientPhone: string, item: StoreItem | null) => {
    if (isDemoReadOnly) return;
    // 1. Grava no CRM através de submitProposal
    submitProposal({
      itemId: item ? item.id : 'geral',
      itemTitle: item ? item.title : `Atendimento Geral (${activeStore.name})`,
      itemType: item ? item.itemType : activeStore.type,
      itemPrice: item ? (item.price || 0) : 0,
      clientName,
      clientPhone,
      clientEmail: '',
      clientMessage: item 
        ? `Contato iniciado via botão WhatsApp na vitrine sobre o item: ${item.title}`
        : `Contato geral iniciado via botão WhatsApp na vitrine da loja`,
      paymentMethod: 'outro',
      leadOrigin: 'whatsapp',
    });

    if (activeStore.slug) {
      trackProposalSent({
        loja: activeStore.slug,
        segmento: item ? item.itemType : activeStore.type,
        tipo_proposta: 'whatsapp',
      });
    }

    // 2. Monta o link personalizado com os dados do cliente
    const targetPhone = activeStore.whatsapp || '';
    const url = generateWhatsAppLeadLink(targetPhone, clientName, clientPhone, item, activeStore);

    // 3. Fecha modal e abre o WhatsApp
    setIsWhatsAppLeadOpen(false);
    setWhatsAppLeadItem(null);
    window.open(url, '_blank');
  };

  // Abre automaticamente o item (?item=ID) ou rastreamento (?pedido=CODE) quando o link compartilhado contém parâmetros
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const itemId = params.get('item');
    if (itemId) {
      const found = currentStoreItems.find((i) => i.id === itemId);
      if (found) {
        setSelectedItemForDetails(found);
        if (activeStore?.slug) {
          trackItemOpen({
            loja: activeStore.slug,
            segmento: found.itemType,
            anuncio: found.id,
          });
          if (!isDemoReadOnly) {
            recordServerAnalyticsEvent({
              event: 'abertura_anuncio',
              storeSlug: activeStore.slug,
              itemId: found.id,
            });
          }
        }
      }
    }
    const orderCode = params.get('pedido');
    if (!isDemoReadOnly && orderCode && orderCode.trim().length >= 4) {
      setTrackingInitialCode(orderCode.trim().replace(/^#/, '').toUpperCase());
      setIsTrackingModalOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStoreItems.length]);

  const initialFilters: FilterState = {
    category: '',
    priceSort: 'none',
    propertyTransaction: 'todos',
    propertyType: '',
    minBedrooms: 0,
    vehicleTransmission: '',
    vehicleFuel: '',
    onlyInStock: false,
    onlyFeatured: false,
  };

  const [filters, setFilters] = useState<FilterState>(initialFilters);

  // Categorias únicas presentes nos itens atuais (Produtos e Serviços)
  const categories = useMemo(() => {
    const set = new Set<string>();
    currentStoreItems.forEach((item) => {
      if (item.itemType === 'produto' || item.itemType === 'servico') {
        if (item.category) set.add(item.category);
      }
    });
    return Array.from(set);
  }, [currentStoreItems]);

  // Filtragem dos Itens
  const filteredItems = useMemo(() => {
    return currentStoreItems.filter((item) => {
      // 0. Status: Apenas itens ativos / disponíveis na vitrine pública
      if ((item.status as string) === 'inativo' || item.status === 'pausado') {
        return false;
      }

      // 1. Busca por texto livre
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchDesc = item.description.toLowerCase().includes(q);
        let matchSpecial = false;

        if (item.itemType === 'veiculo') {
          matchSpecial = `${item.brand} ${item.model} ${item.version || ''}`.toLowerCase().includes(q) ||
            (item.accessories || []).some((a) => a.toLowerCase().includes(q));
        } else if (item.itemType === 'imovel') {
          matchSpecial = `${item.neighborhood} ${item.city}`.toLowerCase().includes(q) ||
            (item.amenities || []).some((a) => a.toLowerCase().includes(q));
        } else if (item.itemType === 'produto') {
          matchSpecial = (item.brand || '').toLowerCase().includes(q) ||
            (item.category || '').toLowerCase().includes(q);
        } else if (item.itemType === 'servico') {
          matchSpecial = (item.category || '').toLowerCase().includes(q) ||
            (item.includedItems || []).some((inc) => inc.toLowerCase().includes(q));
        }

        if (!matchTitle && !matchDesc && !matchSpecial) {
          return false;
        }
      }

      // 2. Destaques
      if (filters.onlyFeatured && !item.featured) {
        return false;
      }

      // 3. Categoria
      if (filters.category) {
        if (item.itemType === 'produto' || item.itemType === 'servico') {
          if (item.category !== filters.category) return false;
        }
      }

      // 5. Imóveis
      if (item.itemType === 'imovel') {
        if (filters.propertyTransaction !== 'todos' && item.transactionType !== filters.propertyTransaction) {
          return false;
        }
        if (filters.propertyType && item.propertyType !== filters.propertyType) {
          return false;
        }
        if (filters.minBedrooms > 0 && item.bedrooms < filters.minBedrooms) {
          return false;
        }
      }

      // 6. Veículos
      if (item.itemType === 'veiculo') {
        if (filters.vehicleTransmission && item.transmission !== filters.vehicleTransmission) {
          return false;
        }
        if (filters.vehicleFuel && item.fuel !== filters.vehicleFuel) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      if (filters.priceSort === 'asc') {
        return (a.price || 0) - (b.price || 0);
      }
      if (filters.priceSort === 'desc') {
        return (b.price || 0) - (a.price || 0);
      }
      return 0;
    });
  }, [currentStoreItems, searchQuery, filters]);

  const activeItemsCount = useMemo(
    () => currentStoreItems.filter((item) => (item.status as string) !== 'inativo' && item.status !== 'pausado').length,
    [currentStoreItems]
  );

  return (
    <div className="space-y-6 pb-8 sm:pb-6">
      {isDemoReadOnly && (
        <div
          role="status"
          data-testid="demo-readonly-banner"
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
                Modo demonstração somente leitura
              </p>
              <p className={`text-[11px] sm:text-xs ${isDark ? 'text-amber-200/85' : 'text-amber-900'}`}>
                Você pode navegar pela vitrine e abrir os anúncios. Envio de propostas, carrinho, WhatsApp, cadastros e salvamento estão desativados para não gerar registros.
              </p>
            </div>
          </div>
          {onOpenDemoAdmin && (
            <button
              type="button"
              data-testid="demo-store-open-admin-btn"
              onClick={() => onOpenDemoAdmin(activeStore.id)}
              className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-bold transition whitespace-nowrap ${
                isDark
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/40 text-amber-200'
                  : 'bg-white hover:bg-amber-100 border-amber-300 text-amber-900'
              }`}
            >
              Ver Painel Demo
            </button>
          )}
        </div>
      )}
      
      {/* 1. Hero da Loja com Busca */}
      <StoreHero
        searchTerm={searchQuery}
        onSearchChange={setSearchQuery}
        totalItemsCount={currentStoreItems.length}
        onOpenWhatsAppLead={isDemoReadOnly ? undefined : () => handleOpenWhatsAppModal(null)}
        onOpenQRCode={isDemoReadOnly ? undefined : () => setIsQRCodeOpen(true)}
        onOpenTrackOrder={isDemoReadOnly ? undefined : () => handleOpenTrackingModal()}
        cartItemsCount={isProductStore && !isDemoReadOnly ? cart.totalItemsCount : 0}
        onOpenCart={isProductStore && !isDemoReadOnly ? () => setIsCartOpen(true) : undefined}
        isDemoReadOnly={isDemoReadOnly}
      />

      {/* 2. Filtros Dinâmicos */}
      <StoreFilters
        storeType={activeStore.type}
        filters={filters}
        onFilterChange={setFilters}
        onResetFilters={() => {
          setFilters(initialFilters);
          setSearchQuery('');
        }}
        categories={categories}
      />

      {/* 3. Grid de Anúncios */}
      {filteredItems.length === 0 ? (
        activeItemsCount === 0 ? (
          <div className={`border rounded-3xl p-6 sm:p-8 text-center shadow-sm ${
            isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-600'
          }`}>
            <PackageSearch className="h-9 w-9 mx-auto text-slate-400 mb-2" />
            <h3 className={`text-sm sm:text-base font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Vitrine em preparação
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
              Esta loja ainda está cadastrando seus itens. Enquanto isso, você pode falar diretamente com nossa equipe logo abaixo.
            </p>
          </div>
        ) : (
          <div className={`border rounded-3xl p-8 sm:p-10 text-center shadow-sm ${
            isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-600'
          }`}>
            <PackageSearch className="h-10 w-10 mx-auto text-slate-400 mb-2.5" />
            <h3 className={`text-base font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>Nenhum anúncio encontrado</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
              Não encontramos resultados para a sua busca ou filtros selecionados. Tente limpar os filtros ou buscar por outros termos.
            </p>
            <button
              onClick={() => {
                setFilters(initialFilters);
                setSearchQuery('');
              }}
              className={`mt-4 px-4 py-2 rounded-xl text-xs font-medium transition border ${
                isDark 
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
              }`}
            >
              Limpar Filtros e Ver Todos
            </button>
          </div>
        )
      ) : (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Exibindo <strong className={isDark ? 'text-white' : 'text-slate-900'}>{filteredItems.length}</strong> de {currentStoreItems.length} itens disponíveis
            </div>
            {searchQuery && (
              <span className="text-xs text-slate-400">
                Resultado para: <strong className="text-blue-500">"{searchQuery}"</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {filteredItems.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                store={activeStore}
                onClickDetails={handleOpenItemDetails}
                onOpenProposal={(it) => {
                  if (isDemoReadOnly) return;
                  setSelectedItemForProposal(it);
                }}
                onOpenWhatsAppLead={isDemoReadOnly ? undefined : (it) => handleOpenWhatsAppModal(it)}
                cartQuantity={isProductStore && !isDemoReadOnly ? cart.getItemQuantity(item.id) : 0}
                isRecentlyAdded={isProductStore && !isDemoReadOnly && cart.lastAddedItemId === item.id}
                onAddToCart={isProductStore && !isDemoReadOnly ? (it) => cart.addToCart(it, 1) : undefined}
                onUpdateCartQuantity={isProductStore && !isDemoReadOnly ? cart.updateQuantity : undefined}
                isDemoReadOnly={isDemoReadOnly}
              />
            ))}
          </div>
        </div>
      )}

      {/* 4. Rodapé Informativo da Loja com Conversão Direta */}
      <div className={`border rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        <div className="space-y-1.5 text-center md:text-left">
          <div className="flex items-center justify-center md:justify-start gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-500">Atendimento Direto</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            <span className="text-xs text-emerald-500 font-medium">Online</span>
          </div>
          <h3 className={`text-lg sm:text-xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Não encontrou o que procurava em nossa vitrine?
          </h3>
          <p className={`text-xs max-w-xl ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Fale diretamente com nossa equipe via WhatsApp ou envie sua solicitação com as condições que você procura.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          {activeStore.whatsapp && (
            <button
              type="button"
              disabled={isDemoReadOnly}
              aria-disabled={isDemoReadOnly || undefined}
              title={isDemoReadOnly ? DEMO_READONLY_TITLE : undefined}
              onClick={() => handleOpenWhatsAppModal(null)}
              className={`w-full sm:w-auto flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-3 rounded-xl font-semibold text-xs shadow-lg shadow-emerald-600/20 transition active:scale-95 ${DEMO_DISABLED_BUTTON_CLASS}`}
            >
              <MessageCircle className="h-4 w-4" />
              <span>Chamar no WhatsApp</span>
            </button>
          )}
          <button
            type="button"
            disabled={isDemoReadOnly}
            aria-disabled={isDemoReadOnly || undefined}
            title={isDemoReadOnly ? DEMO_READONLY_TITLE : undefined}
            onClick={() => handleOpenTrackingModal()}
            className={`w-full sm:w-auto flex items-center justify-center space-x-2 px-4 py-3 rounded-xl font-semibold text-xs border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
            }`}
          >
            <PackageCheck className="h-4 w-4 text-blue-500" />
            <span>Acompanhar Pedido</span>
          </button>
        </div>
      </div>

      {/* 5. Barra de Confiança e Conformidade Legal */}
      <div className={`pt-5 border-t flex flex-col sm:flex-row items-center justify-between gap-4 text-xs ${
        isDark ? 'border-slate-800/80 text-slate-500' : 'border-slate-200 text-slate-500'
      }`}>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <span>Vitrine verificada em <strong>3facil.com</strong> • Conexão 100% Segura</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium">
          <button
            type="button"
            disabled={isDemoReadOnly}
            aria-disabled={isDemoReadOnly || undefined}
            title={isDemoReadOnly ? DEMO_READONLY_TITLE : undefined}
            onClick={() => {
              if (isDemoReadOnly) return;
              setIsQRCodeOpen(true);
            }}
            className={`hover:text-blue-500 flex items-center gap-1 transition ${DEMO_DISABLED_BUTTON_CLASS}`}
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>QR Code</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLegalModalTab('terms');
              setIsLegalModalOpen(true);
            }}
            className="hover:text-blue-500 flex items-center gap-1 transition"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Termos de Uso</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLegalModalTab('privacy');
              setIsLegalModalOpen(true);
            }}
            className="hover:text-emerald-500 flex items-center gap-1 transition"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Privacidade & LGPD</span>
          </button>
        </div>
      </div>

      {/* Barra Flutuante de Carrinho (exclusiva para Lojas de Produtos quando houver itens) */}
      {isProductStore && !isDemoReadOnly && cart.totalItemsCount > 0 && (
        <div className="fixed bottom-4 left-4 right-20 sm:left-auto sm:right-44 z-40">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="w-full sm:w-auto h-12 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white shadow-2xl border border-slate-700/80 dark:border-emerald-400/40 flex items-center justify-between gap-4 transition active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <ShoppingBag className="h-4 w-4 text-emerald-400 dark:text-white" />
              </div>
              <span className="text-xs font-bold whitespace-nowrap tabular-nums">
                {cart.totalItemsCount} {cart.totalItemsCount === 1 ? 'item' : 'itens'}
              </span>
              <span className="text-slate-400 dark:text-emerald-100">•</span>
              <span className="text-xs sm:text-sm font-bold tabular-nums text-emerald-400 dark:text-white">
                {formatCurrency(cart.subtotal)}
              </span>
            </div>
            <span className="text-xs font-bold bg-emerald-600 dark:bg-slate-950/30 px-2.5 py-1 rounded-lg whitespace-nowrap">
              Ver Carrinho
            </span>
          </button>
        </div>
      )}

      {/* Floating WhatsApp Button */}
      {activeStore.whatsapp && (
        <button
          type="button"
          disabled={isDemoReadOnly}
          aria-disabled={isDemoReadOnly || undefined}
          title={isDemoReadOnly ? DEMO_READONLY_TITLE : undefined}
          onClick={() => handleOpenWhatsAppModal(null)}
          className={`fixed bottom-4 right-4 z-40 h-12 flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 rounded-full shadow-2xl hover:scale-105 transition-all duration-300 font-semibold text-xs border border-emerald-400/30 group ${DEMO_DISABLED_BUTTON_CLASS}`}
        >
          <MessageCircle className="h-5 w-5 fill-white" />
          <span className="hidden sm:inline">WhatsApp Loja</span>
        </button>
      )}

      {/* Modais (carregados sob demanda ao clicar) */}
      {selectedItemForDetails && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Carregando detalhes..." />}>
          <ItemDetailModal
            item={selectedItemForDetails}
            store={activeStore}
            isOpen={!!selectedItemForDetails}
            onClose={handleCloseItemDetails}
            onOpenProposal={(item) => {
              if (isDemoReadOnly) return;
              handleCloseItemDetails();
              setSelectedItemForProposal(item);
            }}
            onOpenWhatsAppLead={
              isDemoReadOnly
                ? undefined
                : (item) => {
                    handleCloseItemDetails();
                    handleOpenWhatsAppModal(item);
                  }
            }
            cartQuantity={
              isProductStore && !isDemoReadOnly && selectedItemForDetails
                ? cart.getItemQuantity(selectedItemForDetails.id)
                : 0
            }
            onAddToCart={isProductStore && !isDemoReadOnly ? (it, qty) => cart.addToCart(it, qty) : undefined}
            onOpenCart={isProductStore && !isDemoReadOnly ? () => setIsCartOpen(true) : undefined}
            isDemoReadOnly={isDemoReadOnly}
          />
        </Suspense>
      )}

      {!isDemoReadOnly && selectedItemForProposal && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Carregando formulário..." />}>
          <EmailProposalModal
            item={selectedItemForProposal}
            store={activeStore}
            isOpen={!!selectedItemForProposal}
            onClose={() => setSelectedItemForProposal(null)}
          />
        </Suspense>
      )}

      {!isDemoReadOnly && isProductStore && isCartOpen && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Abrindo carrinho..." />}>
          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            store={activeStore}
            isDark={isDark}
            items={cart.items}
            totalItemsCount={cart.totalItemsCount}
            subtotal={cart.subtotal}
            onUpdateQuantity={cart.updateQuantity}
            onUpdateItemNotes={cart.updateItemNotes}
            onRemoveItem={cart.removeFromCart}
            onClearCart={cart.clearCart}
            onSubmitOrder={submitCartOrder}
            onOpenTrackOrder={(code) => {
              setIsCartOpen(false);
              handleOpenTrackingModal(code);
            }}
          />
        </Suspense>
      )}

      {!isDemoReadOnly && isTrackingModalOpen && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Consultando pedido..." />}>
          <OrderTrackingModal
            isOpen={isTrackingModalOpen}
            onClose={handleCloseTrackingModal}
            initialCode={trackingInitialCode}
            storeSlug={activeStore.slug}
            storeName={activeStore.name}
            isDark={isDark}
          />
        </Suspense>
      )}

      {!isDemoReadOnly && isWhatsAppLeadOpen && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} />}>
          <WhatsAppLeadModal
            isOpen={isWhatsAppLeadOpen}
            onClose={() => {
              setIsWhatsAppLeadOpen(false);
              setWhatsAppLeadItem(null);
            }}
            item={whatsAppLeadItem}
            store={activeStore}
            onConfirmLead={handleConfirmWhatsAppLead}
          />
        </Suspense>
      )}

      {!isDemoReadOnly && isQRCodeOpen && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} />}>
          <StoreQRCodeModal
            isOpen={isQRCodeOpen}
            onClose={() => setIsQRCodeOpen(false)}
            store={activeStore}
          />
        </Suspense>
      )}

      {isLegalModalOpen && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} />}>
          <TermsAndPrivacyModal
            isOpen={isLegalModalOpen}
            onClose={() => setIsLegalModalOpen(false)}
            defaultTab={legalModalTab}
          />
        </Suspense>
      )}

    </div>
  );
};
