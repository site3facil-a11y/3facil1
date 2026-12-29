import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getBelemTodayYmd } from '../../utils/billing.js';
import { isOfficialDemoStore } from '../../utils/demoMode.js';

export type TrackedAnalyticsEvent = 'visita_vitrine' | 'abertura_anuncio';

interface StoreAnalyticsEntry {
  visitsByDay: Record<string, number>;
  items: Record<
    string,
    {
      byDay: Record<string, number>;
      lastOpenedAt: string;
    }
  >;
}

interface AnalyticsStorageShape {
  stores: Record<string, StoreAnalyticsEntry>;
}

const DATA_DIR = path.join(process.cwd(), 'database_storage');
const ANALYTICS_FILE = path.join(DATA_DIR, 'store_analytics_events.json');
const MAX_RETENTION_DAYS = 90;
const DEDUP_TTL_MS = 30 * 60 * 1000; // 30 minutos
const DEDUP_MAX_ENTRIES = 10_000;

const BOT_USER_AGENT_PATTERN =
  /\b(bot|crawler|spider|slurp|mediapartners|adsbot|googlebot|bingbot|bingpreview|baiduspider|yandex|duckduckbot|sogou|exabot|facebot|facebookexternalhit|whatsapp|telegrambot|twitterbot|discordbot|linkedinbot|slackbot|applebot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|headlesschrome|phantomjs|puppeteer|playwright|selenium|cypress|curl|wget|python-requests|python-urllib|axios|node-fetch|undici|go-http-client|java\/|okhttp|libwww-perl|scrapy|httpclient|postmanruntime|insomnia)\b/i;

const dedupCache = new Map<string, number>();

export function resetItemAnalyticsDedupForTests(): void {
  dedupCache.clear();
}

export function isLikelyBotUserAgent(userAgent?: string | null): boolean {
  const ua = String(userAgent || '').trim();
  if (!ua || ua.length < 10) return true;
  return BOT_USER_AGENT_PATTERN.test(ua);
}

function ensureDataDir(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // Mantém execução segura mesmo se diretório já existir
  }
}

function readStorage(): AnalyticsStorageShape {
  ensureDataDir();
  try {
    if (fs.existsSync(ANALYTICS_FILE)) {
      const content = fs.readFileSync(ANALYTICS_FILE, 'utf-8');
      if (content && content.trim()) {
        const parsed = JSON.parse(content);
        if (parsed && typeof parsed === 'object' && parsed.stores && typeof parsed.stores === 'object') {
          return parsed as AnalyticsStorageShape;
        }
      }
    }
  } catch (err: any) {
    console.warn('[ItemAnalyticsService] Erro ao ler store_analytics_events.json:', String(err?.message || 'erro').slice(0, 120));
  }
  return { stores: {} };
}

