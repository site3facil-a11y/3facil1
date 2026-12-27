import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Gift,
  PauseCircle,
  PlayCircle,
  AlertTriangle,
  History,
  DollarSign,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronUp,
  Car,
  Home,
  ShoppingBag,
  Briefcase,
  Store,
  Loader2,
  Plus,
  X,
  FlaskConical,
} from 'lucide-react';
import { BillingHistoryAction, BillingStatus, StoreProfile, StoreType } from '../../types/store';
import { formatCurrency } from '../../utils/formatters';
import { apiService } from '../../services/apiService';
import {
  SINGLE_PLAN_FEE,
  computeBillingSummary,
  deriveStoreBillingStatus,
  formatDateBrShort,
  formatDateTimeBr,
  getBelemCurrentMonth,
  getEffectiveAmountDue,
  getEffectiveBillingDueDate,
  isDemoOrTestStore,
  normalizeBillingHistory,
} from '../../utils/billing';

interface BillingControlPanelProps {
  stores: StoreProfile[];
  isDark: boolean;
  onStoreUpdated: (updated: StoreProfile) => void;
  onOpenNewStoreModal: () => void;
}

const getTypeLabel = (type: StoreType) => {
  switch (type) {
    case 'veiculo': return 'Veículos';
    case 'imovel': return 'Imóveis';
    case 'produto': return 'Produtos';
    case 'servico': return 'Serviços';
    default: return 'Catálogo';
  }
};

const getTypeIcon = (type: StoreType) => {
  switch (type) {
    case 'veiculo': return <Car className="h-3.5 w-3.5 text-red-400" />;
    case 'imovel': return <Home className="h-3.5 w-3.5 text-emerald-400" />;
    case 'produto': return <ShoppingBag className="h-3.5 w-3.5 text-blue-400" />;
    case 'servico': return <Briefcase className="h-3.5 w-3.5 text-purple-400" />;
    default: return <Store className="h-3.5 w-3.5 text-slate-400" />;
  }
};

