import {
  StoreProfile,
  StoreItem,
  ProposalLead,
  SaaSPlatformSettings,
  ServiceScheduleUpdatePayload,
  LeadMessage,
  MessageChannel
} from '../types/store';
import { apiFetch, setAuthToken, removeAuthToken, getAuthToken } from './api';
import { sanitizeUserErrorMessage } from '../utils/friendlyErrors';

export interface BootstrapResponse {
  stores: StoreProfile[];
  items: StoreItem[];
  leads: ProposalLead[];
  settings: SaaSPlatformSettings;
  connectedToPostgres: boolean;
  error?: string;
}

export interface HealthResponse {
  status: string;
  database: string;
  connected: boolean;
  schemas: string[];
  stats?: {
    lojas_count: string;
    autos_count: string;
    imoveis_count: string;
    produtos_count: string;
    servicos_count: string;
    autos_leads: string;
    imoveis_leads: string;
    loja_leads: string;
    servicos_leads: string;
  };
  error?: string;
}

export interface EmailStatusResponse {
  configured: boolean;
  connected?: boolean;
  provider?: 'smtp' | 'resend';
  hasApiKey?: boolean;
  host: string;
  port: number;
  user: string;
  from?: string;
  message: string;
}

export interface SendEmailResponse {
  success: boolean;
  message: string;
  simulated?: boolean;
  queueId?: string;
}

export type ConfigSource = 'env' | 'arquivo' | 'padrao';

export interface EmailConfigField<T> {
  value: T;
  masked?: string;
  origin: ConfigSource;
}

export interface EmailConfigResponse {
  success: boolean;
  data: {
    provider: EmailConfigField<'smtp' | 'resend'>;
    apiKey: EmailConfigField<string>;
    host: EmailConfigField<string>;
    port: EmailConfigField<number>;
    secure: EmailConfigField<boolean>;
    user: EmailConfigField<string>;
    pass: EmailConfigField<string>;
    from: EmailConfigField<string>;
    replyTo: EmailConfigField<string>;
    isDocker: boolean;
    defaultLocalHost: string;
    allowedFromDomains: string[];
  };
}

export interface DiagnosticStep {
  step: string;
  name: string;
  status: 'pending' | 'success' | 'warning' | 'error';
  message: string;
  details?: any;
}

export interface DiagnosticResponse {
  success: boolean;
  provider: string;
  host?: string;
  port?: number;
  steps: DiagnosticStep[];
  queueId?: string;
  error?: string;
}


export interface AuthUser {
  id: string;
  email: string;
  role: 'superadmin' | 'lojista' | string;
  storeId?: string | null;
}

export interface AuthResponse {
  success: boolean;
  status?: number;
  code?: string;
  retryAfterSeconds?: number;
  token?: string;
  accessToken?: string;
  user?: AuthUser;
  error?: string;
  message?: string;
}

const parseRetryAfterSeconds = (res: Response, data: any): number | undefined => {
  const fromBody = Number(data?.error?.retryAfterSeconds ?? data?.retryAfterSeconds);
  if (Number.isFinite(fromBody) && fromBody > 0) return Math.ceil(fromBody);

  const fromHeader = Number(res.headers.get('Retry-After'));
  if (Number.isFinite(fromHeader) && fromHeader > 0) return Math.ceil(fromHeader);

  return undefined;
};

export interface PublicOrderTrackingData {
  orderCode: string;
  firstName: string;
  storeId: string;
  storeName: string;
  storeSlug: string;
  storeType: string;
  storeWhatsapp: string;
  storePhone: string;
  itemTitle: string;
  quantity: number;
  totalAmount: number;
  orderType?: 'entrega' | 'retirada';
  paymentMethod?: string;
  paymentLabel: string;
  status: string;
  statusLabel: string;
  stageIndex: number;
  isCancelled: boolean;
  stages: Array<{ key: string; label: string; description: string }>;
  createdAt: string;
  updatedAt: string;
}

