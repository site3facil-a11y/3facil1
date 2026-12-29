import React, { useState } from 'react';
import { 
  MessageCircle, 
  Sparkles, 
  MapPin, 
  Gauge, 
  Calendar, 
  Fuel, 
  Tag, 
  CheckCircle2, 
  Bed, 
  Bath, 
  Car as CarIcon, 
  Maximize2, 
  Layers,
  Clock,
  Send,
  Users,
  Shield,
  ShoppingBag,
  Eye,
  Building2,
  Plus,
  Minus,
  Check,
  ImageOff
} from 'lucide-react';
import { StoreItem, StoreProfile } from '../../types/store';
import { formatCurrency, formatNumber, generateWhatsAppLink, normalizeImageUrl } from '../../utils/formatters';
import { useStoreContext } from '../../context/StoreContext';
import { SafeImage } from '../common/SafeImage';
import { getStoreBrandTheme, getBrandBadgeStyle, getBrandButtonStyle } from '../../utils/brandTheme';
import { DEMO_DISABLED_BUTTON_CLASS, DEMO_READONLY_TITLE } from '../../utils/demoMode';

interface ItemCardProps {
  item: StoreItem;
  store: StoreProfile;
  onClickDetails: (item: StoreItem) => void;
  onOpenProposal: (item: StoreItem) => void;
  onOpenWhatsAppLead?: (item: StoreItem) => void;
  cartQuantity?: number;
  isRecentlyAdded?: boolean;
  onAddToCart?: (item: StoreItem) => void;
  onUpdateCartQuantity?: (itemId: string, quantity: number) => void;
  isDemoReadOnly?: boolean;
}

