import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { StoreProvider, useStoreContext } from './context/StoreContext';
import { StoreHeader, AppViewMode } from './components/layout/StoreHeader';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PanelSkeleton, PageViewSkeleton, ModalSkeleton } from './components/common/SuspenseFallbacks';
import { BrandLogo } from './components/common/BrandLogo';
import { StoreItem, StoreType } from './types/store';
import { Cloud, Server, Boxes, Database, Award, FileCheck2 } from 'lucide-react';
import { parseAppUrl, parseAdminTabParam, AdminPanelTab } from './utils/urlRouting';
import {
  captureInitialTrafficOrigin,
  trackStoreVisit,
  trackSignupStart,
  recordServerAnalyticsEvent,
} from './utils/analytics';
import { isOfficialDemoStore } from './utils/demoMode';

const ADMIN_TAB_STORAGE_KEY = '3facil_admin_tab_v1';

const getInitialAdminTab = (): AdminPanelTab => {
  if (typeof window === 'undefined') return 'items';
  const fromUrl = parseAppUrl().adminTab;
  if (fromUrl) return fromUrl;
  try {
    const saved = window.sessionStorage.getItem(ADMIN_TAB_STORAGE_KEY);
    return parseAdminTabParam(saved) || 'items';
  } catch {
    return 'items';
  }
};

const LandingPageView = lazy(() =>
  import('./components/landing/LandingPageView').then((m) => ({ default: m.LandingPageView }))
);
const AboutPageView = lazy(() =>
  import('./components/landing/AboutPageView').then((m) => ({ default: m.AboutPageView }))
);
const PublicStoreView = lazy(() =>
  import('./components/public/PublicStoreView').then((m) => ({ default: m.PublicStoreView }))
);
const StoreNotFoundView = lazy(() =>
  import('./components/public/StoreNotFoundView').then((m) => ({ default: m.StoreNotFoundView }))
);
const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const MasterPlatformManager = lazy(() =>
  import('./components/admin/MasterPlatformManager').then((m) => ({ default: m.MasterPlatformManager }))
);
const ItemFormModal = lazy(() =>
  import('./components/admin/ItemFormModal').then((m) => ({ default: m.ItemFormModal }))
);
const StoreCreatorModal = lazy(() =>
  import('./components/admin/StoreCreatorModal').then((m) => ({ default: m.StoreCreatorModal }))
);
const StoreSettingsModal = lazy(() =>
  import('./components/admin/StoreSettingsModal').then((m) => ({ default: m.StoreSettingsModal }))
);
const LoginModal = lazy(() =>
  import('./components/auth/LoginModal').then((m) => ({ default: m.LoginModal }))
);
const ResetPasswordModal = lazy(() =>
  import('./components/auth/ResetPasswordModal').then((m) => ({ default: m.ResetPasswordModal }))
);
const TermsAndPrivacyModal = lazy(() =>
  import('./components/modals/TermsAndPrivacyModal').then((m) => ({ default: m.TermsAndPrivacyModal }))
);

