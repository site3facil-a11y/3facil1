export const OFFICIAL_DEMO_STORE_IDS = new Set([
  'store-veiculos',
  'store-imoveis',
  'store-produtos',
  'store-servicos',
]);

export const OFFICIAL_DEMO_STORE_SLUGS = new Set([
  'autoprime-motors',
  '3facil-imoveis',
  'techzone-eletronicos',
  'studio-arch-design',
]);

export interface DemoStoreLike {
  id?: string | null;
  slug?: string | null;
}

/**
 * Identifica exclusivamente as 4 lojas oficiais de demonstração do 3facil.com:
 * AutoPrime Veículos, Imóveis Certo, TechZone e Studio Arch.
 * Lojas reais de clientes nunca retornam true.
 */
export function isOfficialDemoStore(store?: DemoStoreLike | null): boolean {
  if (!store) return false;
  const id = String(store.id || '').trim().toLowerCase();
  const slug = String(store.slug || '').trim().toLowerCase();
  return OFFICIAL_DEMO_STORE_IDS.has(id) || OFFICIAL_DEMO_STORE_SLUGS.has(slug);
}

/**
 * Classe utilitária padrão para botões/controles desativados em modo demonstração.
 */
export const DEMO_DISABLED_CLASS = 'opacity-50 cursor-not-allowed pointer-events-none';
export const DEMO_DISABLED_BUTTON_CLASS = 'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:hover:opacity-50 disabled:active:scale-100';
export const DEMO_READONLY_TITLE = 'Desativado no modo demonstração somente leitura';
