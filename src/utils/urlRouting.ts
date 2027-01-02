import { StoreType } from '../types/store';

export const RESERVED_ROUTE_SEGMENTS = new Set([
  'admin',
  'painel',
  'painel-demo',
  'master',
  'landing',
  'login',
  'api',
  'assets',
  'uploads',
  'sitemap.xml',
  'robots.txt',
  'sobre',
]);

export function sanitizeStoreSlug(raw: string, maxLength = 30): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, maxLength);
}

export function isReservedStoreSlug(slug: string): boolean {
  return RESERVED_ROUTE_SEGMENTS.has((slug || '').toLowerCase().trim());
}

export type AdminPanelTab = 'items' | 'leads' | 'settings' | 'backup';

export interface ParsedAppUrl {
  pathSlug: string;
  queryStoreSlug: string;
  queryStoreId: string;
  requestedSlug: string;
  isAdminRoute: boolean;
  isDemoAdminRoute: boolean;
  isMasterRoute: boolean;
  isAboutRoute: boolean;
  adminTab?: AdminPanelTab;
  resetToken: string | null;
}

export function parseAdminTabParam(raw?: string | null): AdminPanelTab | undefined {
  const val = (raw || '').toLowerCase().trim();
  if (val === 'leads' || val === 'crm') return 'leads';
  if (val === 'settings' || val === 'config' || val === 'configuracoes') return 'settings';
  if (val === 'backup') return 'backup';
  if (val === 'items' || val === 'anuncios') return 'items';
  return undefined;
}

export function parseAppUrl(
  pathname: string = typeof window !== 'undefined' ? window.location.pathname : '/',
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): ParsedAppUrl {
  const pathSlug = (pathname || '')
    .replace(/^\/+/, '')
    .split('/')[0]
    ?.toLowerCase()
    .trim() || '';

  const params = new URLSearchParams(search || '');
  const queryStoreSlug = (params.get('loja') || '').toLowerCase().trim();
  const queryStoreId = (params.get('store') || '').trim();
  const isAdminParam = params.get('admin') === 'true';
  const isDemoParam = params.get('demo') === 'true';
  const adminTab = parseAdminTabParam(params.get('tab') || params.get('aba'));

  const isPathAdmin = pathSlug === 'admin' || pathSlug === 'painel';
  const isPathDemoAdmin = pathSlug === 'painel-demo';
  const isMasterRoute = pathSlug === 'master';
  const isAboutRoute = pathSlug === 'sobre';
  const isDemoAdminRoute = isPathDemoAdmin || ((isPathAdmin || isAdminParam) && isDemoParam);
  const isAdminRoute = isPathAdmin || isAdminParam || isPathDemoAdmin;

  const pathPublicSlug =
    pathSlug && !RESERVED_ROUTE_SEGMENTS.has(pathSlug) ? pathSlug : '';

  const requestedSlug = queryStoreSlug || pathPublicSlug;

  const resetToken =
    params.get('reset-token') ||
    (params.get('reset') === 'true' ? params.get('token') : null);

  return {
    pathSlug,
    queryStoreSlug,
    queryStoreId,
    requestedSlug,
    isAdminRoute,
    isDemoAdminRoute,
    isMasterRoute,
    isAboutRoute,
    adminTab,
    resetToken,
  };
}

export function normalizeClientStoreType(rawType?: string | null): StoreType {
  const val = (rawType || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  const map: Record<string, StoreType> = {
    veiculo: 'veiculo',
    veiculos: 'veiculo',
    auto: 'veiculo',
    autos: 'veiculo',
    imovel: 'imovel',
    imoveis: 'imovel',
    produto: 'produto',
    produtos: 'produto',
    servico: 'servico',
    servicos: 'servico',
    service: 'servico',
    services: 'servico',
  };
  return map[val] || 'produto';
}