export const BillingControlPanel: React.FC<BillingControlPanelProps> = ({
  stores,
  isDark,
  onStoreUpdated,
  onOpenNewStoreModal,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | BillingStatus | 'legado'>('todos');
  const [expandedHistoryStoreId, setExpandedHistoryStoreId] = useState<string | null>(null);
  const [paymentModalStore, setPaymentModalStore] = useState<StoreProfile | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState<string>(String(SINGLE_PLAN_FEE.toFixed(2)));
  const [paymentMonthInput, setPaymentMonthInput] = useState<string>(getBelemCurrentMonth());
  const [paymentNoteInput, setPaymentNoteInput] = useState<string>('');
  const [busyStoreKey, setBusyStoreKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const billableStores = useMemo(
    () => stores.filter((store) => !isDemoOrTestStore(store)),
    [stores]
  );

  const summary = useMemo(() => computeBillingSummary(billableStores), [billableStores]);

  const filteredStores = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return billableStores.filter((store) => {
      const derived = deriveStoreBillingStatus(store);
      if (statusFilter === 'legado' && derived !== null) return false;
      if (statusFilter !== 'todos' && statusFilter !== 'legado' && derived !== statusFilter) return false;

      if (!q) return true;
      return (
        store.name.toLowerCase().includes(q) ||
        (store.slug || '').toLowerCase().includes(q) ||
        (store.city || '').toLowerCase().includes(q) ||
        (store.ownerName || '').toLowerCase().includes(q) ||
        (store.ownerEmail || store.email || '').toLowerCase().includes(q)
      );
    });
  }, [billableStores, searchTerm, statusFilter]);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  const executeBillingAction = async (
    store: StoreProfile,
    action: BillingHistoryAction,
    extra: { amount?: number; referenceMonth?: string; note?: string } = {}
  ) => {
    const key = `${store.id}:${action}`;
    setBusyStoreKey(key);
    try {
      const res = await apiService.applyStoreBillingAction(store.id, {
        action,
        ...extra,
      });
      if (!res.success || !res.store) {
        showFeedback('error', res.error || 'Não foi possível registrar a ação de cobrança.');
        return false;
      }
      onStoreUpdated(res.store);
      showFeedback('success', `Ação registrada com sucesso para ${store.name}.`);
      return true;
    } finally {
      setBusyStoreKey(null);
    }
  };

  const openPaymentModal = (store: StoreProfile) => {
    const open = getEffectiveAmountDue(store);
    const defaultAmount = open > 0 ? open : (Number(store.monthlyFee) > 0 ? Number(store.monthlyFee) : SINGLE_PLAN_FEE);
    setPaymentModalStore(store);
    setPaymentAmountInput(defaultAmount.toFixed(2));
    setPaymentMonthInput(getBelemCurrentMonth());
    setPaymentNoteInput('');
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalStore) return;
    const parsedAmount = Number(paymentAmountInput.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      showFeedback('error', 'Informe um valor de pagamento válido.');
      return;
    }
    const ok = await executeBillingAction(paymentModalStore, 'pagamento', {
      amount: parsedAmount,
      referenceMonth: paymentMonthInput || getBelemCurrentMonth(),
      note: paymentNoteInput.trim() || undefined,
    });
    if (ok) {
      setExpandedHistoryStoreId(paymentModalStore.id);
      setPaymentModalStore(null);
    }
  };

  const renderStatusBadge = (store: StoreProfile) => {
    const derived = deriveStoreBillingStatus(store);
    switch (derived) {
      case 'degustacao':
        return (
          <div className="space-y-0.5">
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              isDark ? 'bg-blue-950/70 text-blue-300 border-blue-800/80' : 'bg-blue-50 text-blue-700 border-blue-200'
            }`}>
              <Clock className="h-3 w-3" />
              Em degustação
            </span>
            {store.trialEndsAt && (
              <div className={`text-[10px] ${isDark ? 'text-blue-300/80' : 'text-blue-700'}`}>
                Até {formatDateBrShort(store.trialEndsAt)}
              </div>
            )}
          </div>
        );
      case 'pagante':
        return (
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
            isDark ? 'bg-emerald-950/70 text-emerald-300 border-emerald-800/80' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}>
            <CheckCircle2 className="h-3 w-3" />
            Pagante
          </span>
        );
      case 'cortesia':
        return (
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
            isDark ? 'bg-purple-950/70 text-purple-300 border-purple-800/80' : 'bg-purple-50 text-purple-700 border-purple-200'
          }`}>
            <Gift className="h-3 w-3" />
            Cortesia (sem cobrança)
          </span>
        );
      case 'pausada':
        return (
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
            isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-300'
          }`}>
            <PauseCircle className="h-3 w-3" />
            Pausada
          </span>
        );
      case 'inadimplente':
        return (
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
            isDark ? 'bg-rose-950/70 text-rose-300 border-rose-800/80' : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}>
            <AlertTriangle className="h-3 w-3" />
            Inadimplente
          </span>
        );
      case 'teste':
        return (
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
            isDark ? 'bg-amber-950/70 text-amber-300 border-amber-800/80' : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}>
            <FlaskConical className="h-3 w-3" />
            Teste / Demo
          </span>
        );
      default:
        return (
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
            isDark ? 'bg-slate-900 text-slate-400 border-slate-700' : 'bg-slate-50 text-slate-600 border-slate-300'
          }`}>
            Não definido (antigo)
          </span>
        );
    }
  };

  const cardSurface = isDark
    ? 'bg-slate-950 border-slate-800 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-900';

  const inputCls = isDark
    ? 'bg-slate-950 border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-blue-500'
    : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500';

  const btnBase = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition disabled:opacity-50';

  return (
    <div className="space-y-5">
      {/* Cabeçalho do Plano Único */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Controle de Clientes e Mensalidades
          </h2>
          <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Plano único de <strong className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>R$ 30,00/mês</strong> • Itens ilimitados • Sem comissão • 3 meses de degustação para clientes novos.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewStoreModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Cadastrar Nova Loja</span>
        </button>
      </div>

      {/* Feedback de ação */}
      {feedback && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? isDark
                ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : isDark
                ? 'bg-rose-950/60 border-rose-700/70 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Totais no Topo */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className={`p-3.5 rounded-2xl border ${cardSurface}`}>
          <div className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Lojas ativas</div>
          <div className="text-xl font-black mt-1 tabular-nums">{summary.activeStores}</div>
        </div>
        <div className={`p-3.5 rounded-2xl border ${cardSurface}`}>
          <div className={`text-[11px] font-medium ${isDark ? 'text-blue-400' : 'text-blue-700'}`}>Em degustação</div>
          <div className="text-xl font-black mt-1 tabular-nums text-blue-500">{summary.trialStores}</div>
        </div>
        <div className={`p-3.5 rounded-2xl border ${cardSurface}`}>
          <div className={`text-[11px] font-medium ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>Pagantes</div>
          <div className="text-xl font-black mt-1 tabular-nums text-emerald-500">{summary.payingStores}</div>
        </div>
        <div className={`p-3.5 rounded-2xl border ${cardSurface}`}>
          <div className={`text-[11px] font-medium ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>Cortesia</div>
          <div className="text-xl font-black mt-1 tabular-nums text-purple-500">{summary.courtesyStores}</div>
        </div>
        <div className={`p-3.5 rounded-2xl border ${cardSurface}`}>
          <div className={`text-[11px] font-medium ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>Recebido no mês</div>
          <div className="text-lg font-black mt-1 tabular-nums text-emerald-500">
            {formatCurrency(summary.receivedThisMonth)}
          </div>
        </div>
        <div className={`p-3.5 rounded-2xl border ${cardSurface}`}>
          <div className={`text-[11px] font-medium ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>Valor em aberto</div>
          <div className="text-lg font-black mt-1 tabular-nums text-rose-500">
            {formatCurrency(summary.openAmount)}
          </div>
        </div>
      </div>

      {/* Busca e filtro */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por loja, cidade, responsável ou e-mail..."
            className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          aria-label="Filtrar por estado de cobrança"
          className={`px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
        >
          <option value="todos">Todos os estados ({billableStores.length})</option>
          <option value="degustacao">Em degustação</option>
          <option value="pagante">Pagante</option>
          <option value="cortesia">Cortesia (sem cobrança)</option>
          <option value="inadimplente">Inadimplente</option>
          <option value="pausada">Pausada</option>
          <option value="legado">Não definido (antigos)</option>
        </select>
      </div>

      {/* Lista de Clientes */}
      {filteredStores.length === 0 ? (
        <div className={`rounded-2xl border p-8 text-center text-xs ${cardSurface}`}>
          Nenhuma loja encontrada para os filtros selecionados.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredStores.map((store) => {
            const derived = deriveStoreBillingStatus(store);
            const isPaused = derived === 'pausada';
            const isCourtesy = derived === 'cortesia';
            const isTest = derived === 'teste';
            const isNonBillable = isCourtesy || isTest;
            const dueDate = getEffectiveBillingDueDate(store);
            const openAmount = getEffectiveAmountDue(store);
            const history = normalizeBillingHistory(store.billingHistory).slice().reverse();
            const isExpanded = expandedHistoryStoreId === store.id;
            const isBusy = busyStoreKey?.startsWith(`${store.id}:`) ?? false;

            return (
              <div
                key={store.id}
                className={`rounded-2xl border p-4 transition ${
                  isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                }`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:items-center">
                  {/* Loja / Segmento / Cidade */}
                  <div className="lg:col-span-4 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-bold text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {store.name}
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border ${
                        isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}>
                        {getTypeIcon(store.type)}
                        {getTypeLabel(store.type)}
                      </span>
                    </div>
                    <div className={`text-[11px] mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      <span>{store.city || '—'}{store.state ? `/${store.state}` : ''}</span>
                      <span>•</span>
                      <span>Cadastro: {formatDateBrShort(store.createdAt)}</span>
                      {store.slug && (
                        <>
                          <span>•</span>
                          <span className="font-mono text-[10px]">/{store.slug}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Estado Atual */}
                  <div className="lg:col-span-2">
                    <div className={`text-[10px] uppercase tracking-wider mb-0.5 lg:hidden ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                      Estado
                    </div>
                    {renderStatusBadge(store)}
                  </div>

                  {/* Vencimento */}
                  <div className="lg:col-span-2">
                    <div className={`text-[10px] uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                      Vencimento do mês
                    </div>
                    <div className={`text-xs font-semibold tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {isNonBillable ? 'Sem cobrança' : formatDateBrShort(dueDate)}
                    </div>
                  </div>

                  {/* Valor em Aberto */}
                  <div className="lg:col-span-2">
                    <div className={`text-[10px] uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                      Valor em aberto
                    </div>
                    <div className={`text-xs font-bold tabular-nums ${
                      openAmount > 0
                        ? 'text-rose-500'
                        : isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}>
                      {formatCurrency(openAmount)}
                    </div>
                  </div>

                  {/* Botão Histórico */}
                  <div className="lg:col-span-2 flex lg:justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryStoreId(isExpanded ? null : store.id)}
                      className={`${btnBase} ${
                        isDark
                          ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                          : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Histórico ({history.length})</span>
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Ações do Administrador */}
                <div className={`mt-3 pt-3 border-t flex flex-wrap gap-2 ${isDark ? 'border-slate-800/80' : 'border-slate-100'}`}>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openPaymentModal(store)}
                    className={`${btnBase} bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500`}
                  >
                    {busyStoreKey === `${store.id}:pagamento`
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      : <DollarSign className="h-3.5 w-3.5" />}
                    <span>Registrar pagamento</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy || openAmount === 0}
                    onClick={() => executeBillingAction(store, 'zerar_aberto')}
                    className={`${btnBase} ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {busyStoreKey === `${store.id}:zerar_aberto`
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      : <RotateCcw className="h-3.5 w-3.5" />}
                    <span>Zerar valor em aberto</span>
                  </button>

                  {isNonBillable ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => executeBillingAction(store, 'voltar_cobrar')}
                      className={`${btnBase} ${
                        isDark
                          ? 'bg-amber-950/60 border-amber-700/70 text-amber-300 hover:bg-amber-900/60'
                          : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      {busyStoreKey === `${store.id}:voltar_cobrar`
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <DollarSign className="h-3.5 w-3.5" />}
                      <span>Voltar a cobrar</span>
                    </button>
                  ) : null}

                  {!isCourtesy && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => executeBillingAction(store, 'marcar_cortesia')}
                      className={`${btnBase} ${
                        isDark
                          ? 'bg-purple-950/60 border-purple-700/70 text-purple-300 hover:bg-purple-900/60'
                          : 'bg-purple-50 border-purple-300 text-purple-800 hover:bg-purple-100'
                      }`}
                    >
                      {busyStoreKey === `${store.id}:marcar_cortesia`
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <Gift className="h-3.5 w-3.5" />}
                      <span>Marcar cortesia</span>
                    </button>
                  )}

                  {!isTest && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => executeBillingAction(store, 'marcar_teste')}
                      className={`${btnBase} ${
                        isDark
                          ? 'bg-amber-950/60 border-amber-700/70 text-amber-300 hover:bg-amber-900/60'
                          : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      {busyStoreKey === `${store.id}:marcar_teste`
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <FlaskConical className="h-3.5 w-3.5" />}
                      <span>Marcar teste / demo</span>
                    </button>
                  )}

                  {isPaused ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => executeBillingAction(store, 'reativar')}
                      className={`${btnBase} ${
                        isDark
                          ? 'bg-blue-950/60 border-blue-700/70 text-blue-300 hover:bg-blue-900/60'
                          : 'bg-blue-50 border-blue-300 text-blue-800 hover:bg-blue-100'
                      }`}
                    >
                      {busyStoreKey === `${store.id}:reativar`
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <PlayCircle className="h-3.5 w-3.5" />}
                      <span>Reativar loja</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => executeBillingAction(store, 'pausar')}
                      className={`${btnBase} ${
                        isDark
                          ? 'bg-rose-950/60 border-rose-700/70 text-rose-300 hover:bg-rose-900/60'
                          : 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                      }`}
                    >
                      {busyStoreKey === `${store.id}:pausar`
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <PauseCircle className="h-3.5 w-3.5" />}
                      <span>Pausar loja</span>
                    </button>
                  )}
                </div>

                {/* Histórico expansível */}
                {isExpanded && (
                  <div className={`mt-3 pt-3 border-t space-y-2 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <div className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Histórico de ações e pagamentos
                    </div>
                    {history.length === 0 ? (
                      <div className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                        Nenhuma ação registrada até o momento.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {history.map((entry) => (
                          <div
                            key={entry.id}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3 py-2 rounded-xl border text-xs ${
                              isDark ? 'bg-slate-900/70 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <div>
                              <span className="font-semibold">{entry.label}</span>
                              {entry.referenceMonth && (
                                <span className={`ml-2 text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                  Ref.: {entry.referenceMonth}
                                </span>
                              )}
                              {entry.note && (
                                <span className={`block text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                  {entry.note}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 shrink-0 tabular-nums">
                              {entry.amount !== undefined && (
                                <span className={`font-bold ${
                                  entry.action === 'pagamento' ? 'text-emerald-500' : ''
                                }`}>
                                  {formatCurrency(entry.amount)}
                                </span>
                              )}
                              <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                {formatDateTimeBr(entry.date)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Registrar Pagamento */}
      {paymentModalStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmPayment}
            className={`w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl ${
              isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Registrar pagamento do mês</h3>
              <button
                type="button"
                onClick={() => setPaymentModalStore(null)}
                aria-label="Fechar"
                className="p-1 rounded-lg opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Loja: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{paymentModalStore.name}</strong>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Valor pago (R$)
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={paymentAmountInput}
                  onChange={(e) => setPaymentAmountInput(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Mês de referência
                </label>
                <input
                  type="month"
                  required
                  value={paymentMonthInput}
                  onChange={(e) => setPaymentMonthInput(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                />
              </div>
            </div>

            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Observação (opcional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={paymentNoteInput}
                onChange={(e) => setPaymentNoteInput(e.target.value)}
                placeholder="Ex: Pix recebido em conta"
                className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPaymentModalStore(null)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                  isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyStoreKey === `${paymentModalStore.id}:pagamento`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {busyStoreKey === `${paymentModalStore.id}:pagamento` && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Confirmar pagamento</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