function writeStorage(data: AnalyticsStorageShape): boolean {
  ensureDataDir();
  try {
    const tempPath = `${ANALYTICS_FILE}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, ANALYTICS_FILE);
    return true;
  } catch {
    try {
      fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(data, null, 2), 'utf-8');
      return true;
    } catch {
      return false;
    }
  }
}

function pruneOldDays(dayMap: Record<string, number>, minYmd: string): Record<string, number> {
  const clean: Record<string, number> = {};
  for (const [day, count] of Object.entries(dayMap)) {
    if (day >= minYmd && Number.isFinite(count) && count > 0) {
      clean[day] = Math.round(count);
    }
  }
  return clean;
}

function getDateDaysAgoYmd(daysAgo: number, now: Date): string {
  const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  return getBelemTodayYmd(d);
}

function cleanupDedupCache(nowMs: number): void {
  if (dedupCache.size < DEDUP_MAX_ENTRIES) return;
  for (const [key, expiresAt] of dedupCache.entries()) {
    if (expiresAt <= nowMs) {
      dedupCache.delete(key);
    }
  }
  if (dedupCache.size >= DEDUP_MAX_ENTRIES) {
    const overflow = dedupCache.size - Math.floor(DEDUP_MAX_ENTRIES * 0.7);
    let removed = 0;
    for (const key of dedupCache.keys()) {
      dedupCache.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

function isDuplicateEvent(params: {
  ip?: string | null;
  userAgent?: string | null;
  storeId: string;
  event: TrackedAnalyticsEvent;
  itemId?: string | null;
  nowMs: number;
}): boolean {
  const rawKey = `${params.ip || 'anon'}|${params.userAgent || ''}|${params.storeId}|${params.event}|${params.itemId || ''}`;
  const hash = crypto.createHash('sha256').update(rawKey).digest('hex');

  const existingExpiry = dedupCache.get(hash);
  if (existingExpiry && existingExpiry > params.nowMs) {
    return true;
  }

  cleanupDedupCache(params.nowMs);
  dedupCache.set(hash, params.nowMs + DEDUP_TTL_MS);
  return false;
}

export function recordPublicAnalyticsEvent(params: {
  store: { id: string; slug?: string | null };
  event: TrackedAnalyticsEvent;
  itemId?: string | null;
  userAgent?: string | null;
  ip?: string | null;
  now?: Date;
}): { recorded: boolean; reason?: 'demo_store' | 'bot_ignored' | 'duplicate_ignored' | 'invalid_item' | 'write_failed' } {
  const now = params.now || new Date();
  const nowMs = now.getTime();

  if (isOfficialDemoStore(params.store)) {
    return { recorded: false, reason: 'demo_store' };
  }

  if (isLikelyBotUserAgent(params.userAgent)) {
    return { recorded: false, reason: 'bot_ignored' };
  }

  const cleanItemId = params.itemId ? String(params.itemId).trim() : '';
  if (params.event === 'abertura_anuncio' && !cleanItemId) {
    return { recorded: false, reason: 'invalid_item' };
  }

  if (
    isDuplicateEvent({
      ip: params.ip,
      userAgent: params.userAgent,
      storeId: params.store.id,
      event: params.event,
      itemId: params.event === 'abertura_anuncio' ? cleanItemId : '',
      nowMs,
    })
  ) {
    return { recorded: false, reason: 'duplicate_ignored' };
  }

  const todayYmd = getBelemTodayYmd(now);
  const minRetainedYmd = getDateDaysAgoYmd(MAX_RETENTION_DAYS, now);

  const storage = readStorage();
  const entry: StoreAnalyticsEntry = storage.stores[params.store.id] || {
    visitsByDay: {},
    items: {},
  };

  entry.visitsByDay = pruneOldDays(entry.visitsByDay || {}, minRetainedYmd);
  entry.items = entry.items && typeof entry.items === 'object' ? entry.items : {};

  if (params.event === 'visita_vitrine') {
    entry.visitsByDay[todayYmd] = (entry.visitsByDay[todayYmd] || 0) + 1;
  } else {
    const existingItem = entry.items[cleanItemId] || { byDay: {}, lastOpenedAt: now.toISOString() };
    const prunedByDay = pruneOldDays(existingItem.byDay || {}, minRetainedYmd);
    prunedByDay[todayYmd] = (prunedByDay[todayYmd] || 0) + 1;
    entry.items[cleanItemId] = {
      byDay: prunedByDay,
      lastOpenedAt: now.toISOString(),
    };
  }

  storage.stores[params.store.id] = entry;
  const ok = writeStorage(storage);
  if (!ok) {
    return { recorded: false, reason: 'write_failed' };
  }
  return { recorded: true };
}

export interface StoredStoreAnalyticsSummary {
  periodLabel: string;
  days: number;
  totalVisits: number;
  totalOpens: number;
  opensByItemId: Record<string, number>;
  lastOpenedAtByItemId: Record<string, string | null>;
}

export function getStoreItemAnalytics(
  storeId: string,
  days = 30,
  now = new Date()
): StoredStoreAnalyticsSummary {
  const safeDays = [7, 30, 90].includes(days) ? days : 30;
  const startYmd = getDateDaysAgoYmd(safeDays - 1, now);
  const storage = readStorage();
  const entry = storage.stores[storeId];

  if (!entry) {
    return {
      periodLabel: `Últimos ${safeDays} dias`,
      days: safeDays,
      totalVisits: 0,
      totalOpens: 0,
      opensByItemId: {},
      lastOpenedAtByItemId: {},
    };
  }

  let totalVisits = 0;
  for (const [day, count] of Object.entries(entry.visitsByDay || {})) {
    if (day >= startYmd && Number.isFinite(count) && count > 0) {
      totalVisits += Math.round(count);
    }
  }

  let totalOpens = 0;
  const opensByItemId: Record<string, number> = {};
  const lastOpenedAtByItemId: Record<string, string | null> = {};

  for (const [itemId, itemStats] of Object.entries(entry.items || {})) {
    let itemTotal = 0;
    for (const [day, count] of Object.entries(itemStats?.byDay || {})) {
      if (day >= startYmd && Number.isFinite(count) && count > 0) {
        itemTotal += Math.round(count);
      }
    }
    if (itemTotal > 0) {
      opensByItemId[itemId] = itemTotal;
      lastOpenedAtByItemId[itemId] = itemStats?.lastOpenedAt || null;
      totalOpens += itemTotal;
    }
  }

  return {
    periodLabel: `Últimos ${safeDays} dias`,
    days: safeDays,
    totalVisits,
    totalOpens,
    opensByItemId,
    lastOpenedAtByItemId,
  };
}
