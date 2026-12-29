import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef, ReactNode } from 'react';
import {
  StoreProfile,
  StoreItem,
  ProposalLead,
  CurrentUser,
  SaaSPlatformSettings,
  SaaSPlanConfig,
  ServiceScheduleUpdatePayload,
} from '../types/store';
import { apiService, HealthResponse } from '../services/apiService';
import {
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_SAAS_PLANS,
} from '../data/platformDefaults';
import { generateUUID } from '../utils/uuid';
import { parseAppUrl, normalizeClientStoreType } from '../utils/urlRouting';

type DbName = 'usuariosDB' | 'autoDB' | 'imoveisDB' | 'lojaDB' | 'servicosDB';

interface DbStats {
  usuariosDB: { storesCount: number; sizeBytes: number };
  autoDB: { itemsCount: number; leadsCount: number; sizeBytes: number };
  imoveisDB: { itemsCount: number; leadsCount: number; sizeBytes: number };
  lojaDB: { itemsCount: number; leadsCount: number; sizeBytes: number };
  servicosDB: { itemsCount: number; leadsCount: number; sizeBytes: number };
}

interface StoreContextType {
  // Dados
  stores: StoreProfile[];
  items: StoreItem[];
  leads: ProposalLead[];
  plans: SaaSPlanConfig[];
  platformSettings: SaaSPlatformSettings;
  activeStore: StoreProfile | null;
  currentStoreItems: StoreItem[];
  currentStoreLeads: ProposalLead[];
  currentUser: CurrentUser | null;
  theme: 'light' | 'dark';

  // Status do Banco de Dados
  isHydrating: boolean;
  isPostgresConnected: boolean;
  postgresStats: HealthResponse['stats'] | null;
  refreshDatabaseStatus: () => Promise<void>;

  // Navegação / Sessão
  selectStore: (storeId: string) => void;
  toggleTheme: () => void;
  loginAsSuperAdmin: (name: string, email: string) => void;
  loginAsStoreOwner: (storeId: string, name: string, email: string) => void;
  logout: () => void;

  // Lojas
  createStore: (store: Omit<StoreProfile, 'id' | 'createdAt'>) => Promise<{
    success: boolean;
    store: StoreProfile;
    postgresSaved?: boolean;
    dbError?: string;
    emailResult?: { success: boolean; message: string; simulated?: boolean };
  }>;
  upsertStoreInState: (store: StoreProfile) => void;
  updateStore: (store: StoreProfile) => Promise<boolean>;
  updateStoreBranding: (
    storeId: string,
    branding: { bannerUrl?: string; logoUrl?: string }
  ) => Promise<{ success: boolean; store?: StoreProfile; error?: string }>;
  deleteStore: (storeId: string) => void;
  updateStoreSubscription: (storeId: string, updatedStore: StoreProfile) => void;
  markPaymentReceived: (storeId: string) => void;
  toggleStorePublished: (storeId: string) => void;

  // Itens
  addItem: (
    item: Omit<StoreItem, 'id' | 'storeId' | 'createdAt'>
  ) => Promise<{ success: boolean; item?: StoreItem; error?: string }>;
  updateItem: (
    item: StoreItem
  ) => Promise<{ success: boolean; item?: StoreItem; error?: string }>;
  deleteItem: (itemId: string) => void;
  toggleItemFeatured: (itemId: string) => void;
  updateItemStatus: (itemId: string, status: string) => void;

  // Propostas / Leads
  submitProposal: (
    lead: Omit<ProposalLead, 'id' | 'storeId' | 'createdAt' | 'status'> & {
      website_hp?: string;
      turnstileToken?: string;
      form_started_at?: number;
    }
  ) => ProposalLead;
  submitCartOrder: (
    order: Omit<ProposalLead, 'id' | 'storeId' | 'createdAt' | 'status' | 'cartItems'> & {
      cartItems: Array<{ itemId: string; quantity: number; notes?: string }>;
      website_hp?: string;
      turnstileToken?: string;
      form_started_at?: number;
    }
  ) => Promise<{ success: boolean; lead?: ProposalLead; error?: string }>;
  submitServiceAppointment: (
    appointment: Omit<ProposalLead, 'id' | 'storeId' | 'createdAt' | 'status'> & {
      website_hp?: string;
      turnstileToken?: string;
      form_started_at?: number;
    }
  ) => Promise<{ success: boolean; lead?: ProposalLead; error?: string }>;
  updateLeadStatus: (leadId: string, status: ProposalLead['status']) => void;
  updateLeadSchedule: (
    leadId: string,
    payload: ServiceScheduleUpdatePayload
  ) => Promise<{ success: boolean; lead?: ProposalLead; emailSent?: boolean; error?: string }>;
  deleteLead: (leadId: string) => void;

