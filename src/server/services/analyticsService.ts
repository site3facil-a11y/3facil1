import crypto from 'crypto';
import { getFirebaseServiceAccount } from './pushNotificationService.js';

const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GA_READONLY_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const GA_DATA_API_BASE = 'https://analyticsdata.googleapis.com/v1beta';
const REQUEST_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const DEFAULT_PERIOD_DAYS = 30;

export interface Ga4ServiceAccount {
  clientEmail: string;
  privateKey: string;
}

export interface StoreAnalyticsVisitsResult {
  configured: boolean;
  storeSlug: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  visits: number | null;
  source: 'ga4_event' | 'ga4_pageview' | 'none';
  reason?: string;
}

interface CachedAccessToken {
  cacheKey: string;
  accessToken: string;
  expiresAtMs: number;
}

interface CachedStoreVisits {
  expiresAtMs: number;
  data: StoreAnalyticsVisitsResult;
}

let cachedToken: CachedAccessToken | null = null;
const visitsCache = new Map<string, CachedStoreVisits>();

export function resetAnalyticsCacheForTesting(): void {
  cachedToken = null;
  visitsCache.clear();
}

function getPeriodRange(days = DEFAULT_PERIOD_DAYS): {
  startDate: string;
  endDate: string;
  periodLabel: string;
} {
  return {
    startDate: `${days}daysAgo`,
    endDate: 'today',
    periodLabel: `Últimos ${days} dias`,
  };
}

function parseServiceAccountJson(raw: string): Ga4ServiceAccount | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let jsonStr = trimmed;
  if (!trimmed.startsWith('{')) {
    try {
      jsonStr = Buffer.from(trimmed, 'base64').toString('utf-8').trim();
    } catch {
      return null;
    }
  }

  try {
    const parsed = JSON.parse(jsonStr);
    const clientEmail = typeof parsed?.client_email === 'string' ? parsed.client_email.trim() : '';
    const privateKeyRaw = typeof parsed?.private_key === 'string' ? parsed.private_key : '';
    const privateKey = privateKeyRaw.replace(/\\n/g, '\n').trim();
    if (!clientEmail || !privateKey) return null;
    return { clientEmail, privateKey };
  } catch {
    return null;
  }
}

export function getGa4Config(): { propertyId: string; account: Ga4ServiceAccount } | { error: string } {
  const rawPropertyId = process.env.GA4_PROPERTY_ID?.trim() || '';
  const propertyId = rawPropertyId.replace(/^properties\//i, '').trim();

  if (!propertyId || !/^\d+$/.test(propertyId)) {
    return { error: 'GA4_PROPERTY_ID não configurado no servidor.' };
  }

  const rawGaEnv = process.env.GA4_SERVICE_ACCOUNT_JSON?.trim();
  if (rawGaEnv) {
    const parsed = parseServiceAccountJson(rawGaEnv);
    if (parsed) {
      return { propertyId, account: parsed };
    }
    return { error: 'GA4_SERVICE_ACCOUNT_JSON inválido ou malformado.' };
  }

  const firebaseFallback = getFirebaseServiceAccount();
  if (firebaseFallback) {
    return {
      propertyId,
      account: {
        clientEmail: firebaseFallback.clientEmail,
        privateKey: firebaseFallback.privateKey,
      },
    };
  }

  return { error: 'Credenciais de leitura do Google Analytics não configuradas.' };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function createSignedJwt(account: Ga4ServiceAccount): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: account.clientEmail,
      scope: GA_READONLY_SCOPE,
      aud: OAUTH_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(account.privateKey));
  return `${signingInput}.${signature}`;
}

async function getAccessToken(account: Ga4ServiceAccount): Promise<string> {
  const cacheKey = `${account.clientEmail}`;
  if (cachedToken && cachedToken.cacheKey === cacheKey && cachedToken.expiresAtMs > Date.now() + 60_000) {
    return cachedToken.accessToken;
  }

  const assertion = createSignedJwt(account);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
    } | null;

    if (!response.ok || !data?.access_token) {
      throw new Error(`OAuth GA4 recusado (status ${response.status}: ${data?.error || 'sem token'})`);
    }

    const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 3600;
    cachedToken = {
      cacheKey,
      accessToken: data.access_token,
      expiresAtMs: Date.now() + expiresInSec * 1000,
    };

    return data.access_token;
  } finally {
    clearTimeout(timeoutId);
  }
}

