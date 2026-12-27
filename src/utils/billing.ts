import {
  BillingHistoryAction,
  BillingHistoryEntry,
  BillingStatus,
  StoreProfile,
} from '../types/store';
import { normalizeYmdDate } from './trial';

export const SINGLE_PLAN_FEE = 30;
export const BILLING_TIMEZONE = 'America/Belem';

export interface BillingActionPayload {
  action: BillingHistoryAction;
  amount?: number;
  dueDate?: string;
  referenceMonth?: string;
  note?: string;
}

export interface BillingSummary {
  activeStores: number;
  trialStores: number;
  payingStores: number;
  courtesyStores: number;
  pausedStores: number;
  testStores: number;
  receivedThisMonth: number;
  openAmount: number;
}

export function getBelemTodayYmd(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BILLING_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function getBelemMonthFromDate(value?: string | Date | null): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed.slice(0, 7);
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return getBelemTodayYmd(d).slice(0, 7);
}

export function getBelemCurrentMonth(now: Date = new Date()): string {
  return getBelemTodayYmd(now).slice(0, 7);
}

export function addOneCalendarMonthYmd(ymd: string): string {
  const normalized = normalizeYmdDate(ymd);
  if (!normalized) return getBelemTodayYmd();
  const [yStr, mStr, dStr] = normalized.split('-');
  const year = parseInt(yStr, 10);
  const monthIndex = parseInt(mStr, 10) - 1;
  const day = parseInt(dStr, 10);

  const nextYear = monthIndex === 11 ? year + 1 : year;
  const nextMonthIndex = (monthIndex + 1) % 12;
  const daysInNextMonth = new Date(Date.UTC(nextYear, nextMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInNextMonth);

  return `${String(nextYear).padStart(4, '0')}-${String(nextMonthIndex + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function formatDateBrShort(value?: string | null): string {
  if (!value) return '—';
  const ymd = normalizeYmdDate(value);
  if (ymd) {
    const [y, m, d] = ymd.split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: BILLING_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeBr(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return formatDateBrShort(value);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: BILLING_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function normalizeBillingHistory(raw: unknown): BillingHistoryEntry[] {
  if (!raw) return [];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(raw) ? (raw as BillingHistoryEntry[]) : [];
}

/**
 * Deriva o estado de cobrança atual da loja preservando clientes antigos
 * como null ("Não definido") até o administrador classificá-los manualmente.
 */
export function deriveStoreBillingStatus(store: StoreProfile): BillingStatus | null {
  if (!store.isPublished || store.billingStatus === 'pausada' || store.subscriptionStatus === 'suspenso') {
    return 'pausada';
  }
  if (store.billingStatus) {
    return store.billingStatus;
  }
  if (store.trialStatus === 'em_degustacao' || store.subscriptionStatus === 'trial') {
    return 'degustacao';
  }
  if (store.subscriptionStatus === 'pendente') {
    return 'inadimplente';
  }
  return null;
}

export function isDemoOrTestStore(store: StoreProfile): boolean {
  return deriveStoreBillingStatus(store) === 'teste';
}

export function getEffectiveBillingDueDate(store: StoreProfile): string | null {
  return (
    normalizeYmdDate(store.billingDueDate) ||
    normalizeYmdDate(store.nextDueDate) ||
    normalizeYmdDate(store.trialEndsAt) ||
    null
  );
}

export function getEffectiveAmountDue(store: StoreProfile): number {
  const status = deriveStoreBillingStatus(store);
  if (status === 'cortesia' || status === 'teste') return 0;
  const val = Number(store.amountDue);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function computeBillingSummary(
  stores: StoreProfile[],
  referenceMonth: string = getBelemCurrentMonth()
): BillingSummary {
  let activeStores = 0;
  let trialStores = 0;
  let payingStores = 0;
  let courtesyStores = 0;
  let pausedStores = 0;
  let testStores = 0;
  let receivedThisMonth = 0;
  let openAmount = 0;

  for (const store of stores) {
    const status = deriveStoreBillingStatus(store);
    if (store.isPublished !== false && status !== 'pausada') {
      activeStores += 1;
    }
    if (status === 'degustacao') {
      trialStores += 1;
    } else if (status === 'pagante') {
      payingStores += 1;
    } else if (status === 'cortesia') {
      courtesyStores += 1;
    } else if (status === 'pausada') {
      pausedStores += 1;
    } else if (status === 'teste') {
      testStores += 1;
    }

    if (status !== 'cortesia' && status !== 'teste') {
      openAmount += getEffectiveAmountDue(store);
    }

    const history = normalizeBillingHistory(store.billingHistory);
    for (const entry of history) {
      if (entry.action !== 'pagamento') continue;
      const entryMonth = entry.referenceMonth || getBelemMonthFromDate(entry.date);
      if (entryMonth === referenceMonth) {
        const amount = Number(entry.amount);
        if (Number.isFinite(amount) && amount > 0) {
          receivedThisMonth += amount;
        }
      }
    }
  }

  return {
    activeStores,
    trialStores,
    payingStores,
    courtesyStores,
    pausedStores,
    testStores,
    receivedThisMonth: Number(receivedThisMonth.toFixed(2)),
    openAmount: Number(openAmount.toFixed(2)),
  };
}

function generateEntryId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `bill-${globalThis.crypto.randomUUID()}`;
  }
  return `bill-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveStatusBeforePause(store: StoreProfile, history: BillingHistoryEntry[]): BillingStatus | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const act = history[i].action;
    if (act === 'marcar_cortesia') return 'cortesia';
    if (act === 'marcar_teste') return 'teste';
    if (act === 'pagamento') return 'pagante';
    if (act === 'voltar_cobrar') return 'inadimplente';
  }
  if (store.trialStatus === 'em_degustacao') return 'degustacao';
  return null;
}