const MainApp: React.FC = () => {
  const { activeStore, stores, selectStore, theme, currentUser, logout, isHydrating } = useStoreContext();

  const isDark = theme === 'dark';

  const [resetToken, setResetToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseAppUrl().resetToken;
  });

  const [viewMode, setViewMode] = useState<AppViewMode>(() => {
    if (typeof window !== 'undefined') {
      const parsed = parseAppUrl();
      if (parsed.isMasterRoute) return 'master';
      if (parsed.isAboutRoute) return 'about';
      if (parsed.isDemoAdminRoute || parsed.isAdminRoute) return 'admin';
      if (parsed.requestedSlug || parsed.queryStoreId) return 'public';
    }
    return 'landing';
  });
  const [isDemoAdminMode, setIsDemoAdminMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return parseAppUrl().isDemoAdminRoute;
  });
  const [adminTab, setAdminTab] = useState<AdminPanelTab>(getInitialAdminTab);

  const handleAdminTabChange = (tab: AdminPanelTab) => {
    resolvedInitialUrlRef.current = true;
    setAdminTab(tab);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, tab);
      } catch {}
    }
  };
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [itemToEdit, setItemToEdit] = useState<StoreItem | null>(null);
  const [lastSavedItemNotice, setLastSavedItemNotice] = useState<{ item: StoreItem; isEdit: boolean } | null>(null);
  const [isNewStoreModalOpen, setIsNewStoreModalOpen] = useState(false);
  const [initialNewStoreType, setInitialNewStoreType] = useState<StoreType>('veiculo');
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<'terms' | 'privacy'>('terms');

  const openNewStoreModal = (defaultType: StoreType = 'veiculo') => {
    if (currentUser?.role !== 'superadmin') {
      trackSignupStart({ segmento: defaultType });
    }
    setInitialNewStoreType(defaultType);
    setIsNewStoreModalOpen(true);
  };

  const viewModeRef = useRef<AppViewMode>(viewMode);
  viewModeRef.current = viewMode;

  const resolvedInitialUrlRef = useRef(false);
  const checkedInitialAuthModalRef = useRef(false);
  const prevRouteKeyRef = useRef<string | null>(null);
  const lastTrackedStoreVisitRef = useRef<string | null>(null);
  const isPopStateNavRef = useRef(false);
  const popStateResetTimerRef = useRef<number | null>(null);

  // Captura origem do acesso (UTM/gclid/fbclid/referrer) antes de qualquer replaceState limpar a query string
  useEffect(() => {
    captureInitialTrafficOrigin();
  }, []);

  // Abre a janela de login na carga inicial apenas se a rota exigir sessão e não houver usuário autenticado
  useEffect(() => {
    if (typeof window === 'undefined' || isHydrating || checkedInitialAuthModalRef.current) return;
    checkedInitialAuthModalRef.current = true;
    const parsed = parseAppUrl();
    if (parsed.isMasterRoute && currentUser?.role !== 'superadmin') {
      setIsLoginModalOpen(true);
    } else if (parsed.isAdminRoute && !parsed.isDemoAdminRoute && !currentUser) {
      setIsLoginModalOpen(true);
    }
  }, [isHydrating, currentUser]);

  // Resolve qual loja abrir na carga inicial com base no slug ou ?loja / ?store da URL
  useEffect(() => {
    if (typeof window === 'undefined' || stores.length === 0 || resolvedInitialUrlRef.current) return;
    resolvedInitialUrlRef.current = true;
    const parsed = parseAppUrl();

    if (parsed.queryStoreId) {
      const matchedById = stores.find((s) => s.id === parsed.queryStoreId);
      if (matchedById) {
        selectStore(matchedById.id);
      }
      if (viewModeRef.current !== 'admin' && viewModeRef.current !== 'master') {
        if (parsed.isAdminRoute) {
          setViewMode('admin');
        } else if (!parsed.isMasterRoute) {
          setViewMode('public');
        }
      }
      return;
    }

    if (parsed.requestedSlug) {
      const matchedStore = stores.find((s) => s.slug?.toLowerCase() === parsed.requestedSlug);
      if (matchedStore) {
        selectStore(matchedStore.id);
      }
      if (viewModeRef.current !== 'admin' && viewModeRef.current !== 'master') {
        setViewMode('public');
      }
      return;
    }

    if (parsed.isDemoAdminRoute) {
      const fallbackDemo = stores.find((s) => isOfficialDemoStore(s));
      if (fallbackDemo) {
        selectStore(fallbackDemo.id);
      }
      setIsDemoAdminMode(true);
      setViewMode('admin');
    }
  }, [stores, selectStore]);

  // Suporte à navegação do histórico do navegador (botão Voltar/Avançar)
  useEffect(() => {
    const handlePopState = () => {
      // Preserva a restauração de rolagem do navegador ao voltar/avançar no histórico
      isPopStateNavRef.current = true;
      if (popStateResetTimerRef.current !== null) {
        window.clearTimeout(popStateResetTimerRef.current);
      }
      popStateResetTimerRef.current = window.setTimeout(() => {
        isPopStateNavRef.current = false;
        popStateResetTimerRef.current = null;
      }, 0);

      const parsed = parseAppUrl();
      if (parsed.isMasterRoute) {
        setIsDemoAdminMode(false);
        setViewMode('master');
      } else if (parsed.isAboutRoute) {
        setIsDemoAdminMode(false);
        setViewMode('about');
      } else if (parsed.isDemoAdminRoute) {
        const matched = parsed.queryStoreId
          ? stores.find((s) => s.id === parsed.queryStoreId && isOfficialDemoStore(s))
          : parsed.requestedSlug
          ? stores.find((s) => s.slug?.toLowerCase() === parsed.requestedSlug && isOfficialDemoStore(s))
          : stores.find((s) => isOfficialDemoStore(s));
        if (matched) selectStore(matched.id);
        if (parsed.adminTab) setAdminTab(parsed.adminTab);
        setIsDemoAdminMode(true);
        setViewMode('admin');
      } else if (parsed.isAdminRoute) {
        setIsDemoAdminMode(false);
        if (parsed.queryStoreId) {
          const matched = stores.find((s) => s.id === parsed.queryStoreId);
          if (matched) selectStore(matched.id);
        }
        if (parsed.adminTab) {
          setAdminTab(parsed.adminTab);
        }
        setViewMode('admin');
      } else if (parsed.requestedSlug) {
        setIsDemoAdminMode(false);
        const matched = stores.find((s) => s.slug?.toLowerCase() === parsed.requestedSlug);
        if (matched) {
          selectStore(matched.id);
        }
        setViewMode('public');
      } else if (parsed.queryStoreId) {
        setIsDemoAdminMode(false);
        const matched = stores.find((s) => s.id === parsed.queryStoreId);
        if (matched) selectStore(matched.id);
        setViewMode('public');
      } else {
        setIsDemoAdminMode(false);
        setViewMode('landing');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (popStateResetTimerRef.current !== null) {
        window.clearTimeout(popStateResetTimerRef.current);
        popStateResetTimerRef.current = null;
      }
    };
  }, [stores, selectStore]);

  // Rola para o topo ao abrir uma loja/vitrine ou trocar de rota (sem afetar Voltar/Avançar ou modais internos)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const storeSegment = viewMode === 'public' || viewMode === 'admin' ? (activeStore?.id || '') : '';
    const routeKey = `${viewMode}:${storeSegment}`;

    if (prevRouteKeyRef.current === routeKey) return;
    const isInitialMount = prevRouteKeyRef.current === null;
    prevRouteKeyRef.current = routeKey;

    if (isPopStateNavRef.current) {
      isPopStateNavRef.current = false;
      if (popStateResetTimerRef.current !== null) {
        window.clearTimeout(popStateResetTimerRef.current);
        popStateResetTimerRef.current = null;
      }
      return;
    }

    if (isInitialMount && viewMode === 'landing') return;

    const scrollToTop = () => {
      if (typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };

    scrollToTop();
    // Garante topo mesmo após o chunk lazy terminar de montar no próximo quadro
    const rafId = typeof window.requestAnimationFrame === 'function'
      ? window.requestAnimationFrame(scrollToTop)
      : null;

    return () => {
      if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [viewMode, activeStore?.id]);

  // Interceptar expiração de sessão / 401 / 403 e redirecionar ao login
  useEffect(() => {
    const handleAuthExpired = () => {
      logout();
      setIsLoginModalOpen(true);
      if (viewMode === 'master' || viewMode === 'admin') {
        setViewMode('landing');
      }
    };

    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, [logout, viewMode]);

  // Sincronização e Proteção de rotas em tempo de execução
  useEffect(() => {
    // Permite que o usuário acesse o painel sem ser jogado de volta durante a transição
    if (viewMode === 'master' && currentUser && currentUser.role !== 'superadmin') {
      setViewMode('landing');
    }
  }, [viewMode, currentUser]);

  // Atualizar a URL e o título da aba do navegador de forma distinta para Home, Vitrine Pública, Painel da Loja e Master
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const parsed = parseAppUrl();
      if (viewMode === 'master') {
        document.title = 'Painel Master | 3facil.com';
        if (window.location.pathname !== '/master') {
          window.history.replaceState(null, '', '/master');
        }
      } else if (viewMode === 'admin' && activeStore?.slug) {
        document.title = isDemoAdminMode
          ? `Painel Demo (Somente Leitura): ${activeStore.name} | 3facil.com`
          : `Painel: ${activeStore.name} | 3facil.com`;
        if (!resolvedInitialUrlRef.current && parsed.requestedSlug && parsed.requestedSlug !== activeStore.slug.toLowerCase()) {
          return;
        }
        const adminParams = new URLSearchParams({ admin: 'true' });
        if (isDemoAdminMode) {
          adminParams.set('demo', 'true');
        }
        if (adminTab !== 'items') {
          adminParams.set('tab', adminTab);
        }
        const targetAdminUrl = `/${activeStore.slug}?${adminParams.toString()}`;
        const currentFull = `${window.location.pathname}${window.location.search}`;
        if (currentFull !== targetAdminUrl) {
          window.history.replaceState(null, '', targetAdminUrl);
        }
      } else if (viewMode === 'public' && activeStore?.slug) {
        document.title = `${activeStore.name} | Vitrine Online — 3facil.com`;

        // Nunca sobrescreva uma URL de vitrine específica (ex: /minha-loja) com o slug de outra loja
        if (parsed.requestedSlug && parsed.requestedSlug !== activeStore.slug.toLowerCase()) {
          return;
        }

        const currentParams = new URLSearchParams(window.location.search);
        const preserved = new URLSearchParams();
        if (currentParams.get('item')) preserved.set('item', currentParams.get('item')!);
        if (currentParams.get('pedido')) preserved.set('pedido', currentParams.get('pedido')!);
        const qs = preserved.toString();
        const targetPublicUrl = qs ? `/${activeStore.slug}?${qs}` : `/${activeStore.slug}`;
        const currentFull = `${window.location.pathname}${window.location.search}`;

        if (currentFull !== targetPublicUrl) {
          window.history.replaceState(null, '', targetPublicUrl);
        }
      } else if (viewMode === 'about') {
        document.title = 'Sobre a 3facil | 3facil.com';
        if (window.location.pathname !== '/sobre') {
          window.history.replaceState(null, '', '/sobre');
        }
      } else if (viewMode === 'landing') {
        document.title = '3facil.com — Vitrines e Catálogos Digitais';
        if ((window.location.pathname !== '/' && window.location.pathname !== '') || parsed.queryStoreSlug || parsed.isAdminRoute) {
          window.history.replaceState(null, '', '/');
        }
      }
    } catch (e) {}
  }, [viewMode, adminTab, activeStore, stores, isDemoAdminMode]);

  // Mede visita a cada vitrine pública (loja, segmento e origem) sem repetir em re-renders
  useEffect(() => {
    if (viewMode !== 'public' || !activeStore?.slug) {
      lastTrackedStoreVisitRef.current = null;
      return;
    }
    const visitKey = activeStore.slug.toLowerCase();
    if (lastTrackedStoreVisitRef.current === visitKey) return;
    lastTrackedStoreVisitRef.current = visitKey;
    trackStoreVisit({
      loja: activeStore.slug,
      segmento: activeStore.type,
    });
    if (!isOfficialDemoStore(activeStore)) {
      recordServerAnalyticsEvent({
        event: 'visita_vitrine',
        storeSlug: activeStore.slug,
      });
    }
  }, [viewMode, activeStore?.slug, activeStore?.type]);

  const handleOpenNewItem = () => {
    if (isDemoAdminMode) return;
    setItemToEdit(null);
    setIsItemModalOpen(true);
  };

  const handleEditItem = (item: StoreItem) => {
    if (isDemoAdminMode) return;
    setItemToEdit(item);
    setIsItemModalOpen(true);
  };

  const handleSelectStoreAndGoToAdmin = (storeId: string) => {
    setIsDemoAdminMode(false);
    selectStore(storeId);
    if (currentUser) {
      resolvedInitialUrlRef.current = true;
      setViewMode('admin');
    } else {
      setIsLoginModalOpen(true);
    }
  };

  const handleOpenDemoAdmin = (storeId?: string) => {
    const targetStore =
      (storeId ? stores.find((s) => s.id === storeId && isOfficialDemoStore(s)) : undefined) ||
      (activeStore && isOfficialDemoStore(activeStore) ? activeStore : undefined) ||
      stores.find((s) => isOfficialDemoStore(s));
    if (targetStore) {
      selectStore(targetStore.id);
      if (typeof window !== 'undefined' && targetStore.slug) {
        window.history.pushState(null, '', `/${targetStore.slug}?admin=true&demo=true`);
      }
    }
    resolvedInitialUrlRef.current = true;
    setAdminTab('items');
    setIsDemoAdminMode(true);
    setViewMode('admin');
  };

  const handleSelectStoreAndGoToPublic = (storeId: string) => {
    setIsDemoAdminMode(false);
    selectStore(storeId);
    const store = stores.find((s) => s.id === storeId);
    if (store?.slug && typeof window !== 'undefined') {
      window.history.pushState(null, '', `/${store.slug}`);
    }
    setViewMode('public');
  };

  const handleGoToMasterAdmin = () => {
    setIsDemoAdminMode(false);
    if (currentUser?.role === 'superadmin') {
      resolvedInitialUrlRef.current = true;
      setViewMode('master');
    } else {
      setIsLoginModalOpen(true);
    }
  };

  const handleGoToAbout = () => {
    setIsDemoAdminMode(false);
    if (typeof window !== 'undefined' && window.location.pathname !== '/sobre') {
      window.history.pushState(null, '', '/sobre');
    }
    setViewMode('about');
  };

  const handleBackToHome = () => {
    setIsDemoAdminMode(false);
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
    setViewMode('landing');
  };

  const handleViewModeChange = (mode: AppViewMode) => {
    if (mode !== 'admin') {
      setIsDemoAdminMode(false);
    }
    if (mode === 'master' && currentUser?.role !== 'superadmin') {
      setIsLoginModalOpen(true);
      return;
    }
    if (mode === 'admin' && !currentUser) {
      setIsLoginModalOpen(true);
      return;
    }
    if (mode === 'admin' && currentUser?.role === 'lojista' && currentUser.storeId) {
      selectStore(currentUser.storeId);
    }
    if (mode === 'admin' || mode === 'master') {
      setIsDemoAdminMode(false);
      resolvedInitialUrlRef.current = true;
    }
    setViewMode(mode);
  };

  const requestedSlug = typeof window !== 'undefined'
    ? parseAppUrl().requestedSlug
    : '';

  return (
    <div className={`min-h-screen flex flex-col font-sans selection:bg-blue-600 selection:text-white transition-colors duration-200 ${
      isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
    }`}>

      {resetToken && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Carregando redefinição de senha..." />}>
          <ResetPasswordModal
            token={resetToken}
            onDone={() => {
              setResetToken(null);
              window.history.replaceState(null, '', '/');
              setIsLoginModalOpen(true);
            }}
          />
        </Suspense>
      )}
      
      {/* Barra de Cabeçalho com Visualização Condicional por Perfil */}
      <StoreHeader
        viewMode={viewMode}
        onChangeViewMode={handleViewModeChange}
        onOpenNewStore={() => openNewStoreModal()}
        onOpenLogin={() => setIsLoginModalOpen(true)}
      />

      {/* Conteúdo Principal com Error Boundary Individual */}
      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-6">
        <ErrorBoundary>
          {viewMode === 'landing' && (
            <Suspense fallback={<PageViewSkeleton isDark={isDark} label="Carregando plataforma..." />}>
              <LandingPageView
                onOpenRegister={() => openNewStoreModal()}
                onOpenRegisterWithType={(storeType) => openNewStoreModal(storeType)}
                onOpenLogin={() => setIsLoginModalOpen(true)}
                onSelectStoreAndGoToPublic={handleSelectStoreAndGoToPublic}
                onSelectStoreAndGoToAdmin={handleSelectStoreAndGoToAdmin}
                onGoToMasterAdmin={handleGoToMasterAdmin}
                onOpenDemoAdmin={handleOpenDemoAdmin}
              />
            </Suspense>
          )}

          {viewMode === 'about' && (
            <Suspense fallback={<PageViewSkeleton isDark={isDark} label="Carregando sobre a 3facil..." />}>
              <AboutPageView
                onOpenRegister={() => openNewStoreModal()}
                onBackToHome={handleBackToHome}
              />
            </Suspense>
          )}

          {viewMode === 'master' && currentUser?.role === 'superadmin' && (
            <Suspense fallback={<PanelSkeleton isDark={isDark} />}>
              <MasterPlatformManager
                onSelectStoreAndGoToAdmin={handleSelectStoreAndGoToAdmin}
                onSelectStoreAndGoToPublic={handleSelectStoreAndGoToPublic}
                onOpenNewStoreModal={() => openNewStoreModal()}
              />
            </Suspense>
          )}

          {viewMode === 'admin' && (currentUser || (isDemoAdminMode && isOfficialDemoStore(activeStore))) && (
            <Suspense fallback={<PanelSkeleton isDark={isDark} />}>
              <AdminDashboard
                activeTab={adminTab}
                onTabChange={handleAdminTabChange}
                onOpenNewItemModal={handleOpenNewItem}
                onEditItem={handleEditItem}
                onOpenSettingsModal={() => {
                  if (isDemoAdminMode) return;
                  setIsSettingsModalOpen(true);
                }}
                onOpenNewStoreModal={() => {
                  if (isDemoAdminMode) return;
                  openNewStoreModal();
                }}
                onViewPublicStore={() => {
                  setIsDemoAdminMode(false);
                  if (activeStore?.slug && typeof window !== 'undefined') {
                    window.history.pushState(null, '', `/${activeStore.slug}`);
                  }
                  setViewMode('public');
                }}
                readOnly={isDemoAdminMode}
                lastSavedItemNotice={isDemoAdminMode ? null : lastSavedItemNotice}
                onDismissSavedItemNotice={() => setLastSavedItemNotice(null)}
                onViewSavedItemInStore={(item) => {
                  if (activeStore?.slug && typeof window !== 'undefined') {
                    window.history.pushState(
                      null,
                      '',
                      `/${activeStore.slug}?item=${encodeURIComponent(item.id)}`
                    );
                  }
                  setViewMode('public');
                }}
              />
            </Suspense>
          )}

          {viewMode === 'admin' && isDemoAdminMode && !currentUser && !isOfficialDemoStore(activeStore) && isHydrating && (
            <PanelSkeleton isDark={isDark} />
          )}

          {(viewMode === 'admin' || viewMode === 'master') && !currentUser && !(viewMode === 'admin' && isDemoAdminMode) && (
            <div className={`max-w-md mx-auto my-8 p-8 rounded-3xl border text-center space-y-4 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
            }`}>
              <h2 className="text-lg font-bold">Autenticação Necessária</h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Faça login com o e-mail e senha da sua loja para acessar o painel administrativo.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
                >
                  Entrar no Painel
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenDemoAdmin()}
                  className={`px-4 py-2.5 rounded-xl text-xs font-semibold border transition ${
                    isDark ? 'bg-amber-950/30 border-amber-500/30 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  Ver Painel Demo
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('landing')}
                  className={`px-4 py-2.5 rounded-xl text-xs font-semibold border transition ${
                    isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  Voltar ao Início
                </button>
              </div>
            </div>
          )}

          {viewMode === 'public' && (
            activeStore ? (
              <Suspense fallback={<PageViewSkeleton isDark={isDark} label="Carregando vitrine..." />}>
                <PublicStoreView
                  onOpenAdmin={() => {
                    setIsDemoAdminMode(false);
                    if (currentUser) {
                      if (currentUser.role === 'lojista' && currentUser.storeId) {
                        selectStore(currentUser.storeId);
                      }
                      resolvedInitialUrlRef.current = true;
                      setViewMode('admin');
                    } else {
                      setIsLoginModalOpen(true);
                    }
                  }}
                  onOpenDemoAdmin={(storeId) => handleOpenDemoAdmin(storeId)}
                />
              </Suspense>
            ) : isHydrating ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
                <div className="h-8 w-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
                <span className="text-sm font-medium">Carregando vitrine...</span>
              </div>
            ) : (
              <Suspense fallback={<PageViewSkeleton isDark={isDark} />}>
                <StoreNotFoundView
                  requestedSlug={requestedSlug}
                  onGoToHome={() => {
                    setViewMode('landing');
                    window.history.pushState(null, '', '/');
                  }}
                  onSelectStore={(id) => {
                    handleSelectStoreAndGoToPublic(id);
                  }}
                />
              </Suspense>
            )
          )}
        </ErrorBoundary>
      </main>

      {/* Rodapé Oficial da Plataforma SaaS 3facil.com */}
      <footer className={`border-t py-6 text-xs transition-colors ${
        isDark 
          ? 'border-slate-800/80 bg-slate-950 text-slate-400' 
          : 'border-slate-200 bg-white text-slate-600'
      }`}>
        <div className="max-w-7xl mx-auto px-4 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <BrandLogo className="h-5 w-5" alt="3facil.com" />
              <span className={`font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>3facil.com SaaS</span>
              <span>—</span>
              <span>Plataforma de Gestão de Lojas, Catálogos Digitais e Assinaturas (R$ 30,00/mês)</span>
            </div>
            <div>
              Finalize orçamentos, contratos e propostas direto no <strong className="text-emerald-500 font-semibold">WhatsApp</strong> e <strong className="text-blue-500 font-semibold">E-mail</strong>
            </div>
          </div>

          {/* Selos de Tecnologias Empregadas e Formação de Governança */}
          <div className={`pt-3 border-t flex flex-wrap items-center justify-center sm:justify-between gap-2.5 ${
            isDark ? 'border-slate-800/60' : 'border-slate-100'
          }`}>
            <div className="text-[11px] text-slate-400 font-medium">
              Infraestrutura Cloud & Engenharia com Governança de TI:
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <Cloud className="h-3 w-3 text-red-500" />
                Oracle Cloud (OCI)
              </span>

              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <Server className="h-3 w-3 text-emerald-500" />
                Node.js
              </span>

              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <Boxes className="h-3 w-3 text-blue-500" />
                Docker
              </span>

              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <Database className="h-3 w-3 text-indigo-400" />
                PostgreSQL
              </span>

              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <Award className="h-3 w-3 text-purple-400" />
                ITIL® 4
              </span>

              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <FileCheck2 className="h-3 w-3 text-teal-400" />
                ISO/IEC 20000
              </span>
            </div>
          </div>

          {/* Links Legais e Copyright */}
          <div className={`pt-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] ${
            isDark ? 'border-slate-800/40 text-slate-500' : 'border-slate-100 text-slate-500'
          }`}>
            <div>
              © 2026 <strong>3facil.com</strong> • Todos os direitos reservados • Suporte: <a href="mailto:site3facil@gmail.com" className="hover:underline text-blue-500">site3facil@gmail.com</a>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 font-medium">
              <a
                href="/sobre"
                onClick={(e) => {
                  e.preventDefault();
                  handleGoToAbout();
                }}
                className="hover:text-blue-500 transition"
              >
                Sobre
              </a>
              <span>•</span>
              <button
                type="button"
                onClick={() => {
                  setLegalModalTab('terms');
                  setIsLegalModalOpen(true);
                }}
                className="hover:text-blue-500 transition"
              >
                Termos de Uso
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => {
                  setLegalModalTab('privacy');
                  setIsLegalModalOpen(true);
                }}
                className="hover:text-emerald-500 transition"
              >
                Privacidade & LGPD
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Modais Administrativos e de Autenticação (carregados sob demanda ao abrir) */}
      {isItemModalOpen && activeStore && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Carregando formulário..." />}>
          <ItemFormModal
            isOpen={isItemModalOpen}
            onClose={() => setIsItemModalOpen(false)}
            itemToEdit={itemToEdit}
            store={activeStore}
            onItemSaved={(savedItem, isEdit) => {
              setLastSavedItemNotice({ item: savedItem, isEdit });
            }}
          />
        </Suspense>
      )}

      {isNewStoreModalOpen && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Carregando cadastro de loja..." />}>
          <StoreCreatorModal
            isOpen={isNewStoreModalOpen}
            initialType={initialNewStoreType}
            onClose={() => setIsNewStoreModalOpen(false)}
          />
        </Suspense>
      )}

      {isSettingsModalOpen && activeStore && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Carregando configurações..." />}>
          <StoreSettingsModal
            isOpen={isSettingsModalOpen}
            onClose={() => setIsSettingsModalOpen(false)}
            store={activeStore}
          />
        </Suspense>
      )}

      {isLoginModalOpen && (
        <Suspense fallback={<ModalSkeleton isDark={isDark} label="Carregando login..." />}>
          <LoginModal
            isOpen={isLoginModalOpen}
            onClose={() => setIsLoginModalOpen(false)}
            onSelectStoreAndGoToAdmin={(storeId) => {
              selectStore(storeId);
              setViewMode('admin');
            }}
            onGoToMasterAdmin={() => setViewMode('master')}
            onOpenRegister={() => {
              setIsLoginModalOpen(false);
              openNewStoreModal();
            }}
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

export function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <MainApp />
      </StoreProvider>
    </ErrorBoundary>
  );
}
export default App;

