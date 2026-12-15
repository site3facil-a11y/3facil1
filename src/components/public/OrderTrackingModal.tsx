import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  PackageCheck,
  CheckCircle2,
  Clock,
  MessageCircle,
  Copy,
  Check,
  Store,
  Truck,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { apiService, PublicOrderTrackingData } from '../../services/apiService';
import { formatCurrency, formatPhoneBR } from '../../utils/formatters';

interface OrderTrackingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCode?: string;
  storeSlug?: string;
  storeName?: string;
  isDark: boolean;
}

export const OrderTrackingModal: React.FC<OrderTrackingModalProps> = ({
  isOpen,
  onClose,
  initialCode = '',
  storeSlug,
  storeName,
  isDark,
}) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [orderData, setOrderData] = useState<PublicOrderTrackingData | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const performLookup = async (rawCode: string) => {
    const cleaned = rawCode.trim().replace(/^#/, '');
    if (cleaned.length < 4) {
      setErrorMsg('Digite o código do pedido com pelo menos 4 caracteres (ex: 2F371D).');
      setOrderData(null);
      return;
    }

    setErrorMsg('');
    setIsLoading(true);
    const res = await apiService.trackPublicOrder(cleaned, storeSlug);
    setIsLoading(false);

    if (!res.success || !res.order) {
      setOrderData(null);
      setErrorMsg(res.error || 'Pedido não encontrado com este código.');
      return;
    }

    setOrderData(res.order);
  };

  useEffect(() => {
    if (!isOpen) return;
    if (initialCode && initialCode.trim()) {
      setCodeInput(initialCode.replace(/^#/, '').toUpperCase());
      void performLookup(initialCode);
    } else {
      setErrorMsg('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialCode, storeSlug]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(codeInput);
  };

  const getTrackingShareUrl = () => {
    if (!orderData || typeof window === 'undefined') return '';
    const clean = orderData.orderCode.replace(/^#/, '');
    const slugPath = orderData.storeSlug ? `/${orderData.storeSlug}` : window.location.pathname;
    return `${window.location.origin}${slugPath}?pedido=${encodeURIComponent(clean)}`;
  };

  const handleCopyLink = async () => {
    const url = getTrackingShareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // fallback silencioso
    }
  };

  const getStoreWhatsAppUrl = () => {
    if (!orderData?.storeWhatsapp) return '';
    const digits = orderData.storeWhatsapp.replace(/\D/g, '');
    if (digits.length < 10) return '';
    const finalPhone = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
    const msg = `Olá, *${orderData.storeName}*! Gostaria de saber sobre o andamento do meu pedido *${orderData.orderCode}* (${orderData.itemTitle}).`;
    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`;
  };

  const waUrl = getStoreWhatsAppUrl();

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm ${
        isDark ? 'bg-slate-950/80' : 'bg-slate-900/55'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Acompanhar Pedido"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-500 shrink-0">
              <PackageCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">Acompanhar Pedido</h2>
              <p className={`text-xs truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {storeName ? `Consulte pelo código na loja ${storeName}` : 'Digite o código do seu pedido (sem login)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar acompanhamento"
            className={`p-2 rounded-xl transition ${
              isDark
                ? 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
                : 'bg-slate-100 text-slate-500 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-5 overflow-y-auto space-y-4">
          <form onSubmit={handleSubmit} className="space-y-2">
            <label
              htmlFor="track-order-code-input"
              className={`block text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
            >
              Código do Pedido
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="track-order-code-input"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Ex: 2F371D ou #2F371D"
                  className={`w-full pl-9 pr-3 py-2.5 text-sm font-mono uppercase rounded-xl border focus:outline-none focus:border-blue-500 transition ${
                    isDark
                      ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white placeholder:text-slate-400'
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5"
              >
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span>Consultar</span>
              </button>
            </div>
          </form>

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {orderData && (
            <div className="space-y-4">
              {/* Cabeçalho do pedido encontrado */}
              <div
                className={`p-4 rounded-2xl border ${
                  orderData.isCancelled
                    ? 'bg-rose-500/10 border-rose-500/30'
                    : isDark
                    ? 'bg-slate-950 border-slate-800'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600/15 text-blue-600 dark:text-blue-400 font-mono font-bold text-xs">
                    Pedido {orderData.orderCode}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                      orderData.isCancelled
                        ? 'bg-rose-600 text-white'
                        : orderData.stageIndex >= 2
                        ? 'bg-emerald-600 text-white'
                        : orderData.stageIndex === 1
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {orderData.statusLabel}
                  </span>
                </div>

                <p className="text-sm font-bold leading-snug">{orderData.itemTitle}</p>
                <div
                  className={`mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  <span>
                    Cliente: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{orderData.firstName}</strong>
                  </span>
                  {orderData.totalAmount > 0 && (
                    <span>
                      Total:{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(orderData.totalAmount)}
                      </strong>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    {orderData.orderType === 'retirada' ? (
                      <>
                        <Store className="h-3.5 w-3.5 text-blue-500" />
                        Retirada na loja
                      </>
                    ) : (
                      <>
                        <Truck className="h-3.5 w-3.5 text-emerald-500" />
                        {orderData.orderType === 'entrega' ? 'Entrega' : 'Atendimento'}
                      </>
                    )}
                  </span>
                </div>
                <div className={`mt-1 text-[11px] flex items-center gap-1 ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                  <Clock className="h-3 w-3" />
                  <span>
                    Registrado em{' '}
                    {new Date(orderData.createdAt).toLocaleDateString('pt-BR')} às{' '}
                    {new Date(orderData.createdAt).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {' • '}Pagamento: {orderData.paymentLabel}
                  </span>
                </div>
              </div>

              {/* Linha do tempo das 3 etapas */}
              {!orderData.isCancelled && (
                <div
                  className={`p-4 rounded-2xl border space-y-3 ${
                    isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Andamento na Loja
                  </p>
                  <div className="space-y-3">
                    {orderData.stages.map((st, idx) => {
                      const isDoneOrCurrent = idx <= orderData.stageIndex;
                      const isCurrent = idx === orderData.stageIndex;
                      return (
                        <div key={st.key} className="flex items-start gap-3">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                              isDoneOrCurrent
                                ? 'bg-emerald-600 text-white'
                                : isDark
                                ? 'bg-slate-800 text-slate-500'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {isDoneOrCurrent ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-xs font-bold ${
                                isCurrent
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : isDoneOrCurrent
                                  ? ''
                                  : isDark
                                  ? 'text-slate-500'
                                  : 'text-slate-400'
                              }`}
                            >
                              {st.label} {isCurrent ? '• Etapa atual' : ''}
                            </p>
                            <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {st.description}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Ações: copiar link e falar no WhatsApp */}
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-semibold transition ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                      : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                  }`}
                >
                  {copiedLink ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                  <span>{copiedLink ? 'Link copiado!' : 'Copiar link deste pedido'}</span>
                </button>

                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>
                      Falar no WhatsApp{' '}
                      {orderData.storePhone || orderData.storeWhatsapp
                        ? `(${formatPhoneBR(orderData.storeWhatsapp || orderData.storePhone)})`
                        : ''}
                    </span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