  // Configurações da Plataforma
  updatePlatformSettings: (settings: SaaSPlatformSettings) => void;

  // Backup / Manutenção
  exportDataJSON: () => string;
  importDataJSON: (json: string) => boolean;
  resetToDefaults: () => void;
  getDatabaseStats: () => DbStats;
  exportDatabaseJSON: (dbName: 'all' | DbName) => string;
  resetDatabase: (dbName: DbName) => void;
}

// Chaves para cache local (permite carregar instantaneamente enquanto o backend responde)
const LOCAL_STORAGE_STORES = '3facil_stores_data_v2';
const LOCAL_STORAGE_ITEMS = '3facil_items_data_v2';
const LOCAL_STORAGE_LEADS = '3facil_leads_data_v2';
const LOCAL_STORAGE_SETTINGS = '3facil_settings_data_v2';
const LOCAL_STORAGE_DELETED_ITEMS = '3facil_deleted_items_v2';

const loadCached = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
};

const ITEM_TYPE_BY_DB: Record<DbName, StoreItem['itemType'] | null> = {
  usuariosDB: null,
  autoDB: 'veiculo',
  imoveisDB: 'imovel',
  lojaDB: 'produto',
  servicosDB: 'servico',
};

// Helper para obter o ID inicial da loja ativa a partir da URL (/?loja=slug, /?store=id ou /slug)
const getInitialActiveStoreId = (loadedStores: StoreProfile[]): string | null => {
  if (typeof window === 'undefined') return loadedStores[0]?.id || null;
  try {
    const parsed = parseAppUrl();
    if (parsed.queryStoreId) {
      const matchedById = loadedStores.find((s) => s.id === parsed.queryStoreId);
      return matchedById ? matchedById.id : null;
    }
    if (parsed.requestedSlug) {
      const matchedBySlug = loadedStores.find((s) => s.slug?.toLowerCase() === parsed.requestedSlug);
      return matchedBySlug ? matchedBySlug.id : null;
    }
  } catch (e) {
    console.error('Erro ao ler slug inicial:', e);
  }
  return loadedStores[0]?.id || null;
};

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  const [stores, setStores] = useState<StoreProfile[]>(() => loadCached(LOCAL_STORAGE_STORES, [] as StoreProfile[]));
  const [items, setItems] = useState<StoreItem[]>(() => loadCached(LOCAL_STORAGE_ITEMS, [] as StoreItem[]));
  const [leads, setLeads] = useState<ProposalLead[]>(() => loadCached(LOCAL_STORAGE_LEADS, [] as ProposalLead[]));
  const [platformSettings, setPlatformSettings] = useState<SaaSPlatformSettings>(() =>
    loadCached(LOCAL_STORAGE_SETTINGS, DEFAULT_PLATFORM_SETTINGS)
  );
  const [plans] = useState<SaaSPlanConfig[]>(DEFAULT_SAAS_PLANS);

  const [deletedItemIds, setDeletedItemIds] = useState<string[]>(() =>
    loadCached(LOCAL_STORAGE_DELETED_ITEMS, [] as string[])
  );

  const [activeStoreId, setActiveStoreId] = useState<string | null>(() => {
    const initialList = loadCached(LOCAL_STORAGE_STORES, [] as StoreProfile[]);
    return getInitialActiveStoreId(initialList);
  });

  const [isHydrating, setIsHydrating] = useState(true);
  const [isPostgresConnected, setIsPostgresConnected] = useState(false);
  const [postgresStats, setPostgresStats] = useState<HealthResponse['stats'] | null>(null);

  const sessionValidationPromiseRef = useRef<Promise<{ role: string | null; storeId: string | null } | null> | null>(null);
  const validatedSessionRef = useRef<{ role: string | null; storeId: string | null } | null>(null);

  const validateSessionOnce = async (): Promise<{ role: string | null; storeId: string | null }> => {
    if (validatedSessionRef.current) {
      return validatedSessionRef.current;
    }
    if (sessionValidationPromiseRef.current) {
      const pending = await sessionValidationPromiseRef.current;
      return pending || { role: null, storeId: null };
    }

    const promise = (async () => {
      try {
        const me = await apiService.getMe();
        if (me.success && me.user) {
          const role = me.user.role || null;
          const storeId = me.user.role === 'superadmin' ? null : (me.user.storeId || null);
          if (me.user.role === 'superadmin') {
            setCurrentUser({ id: me.user.id, name: 'Administrador Master', email: me.user.email, role: 'superadmin' });
          } else {
            setCurrentUser({
              id: me.user.id,
              name: 'Lojista',
              email: me.user.email,
              role: 'lojista',
              storeId: me.user.storeId || undefined
            });
          }
          const result = { role, storeId };
          validatedSessionRef.current = result;
          return result;
        }
      } catch {
        // Ignora se não autenticado
      } finally {
        sessionValidationPromiseRef.current = null;
      }
      const empty = { role: null, storeId: null };
      validatedSessionRef.current = empty;
      return empty;
    })();

    sessionValidationPromiseRef.current = promise;
    return promise;
  };

  const syncSessionAndStoreFromBackend = async (options?: { forceSessionCheck?: boolean }) => {
    if (options?.forceSessionCheck) {
      validatedSessionRef.current = null;
    }
    const { role: authedUserRole, storeId: authedUserStoreId } = await validateSessionOnce();

    const parsed = typeof window !== 'undefined' ? parseAppUrl() : null;
    let resolvedStoresFromBootstrap: StoreProfile[] | null = null;

    const bootstrap = await apiService.getBootstrap();
    if (bootstrap && !bootstrap.error) {
      if (bootstrap.stores) {
        const normalizedStores = bootstrap.stores.map((s) => ({
          ...s,
          type: normalizeClientStoreType(s.type)
        }));
        resolvedStoresFromBootstrap = normalizedStores;
        if (normalizedStores.length > 0 || authedUserRole === 'lojista') {
          setStores(normalizedStores);
        }

        if (parsed?.queryStoreId) {
          const matchedById = normalizedStores.find((s) => s.id === parsed.queryStoreId);
          setActiveStoreId(matchedById ? matchedById.id : null);
        } else if (parsed?.requestedSlug) {
          const matchedBySlug = normalizedStores.find((s) => s.slug?.toLowerCase() === parsed.requestedSlug);
          setActiveStoreId(matchedBySlug ? matchedBySlug.id : null);
        } else if (authedUserRole === 'lojista' && authedUserStoreId) {
          setActiveStoreId(authedUserStoreId);
        } else if (normalizedStores.length > 0) {
          setActiveStoreId((prevId) =>
            prevId && normalizedStores.some((s) => s.id === prevId)
              ? prevId
              : normalizedStores[0].id
          );
        }
      }
      if (bootstrap.items) setItems(bootstrap.items);
      if (bootstrap.leads) setLeads(bootstrap.leads);
      if (bootstrap.settings) setPlatformSettings(bootstrap.settings);
      setIsPostgresConnected(!!bootstrap.connectedToPostgres);
    }

    // Se a URL pediu um slug específico e ele ainda não veio no bootstrap, busca diretamente no backend
    if (parsed?.requestedSlug) {
      const slugAlreadyLoaded = resolvedStoresFromBootstrap
        ? resolvedStoresFromBootstrap.some((s) => s.slug?.toLowerCase() === parsed.requestedSlug)
        : false;
      if (!slugAlreadyLoaded) {
        const directRes = await apiService.getStoreBySlug(parsed.requestedSlug);
        if (directRes.found && directRes.store) {
          const normalizedDirect: StoreProfile = {
            ...directRes.store,
            type: normalizeClientStoreType(directRes.store.type)
          };
          setStores((prev) => {
            const exists = prev.some((s) => s.id === normalizedDirect.id);
            const next = exists
              ? prev.map((s) => (s.id === normalizedDirect.id ? normalizedDirect : s))
              : [...prev, normalizedDirect];
            try {
              if (typeof window !== 'undefined') {
                localStorage.setItem(LOCAL_STORAGE_STORES, JSON.stringify(next));
              }
            } catch {}
            return next;
          });
          if (directRes.items && directRes.items.length > 0) {
            setItems((prev) => {
              const otherItems = prev.filter((i) => i.storeId !== normalizedDirect.id);
              return [...otherItems, ...directRes.items!];
            });
          }
          setActiveStoreId(normalizedDirect.id);
        }
      }
    }

    const health = await apiService.checkHealth();
    setIsPostgresConnected(health.connected);
    setPostgresStats(health.stats || null);
    setIsHydrating(false);
  };

  // 1. Ao carregar, tenta buscar os dados reais do backend (Postgres / disco)
  useEffect(() => {
    let cancelled = false;

    const loadFromBackend = async () => {
      if (!cancelled) {
        await syncSessionAndStoreFromBackend();
      }
    };

    loadFromBackend();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Cacheia localmente sempre que os dados mudam (carregamento instantâneo na próxima visita)
  useEffect(() => {
    if (stores.length > 0) localStorage.setItem(LOCAL_STORAGE_STORES, JSON.stringify(stores));
  }, [stores]);

  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_ITEMS, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_LEADS, JSON.stringify(leads));
  }, [leads]);

  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_SETTINGS, JSON.stringify(platformSettings));
  }, [platformSettings]);

  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_DELETED_ITEMS, JSON.stringify(deletedItemIds));
  }, [deletedItemIds]);

  // ---------------------------------------------------------------------
  // Navegação / Sessão
  // ---------------------------------------------------------------------
  const selectStore = useCallback((storeId: string) => setActiveStoreId(storeId), []);
  const toggleTheme = useCallback(() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark')), []);

  const loginAsSuperAdmin = useCallback((name: string, email: string) => {
    validatedSessionRef.current = { role: 'superadmin', storeId: null };
    setCurrentUser({ id: 'superadmin', name, email, role: 'superadmin' });
  }, []);

  const loginAsStoreOwner = useCallback((storeId: string, name: string, email: string) => {
    const store = stores.find((s) => s.id === storeId);
    validatedSessionRef.current = { role: 'lojista', storeId: storeId || null };
    setCurrentUser({ id: storeId, name, email, role: 'lojista', storeId, storeName: store?.name });
    if (storeId) {
      setActiveStoreId(storeId);
    }
  }, [stores]);

  const logout = useCallback(() => {
    apiService.logout();
    validatedSessionRef.current = null;
    sessionValidationPromiseRef.current = null;
    setCurrentUser(null);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem('3facil_admin_tab_v1');
      } catch {}
    }
  }, []);

  const refreshDatabaseStatus = async () => {
    await syncSessionAndStoreFromBackend({ forceSessionCheck: false });
  };

  // ---------------------------------------------------------------------
  // Lojas
  // ---------------------------------------------------------------------
  const createStore: StoreContextType['createStore'] = async (storeData) => {
    const fullStore: StoreProfile = {
      ...storeData,
      id: generateUUID(),
      createdAt: new Date().toISOString(),
    };

    setStores((prev) => [...prev, fullStore]);

    try {
      const result = await apiService.saveStore(fullStore);
      const finalStore = result.store || fullStore;
      if (result.store) {
        setStores((prev) => prev.map((s) => (s.id === fullStore.id ? finalStore : s)));
      }
      if (result.user && !currentUser) {
        setCurrentUser(result.user);
        setActiveStoreId(finalStore.id);
      }
      return {
        success: result.success !== false,
        store: finalStore,
        postgresSaved: result.postgresSaved,
        dbError: result.dbError,
        emailResult: result.emailResult,
      };
    } catch (err: any) {
      return { success: true, store: fullStore, postgresSaved: false, dbError: err.message };
    }
  };

  const upsertStoreInState = (store: StoreProfile) => {
    const normalizedStore: StoreProfile = {
      ...store,
      type: normalizeClientStoreType(store.type),
    };
    setStores((prev) => {
      const exists = prev.some((s) => s.id === normalizedStore.id);
      const next = exists
        ? prev.map((s) => (s.id === normalizedStore.id ? normalizedStore : s))
        : [...prev, normalizedStore];
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem(LOCAL_STORAGE_STORES, JSON.stringify(next));
        }
      } catch {}
      return next;
    });
  };

  const updateStore = async (store: StoreProfile): Promise<boolean> => {
    const ok = await apiService.updateStore(store);
    if (!ok) {
      return false;
    }
    setStores((prev) => {
      const next = prev.map((s) => (s.id === store.id ? store : s));
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem(LOCAL_STORAGE_STORES, JSON.stringify(next));
        }
      } catch {}
      return next;
    });
    return true;
  };

  const updateStoreBranding: StoreContextType['updateStoreBranding'] = async (storeId, branding) => {
    const res = await apiService.updateStorePartial(storeId, branding);
    if (!res.success) {
      return { success: false, error: res.error || 'Não foi possível atualizar a imagem da loja.' };
    }

    let updatedStore: StoreProfile | undefined = res.store;
    setStores((prev) => {
      const next = prev.map((s) => {
        if (s.id !== storeId) return s;
        const merged = res.store
          ? { ...s, ...res.store, ...branding }
          : { ...s, ...branding };
        updatedStore = merged;
        return merged;
      });
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem(LOCAL_STORAGE_STORES, JSON.stringify(next));
        }
      } catch {}
      return next;
    });

    return { success: true, store: updatedStore };
  };

  const deleteStore = (storeId: string) => {
    const remaining = stores.filter((s) => s.id !== storeId);
    setStores(remaining);
    setItems((prev) => prev.filter((i) => i.storeId !== storeId));
    setLeads((prev) => prev.filter((l) => l.storeId !== storeId));
    if (activeStoreId === storeId) {
      setActiveStoreId(remaining[0]?.id || null);
    }
    apiService.deleteStore(storeId);
  };

  const updateStoreSubscription = (storeId: string, updatedStore: StoreProfile) => {
    setStores((prev) => prev.map((s) => (s.id === storeId ? updatedStore : s)));
    apiService.updateStore(updatedStore);
  };

  const markPaymentReceived = (storeId: string) => {
    setStores((prev) =>
      prev.map((s) => {
        if (s.id !== storeId) return s;
        const updated: StoreProfile = {
          ...s,
          lastPaymentDate: new Date().toISOString().split('T')[0],
          nextDueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          subscriptionStatus: 'ativo',
        };
        apiService.updateStore(updated);
        return updated;
      })
    );
  };

  const toggleStorePublished = (storeId: string) => {
    setStores((prev) =>
      prev.map((s) => {
        if (s.id !== storeId) return s;
        const updated = { ...s, isPublished: !s.isPublished };
        apiService.updateStore(updated);
        return updated;
      })
    );
  };

  // ---------------------------------------------------------------------
  // Itens
  // ---------------------------------------------------------------------
  const addItem: StoreContextType['addItem'] = async (itemData) => {
    if (!activeStoreId) {
      return { success: false, error: 'Nenhuma loja selecionada para publicar o anúncio.' };
    }
    const nowIso = new Date().toISOString();
    const fullItem = {
      ...itemData,
      id: generateUUID(),
      storeId: activeStoreId,
      createdAt: nowIso,
      updatedAt: nowIso,
    } as StoreItem;

    const res = await apiService.saveItemChecked(fullItem);
    if (!res.success || !res.item) {
      console.error('[StoreContext] Falha ao gravar novo anúncio no servidor:', res.error);
      return {
        success: false,
        error: res.error || 'O servidor não confirmou a gravação do anúncio. Tente novamente.',
      };
    }

    const confirmedItem = res.item;
    setItems((prev) => [confirmedItem, ...prev.filter((i) => i.id !== confirmedItem.id)]);
    return { success: true, item: confirmedItem };
  };

  const updateItem: StoreContextType['updateItem'] = async (item) => {
    const payload = {
      ...item,
      updatedAt: new Date().toISOString(),
    } as StoreItem;

    const res = await apiService.saveItemChecked(payload);
    if (!res.success || !res.item) {
      console.error('[StoreContext] Falha ao atualizar anúncio no servidor:', res.error);
      return {
        success: false,
        error: res.error || 'O servidor não confirmou a atualização do anúncio. Tente novamente.',
      };
    }

    const confirmedItem = res.item;
    setItems((prev) => prev.map((i) => (i.id === confirmedItem.id ? confirmedItem : i)));
    return { success: true, item: confirmedItem };
  };

  const deleteItem = (itemId: string) => {
    const previousItem = items.find((i) => i.id === itemId);
    setDeletedItemIds((prev) => [...prev, itemId]);
    setItems((prev) => prev.filter((i) => i.id !== itemId));
    void apiService.deleteItemChecked(itemId).then((res) => {
      if (!res.success) {
        console.error('[StoreContext] Falha ao excluir anúncio no servidor, restaurando item:', res.error);
        setDeletedItemIds((prev) => prev.filter((id) => id !== itemId));
        if (previousItem) {
          setItems((prev) => (prev.some((i) => i.id === itemId) ? prev : [previousItem, ...prev]));
        }
      }
    });
  };

  const toggleItemFeatured = (itemId: string) => {
    const previousItem = items.find((i) => i.id === itemId);
    if (!previousItem) return;
    const updated = { ...previousItem, featured: !previousItem.featured, updatedAt: new Date().toISOString() } as StoreItem;
    setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
    void apiService.saveItemChecked(updated).then((res) => {
      if (!res.success) {
        console.error('[StoreContext] Falha ao atualizar destaque no servidor, revertendo:', res.error);
        setItems((prev) => prev.map((i) => (i.id === itemId ? previousItem : i)));
      }
    });
  };

  const updateItemStatus = (itemId: string, status: string) => {
    const previousItem = items.find((i) => i.id === itemId);
    if (!previousItem) return;
    const updated = { ...previousItem, status, updatedAt: new Date().toISOString() } as StoreItem;
    setItems((prev) => prev.map((i) => (i.id === itemId ? updated : i)));
    void apiService.saveItemChecked(updated).then((res) => {
      if (!res.success) {
        console.error('[StoreContext] Falha ao atualizar status no servidor, revertendo:', res.error);
        setItems((prev) => prev.map((i) => (i.id === itemId ? previousItem : i)));
      }
    });
  };

  // ---------------------------------------------------------------------
  // Propostas / Leads
  // ---------------------------------------------------------------------
  const submitProposal: StoreContextType['submitProposal'] = (leadData) => {
    const { website_hp, turnstileToken, form_started_at, ...cleanLeadData } = leadData;
    const newLead: ProposalLead = {
      ...cleanLeadData,
      id: generateUUID(),
      storeId: activeStoreId || '',
      createdAt: new Date().toISOString(),
      status: 'novo',
    };

    setLeads((prev) => [newLead, ...prev]);
    apiService.saveLead({
      ...newLead,
      ...(website_hp !== undefined ? { website_hp } : {}),
      ...(turnstileToken ? { turnstileToken } : {}),
      ...(form_started_at !== undefined ? { form_started_at } : {}),
    });
    return newLead;
  };

  const submitCartOrder: StoreContextType['submitCartOrder'] = async (orderData) => {
    const targetStoreId = activeStore?.id || activeStoreId || '';
    if (!targetStoreId) {
      return { success: false, error: 'Loja não identificada para finalizar o pedido.' };
    }

    const res = await apiService.createLead({
      ...orderData,
      storeId: targetStoreId,
    });

    if (res.success && res.lead) {
      setLeads((prev) => [res.lead!, ...prev]);
      return { success: true, lead: res.lead };
    }

    // Se falhou por erro de rede (status 0), mantém fallback local se o usuário estiver testando offline
    if (res.status === 0) {
      const fallbackLead: ProposalLead = {
        ...orderData,
        id: generateUUID(),
        storeId: targetStoreId,
        createdAt: new Date().toISOString(),
        status: 'novo',
      } as ProposalLead;
      setLeads((prev) => [fallbackLead, ...prev]);
      return { success: true, lead: fallbackLead };
    }

    return {
      success: false,
      error: res.error || 'Não foi possível registrar o pedido no servidor.',
    };
  };

  const submitServiceAppointment: StoreContextType['submitServiceAppointment'] = async (appointmentData) => {
    const targetStoreId = activeStore?.id || activeStoreId || '';
    if (!targetStoreId) {
      return { success: false, error: 'Loja não identificada para registrar o agendamento.' };
    }

    const res = await apiService.createLead({
      ...appointmentData,
      appointmentStatus: 'pendente',
      storeId: targetStoreId,
    });

    if (res.success && res.lead) {
      setLeads((prev) => [res.lead!, ...prev]);
      return { success: true, lead: res.lead };
    }

    if (res.status === 0) {
      const fallbackLead: ProposalLead = {
        ...appointmentData,
        id: generateUUID(),
        storeId: targetStoreId,
        createdAt: new Date().toISOString(),
        status: 'novo',
        appointmentStatus: 'pendente',
      } as ProposalLead;
      setLeads((prev) => [fallbackLead, ...prev]);
      return { success: true, lead: fallbackLead };
    }

    return {
      success: false,
      error: res.error || 'Não foi possível registrar o agendamento no servidor.',
    };
  };

  const updateLeadStatus = useCallback((leadId: string, status: ProposalLead['status']) => {
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)));
    apiService.updateLeadStatus(leadId, status);
  }, []);

  const updateLeadSchedule: StoreContextType['updateLeadSchedule'] = async (leadId, payload) => {
    const res = await apiService.updateLeadSchedule(leadId, payload);
    if (!res.success) {
      return {
        success: false,
        error: res.error || 'Não foi possível atualizar o agendamento.',
      };
    }

    const nowIso = new Date().toISOString();
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id !== leadId) return l;
        if (res.lead) return { ...l, ...res.lead };
        return {
          ...l,
          status: payload.status || l.status,
          appointmentStatus: payload.appointmentStatus,
          preferredDate: payload.preferredDate ?? l.preferredDate,
          preferredPeriod: payload.preferredPeriod ?? l.preferredPeriod,
          preferredTime: payload.preferredTime ?? l.preferredTime,
          serviceLocationType: payload.serviceLocationType ?? l.serviceLocationType,
          appointmentNote: payload.appointmentNote ?? l.appointmentNote,
          appointmentUpdatedAt: nowIso,
        };
      })
    );

    return {
      success: true,
      lead: res.lead,
      emailSent: res.emailSent,
    };
  };

  const deleteLead = useCallback((leadId: string) => {
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
    apiService.deleteLead(leadId);
  }, []);

  // ---------------------------------------------------------------------
  // Configurações da Plataforma
  // ---------------------------------------------------------------------
  const updatePlatformSettings = (settings: SaaSPlatformSettings) => {
    const { superAdminPassword: _ignoredPassword, ...safeSettings } = settings;
    setPlatformSettings(safeSettings);
    apiService.saveSettings(settings);
  };

  // ---------------------------------------------------------------------
  // Backup / Manutenção
  // ---------------------------------------------------------------------
  const exportDataJSON = () => {
    return JSON.stringify({ stores, items, leads, platformSettings }, null, 2);
  };

  const importDataJSON = (json: string): boolean => {
    try {
      const parsed = JSON.parse(json);
      if (!parsed || !Array.isArray(parsed.stores)) return false;
      setStores(parsed.stores);
      if (Array.isArray(parsed.items)) setItems(parsed.items);
      if (Array.isArray(parsed.leads)) setLeads(parsed.leads);
      if (parsed.platformSettings) setPlatformSettings(parsed.platformSettings);
      return true;
    } catch {
      return false;
    }
  };

  const resetToDefaults = () => {
    setPlatformSettings(DEFAULT_PLATFORM_SETTINGS);
    setDeletedItemIds([]);
    void apiService.resetToDefaults().then((ok) => {
      if (ok) {
        return syncSessionAndStoreFromBackend();
      }
      return undefined;
    });
  };

  const getDatabaseStats = (): DbStats => {
    const byType = (type: StoreItem['itemType']) => items.filter((i) => i.itemType === type);
    const leadsByType = (type: StoreItem['itemType']) => leads.filter((l) => l.itemType === type);
    const sizeOf = (data: unknown) => new Blob([JSON.stringify(data)]).size;

    return {
      usuariosDB: { storesCount: stores.length, sizeBytes: sizeOf(stores) },
      autoDB: {
        itemsCount: byType('veiculo').length,
        leadsCount: leadsByType('veiculo').length,
        sizeBytes: sizeOf(byType('veiculo')) + sizeOf(leadsByType('veiculo')),
      },
      imoveisDB: {
        itemsCount: byType('imovel').length,
        leadsCount: leadsByType('imovel').length,
        sizeBytes: sizeOf(byType('imovel')) + sizeOf(leadsByType('imovel')),
      },
      lojaDB: {
        itemsCount: byType('produto').length,
        leadsCount: leadsByType('produto').length,
        sizeBytes: sizeOf(byType('produto')) + sizeOf(leadsByType('produto')),
      },
      servicosDB: {
        itemsCount: byType('servico').length,
        leadsCount: leadsByType('servico').length,
        sizeBytes: sizeOf(byType('servico')) + sizeOf(leadsByType('servico')),
      },
    };
  };

  const exportDatabaseJSON = (dbName: 'all' | DbName): string => {
    if (dbName === 'all') {
      return JSON.stringify({ stores, items, leads, platformSettings }, null, 2);
    }
    if (dbName === 'usuariosDB') {
      return JSON.stringify({ stores }, null, 2);
    }
    const itemType = ITEM_TYPE_BY_DB[dbName];
    return JSON.stringify(
      {
        items: items.filter((i) => i.itemType === itemType),
        leads: leads.filter((l) => l.itemType === itemType),
      },
      null,
      2
    );
  };

  const resetDatabase = (dbName: DbName) => {
    if (dbName === 'usuariosDB') {
      setStores([]);
      return;
    }
    const itemType = ITEM_TYPE_BY_DB[dbName];
    setItems((prev) => prev.filter((i) => i.itemType !== itemType));
    setLeads((prev) => prev.filter((l) => l.itemType !== itemType));
  };

  // ---------------------------------------------------------------------
  // Derivados
  // ---------------------------------------------------------------------
  const activeStore = useMemo(() => {
    if (typeof window !== 'undefined') {
      const parsed = parseAppUrl();
      if (!parsed.isAdminRoute && !parsed.isMasterRoute) {
        if (parsed.queryStoreId) {
          return stores.find((s) => s.id === parsed.queryStoreId) || null;
        }
        if (parsed.requestedSlug) {
          const foundBySlug = stores.find((s) => s.slug?.toLowerCase() === parsed.requestedSlug);
          // Se a rota solicitou um slug específico, nunca exiba outra loja de fallback (ex: 3facil-imoveis)
          return foundBySlug || null;
        }
      }
    }

    if (activeStoreId) {
      const found = stores.find((s) => s.id === activeStoreId);
      if (found) return found;
    }

    if (currentUser?.role === 'lojista' && currentUser.storeId) {
      return stores.find((s) => s.id === currentUser.storeId) || null;
    }

    return stores[0] || null;
  }, [activeStoreId, stores, currentUser]);

  const currentStoreItems = activeStore
    ? items.filter((i) => i.storeId === activeStore.id && !deletedItemIds.includes(i.id))
    : [];
  const currentStoreLeads = activeStore ? leads.filter((l) => l.storeId === activeStore.id) : [];

  return (
    <StoreContext.Provider
      value={{
        stores,
        items,
        leads,
        plans,
        platformSettings,
        activeStore,
        currentStoreItems,
        currentStoreLeads,
        currentUser,
        theme,
        isHydrating,
        isPostgresConnected,
        postgresStats,
        refreshDatabaseStatus,
        selectStore,
        toggleTheme,
        loginAsSuperAdmin,
        loginAsStoreOwner,
        logout,
        createStore,
        upsertStoreInState,
        updateStore,
        updateStoreBranding,
        deleteStore,
        updateStoreSubscription,
        markPaymentReceived,
        toggleStorePublished,
        addItem,
        updateItem,
        deleteItem,
        toggleItemFeatured,
        updateItemStatus,
        submitProposal,
        submitCartOrder,
        submitServiceAppointment,
        updateLeadStatus,
        updateLeadSchedule,
        deleteLead,
        updatePlatformSettings,
        exportDataJSON,
        importDataJSON,
        resetToDefaults,
        getDatabaseStats,
        exportDatabaseJSON,
        resetDatabase,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStoreContext = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStoreContext deve ser usado dentro de um StoreProvider');
  }
  return context;
};
