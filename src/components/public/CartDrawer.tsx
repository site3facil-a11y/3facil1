import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Truck,
  Store,
  MapPin,
  MessageCircle,
  Copy,
  Check,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Loader2,
  CreditCard,
  PackageCheck,
} from 'lucide-react';
import { CartItem, ProposalLead, StoreProfile } from '../../types/store';
import {
  formatCurrency,
  formatOrderCode,
  getRawOrderCode,
  formatCartOrderCrmMessage,
  formatCartOrderWhatsAppMessage,
  generateCartWhatsAppLink,
  CartOrderWhatsAppData,
} from '../../utils/formatters';
import { SafeImage } from '../common/SafeImage';
import {
  getAddressSuggestions,
  getMetroNeighborhoodPlaceholder,
  getMetroStreetPlaceholder,
  getNeighborhoodSuggestions,
} from '../../data/belemAddresses';
import { InvisibleHumanCheck } from '../common/InvisibleHumanCheck';

export interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  store: StoreProfile;
  isDark: boolean;
  items: CartItem[];
  totalItemsCount: number;
  subtotal: number;
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onUpdateItemNotes: (itemId: string, notes: string) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => void;
  onSubmitOrder: (
    payload: Omit<ProposalLead, 'id' | 'storeId' | 'createdAt' | 'status' | 'cartItems'> & {
      cartItems: Array<{ itemId: string; quantity: number; notes?: string }>;
      website_hp?: string;
      turnstileToken?: string;
      form_started_at?: number;
    }
  ) => Promise<{ success: boolean; lead?: ProposalLead; error?: string }>;
  onOpenTrackOrder?: (orderCode: string) => void;
}

type DrawerStep = 'cart' | 'checkout' | 'success';