export const ItemCard: React.FC<ItemCardProps> = ({
  item,
  store,
  onClickDetails,
  onOpenProposal,
  onOpenWhatsAppLead,
  cartQuantity = 0,
  isRecentlyAdded = false,
  onAddToCart,
  onUpdateCartQuantity,
  isDemoReadOnly = false,
}) => {
  const { theme } = useStoreContext();
  const isDark = theme === 'dark';
  const [imgError, setImgError] = useState(false);

  const brandTheme = getStoreBrandTheme(store);
  const brandBadgeStyle = getBrandBadgeStyle(brandTheme);
  const brandButtonStyle = getBrandButtonStyle(brandTheme);

  const isCartProduct =
    store.type === 'produto' &&
    item.itemType === 'produto' &&
    Boolean(onAddToCart || isDemoReadOnly);

  const isProductOutOfStock =
    item.itemType === 'produto' &&
    (item.status === 'esgotado' || item.inStock === false);

  const rawImage = item.images && item.images.length > 0 && item.images[0]?.trim()
    ? item.images[0].trim()
    : '';

  const mainImage = rawImage ? normalizeImageUrl(rawImage) : '';
  const hasValidImage = Boolean(mainImage) && !imgError;

  const waUrl = store.whatsapp ? generateWhatsAppLink(store.whatsapp, item, store) : '#';

  const getNoPhotoIcon = () => {
    switch (item.itemType) {
      case 'veiculo':
        return <CarIcon className="w-7 h-7" />;
      case 'imovel':
        return <Building2 className="w-7 h-7" />;
      case 'servico':
        return <Clock className="w-7 h-7" />;
      case 'produto':
      default:
        return <ShoppingBag className="w-7 h-7" />;
    }
  };

  return (
    <div className={`group rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col flex-1 border ${
      isDark 
        ? 'bg-slate-900 border-slate-800 hover:border-slate-700' 
        : 'bg-white border-slate-200 hover:border-blue-400 shadow-slate-100'
    }`}>
      
      {/* Imagem de Capa com Badges */}
      <div 
        onClick={() => onClickDetails(item)}
        className={`relative h-48 sm:h-52 w-full overflow-hidden cursor-pointer ${
          isDark ? 'bg-slate-950' : 'bg-slate-100'
        }`}
      >
        {hasValidImage ? (
          <>
            <SafeImage
              src={mainImage}
              alt={item.title}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className={`absolute inset-0 ${
              isDark 
                ? 'bg-gradient-to-t from-slate-950/80 via-transparent to-transparent' 
                : 'bg-gradient-to-t from-black/60 via-transparent to-transparent'
            }`} />
          </>
        ) : (
          <div
            className={`w-full h-full flex flex-col items-center justify-center p-4 text-center select-none ${
              isDark
                ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-slate-400'
                : 'bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200/70 text-slate-500'
            }`}
          >
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-2 border ${
                isDark ? 'bg-slate-800/80 border-slate-700 text-slate-400' : 'bg-white border-slate-200 text-slate-400 shadow-xs'
              }`}
            >
              {rawImage ? <ImageOff className="w-6 h-6" /> : getNoPhotoIcon()}
            </div>
            <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {rawImage ? 'Foto indisponível' : 'Sem foto cadastrada'}
            </span>
          </div>
        )}

        {/* Badges no Topo da Foto */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1">
          <div className="flex flex-wrap gap-1.5">
            {item.featured && (
              <span
                data-testid="item-featured-badge"
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md shadow-md flex items-center gap-1 ${
                  brandBadgeStyle ? 'border' : 'bg-amber-500 text-slate-950'
                }`}
                style={brandBadgeStyle}
              >
                <Sparkles className="h-3 w-3" />
                Destaque
              </span>
            )}
            {item.itemType === 'imovel' && (
              <span
                data-testid="item-transaction-badge"
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md shadow-md uppercase tracking-wider ${
                  brandBadgeStyle
                    ? 'border'
                    : item.transactionType === 'venda'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-blue-600 text-white'
                }`}
                style={brandBadgeStyle}
              >
                {item.transactionType === 'venda' ? 'Venda' : 'Aluguel'}
              </span>
            )}
            {item.itemType === 'produto' && item.promotionalPrice && (
              <span
                data-testid="item-offer-badge"
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md shadow-md ${
                  brandBadgeStyle ? 'border' : 'bg-rose-600 text-white'
                }`}
                style={brandBadgeStyle}
              >
                Oferta
              </span>
            )}
          </div>

          {hasValidImage && item.images && item.images.length > 1 && (
            <span className="bg-slate-950/80 text-slate-200 text-[10px] font-medium px-2 py-0.5 rounded-md border border-slate-700/60 backdrop-blur-sm">
              +{item.images.length - 1} fotos
            </span>
          )}
        </div>

        {/* Categoria / Localização Sobreposta (apenas quando há foto) */}
        {hasValidImage && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 text-xs text-white truncate drop-shadow">
            {item.itemType === 'imovel' && (
              <span className="flex items-center gap-1 text-[11px] font-medium text-white">
                <MapPin className="h-3 w-3 text-emerald-400 shrink-0" />
                {item.neighborhood}, {item.city}
              </span>
            )}
            {item.itemType === 'veiculo' && (
              <span className="flex items-center gap-1 text-[11px] font-medium text-white">
                <Calendar className="h-3 w-3 text-red-400 shrink-0" />
                {item.yearFab}/{item.yearModel} • {item.brand}
              </span>
            )}
            {item.itemType === 'produto' && (
              <span className="text-[11px] font-medium text-white">
                {item.category} {item.brand ? `• ${item.brand}` : ''}
              </span>
            )}
            {item.itemType === 'servico' && (
              <span className="text-[11px] font-medium text-white">
                {item.category}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Conteúdo do Card */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        
        <div>
          {!hasValidImage && (
            <div className={`mb-1 text-[11px] font-medium truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {item.itemType === 'imovel' && `${item.neighborhood}, ${item.city}`}
              {item.itemType === 'veiculo' && `${item.yearFab}/${item.yearModel} • ${item.brand}`}
              {item.itemType === 'produto' && `${item.category || 'Geral'}${item.brand ? ` • ${item.brand}` : ''}`}
              {item.itemType === 'servico' && `${item.category || 'Serviço'}`}
            </div>
          )}
          {/* Título */}
          <h3 
            onClick={() => onClickDetails(item)}
            className={`text-sm sm:text-base font-semibold transition cursor-pointer line-clamp-2 mb-2 leading-snug ${
              isDark 
                ? 'text-white group-hover:text-blue-400' 
                : 'text-slate-900 group-hover:text-blue-600'
            }`}
          >
            {item.title}
          </h3>

          {/* Especificações Rápidas por Nicho */}
          
          {/* 1. VEÍCULO (VENDA) */}
          {item.itemType === 'veiculo' && (
            <div className={`grid grid-cols-2 gap-1.5 text-xs p-2 rounded-xl border mb-3 ${
              isDark 
                ? 'bg-slate-950/60 border-slate-800/80 text-slate-400' 
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}>
              <div className="flex items-center gap-1 truncate">
                <Gauge className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="font-medium">{formatNumber(item.mileage)} km</span>
              </div>
              <div className="flex items-center gap-1 truncate capitalize">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span>
                <span>{item.transmission}</span>
              </div>
              <div className="flex items-center gap-1 truncate capitalize">
                <Fuel className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>{item.fuel}</span>
              </div>
              <div className="flex items-center gap-1 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                <span>{item.color}</span>
              </div>
            </div>
          )}

          {/* 2. IMÓVEL */}
          {item.itemType === 'imovel' && (
            <div className={`flex items-center justify-between text-xs px-2.5 py-2 rounded-xl border mb-3 ${
              isDark 
                ? 'bg-slate-950/60 border-slate-800/80 text-slate-400' 
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}>
              {item.areaUtil ? (
                <div className="flex items-center gap-1" title="Área útil">
                  <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
                  <span>{formatNumber(item.areaUtil)} m²</span>
                </div>
              ) : (
                <div className="flex items-center gap-1" title="Tipo">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  <span className="capitalize">{item.propertyType || 'Imóvel'}</span>
                </div>
              )}
              {Boolean(item.bedrooms && item.bedrooms > 0) && (
                <div className="flex items-center gap-1" title="Quartos">
                  <Bed className="h-3.5 w-3.5 text-slate-400" />
                  <span>{item.bedrooms} qts</span>
                </div>
              )}
              {Boolean(item.bathrooms && item.bathrooms > 0) && (
                <div className="flex items-center gap-1" title="Banheiros">
                  <Bath className="h-3.5 w-3.5 text-slate-400" />
                  <span>{item.bathrooms} ban</span>
                </div>
              )}
              {Boolean(item.garageSpots && item.garageSpots > 0) && (
                <div className="flex items-center gap-1" title="Vagas de Garagem">
                  <CarIcon className="h-3.5 w-3.5 text-slate-400" />
                  <span>{item.garageSpots} vg</span>
                </div>
              )}
              {!item.bedrooms && !item.bathrooms && !item.garageSpots && (
                <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 capitalize">
                  <span>{item.propertyType === 'terreno' ? 'Terreno / Lote' : item.propertyType || 'Área'}</span>
                </div>
              )}
            </div>
          )}

          {/* 3. PRODUTO */}
          {item.itemType === 'produto' && (
            <div className="space-y-1.5 mb-3 text-xs">
              <p className={`line-clamp-2 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {item.description}
              </p>
              {item.colors && item.colors.length > 0 && (
                <div className={`flex items-center gap-1 text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                  <span>Cores:</span>
                  <span className={`truncate font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{item.colors.join(', ')}</span>
                </div>
              )}
            </div>
          )}

          {/* 4. SERVIÇO */}
          {item.itemType === 'servico' && (
            <div className="space-y-1.5 mb-3 text-xs">
              {item.estimatedDuration && (
                <div className={`flex items-center gap-1 text-xs font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <Clock className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                  <span>Duração: {item.estimatedDuration}</span>
                </div>
              )}
              {item.includedItems && item.includedItems.length > 0 && (
                <div className={`text-[11px] line-clamp-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  ✓ {item.includedItems[0]} e mais
                </div>
              )}
            </div>
          )}
        </div>

        {/* Preço e Botões de Ação */}
        <div className={`pt-3 border-t ${isDark ? 'border-slate-800/80' : 'border-slate-100'}`}>
          
          <div className="flex items-baseline justify-between mb-3">
            <div>
              {item.itemType === 'servico' && item.priceType === 'sob_consulta' ? (
                <span className="text-sm font-bold text-purple-500">Sob Consulta</span>
              ) : item.itemType === 'servico' && item.priceType === 'a_partir_de' ? (
                <div>
                  <span className={`text-[10px] block leading-none ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>A partir de</span>
                  <span className={`text-base sm:text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {formatCurrency(item.price)}
                  </span>
                </div>
              ) : item.itemType === 'produto' && item.promotionalPrice ? (
                <div>
                  <span className="text-[11px] text-slate-400 line-through mr-1.5">
                    {formatCurrency(item.price)}
                  </span>
                  <span className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(item.promotionalPrice)}
                  </span>
                </div>
              ) : (
                <span className={`text-base sm:text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {formatCurrency(item.price)}
                </span>
              )}
            </div>

            {item.itemType === 'veiculo' && typeof item.fipePrice === 'number' && item.fipePrice > 0 ? (
              <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                FIPE: {formatCurrency(item.fipePrice)}
              </span>
            ) : null}

            {item.itemType === 'imovel' && typeof item.condoFee === 'number' && item.condoFee > 0 ? (
              <span className={`text-[10px] font-medium ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                Cond: {formatCurrency(item.condoFee)}
              </span>
            ) : null}
          </div>

          {/* Botões de Ação Direta */}
          <div className="grid grid-cols-2 gap-2">
            {isCartProduct ? (
              isProductOutOfStock ? (
                <button
                  type="button"
                  disabled
                  className={`py-2 px-2.5 rounded-xl text-xs font-semibold border text-center opacity-60 cursor-not-allowed ${
                    isDark
                      ? 'bg-slate-800 text-slate-400 border-slate-700'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                >
                  Esgotado
                </button>
              ) : cartQuantity > 0 && onUpdateCartQuantity ? (
                <div
                  className={`flex items-center justify-between rounded-xl border px-1 py-0.5 ${
                    isDark
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onUpdateCartQuantity(item.id, cartQuantity - 1)}
                    aria-label={`Diminuir ${item.title} no carrinho`}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-emerald-500/20 transition"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-xs font-bold tabular-nums px-1">{cartQuantity}</span>
                  <button
                    type="button"
                    onClick={() => onUpdateCartQuantity(item.id, cartQuantity + 1)}
                    aria-label={`Aumentar ${item.title} no carrinho`}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-emerald-500/20 transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isDemoReadOnly}
                  aria-disabled={isDemoReadOnly || undefined}
                  title={isDemoReadOnly ? DEMO_READONLY_TITLE : undefined}
                  onClick={() => {
                    if (isDemoReadOnly) return;
                    onAddToCart && onAddToCart(item);
                  }}
                  style={!isRecentlyAdded ? brandButtonStyle : undefined}
                  className={`py-2 px-2.5 rounded-xl text-xs font-semibold transition text-center border flex items-center justify-center gap-1.5 whitespace-nowrap ${DEMO_DISABLED_BUTTON_CLASS} ${
                    isRecentlyAdded && !isDemoReadOnly
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : brandButtonStyle
                      ? 'hover:opacity-90'
                      : isDark
                      ? 'bg-slate-800 hover:bg-emerald-600 text-slate-100 hover:text-white border-slate-700 hover:border-emerald-500'
                      : 'bg-slate-900 hover:bg-emerald-600 text-white border-slate-900 hover:border-emerald-600'
                  }`}
                >
                  {isRecentlyAdded && !isDemoReadOnly ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Adicionado</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>Adicionar</span>
                    </>
                  )}
                </button>
              )
            ) : (
              <button
                onClick={() => onClickDetails(item)}
                data-testid="item-primary-button"
                style={brandButtonStyle}
                className={`py-2 px-2.5 rounded-xl text-xs font-semibold transition text-center border flex items-center justify-center gap-1.5 ${
                  brandButtonStyle
                    ? 'hover:opacity-90 shadow-sm'
                    : isDark 
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border-slate-700' 
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                }`}
              >
                {item.itemType === 'imovel' ? (
                  <>
                    <Eye className={`h-3.5 w-3.5 ${brandButtonStyle ? '' : 'text-blue-500'}`} />
                    <span>Ver Imóvel</span>
                  </>
                ) : item.itemType === 'veiculo' ? (
                  <>
                    <Eye className={`h-3.5 w-3.5 ${brandButtonStyle ? '' : 'text-blue-500'}`} />
                    <span>Ver Veículo</span>
                  </>
                ) : item.itemType === 'servico' ? (
                  <>
                    <Eye className={`h-3.5 w-3.5 ${brandButtonStyle ? '' : 'text-purple-500'}`} />
                    <span>Ver Serviço</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className={`h-3.5 w-3.5 ${brandButtonStyle ? '' : 'text-emerald-500'}`} />
                    <span>Comprar</span>
                  </>
                )}
              </button>
            )}

            {isCartProduct ? (
              <button
                type="button"
                data-testid="item-primary-button"
                onClick={() => onClickDetails(item)}
                className={`flex items-center justify-center space-x-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold border transition active:scale-95 text-center ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border-slate-700'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-blue-500" />
                <span>Detalhes</span>
              </button>
            ) : store.type === 'servico' && item.itemType === 'servico' ? (
              <button
                type="button"
                disabled={isDemoReadOnly}
                aria-disabled={isDemoReadOnly || undefined}
                title={isDemoReadOnly ? DEMO_READONLY_TITLE : undefined}
                onClick={() => {
                  if (isDemoReadOnly) return;
                  onOpenProposal(item);
                }}
                style={brandButtonStyle}
                className={`flex items-center justify-center space-x-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold shadow-sm transition active:scale-95 text-center ${DEMO_DISABLED_BUTTON_CLASS} ${
                  brandButtonStyle ? 'border hover:opacity-90' : 'bg-purple-600 hover:bg-purple-500 text-white'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Agendar</span>
              </button>
            ) : store.whatsapp ? (
              isDemoReadOnly ? (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title={DEMO_READONLY_TITLE}
                  className={`flex items-center justify-center space-x-1.5 py-2 px-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-sm transition text-center ${DEMO_DISABLED_BUTTON_CLASS}`}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </button>
              ) : onOpenWhatsAppLead ? (
                <button
                  type="button"
                  onClick={() => onOpenWhatsAppLead(item)}
                  className="flex items-center justify-center space-x-1.5 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition active:scale-95 text-center"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </button>
              ) : (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center space-x-1.5 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition active:scale-95 text-center"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
              )
            ) : (
              <button
                type="button"
                disabled={isDemoReadOnly}
                aria-disabled={isDemoReadOnly || undefined}
                title={isDemoReadOnly ? DEMO_READONLY_TITLE : undefined}
                onClick={() => {
                  if (isDemoReadOnly) return;
                  onOpenProposal(item);
                }}
                data-testid="item-proposal-button"
                style={brandButtonStyle}
                className={`flex items-center justify-center space-x-1 py-2 px-2.5 rounded-xl text-xs font-semibold shadow-sm transition active:scale-95 ${DEMO_DISABLED_BUTTON_CLASS} ${
                  brandButtonStyle ? 'border hover:opacity-90' : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                {(item.itemType === 'produto' || item.itemType === 'servico') ? (
                  <>
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span>Comprar</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Proposta</span>
                  </>
                )}
              </button>
            )}
          </div>

        </div>

      </div>

    </div>
  );
};
