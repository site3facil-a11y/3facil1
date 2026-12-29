import type { StoreType } from '../types/store';

export const GA_MEASUREMENT_ID = 'G-5DCJ7XL5K5';

export type TrafficOrigin =
  | 'google'
  | 'facebook'
  | 'instagram'
  | 'whatsapp'
  | 'direto'
  | 'outro';

const TRAFFIC_ORIGIN_STORAGE_KEY = '3facil_traffic_origin_v1';

const ALLOWED_EVENT_KEYS = new Set([
  'loja',
  'segmento',
  'origem',
  'acao',
  'tipo_proposta',
  'formato_arte',
  'anuncio',
]);

const SERVER_EVENT_DEDUP_KEY_PREFIX = '3facil_evt_dedup_v1:';
const SERVER_EVENT_DEDUP_TTL_MS = 30 * 60 * 1000;
const CLIENT_BOT_UA_PATTERN =
  /\b(bot|crawler|spider|slurp|googlebot|bingbot|facebookexternalhit|whatsapp|telegrambot|twitterbot|discordbot|linkedinbot|headlesschrome|phantomjs|puppeteer|playwright|selenium|lighthouse|pagespeed|curl|wget)\b/i;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let inMemoryOrigin: TrafficOrigin | null = null;

function safeHostname(rawReferrer: string): string {
  if (!rawReferrer) return '';
  try {
    return new URL(rawReferrer).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function classifyOriginFromSignals(search: string, referrer: string): {
  origin: TrafficOrigin;
  explicit: boolean;
} {
  const params = new URLSearchParams(search || '');
  const utmSource = (params.get('utm_source') || params.get('origem') || params.get('ref') || '')
    .trim()
    .toLowerCase();
  const hasGclid = params.has('gclid') || params.has('gbraid') || params.has('wbraid');
  const hasFbclid = params.has('fbclid');
  const host = safeHostname(referrer);

  if (
    hasGclid ||
    utmSource.includes('google') ||
    /(^|\.)google\./.test(host)
  ) {
    return { origin: 'google', explicit: true };
  }

  if (
    utmSource.includes('instagram') ||
    utmSource === 'ig' ||
    utmSource.includes('insta') ||
    /(^|\.)instagram\.com$/.test(host) ||
    host === 'l.instagram.com'
  ) {
    return { origin: 'instagram', explicit: true };
  }

  if (
    utmSource.includes('whatsapp') ||
    utmSource === 'wpp' ||
    utmSource === 'wa' ||
    /(^|\.)whatsapp\.com$/.test(host) ||
    host === 'wa.me'
  ) {
    return { origin: 'whatsapp', explicit: true };
  }

  if (
    hasFbclid ||
    utmSource.includes('facebook') ||
    utmSource === 'fb' ||
    utmSource.includes('meta') ||
    /(^|\.)facebook\.com$/.test(host) ||
    host === 'fb.com' ||
    host === 'fb.watch'
  ) {
    return { origin: 'facebook', explicit: true };
  }

  if (utmSource) {
    return { origin: 'outro', explicit: true };
  }

  if (host) {
    if (typeof window !== 'undefined' && host === window.location.hostname.toLowerCase()) {
      return { origin: 'direto', explicit: false };
    }
    return { origin: 'outro', explicit: true };
  }

  return { origin: 'direto', explicit: false };
}

export function detectTrafficOrigin(search?: string, referrer?: string): TrafficOrigin {
  const effectiveSearch =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
      ? window.location.search
      : '';
  const effectiveReferrer =
    referrer !== undefined
      ? referrer
      : typeof document !== 'undefined'
      ? document.referrer
      : '';

  return classifyOriginFromSignals(effectiveSearch, effectiveReferrer).origin;
}

export function captureInitialTrafficOrigin(): TrafficOrigin {
  if (typeof window === 'undefined') return 'direto';

  const current = classifyOriginFromSignals(
    window.location.search,
    typeof document !== 'undefined' ? document.referrer : ''
  );

  // Se houver sinal explícito na URL/referrer atual, ele vence e atualiza a sessão
  if (current.explicit) {
    inMemoryOrigin = current.origin;
    try {
      window.sessionStorage.setItem(TRAFFIC_ORIGIN_STORAGE_KEY, current.origin);
    } catch {}
    return current.origin;
  }

  // Caso contrário, reaproveita origem já capturada na sessão
  if (inMemoryOrigin) return inMemoryOrigin;

  try {
    const saved = window.sessionStorage.getItem(TRAFFIC_ORIGIN_STORAGE_KEY) as TrafficOrigin | null;
    if (
      saved === 'google' ||
      saved === 'facebook' ||
      saved === 'instagram' ||
      saved === 'whatsapp' ||
      saved === 'direto' ||
      saved === 'outro'
    ) {
      inMemoryOrigin = saved;
      return saved;
    }
  } catch {}

  inMemoryOrigin = 'direto';
  try {
    window.sessionStorage.setItem(TRAFFIC_ORIGIN_STORAGE_KEY, 'direto');
  } catch {}
  return 'direto';
}

export function getTrafficOrigin(): TrafficOrigin {
  if (inMemoryOrigin) return inMemoryOrigin;
  return captureInitialTrafficOrigin();
}

export function resetAnalyticsSessionForTests(): void {
  inMemoryOrigin = null;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(TRAFFIC_ORIGIN_STORAGE_KEY);
    } catch {}
  }
}

function sanitizeParamValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  // Bloqueia e-mails e sequências numéricas longas (ex.: telefone/CPF) por segurança
  if (trimmed.includes('@')) return undefined;
  if (/\d{8,}/.test(trimmed.replace(/[^\d]/g, ''))) return undefined;
  return trimmed.slice(0, 64);
}

function sanitizeItemIdValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(trimmed)) return undefined;
  // Bloqueia sequências puramente numéricas longas (ex.: telefone/CPF)
  if (/^\d{8,}$/.test(trimmed)) return undefined;
  return trimmed;
}

function sanitizeEventParams(raw: Record<string, unknown>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!ALLOWED_EVENT_KEYS.has(key)) continue;
    const sanitized = key === 'anuncio' ? sanitizeItemIdValue(value) : sanitizeParamValue(value);
    if (sanitized !== undefined) {
      clean[key] = sanitized;
    }
  }
  return clean;
}

export function isLikelyBotClient(): boolean {
  if (typeof navigator === 'undefined') return true;
  if ((navigator as { webdriver?: boolean }).webdriver === true) return true;
  const ua = typeof navigator.userAgent === 'string' ? navigator.userAgent : '';
  if (ua && CLIENT_BOT_UA_PATTERN.test(ua)) return true;
  return false;
}

function shouldSendServerEvent(dedupKey: string): boolean {
  if (typeof window === 'undefined') return false;
  const storageKey = `${SERVER_EVENT_DEDUP_KEY_PREFIX}${dedupKey}`;
  const now = Date.now();
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const ts = raw ? Number(raw) : 0;
    if (Number.isFinite(ts) && ts > 0 && now - ts < SERVER_EVENT_DEDUP_TTL_MS) {
      return false;
    }
    window.sessionStorage.setItem(storageKey, String(now));
  } catch {
    // Mesmo sem sessionStorage, permite enviar uma vez; servidor também deduplica
  }
  return true;
}

export function recordServerAnalyticsEvent(params: {
  event: 'visita_vitrine' | 'abertura_anuncio';
  storeSlug: string;
  itemId?: string;
}): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  if (isLikelyBotClient()) return;

  const storeSlug = params.storeSlug.trim().toLowerCase();
  if (!storeSlug) return;

  const cleanItemId = params.event === 'abertura_anuncio' ? sanitizeItemIdValue(params.itemId) : undefined;
  if (params.event === 'abertura_anuncio' && !cleanItemId) return;

  const dedupKey = `${params.event}:${storeSlug}:${cleanItemId || ''}`;
  if (!shouldSendServerEvent(dedupKey)) return;

  const payload =
    params.event === 'abertura_anuncio'
      ? { event: params.event, storeSlug, itemId: cleanItemId }
      : { event: params.event, storeSlug };

  try {
    void fetch('/api/public/analytics-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Nunca interrompe a experiência da vitrine
  }
}

export function sendAnalyticsEvent(
  eventName: string,
  params: Record<string, unknown>
): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }
  const safeParams = sanitizeEventParams(params);
  window.gtag('event', eventName, safeParams);
}

export function trackStoreVisit(params: {
  loja: string;
  segmento: StoreType;
  origem?: TrafficOrigin;
}): void {
  sendAnalyticsEvent('visita_vitrine', {
    loja: params.loja,
    segmento: params.segmento,
    origem: params.origem ?? getTrafficOrigin(),
    acao: 'visita_vitrine',
  });
}

export function trackItemOpen(params: {
  loja: string;
  segmento: StoreType;
  anuncio?: string;
  origem?: TrafficOrigin;
}): void {
  sendAnalyticsEvent('abertura_anuncio', {
    loja: params.loja,
    segmento: params.segmento,
    origem: params.origem ?? getTrafficOrigin(),
    acao: 'abertura_anuncio',
    ...(params.anuncio ? { anuncio: params.anuncio } : {}),
  });
}

export function trackProposalClick(params: {
  loja: string;
  segmento: StoreType;
  tipo_proposta: 'proposta_formal' | 'pedido' | 'agendamento' | 'whatsapp';
  origem?: TrafficOrigin;
}): void {
  sendAnalyticsEvent('clique_enviar_proposta', {
    loja: params.loja,
    segmento: params.segmento,
    origem: params.origem ?? getTrafficOrigin(),
    tipo_proposta: params.tipo_proposta,
    acao: 'clique_enviar_proposta',
  });
}

export function trackProposalSent(params: {
  loja: string;
  segmento: StoreType;
  tipo_proposta: 'proposta_formal' | 'pedido' | 'agendamento' | 'whatsapp';
  origem?: TrafficOrigin;
}): void {
  sendAnalyticsEvent('proposta_enviada', {
    loja: params.loja,
    segmento: params.segmento,
    origem: params.origem ?? getTrafficOrigin(),
    tipo_proposta: params.tipo_proposta,
    acao: 'proposta_enviada',
  });
}

export function trackSignupStart(params: {
  segmento: StoreType;
  origem?: TrafficOrigin;
}): void {
  sendAnalyticsEvent('inicio_cadastro_degustacao', {
    segmento: params.segmento,
    origem: params.origem ?? getTrafficOrigin(),
    acao: 'inicio_cadastro_degustacao',
  });
}

export function trackSignupComplete(params: {
  loja: string;
  segmento: StoreType;
  origem?: TrafficOrigin;
}): void {
  sendAnalyticsEvent('cadastro_concluido', {
    loja: params.loja,
    segmento: params.segmento,
    origem: params.origem ?? getTrafficOrigin(),
    acao: 'cadastro_concluido',
  });
}

export function trackStatusCardGenerated(params: {
  loja: string;
  segmento: StoreType;
  formato_arte: string;
}): void {
  sendAnalyticsEvent('geracao_arte_status', {
    loja: params.loja,
    segmento: params.segmento,
    formato_arte: params.formato_arte,
    acao: 'geracao_arte_status',
  });
}