export const apiService = {
  // 0. Autenticação e Sessão
  async login(email: string, password: string): Promise<AuthResponse> {
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });

      const responseText = await res.text();
      let data: any = null;

      try {
        data = JSON.parse(responseText);
      } catch (jsonErr) {
        if (res.status === 502 || res.status === 504) {
          return {
            success: false,
            error: 'O container da aplicação está reiniciando ou reconstruindo na VPS (HTTP 502/504). Aguarde cerca de 30 segundos e tente novamente.'
          };
        }
        if (res.status === 503) {
          return {
            success: false,
            error: 'Serviço temporariamente indisponível. O banco de dados ou a aplicação está iniciando.'
          };
        }
        return {
          success: false,
          error: `O servidor respondeu com status HTTP ${res.status}. O container pode estar reiniciando.`
        };
      }

      if (!res.ok || !data.success) {
        const retryAfterSeconds = parseRetryAfterSeconds(res, data);
        const code = typeof data.error === 'object' ? data.error?.code : data.code;
        const message =
          (typeof data.error === 'object' ? data.error?.message : data.error) ||
          data.message ||
          'Credenciais inválidas.';
        return {
          success: false,
          status: res.status,
          code,
          retryAfterSeconds,
          error: message
        };
      }
      if (data.token) {
        setAuthToken(data.token);
      }
      return data;
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Falha ao conectar com o serviço de autenticação.'
      };
    }
  },

  async register(registerData: {
    name?: string;
    slug?: string;
    email: string;
    password: string;
    type?: string;
    whatsapp?: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    role?: 'superadmin' | 'lojista';
    storeId?: string;
    storeName?: string;
    website_hp?: string;
    hp_field?: string;
    turnstileToken?: string;
    form_started_at?: number;
  }): Promise<AuthResponse & { store?: StoreProfile; pendingConfirmation?: boolean; emailQueued?: boolean; status?: number; details?: any }> {
    try {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(registerData)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const retryAfterSeconds = parseRetryAfterSeconds(res, data);
        const code = typeof data.error === 'object' ? data.error?.code : data.code;
        const errorMsg =
          (typeof data.error === 'object' ? data.error?.message : data.error) ||
          (data.errors ? data.errors.map((e: any) => e.message).join(', ') : `Erro ${res.status}`);
        return {
          success: false,
          status: res.status,
          code,
          retryAfterSeconds,
          error: errorMsg,
          details: data.error?.details || data.details || data.errors
        };
      }
      if (data.token) {
        setAuthToken(data.token);
      }
      return { ...data, status: res.status };
    } catch (err: any) {
      return {
        success: false,
        status: 500,
        error: err.message || 'Erro de rede ao registrar conta.'
      };
    }
  },

  async getMe(): Promise<{ success: boolean; user?: AuthUser; error?: string }> {
    try {
      const token = getAuthToken();
      if (!token) return { success: false, error: 'Sem token' };

      const res = await apiFetch('/api/auth/me');
      if (!res.ok) {
        return { success: false, error: `HTTP ${res.status}` };
      }
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  async logout(): Promise<void> {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    } finally {
      removeAuthToken();
    }
  },

  // 1. Checagem de Saúde do PostgreSQL
  async checkHealth(): Promise<HealthResponse> {
    try {
      const res = await apiFetch(`/api/health?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err: any) {
      return {
        status: 'offline',
        database: 'PostgreSQL',
        connected: false,
        schemas: [],
        error: err.message
      };
    }
  },

  // 2. Carregar dados do catálogo (público ou autenticado com RBAC)
  async getBootstrap(): Promise<BootstrapResponse | null> {
    try {
      const token = getAuthToken();
      const endpoint = token ? '/api/bootstrap' : '/api/public/bootstrap';
      const res = await apiFetch(`${endpoint}?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
      });
      if (!res.ok) {
        // Se a chamada autenticada falhou com 401 ou 403, faz fallback automático para o bootstrap público
        if (token && (res.status === 401 || res.status === 403)) {
          const publicRes = await apiFetch(`/api/public/bootstrap?_t=${Date.now()}`);
          if (publicRes.ok) return await publicRes.json();
        }
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      console.warn('[API Service] Backend não respondeu bootstrap, usando cache local:', err);
      return null;
    }
  },

  async getStoreBySlug(slug: string): Promise<{ found: boolean; store?: StoreProfile; items?: StoreItem[] }> {
    try {
      const res = await apiFetch(`/api/public/store-by-slug/${encodeURIComponent(slug)}?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
      });
      if (!res.ok) return { found: false };
      const data = await res.json();
      if (!data?.store) return { found: false };
      return {
        found: true,
        store: data.store,
        items: Array.isArray(data.items) ? data.items : []
      };
    } catch {
      return { found: false };
    }
  },

  async checkSlugAvailability(slug: string): Promise<{ available: boolean; slug: string; reason?: string }> {
    try {
      const res = await apiFetch(`/api/public/check-slug/${encodeURIComponent(slug)}?_t=${Date.now()}`, {
        cache: 'no-store'
      });
      if (!res.ok) return { available: true, slug };
      return await res.json();
    } catch {
      return { available: true, slug };
    }
  },

  async trackPublicOrder(
    code: string,
    slug?: string
  ): Promise<{ success: boolean; order?: PublicOrderTrackingData; error?: string }> {
    try {
      const params = new URLSearchParams({ code: code.trim() });
      if (slug && slug.trim()) params.set('slug', slug.trim());
      params.set('_t', String(Date.now()));
      const res = await apiFetch(`/api/public/track-order?${params.toString()}`, {
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.order) {
        return {
          success: false,
          error: data?.error?.message || data?.error || 'Pedido não encontrado com este código.'
        };
      }
      return { success: true, order: data.order };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro de conexão ao consultar o pedido.'
      };
    }
  },

  // 3. Salvar / Criar Loja
  async saveStore(store: StoreProfile): Promise<{
    success: boolean;
    store?: StoreProfile;
    postgresSaved?: boolean;
    dbError?: string;
    status?: number;
    details?: any;
    emailResult?: { success: boolean; message: string; simulated?: boolean };
    token?: string;
    user?: any;
  }> {
    try {
      const res = await apiFetch('/api/stores', {
        method: 'POST',
        body: JSON.stringify(store)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          status: res.status,
          dbError: data.error?.message || data.error || `HTTP ${res.status}`,
          details: data.error?.details || data.details || data.errors
        };
      }
      if (data.token) {
        setAuthToken(data.token);
      }
      return data;
    } catch (err: any) {
      console.warn('[API Service] Erro ao salvar loja na API:', err);
      return { success: false, status: 500, store, postgresSaved: false, dbError: err.message };
    }
  },

  // Atualizar Loja
  async updateStore(store: StoreProfile): Promise<boolean> {
    try {
      const payload: Record<string, any> = {
        name: store.name,
        slug: store.slug,
        type: store.type,
        description: store.description ?? '',
        slogan: store.slogan ?? '',
        themeColor: store.themeColor,
        ...(store.themeColorCustomized !== undefined
          ? { themeColorCustomized: Boolean(store.themeColorCustomized) }
          : {}),
        logoUrl: store.logoUrl !== undefined ? (store.logoUrl || '') : undefined,
        bannerUrl: store.bannerUrl !== undefined ? (store.bannerUrl || '') : undefined,
        whatsapp: store.whatsapp ?? '',
        phone: store.phone ?? '',
        instagram: store.instagram ?? '',
        address: store.address ?? '',
        neighborhood: store.neighborhood ?? '',
        city: store.city ?? '',
        state: store.state ?? '',
        ownerName: store.ownerName ?? '',
        ownerDocument: store.ownerDocument ?? '',
        ownerPhone: store.ownerPhone ?? '',
      };

      if (store.email && store.email.includes('@')) {
        payload.email = store.email;
      }
      if (store.ownerEmail && store.ownerEmail.includes('@')) {
        payload.ownerEmail = store.ownerEmail;
      }

      if (store.plan) payload.plan = store.plan;
      if (store.subscriptionStatus) payload.subscriptionStatus = store.subscriptionStatus;
      if (typeof store.monthlyFee === 'number') payload.monthlyFee = store.monthlyFee;
      if (store.nextDueDate) payload.nextDueDate = store.nextDueDate;
      if (store.lastPaymentDate) payload.lastPaymentDate = store.lastPaymentDate;
      if (typeof store.isPublished === 'boolean') payload.isPublished = store.isPublished;

      const res = await apiFetch(`/api/stores/${encodeURIComponent(store.id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (err) {
      console.warn('[API Service] Erro ao atualizar loja na API:', err);
      return false;
    }
  },

  async applyStoreBillingAction(
    storeId: string,
    payload: {
      action: 'pagamento' | 'zerar_aberto' | 'marcar_cortesia' | 'marcar_teste' | 'voltar_cobrar' | 'pausar' | 'reativar';
      amount?: number;
      dueDate?: string;
      referenceMonth?: string;
      note?: string;
    }
  ): Promise<{ success: boolean; store?: StoreProfile; error?: string }> {
    try {
      const res = await apiFetch(`/api/stores/${encodeURIComponent(storeId)}/billing`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        return {
          success: false,
          error: data?.error?.message || data?.error || `Erro ao registrar ação de cobrança (HTTP ${res.status}).`
        };
      }
      return { success: true, store: data.store };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro de conexão ao registrar ação de cobrança.'
      };
    }
  },

  async updateStorePartial(
    storeId: string,
    updates: Partial<
      Pick<
        StoreProfile,
        'bannerUrl' | 'logoUrl' | 'name' | 'slogan' | 'description' | 'themeColor' | 'themeColorCustomized'
      >
    >
  ): Promise<{ success: boolean; store?: StoreProfile; error?: string }> {
    try {
      const res = await apiFetch(`/api/stores/${encodeURIComponent(storeId)}`, {
        method: 'PUT',
        body: JSON.stringify(updates)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        return {
          success: false,
          error: data?.error?.message || data?.error || `Erro ao atualizar loja (HTTP ${res.status}).`
        };
      }
      return { success: true, store: data.store };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro de conexão ao atualizar a loja.'
      };
    }
  },

  async uploadStoreImage(
    file: File,
    storeId: string
  ): Promise<{ success: boolean; url?: string; thumbnailUrl?: string; error?: string }> {
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('storeId', storeId);

      const res = await apiFetch('/api/uploads', {
        method: 'POST',
        body: formData
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        if (res.status === 413) {
          return { success: false, error: 'A imagem excede o limite máximo permitido de 5MB.' };
        }
        if (res.status === 401 || res.status === 403) {
          return { success: false, error: 'Sessão expirada ou sem permissão para enviar imagens.' };
        }
        return {
          success: false,
          error: data?.error?.message || data?.error || 'Não foi possível enviar a imagem.'
        };
      }
      return {
        success: true,
        url: data.url,
        thumbnailUrl: data.thumbnailUrl
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro de conexão durante o envio da imagem.'
      };
    }
  },

  // Deletar Loja
  async deleteStore(storeId: string): Promise<boolean> {
    try {
      const res = await apiFetch(`/api/stores/${storeId}`, {
        method: 'DELETE'
      });
      return res.ok;
    } catch (err) {
      console.warn('[API Service] Erro ao deletar loja na API:', err);
      return false;
    }
  },

  // 4. Salvar / Criar Item (distribuído nos schemas autos, imoveis, loja, servicos)
  async saveItemChecked(
    item: StoreItem
  ): Promise<{ success: boolean; item?: StoreItem; error?: string; status?: number; persistedTo?: string }> {
    try {
      const res = await apiFetch('/api/items', {
        method: 'POST',
        body: JSON.stringify(item)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        const rawMessage =
          (typeof data?.error === 'object' ? data?.error?.message : data?.error) ||
          data?.message;
        const details = Array.isArray(data?.error?.details) ? data.error.details : undefined;
        console.warn('[API Service] Falha ao salvar anúncio:', {
          status: res.status,
          code: data?.error?.code,
          rawMessage,
          details
        });
        return {
          success: false,
          status: res.status,
          error: sanitizeUserErrorMessage(rawMessage, {
            status: res.status,
            context: 'save_item',
            details
          })
        };
      }
      return {
        success: true,
        status: res.status,
        item: data.item || item,
        persistedTo: data.persistedTo
      };
    } catch (err: any) {
      console.warn('[API Service] Erro ao salvar item na API:', err);
      return {
        success: false,
        status: 0,
        error: sanitizeUserErrorMessage(err?.message, {
          status: 0,
          context: 'save_item'
        })
      };
    }
  },

  async saveItem(item: StoreItem): Promise<boolean> {
    const res = await this.saveItemChecked(item);
    return res.success;
  },

  // Deletar Item
  async deleteItemChecked(itemId: string): Promise<{ success: boolean; error?: string; status?: number }> {
    try {
      const res = await apiFetch(`/api/items/${encodeURIComponent(itemId)}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        const rawMessage =
          (typeof data?.error === 'object' ? data?.error?.message : data?.error) ||
          data?.message;
        console.warn('[API Service] Falha ao excluir anúncio:', {
          status: res.status,
          code: data?.error?.code,
          rawMessage
        });
        return {
          success: false,
          status: res.status,
          error: sanitizeUserErrorMessage(rawMessage, {
            status: res.status,
            context: 'delete_item'
          })
        };
      }
      return { success: true, status: res.status };
    } catch (err: any) {
      console.warn('[API Service] Erro ao deletar item na API:', err);
      return {
        success: false,
        status: 0,
        error: sanitizeUserErrorMessage(err?.message, {
          status: 0,
          context: 'delete_item'
        })
      };
    }
  },

  async deleteItem(itemId: string): Promise<boolean> {
    const res = await this.deleteItemChecked(itemId);
    return res.success;
  },

  // 5. Salvar / Criar Proposta ou Lead (público)
  async saveLead(
    lead: ProposalLead & {
      website_hp?: string;
      hp_field?: string;
      turnstileToken?: string;
      form_started_at?: number;
    }
  ): Promise<boolean> {
    try {
      const res = await apiFetch('/api/leads', {
        method: 'POST',
        body: JSON.stringify(lead)
      });
      return res.ok;
    } catch (err) {
      console.warn('[API Service] Erro ao salvar lead na API:', err);
      return false;
    }
  },

  async createLead(
    payload: Omit<ProposalLead, 'id' | 'createdAt' | 'status' | 'cartItems'> & {
      cartItems?: Array<{ itemId: string; quantity: number; notes?: string }>;
      website_hp?: string;
      hp_field?: string;
      turnstileToken?: string;
      form_started_at?: number;
    }
  ): Promise<{ success: boolean; lead?: ProposalLead; error?: string; status?: number }> {
    try {
      const res = await apiFetch('/api/leads', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        const errorMsg =
          data?.error?.message ||
          (typeof data?.error === 'string' ? data.error : null) ||
          data?.message ||
          `Não foi possível enviar o pedido (HTTP ${res.status}).`;
        return {
          success: false,
          status: res.status,
          error: errorMsg
        };
      }
      return {
        success: true,
        status: res.status,
        lead: data.lead
      };
    } catch (err: any) {
      return {
        success: false,
        status: 0,
        error: err?.message || 'Erro de conexão ao registrar o pedido.'
      };
    }
  },

  // Visitas da vitrine via Google Analytics 4 Data API (somente dados da própria loja)
  async getStoreAnalyticsVisits(
    storeId: string,
    days = 30
  ): Promise<{
    success: boolean;
    configured: boolean;
    storeSlug?: string;
    periodLabel: string;
    visits: number | null;
    source?: 'ga4_event' | 'ga4_pageview' | 'none';
    reason?: string;
  }> {
    try {
      const res = await apiFetch(
        `/api/stores/${encodeURIComponent(storeId)}/analytics-visits?days=${encodeURIComponent(String(days))}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          configured: false,
          periodLabel: `Últimos ${days} dias`,
          visits: null,
          reason: data?.error?.message || data?.error || `Erro ao consultar visitas (HTTP ${res.status}).`
        };
      }
      return {
        success: true,
        configured: Boolean(data.configured),
        storeSlug: data.storeSlug,
        periodLabel: data.periodLabel || `Últimos ${days} dias`,
        visits: typeof data.visits === 'number' ? data.visits : null,
        source: data.source || 'none',
        reason: data.reason
      };
    } catch {
      return {
        success: false,
        configured: false,
        periodLabel: `Últimos ${days} dias`,
        visits: null,
        reason: 'Não foi possível consultar o Google Analytics no momento.'
      };
    }
  },

  // Ranking real de anúncios mais procurados (aberturas e propostas por anúncio, sem robôs)
  async getStorePopularItems(
    storeId: string,
    days = 30
  ): Promise<{
    success: boolean;
    periodLabel: string;
    days: number;
    totalVisits: number;
    totalOpens: number;
    totalProposals: number;
    topItem: {
      itemId: string;
      title: string;
      status: string;
      opens: number;
      proposals: number;
      lastOpenedAt: string | null;
    } | null;
    items: Array<{
      itemId: string;
      title: string;
      status: string;
      opens: number;
      proposals: number;
      lastOpenedAt: string | null;
    }>;
    staleItems: Array<{
      itemId: string;
      title: string;
      status: string;
      opens: number;
      proposals: number;
      lastOpenedAt: string | null;
    }>;
  }> {
    try {
      const res = await apiFetch(
        `/api/stores/${encodeURIComponent(storeId)}/popular-items?days=${encodeURIComponent(String(days))}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          periodLabel: `Últimos ${days} dias`,
          days,
          totalVisits: 0,
          totalOpens: 0,
          totalProposals: 0,
          topItem: null,
          items: [],
          staleItems: [],
        };
      }
      return {
        success: true,
        periodLabel: data.periodLabel || `Últimos ${days} dias`,
        days: Number(data.days) || days,
        totalVisits: Number(data.totalVisits) || 0,
        totalOpens: Number(data.totalOpens) || 0,
        totalProposals: Number(data.totalProposals) || 0,
        topItem: data.topItem || null,
        items: Array.isArray(data.items) ? data.items : [],
        staleItems: Array.isArray(data.staleItems) ? data.staleItems : [],
      };
    } catch {
      return {
        success: false,
        periodLabel: `Últimos ${days} dias`,
        days,
        totalVisits: 0,
        totalOpens: 0,
        totalProposals: 0,
        topItem: null,
        items: [],
        staleItems: [],
      };
    }
  },

  // Atualizar Status do Lead
  async updateLeadStatus(leadId: string, status: string): Promise<boolean> {
    try {
      const res = await apiFetch(`/api/leads/${leadId}`, {
        method: 'PUT',
        body: JSON.stringify({ status })
      });
      return res.ok;
    } catch (err) {
      console.warn('[API Service] Erro ao atualizar status do lead na API:', err);
      return false;
    }
  },

  // Confirmar ou Reagendar Agendamento de Serviço
  async updateLeadSchedule(
    leadId: string,
    payload: ServiceScheduleUpdatePayload
  ): Promise<{ success: boolean; lead?: ProposalLead; emailSent?: boolean; error?: string }> {
    try {
      const res = await apiFetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        const errorMsg =
          data?.error?.message ||
          (typeof data?.error === 'string' ? data.error : null) ||
          data?.message ||
          `Não foi possível atualizar o agendamento (HTTP ${res.status}).`;
        return { success: false, error: errorMsg };
      }
      return {
        success: true,
        lead: data.lead,
        emailSent: Boolean(data.emailSent)
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro de conexão ao atualizar agendamento.'
      };
    }
  },

  // Deletar Lead
  async deleteLead(leadId: string): Promise<boolean> {
    try {
      const res = await apiFetch(`/api/leads/${leadId}`, {
        method: 'DELETE'
      });
      return res.ok;
    } catch (err) {
      console.warn('[API Service] Erro ao deletar lead na API:', err);
      return false;
    }
  },

  async getLeadDetails(
    leadId: string
  ): Promise<{ success: boolean; lead?: ProposalLead; messages?: LeadMessage[]; error?: string }> {
    try {
      const res = await apiFetch(`/api/leads/${encodeURIComponent(leadId)}?_t=${Date.now()}`, {
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        return {
          success: false,
          error: data?.error?.message || data?.error || `HTTP ${res.status}`
        };
      }
      return {
        success: true,
        lead: data.lead,
        messages: Array.isArray(data.messages) ? data.messages : []
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro ao carregar detalhes do pedido.'
      };
    }
  },

  async getLeadMessages(
    leadId: string
  ): Promise<{ success: boolean; messages: LeadMessage[]; error?: string }> {
    try {
      const res = await apiFetch(`/api/leads/${encodeURIComponent(leadId)}/messages?_t=${Date.now()}`, {
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        return { success: false, messages: [], error: data?.error?.message || `HTTP ${res.status}` };
      }
      return {
        success: true,
        messages: Array.isArray(data.messages) ? data.messages : []
      };
    } catch (err: any) {
      return { success: false, messages: [], error: err?.message };
    }
  },

  async postLeadMessage(
    leadId: string,
    payload: { content: string; channel?: MessageChannel; subject?: string }
  ): Promise<{
    success: boolean;
    message?: LeadMessage;
    emailStatus?: { sent: boolean; message?: string };
    error?: string;
  }> {
    try {
      const res = await apiFetch(`/api/leads/${encodeURIComponent(leadId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: payload.content,
          channel: payload.channel || 'nota_interna',
          ...(payload.subject ? { subject: payload.subject } : {})
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        return {
          success: false,
          error: data?.error?.message || data?.error || `HTTP ${res.status}`
        };
      }
      return {
        success: true,
        message: data.message,
        emailStatus: data.emailStatus
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Erro de conexão ao registrar mensagem.'
      };
    }
  },

  // 6. Salvar Configurações da Plataforma
  async saveSettings(settings: SaaSPlatformSettings): Promise<boolean> {
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings)
      });
      return res.ok;
    } catch (err) {
      console.warn('[API Service] Erro ao salvar configurações na API:', err);
      return false;
    }
  },

  // 7. Resetar para Dados Padrão no Banco
  async resetToDefaults(): Promise<boolean> {
    try {
      const res = await apiFetch('/api/reset-defaults', {
        method: 'POST'
      });
      return res.ok;
    } catch (err) {
      console.warn('[API Service] Erro ao resetar dados na API:', err);
      return false;
    }
  },

  // 7.1 Sincronizar todos os dados do Disco Persistente para o PostgreSQL
  async migrateToPostgres(): Promise<{
    success: boolean;
    migratedStores?: number;
    migratedItems?: number;
    migratedLeads?: number;
    message?: string;
    errors?: string[];
    error?: string;
  }> {
    try {
      const res = await apiFetch('/api/migrate-to-postgres', {
        method: 'POST'
      });
      return await res.json();
    } catch (err: any) {
      console.warn('[API Service] Erro ao migrar para PostgreSQL:', err);
      return { success: false, error: err.message, message: 'Falha ao conectar com o servidor.' };
    }
  },

  // 8. Obter Configurações Detalhadas de E-mail com Fontes (env | arquivo | padrao)
  async getEmailConfig(): Promise<EmailConfigResponse> {
    try {
      const res = await apiFetch('/api/email/config');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err: any) {
      throw new Error(err.message || 'Falha ao buscar configurações de e-mail.');
    }
  },

  // 8.1 Obter Status do SMTP / E-mail
  async getEmailStatus(): Promise<EmailStatusResponse> {
    try {
      const res = await apiFetch('/api/email/status');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err: any) {
      return {
        configured: false,
        connected: false,
        host: 'Erro ao conectar',
        port: 0,
        user: '',
        message: err.message || 'Não foi possível consultar status do SMTP.'
      };
    }
  },

  // 8.2 Executar Diagnóstico Completo Passo a Passo
  async runEmailDiagnostic(testRecipient?: string): Promise<DiagnosticResponse> {
    try {
      const res = await apiFetch('/api/email/diagnostic', {
        method: 'POST',
        body: JSON.stringify({ testRecipient })
      });
      return await res.json();
    } catch (err: any) {
      return {
        success: false,
        provider: 'unknown',
        error: err.message || 'Falha ao executar diagnóstico.',
        steps: [{
          step: 'network_error',
          name: 'Falha de Comunicação',
          status: 'error',
          message: err.message || 'Erro ao conectar com a rota de diagnóstico.'
        }]
      };
    }
  },


  // 8.1 Salvar Configurações de E-mail (Resend API ou SMTP)
  async saveEmailConfig(config: {
    provider?: 'smtp' | 'resend';
    apiKey?: string;
    host?: string;
    port?: number;
    user?: string;
    pass?: string;
    secure?: boolean;
    from?: string;
    replyTo?: string;
  }): Promise<{ success: boolean; saved: boolean; connected: boolean; message: string }> {
    try {
      const res = await apiFetch('/api/email/config', {
        method: 'POST',
        body: JSON.stringify(config)
      });
      return await res.json();
    } catch (err: any) {
      return {
        success: false,
        saved: false,
        connected: false,
        message: err.message || 'Erro ao conectar com o servidor para salvar SMTP.'
      };
    }
  },

  // 9. Enviar E-mail de Teste
  async sendTestEmail(to: string): Promise<SendEmailResponse> {
    try {
      const res = await apiFetch('/api/email/test', {
        method: 'POST',
        body: JSON.stringify({ to })
      });
      return await res.json();
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Erro ao enviar requisição de teste de e-mail.'
      };
    }
  },

  // 10. Enviar / Reenviar E-mail de Boas-Vindas & Confirmação de Cadastro
  async sendWelcomeEmail(store: StoreProfile): Promise<SendEmailResponse> {
    try {
      const res = await apiFetch('/api/email/send-welcome', {
        method: 'POST',
        body: JSON.stringify({ store })
      });
      return await res.json();
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Erro ao disparar e-mail de boas-vindas.'
      };
    }
  },

  // 11. Atualizar Sistema da Nuvem (Auto-Deploy)
  async updateSystem(): Promise<{ success: boolean; message: string; output?: string; error?: string }> {
    try {
      const res = await apiFetch('/api/system/update', {
        method: 'POST'
      });
      return await res.json();
    } catch (err: any) {
      return {
        success: false,
        message: 'Falha ao solicitar atualização do sistema.',
        error: err.message
      };
    }
  },

  // 12. Obter Informações do Sistema & Versão Publicada
  async getSystemInfo(): Promise<{ lastCommit: string; repo?: string; repoUrl?: string; nodeVersion: string; uptime: number; timestamp: string }> {
    try {
      const res = await apiFetch('/api/system/info');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err: any) {
      return {
        lastCommit: 'unknown',
        repo: 'site3facil-a11y/3facil1',
        repoUrl: 'https://github.com/site3facil-a11y/3facil1',
        nodeVersion: 'Node 20 LTS',
        uptime: 0,
        timestamp: new Date().toISOString()
      };
    }
  },

  // 13. Checar se há Atualização no GitHub
  async checkSystemUpdate(): Promise<{
    hasUpdate: boolean;
    repo?: string;
    repoUrl?: string;
    localCommit?: string;
    remoteCommit?: string;
    commitsBehind: number;
    pendingCommits: string[];
    message: string;
    checkedAt: string;
  }> {
    try {
      const res = await apiFetch('/api/system/check-update');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err: any) {
      return {
        hasUpdate: false,
        repo: 'site3facil-a11y/3facil1',
        repoUrl: 'https://github.com/site3facil-a11y/3facil1',
        commitsBehind: 0,
        pendingCommits: [],
        message: 'Não foi possível contatar o GitHub no momento.',
        checkedAt: new Date().toISOString()
      };
    }
  },

  // 14. Upload de Arquivo ZIP de Atualização Direta
  async uploadUpdateZip(file: File): Promise<{ success: boolean; message: string; extractedFilesCount?: number; error?: string }> {
    try {
      const formData = new FormData();
      formData.append('updateZip', file);

      const res = await apiFetch('/api/admin/upload-update-zip', {
        method: 'POST',
        body: formData
      });

      const responseText = await res.text();
      let data: any = null;

      try {
        data = JSON.parse(responseText);
      } catch (jsonErr) {
        if (res.status === 413) {
          throw new Error('O arquivo ZIP é maior do que o limite permitido pelo servidor web (413 Request Entity Too Large).');
        } else if (res.status === 404) {
          throw new Error('O endpoint de upload ZIP não foi encontrado no servidor ativo (404).');
        } else if (res.status === 502 || res.status === 504) {
          throw new Error(`O servidor não respondeu a tempo (${res.status}).`);
        } else if (res.status === 500) {
          throw new Error('Erro interno 500 no servidor.');
        } else {
          throw new Error(`Resposta do servidor (HTTP ${res.status}): ${responseText.replace(/<[^>]*>/g, '').trim().slice(0, 160)}`);
        }
      }

      if (!res.ok) {
        throw new Error(data.error || data.message || `Erro HTTP ${res.status} ao processar arquivo ZIP.`);
      }
      return data;
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Falha na conexão durante o envio do arquivo ZIP.',
        error: err.message
      };
    }
  },

  // "Esqueci minha senha" (Lojista ou Super Admin)
  async requestPasswordReset(email: string, role?: 'store' | 'admin' | 'lojista'): Promise<{ success: boolean; status?: number; code?: string; retryAfterSeconds?: number; message: string; simulated?: boolean }> {
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email, role: role === 'lojista' ? 'store' : role })
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        return { success: false, status: res.status, message: 'Resposta inválida do servidor.' };
      }
      if (!res.ok) {
        return {
          success: false,
          status: res.status,
          code: typeof data.error === 'object' ? data.error?.code : data.code,
          retryAfterSeconds: parseRetryAfterSeconds(res, data),
          message:
            (typeof data.error === 'object' ? data.error?.message : data.error) ||
            data.message ||
            'Não foi possível solicitar a redefinição de senha agora.'
        };
      }
      return data;
    } catch (err: any) {
      return { success: false, message: err.message || 'Erro ao solicitar redefinição de senha.' };
    }
  },

  async resetPassword(token: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword })
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        return { success: false, message: 'Resposta inválida do servidor ao redefinir a senha.' };
      }
      return data;
    } catch (err: any) {
      return { success: false, message: err.message || 'Erro ao redefinir a senha.' };
    }
  },

  async resendVerificationEmail(email: string): Promise<{ success: boolean; status?: number; code?: string; retryAfterSeconds?: number; message: string }> {
    try {
      const res = await apiFetch('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          success: false,
          status: res.status,
          code: typeof data?.error === 'object' ? data.error?.code : data?.code,
          retryAfterSeconds: parseRetryAfterSeconds(res, data),
          message:
            (typeof data?.error === 'object' ? data.error?.message : data?.error) ||
            data?.message ||
            'Não foi possível reenviar o e-mail de confirmação agora.'
        };
      }
      return data || { success: true, message: 'Novo link de confirmação enviado para o seu e-mail.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Erro ao reenviar confirmação de e-mail.' };
    }
  },

  // 15. Gestão de Contas de Acesso & E-mails do PostgreSQL
  async getSystemAccounts(): Promise<{ success: boolean; source?: string; accounts: any[] }> {
    try {
      const res = await apiFetch('/api/system/accounts');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err: any) {
      console.warn('[API Service] Falha ao carregar contas do sistema:', err.message);
      return { success: false, accounts: [] };
    }
  },

  async toggleAccountVerified(id: string): Promise<{ success: boolean; message: string; account?: any }> {
    try {
      const res = await apiFetch(`/api/system/accounts/${encodeURIComponent(id)}/toggle-verified`, {
        method: 'POST'
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error?.message || errJson?.error || errJson?.message || `HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err.message || 'Falha ao alterar verificação.' };
    }
  },

  async deleteSystemAccount(id: string, options?: { deleteStore?: boolean }): Promise<{ success: boolean; message: string; deletedStore?: boolean }> {
    try {
      const query = options?.deleteStore ? '?deleteStore=true' : '';
      const res = await apiFetch(`/api/system/accounts/${encodeURIComponent(id)}${query}`, {
        method: 'DELETE'
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error?.message || errJson?.error || errJson?.message || `HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err.message || 'Falha ao excluir conta.' };
    }
  },

  async bulkDeleteSystemAccounts(
    ids: string[],
    options?: { deleteStore?: boolean }
  ): Promise<{ success: boolean; deletedCount?: number; deletedIds?: string[]; deletedStore?: boolean; message: string }> {
    try {
      const res = await apiFetch('/api/system/accounts/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids, deleteStore: Boolean(options?.deleteStore) })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message || data?.error || data?.message || `HTTP ${res.status}`);
      }
      return data;
    } catch (err: any) {
      return { success: false, message: err.message || 'Falha ao excluir contas selecionadas.' };
    }
  },

  async resendAccountVerification(id: string): Promise<{ success: boolean; sent?: boolean; simulated?: boolean; message: string }> {
    try {
      const res = await apiFetch(`/api/system/accounts/${encodeURIComponent(id)}/resend-verification`, {
        method: 'POST'
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message || data?.error || data?.message || `HTTP ${res.status}`);
      }
      return data;
    } catch (err: any) {
      return { success: false, message: err.message || 'Falha ao reenviar link de confirmação.' };
    }
  }
};