function sumFirstMetric(reportJson: any): number {
  const rows = Array.isArray(reportJson?.rows) ? reportJson.rows : [];
  let total = 0;
  for (const row of rows) {
    const rawValue = row?.metricValues?.[0]?.value;
    const parsed = Number(rawValue);
    if (Number.isFinite(parsed) && parsed > 0) {
      total += parsed;
    }
  }
  return Math.round(total);
}

async function runGa4Report(
  propertyId: string,
  accessToken: string,
  body: Record<string, unknown>
): Promise<any> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `${GA_DATA_API_BASE}/properties/${encodeURIComponent(propertyId)}:runReport`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const json = await response.json().catch(() => null);
    if (!response.ok) {
      const status = response.status;
      const errStatus = String(json?.error?.status || 'ERROR').slice(0, 60);
      throw new Error(`GA4 Data API erro (status ${status}: ${errStatus})`);
    }
    return json;
  } finally {
    clearTimeout(timeoutId);
  }
}

function normalizeStoreSlug(slug: string): string {
  return String(slug || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
}

/**
 * Consulta o Google Analytics 4 Data API retornando SOMENTE as visitas
 * da vitrine pertencente ao `storeSlug` informado, para um período nomeado.
 */
export async function fetchStoreVisitsFromGa4(
  storeSlug: string,
  days = DEFAULT_PERIOD_DAYS
): Promise<StoreAnalyticsVisitsResult> {
  const cleanSlug = normalizeStoreSlug(storeSlug);
  const { startDate, endDate, periodLabel } = getPeriodRange(days);

  if (!cleanSlug || !/^[a-z0-9_-]+$/.test(cleanSlug)) {
    return {
      configured: false,
      storeSlug: cleanSlug,
      periodLabel,
      startDate,
      endDate,
      visits: null,
      source: 'none',
      reason: 'Endereço (slug) da loja inválido.',
    };
  }

  const config = getGa4Config();
  if ('error' in config) {
    return {
      configured: false,
      storeSlug: cleanSlug,
      periodLabel,
      startDate,
      endDate,
      visits: null,
      source: 'none',
      reason: config.error,
    };
  }

  const cacheKey = `${config.propertyId}:${cleanSlug}:${days}`;
  const cached = visitsCache.get(cacheKey);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.data;
  }

  try {
    const accessToken = await getAccessToken(config.account);

    // Consulta pagePath exato da vitrine (/slug ou /slug/...) para garantir isolamento por loja
    // sem depender de custom dimension pré-registrada no painel do GA4.
    const exactPath = `/${cleanSlug}`;
    const reportJson = await runGa4Report(config.propertyId, accessToken, {
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: 'pagePath' }],
      metrics: [{ name: 'screenPageViews' }],
      dimensionFilter: {
        orGroup: {
          expressions: [
            {
              filter: {
                fieldName: 'pagePath',
                stringFilter: {
                  matchType: 'EXACT',
                  value: exactPath,
                  caseSensitive: false,
                },
              },
            },
            {
              filter: {
                fieldName: 'pagePath',
                stringFilter: {
                  matchType: 'BEGINS_WITH',
                  value: `${exactPath}/`,
                  caseSensitive: false,
                },
              },
            },
          ],
        },
      },
    });

    const visits = sumFirstMetric(reportJson);
    const result: StoreAnalyticsVisitsResult = {
      configured: true,
      storeSlug: cleanSlug,
      periodLabel,
      startDate,
      endDate,
      visits,
      source: 'ga4_pageview',
    };

    visitsCache.set(cacheKey, {
      expiresAtMs: Date.now() + CACHE_TTL_MS,
      data: result,
    });

    return result;
  } catch (err: any) {
    const safeMsg = String(err?.message || 'falha desconhecida').slice(0, 140);
    console.warn(`[AnalyticsService] Falha ao consultar visitas GA4 para loja "${cleanSlug}": ${safeMsg}`);
    return {
      configured: true,
      storeSlug: cleanSlug,
      periodLabel,
      startDate,
      endDate,
      visits: null,
      source: 'none',
      reason: 'Não foi possível consultar o Google Analytics no momento.',
    };
  }
}