interface ConfirmedOrderState {
  lead: ProposalLead;
  waUrl: string;
  plainText: string;
  totalAmount: number;
  items: Array<{ title: string; quantity: number; unitPrice: number; notes?: string }>;
  orderType: 'entrega' | 'retirada';
  deliveryAddress?: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  store,
  isDark,
  items,
  totalItemsCount,
  subtotal,
  onUpdateQuantity,
  onUpdateItemNotes,
  onRemoveItem,
  onClearCart,
  onSubmitOrder,
  onOpenTrackOrder,
}) => {
  const [step, setStep] = useState<DrawerStep>('cart');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Dados do cliente & entrega
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [orderType, setOrderType] = useState<'entrega' | 'retirada'>('entrega');
  const [deliveryStreet, setDeliveryStreet] = useState('');
  const [deliveryNeighborhood, setDeliveryNeighborhood] = useState('');
  const [deliveryComplement, setDeliveryComplement] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ProposalLead['paymentMethod']>('pix');
  const [changeFor, setChangeFor] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrderState | null>(null);
  const [copied, setCopied] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const formStartedAtRef = useRef<number>(Date.now());

  // Volta para a etapa do carrinho se abrir novamente com itens e não estiver no recibo
  useEffect(() => {
    if (isOpen) {
      formStartedAtRef.current = Date.now();
    }
    if (isOpen && step === 'success' && !confirmedOrder) {
      setStep('cart');
    }
  }, [isOpen, step, confirmedOrder]);

  if (!isOpen) return null;

  const inputClass = `w-full text-sm px-3.5 py-2.5 rounded-xl border transition focus:outline-none focus:border-blue-500 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-800 placeholder:text-slate-500'
      : 'bg-slate-50 text-slate-900 border-slate-200 focus:bg-white placeholder:text-slate-400'
  }`;

  const labelClass = `block text-xs font-semibold mb-1.5 ${
    isDark ? 'text-slate-300' : 'text-slate-700'
  }`;

  const handleCloseDrawer = () => {
    if (step === 'success') {
      setStep('cart');
      setConfirmedOrder(null);
      setCustomerNotes('');
      setChangeFor('');
    }
    setErrorMsg('');
    onClose();
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setErrorMsg('Seu carrinho está vazio.');
      return;
    }

    if (clientName.trim().length < 2) {
      setErrorMsg('Informe seu nome completo.');
      return;
    }

    const digitsPhone = clientPhone.replace(/\D/g, '');
    if (digitsPhone.length < 8) {
      setErrorMsg('Informe um WhatsApp válido com DDD.');
      return;
    }

    if (orderType === 'entrega' && (!deliveryStreet.trim() || !deliveryNeighborhood.trim())) {
      setErrorMsg('Informe a rua/número e o bairro para entrega.');
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);

    const fullAddress =
      orderType === 'entrega'
        ? `${deliveryStreet.trim()}, Bairro ${deliveryNeighborhood.trim()}${
            deliveryComplement.trim() ? ` (${deliveryComplement.trim()})` : ''
          }${store.city ? ` - ${store.city}` : ''}`
        : undefined;

    const orderSnapshot: CartOrderWhatsAppData = {
      items: items.map((it) => ({
        title: it.title,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        notes: it.notes,
      })),
      totalAmount: subtotal,
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim(),
      clientEmail: clientEmail.trim(),
      orderType,
      deliveryAddress: fullAddress,
      paymentMethod,
      changeFor: paymentMethod === 'dinheiro_entrega' && changeFor.trim() ? changeFor.trim() : undefined,
      customerNotes: customerNotes.trim() || undefined,
    };

    const summaryTitle =
      items.length === 1
        ? `${items[0].quantity}x ${items[0].title}`
        : `Pedido (${items.length} itens / ${totalItemsCount} un.): ${items
            .map((i) => `${i.quantity}x ${i.title}`)
            .join(', ')}`;

    const res = await onSubmitOrder({
      itemId: items.length === 1 ? items[0].itemId : 'geral',
      itemTitle: summaryTitle.slice(0, 200),
      itemType: 'produto',
      itemPrice: subtotal,
      proposalValue: subtotal,
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim(),
      clientEmail: clientEmail.trim(),
      clientMessage: formatCartOrderCrmMessage(orderSnapshot),
      paymentMethod,
      orderType,
      deliveryAddress: fullAddress,
      quantity: totalItemsCount,
      changeFor:
        paymentMethod === 'dinheiro_entrega' && changeFor.trim() ? changeFor.trim() : undefined,
      cartItems: items.map((it) => ({
        itemId: it.itemId,
        quantity: it.quantity,
        ...(it.notes?.trim() ? { notes: it.notes.trim() } : {}),
      })),
      website_hp: honeypot,
      ...(turnstileToken ? { turnstileToken } : {}),
      form_started_at: formStartedAtRef.current,
    });

    setIsSubmitting(false);

    if (!res.success || !res.lead) {
      setErrorMsg(res.error || 'Não foi possível finalizar o pedido. Verifique os itens e tente novamente.');
      return;
    }

    const finalTotal =
      typeof res.lead.proposalValue === 'number' && res.lead.proposalValue >= 0
        ? res.lead.proposalValue
        : subtotal;

    const finalLines =
      res.lead.cartItems && res.lead.cartItems.length > 0
        ? res.lead.cartItems.map((line) => ({
            title: line.title || 'Produto',
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            notes: line.notes,
          }))
        : orderSnapshot.items;

    const finalWhatsAppData: CartOrderWhatsAppData = {
      ...orderSnapshot,
      orderId: res.lead.id,
      items: finalLines,
      totalAmount: finalTotal,
    };

    const waUrl = generateCartWhatsAppLink(store, finalWhatsAppData);
    const plainText = formatCartOrderWhatsAppMessage(store, finalWhatsAppData);

    onClearCart();
    setConfirmedOrder({
      lead: res.lead,
      waUrl,
      plainText,
      totalAmount: finalTotal,
      items: finalLines,
      orderType,
      deliveryAddress: fullAddress,
    });
    setStep('success');
  };

  const handleCopyText = async () => {
    if (!confirmedOrder) return;
    try {
      await navigator.clipboard.writeText(confirmedOrder.plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback silencioso se clipboard estiver bloqueado
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end backdrop-blur-sm transition-opacity ${
        isDark ? 'bg-slate-950/75' : 'bg-slate-900/50'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Carrinho de compras"
      onClick={handleCloseDrawer}
    >
      <div
        className={`relative w-full max-w-md h-full flex flex-col shadow-2xl border-l overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header do Drawer */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('cart');
                }}
                className={`p-2 rounded-xl border transition ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
                aria-label="Voltar para o carrinho"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 shrink-0">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                {step === 'cart'
                  ? 'Seu Carrinho'
                  : step === 'checkout'
                  ? 'Finalizar Pedido'
                  : 'Pedido Confirmado'}
              </h2>
              <p className={`text-xs truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {store.name}
                {step === 'cart' && totalItemsCount > 0 ? ` • ${totalItemsCount} ${totalItemsCount === 1 ? 'item' : 'itens'}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Fechar carrinho"
            className={`p-2 rounded-xl transition ${
              isDark
                ? 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
                : 'bg-slate-100 text-slate-500 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corpo com Scroll */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-4">
                  <div
                    className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 border ${
                      isDark ? 'bg-slate-950 border-slate-800 text-slate-500' : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <ShoppingBag className="h-8 w-8" />
                  </div>
                  <h3 className="text-base font-bold">Seu carrinho está vazio</h3>
                  <p className={`text-xs mt-1.5 max-w-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Adicione produtos da vitrine de {store.name} para montar seu pedido e enviar tudo junto pelo WhatsApp.
                  </p>
                  <button
                    type="button"
                    onClick={handleCloseDrawer}
                    className="mt-5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition whitespace-nowrap"
                  >
                    Explorar Produtos
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.itemId}
                      className={`p-3.5 rounded-2xl border transition ${
                        isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-16 h-16 rounded-xl overflow-hidden shrink-0 border ${
                            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                          }`}
                        >
                          <SafeImage
                            src={item.imageUrl || ''}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-semibold leading-snug line-clamp-2">
                              {item.title}
                            </h4>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.itemId)}
                              aria-label={`Remover ${item.title}`}
                              className={`p-1.5 rounded-lg transition shrink-0 ${
                                isDark
                                  ? 'text-slate-500 hover:text-rose-400 hover:bg-rose-500/10'
                                  : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {formatCurrency(item.unitPrice)} / un.
                            </span>
                            <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(item.unitPrice * item.quantity)}
                            </span>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <div
                              className={`inline-flex items-center rounded-xl border p-0.5 ${
                                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.itemId, item.quantity - 1)}
                                aria-label={`Diminuir quantidade de ${item.title}`}
                                className={`w-8 h-8 flex items-center justify-center rounded-lg transition ${
                                  isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                                }`}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span
                                className="w-8 text-center text-xs font-bold tabular-nums"
                                data-testid={`cart-qty-${item.itemId}`}
                              >
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.itemId, item.quantity + 1)}
                                aria-label={`Aumentar quantidade de ${item.title}`}
                                className={`w-8 h-8 flex items-center justify-center rounded-lg transition ${
                                  isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                                }`}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setEditingNoteId((curr) => (curr === item.itemId ? null : item.itemId))
                              }
                              className={`text-[11px] font-medium underline-offset-2 hover:underline ${
                                isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              {item.notes ? 'Editar obs.' : '+ Observação'}
                            </button>
                          </div>

                          {(editingNoteId === item.itemId || Boolean(item.notes)) && (
                            <div className="mt-2">
                              <input
                                type="text"
                                maxLength={200}
                                value={item.notes || ''}
                                onChange={(e) => onUpdateItemNotes(item.itemId, e.target.value)}
                                placeholder="Ex: Tamanho G, cor preta, sem cebola..."
                                className={`w-full text-xs px-2.5 py-1.5 rounded-lg border focus:outline-none focus:border-blue-500 ${
                                  isDark
                                    ? 'bg-slate-900 border-slate-800 text-slate-200'
                                    : 'bg-white border-slate-200 text-slate-800'
                                }`}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="cart-checkout-form" onSubmit={handleConfirmOrder} className="space-y-4">
              <InvisibleHumanCheck
                fieldId="cart_website_hp"
                honeypotValue={honeypot}
                onHoneypotChange={setHoneypot}
                onTokenChange={setTurnstileToken}
              />
              {/* Resumo compacto do pedido */}
              <div
                className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                  isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="text-xs">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Resumo do pedido: </span>
                  <strong className="tabular-nums">
                    {totalItemsCount} {totalItemsCount === 1 ? 'unidade' : 'unidades'}
                  </strong>
                </div>
                <div className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(subtotal)}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium"
                >
                  {errorMsg}
                </div>
              )}

              {/* Dados do cliente */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="cart-client-name" className={labelClass}>
                    Seu Nome Completo *
                  </label>
                  <input
                    id="cart-client-name"
                    type="text"
                    required
                    placeholder="Ex: Maria Clara Oliveira"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="cart-client-phone" className={labelClass}>
                    WhatsApp com DDD *
                  </label>
                  <input
                    id="cart-client-phone"
                    type="tel"
                    required
                    placeholder="Ex: (11) 98765-4321"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="cart-client-email" className={labelClass}>
                    E-mail (Opcional)
                  </label>
                  <input
                    id="cart-client-email"
                    type="email"
                    placeholder="Ex: maria@email.com"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Modalidade de Recebimento */}
              <div className="space-y-2.5 pt-1">
                <span className={labelClass}>Como prefere receber?</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderType('entrega');
                      if (paymentMethod === 'outro') {
                        setPaymentMethod('pix');
                      }
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition ${
                      orderType === 'entrega'
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : isDark
                        ? 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Truck className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Entrega</div>
                      <div className="text-[11px] opacity-80">No meu endereço</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOrderType('retirada');
                      setPaymentMethod('outro');
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition ${
                      orderType === 'retirada'
                        ? 'border-blue-500 bg-blue-500/10 text-blue-700 dark:text-blue-300'
                        : isDark
                        ? 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Store className="h-4 w-4 shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Retirada</div>
                      <div className="text-[11px] opacity-80">Buscar na loja</div>
                    </div>
                  </button>
                </div>

                {orderType === 'entrega' ? (
                  <div
                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                      isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-emerald-50/40 border-emerald-200/70'
                    }`}
                  >
                    <div>
                      <label htmlFor="cart-street" className={labelClass}>
                        Rua e Número *
                      </label>
                      <input
                        id="cart-street"
                        type="text"
                        required
                        autoComplete="off"
                        list="cart-delivery-street-suggestions"
                        placeholder={getMetroStreetPlaceholder(store.city)}
                        value={deliveryStreet}
                        onChange={(e) => setDeliveryStreet(e.target.value)}
                        className={inputClass}
                      />
                      <datalist id="cart-delivery-street-suggestions">
                        {getAddressSuggestions(store.city, store.state).map((suggestion) => (
                          <option key={suggestion} value={suggestion} />
                        ))}
                      </datalist>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="cart-neighborhood" className={labelClass}>
                          Bairro *
                        </label>
                        <input
                          id="cart-neighborhood"
                          type="text"
                          required
                          autoComplete="off"
                          list="cart-delivery-neighborhood-suggestions"
                          placeholder={getMetroNeighborhoodPlaceholder(store.city)}
                          value={deliveryNeighborhood}
                          onChange={(e) => setDeliveryNeighborhood(e.target.value)}
                          className={inputClass}
                        />
                        <datalist id="cart-delivery-neighborhood-suggestions">
                          {getNeighborhoodSuggestions(store.city, store.state).map((suggestion) => (
                            <option key={suggestion} value={suggestion} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label htmlFor="cart-complement" className={labelClass}>
                          Complemento
                        </label>
                        <input
                          id="cart-complement"
                          type="text"
                          placeholder="Apto, bloco, ref."
                          value={deliveryComplement}
                          onChange={(e) => setDeliveryComplement(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                      isDark ? 'bg-blue-500/10 border-blue-500/20 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-900'
                    }`}
                  >
                    <MapPin className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
                    <div>
                      <strong>Retirada em:</strong>{' '}
                      <span>
                        {store.address ? `${store.address} - ` : ''}
                        {store.city || 'Endereço da loja'}
                        {store.state ? `/${store.state}` : ''}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Forma de Pagamento */}
              <div className="space-y-2.5">
                <label htmlFor="cart-payment" className={labelClass}>
                  {orderType === 'retirada'
                    ? 'Forma de Pagamento na Retirada (Opcional)'
                    : 'Forma de Pagamento'}
                </label>
                {orderType === 'retirada' && (
                  <p className={`text-[11px] -mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Na retirada no balcão, você pode escolher o pagamento na hora de buscar ou já informar abaixo.
                  </p>
                )}
                <div className="relative">
                  <select
                    id="cart-payment"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as ProposalLead['paymentMethod'])}
                    className={inputClass}
                  >
                    {orderType === 'retirada' && (
                      <option value="outro">A combinar / Pagar na retirada (Opcional)</option>
                    )}
                    <option value="pix">PIX (Chave da Loja)</option>
                    <option value="cartao_entrega">Cartão na Entrega / Retirada</option>
                    <option value="dinheiro_entrega">Dinheiro na Entrega / Retirada</option>
                  </select>
                </div>

                {paymentMethod === 'dinheiro_entrega' && (
                  <div>
                    <label htmlFor="cart-change-for" className={labelClass}>
                      Troco para quanto? (Opcional)
                    </label>
                    <input
                      id="cart-change-for"
                      type="text"
                      placeholder="Ex: R$ 100,00 ou Não precisa"
                      value={changeFor}
                      onChange={(e) => setChangeFor(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                )}
              </div>

              {/* Observações Gerais */}
              <div>
                <label htmlFor="cart-notes" className={labelClass}>
                  Observações do Pedido (Opcional)
                </label>
                <textarea
                  id="cart-notes"
                  rows={2}
                  maxLength={500}
                  placeholder="Alguma instrução especial para entrega ou embalagem?"
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  className={inputClass}
                />
              </div>
            </form>
          )}

          {step === 'success' && confirmedOrder && (
            <div className="space-y-4">
              <div
                className={`p-5 rounded-2xl border text-center ${
                  isDark ? 'bg-emerald-500/10 border-emerald-500/25' : 'bg-emerald-50 border-emerald-200'
                }`}
              >
                <CheckCircle2 className="h-11 w-11 text-emerald-500 mx-auto mb-2.5" />
                <h3 className="text-base font-bold">
                  Pedido {formatOrderCode(confirmedOrder.lead.id)} Registrado!
                </h3>
                <p className={`text-xs mt-1.5 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <strong>Seu pedido já foi registrado no site</strong> da loja <strong>{store.name}</strong> e aparece no painel do lojista — mesmo sem enviar no WhatsApp.
                </p>
                {onOpenTrackOrder && (
                  <button
                    type="button"
                    onClick={() => onOpenTrackOrder(getRawOrderCode(confirmedOrder.lead.id))}
                    className={`mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-blue-400 hover:bg-slate-800'
                        : 'bg-white border-emerald-200 text-blue-700 hover:bg-blue-50 shadow-xs'
                    }`}
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    <span>Acompanhar pedido {formatOrderCode(confirmedOrder.lead.id)}</span>
                  </button>
                )}
              </div>

              {/* Recibo dos itens */}
              <div
                className={`p-4 rounded-2xl border space-y-2.5 ${
                  isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <span>Itens do Pedido</span>
                  <span>Subtotal</span>
                </div>
                <div className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                  {confirmedOrder.items.map((it, idx) => (
                    <div key={`${it.title}-${idx}`} className="py-2 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <span className="font-semibold">
                          {it.quantity}x {it.title}
                        </span>
                        {it.notes && (
                          <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            Obs: {it.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-semibold tabular-nums shrink-0">
                        {formatCurrency(it.unitPrice * it.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
                <div
                  className={`pt-2.5 border-t flex items-center justify-between text-sm font-bold ${
                    isDark ? 'border-slate-800' : 'border-slate-200'
                  }`}
                >
                  <span>Total do Pedido</span>
                  <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatCurrency(confirmedOrder.totalAmount)}
                  </span>
                </div>
                <div className={`text-[11px] pt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {confirmedOrder.orderType === 'retirada'
                    ? 'Modalidade: Retirada na loja'
                    : `Entrega: ${confirmedOrder.deliveryAddress || 'A combinar'}`}
                </div>
              </div>

              {/* Ações WhatsApp (Opcional) e Copiar */}
              <div className="space-y-2.5">
                {confirmedOrder.waUrl && (
                  <div className="space-y-1">
                    <p className={`text-[11px] text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Opcional: se preferir avisar ou combinar detalhes pelo chat:
                    </p>
                    <a
                      href={confirmedOrder.waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-md transition whitespace-nowrap"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Enviar via WhatsApp</span>
                    </a>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCopyText}
                  className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-semibold transition whitespace-nowrap ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                      : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-500" />
                      <span>Mensagem Copiada!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copiar Mensagem do Pedido</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Fixo do Drawer */}
        {step === 'cart' && items.length > 0 && (
          <div
            className={`p-5 border-t space-y-3 shrink-0 ${
              isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-sm font-medium ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                Subtotal ({totalItemsCount} {totalItemsCount === 1 ? 'item' : 'itens'})
              </span>
              <span className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatCurrency(subtotal)}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClearCart}
                className={`px-3.5 py-3 rounded-xl border text-xs font-semibold transition whitespace-nowrap ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                }`}
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-md transition whitespace-nowrap"
              >
                <span>Finalizar Pedido</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 'checkout' && (
          <div
            className={`p-5 border-t shrink-0 ${
              isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="submit"
              form="cart-checkout-form"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold shadow-md transition whitespace-nowrap"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Registrando Pedido...</span>
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4" />
                  <span>Confirmar pedido</span>
                </>
              )}
            </button>
          </div>
        )}

        {step === 'success' && (
          <div
            className={`p-4 border-t shrink-0 ${
              isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={handleCloseDrawer}
              className={`w-full py-2.5 px-4 rounded-xl border text-xs font-semibold transition whitespace-nowrap ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
              }`}
            >
              Voltar para a Vitrine
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