export function applyBillingAction(
  store: StoreProfile,
  payload: BillingActionPayload,
  options: { performedBy?: string; now?: Date; entryId?: string } = {}
): { updatedStore: StoreProfile; entry: BillingHistoryEntry } {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const todayYmd = getBelemTodayYmd(now);
  const currentMonth = payload.referenceMonth || getBelemCurrentMonth(now);
  const currentHistory = normalizeBillingHistory(store.billingHistory);
  const currentOpen = Math.max(0, Number(store.amountDue) || 0);
  const baseFee = Number.isFinite(Number(store.monthlyFee)) && Number(store.monthlyFee) > 0
    ? Number(store.monthlyFee)
    : SINGLE_PLAN_FEE;
  const note = payload.note?.trim() || undefined;
  const id = options.entryId || generateEntryId();

  let entry: BillingHistoryEntry;
  let updates: Partial<StoreProfile> = {};

  switch (payload.action) {
    case 'pagamento': {
      const amount = payload.amount !== undefined && Number.isFinite(payload.amount)
        ? Math.max(0, Number(payload.amount.toFixed(2)))
        : baseFee;
      const remainingOpen = Math.max(0, Number((currentOpen - amount).toFixed(2)));
      const currentDue = getEffectiveBillingDueDate(store) || todayYmd;
      const nextDueDate = payload.dueDate
        ? normalizeYmdDate(payload.dueDate) || addOneCalendarMonthYmd(currentDue)
        : addOneCalendarMonthYmd(currentDue);

      entry = {
        id,
        action: 'pagamento',
        label: 'Pagamento do mês registrado',
        amount,
        date: nowIso,
        dueDate: nextDueDate,
        referenceMonth: currentMonth,
        performedBy: options.performedBy,
        note,
      };

      updates = {
        billingStatus: 'pagante',
        subscriptionStatus: 'ativo',
        isPublished: true,
        lastPaymentDate: todayYmd,
        billingDueDate: nextDueDate,
        nextDueDate,
        amountDue: remainingOpen,
        trialStatus: store.trialStatus ? 'ativo_pago' : store.trialStatus,
      };
      break;
    }

    case 'zerar_aberto': {
      entry = {
        id,
        action: 'zerar_aberto',
        label: 'Valor em aberto zerado',
        amount: currentOpen,
        date: nowIso,
        performedBy: options.performedBy,
        note,
      };

      updates = {
        amountDue: 0,
      };
      break;
    }

    case 'marcar_cortesia': {
      entry = {
        id,
        action: 'marcar_cortesia',
        label: 'Marcada como cortesia (sem cobrança)',
        date: nowIso,
        performedBy: options.performedBy,
        note,
      };

      updates = {
        billingStatus: 'cortesia',
        amountDue: 0,
        subscriptionStatus: store.isPublished === false ? 'suspenso' : 'ativo',
      };
      break;
    }

    case 'marcar_teste': {
      entry = {
        id,
        action: 'marcar_teste',
        label: 'Marcada como teste / demonstração',
        date: nowIso,
        performedBy: options.performedBy,
        note,
      };

      updates = {
        billingStatus: 'teste',
        amountDue: 0,
        subscriptionStatus: store.isPublished === false ? 'suspenso' : 'ativo',
      };
      break;
    }

    case 'voltar_cobrar': {
      const nextAmountDue =
        payload.amount !== undefined && Number.isFinite(payload.amount)
          ? Math.max(0, Number(payload.amount.toFixed(2)))
          : currentOpen > 0
            ? currentOpen
            : baseFee;
      const nextDueDate =
        normalizeYmdDate(payload.dueDate) ||
        getEffectiveBillingDueDate(store) ||
        addOneCalendarMonthYmd(todayYmd);

      entry = {
        id,
        action: 'voltar_cobrar',
        label: 'Voltou a cobrar',
        amount: nextAmountDue,
        date: nowIso,
        dueDate: nextDueDate,
        performedBy: options.performedBy,
        note,
      };

      updates = {
        billingStatus: 'inadimplente',
        subscriptionStatus: 'pendente',
        amountDue: nextAmountDue,
        billingDueDate: nextDueDate,
        nextDueDate,
      };
      break;
    }

    case 'pausar': {
      entry = {
        id,
        action: 'pausar',
        label: 'Loja pausada',
        date: nowIso,
        performedBy: options.performedBy,
        note,
      };

      updates = {
        billingStatus: 'pausada',
        subscriptionStatus: 'suspenso',
        isPublished: false,
      };
      break;
    }

    case 'reativar': {
      const restored = resolveStatusBeforePause(store, currentHistory);
      entry = {
        id,
        action: 'reativar',
        label: 'Loja reativada',
        date: nowIso,
        performedBy: options.performedBy,
        note,
      };

      updates = {
        billingStatus: restored,
        subscriptionStatus:
          restored === 'inadimplente'
            ? 'pendente'
            : restored === 'degustacao'
              ? 'trial'
              : 'ativo',
        isPublished: true,
      };
      break;
    }
  }

  const updatedStore: StoreProfile = {
    ...store,
    ...updates,
    billingHistory: [...currentHistory, entry],
  };

  return { updatedStore, entry };
}
