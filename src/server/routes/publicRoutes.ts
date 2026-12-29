import { Router, Request, Response } from 'express';
import { pool, isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { DEFAULT_PLATFORM_SETTINGS } from '../../data/demoStores.js';
import { StoreItem } from '../../types/store.js';
import { normalizeStoreType, normalizeStateUF } from '../validation/schemas.js';
import { optionalAuthenticateToken } from '../../middlewares/auth.js';
import { storeRepository } from '../repositories/storeRepository.js';
import { sanitizeStoreSlug, isReservedStoreSlug } from '../../utils/urlRouting.js';
import { formatOrderCode, formatPaymentMethodLabel, getOrderStageInfo } from '../../utils/formatters.js';
import { reconcileItems } from '../utils/itemReconciliation.js';
import { analyticsEventLimiter } from '../middlewares/rateLimiters.js';
import { getClientIp } from '../utils/clientIp.js';
import { isOfficialDemoStore } from '../../utils/demoMode.js';
import {
  isLikelyBotUserAgent,
  recordPublicAnalyticsEvent,
  TrackedAnalyticsEvent,
} from '../services/itemAnalyticsService.js';
import { itemRepository } from '../repositories/itemRepository.js';

const router = Router();

const safeJsonParse = <T,>(val: any, fallback: T): T => {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val !== 'string') return val as T;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
};

const safeIsoDate = (val: any, fallback?: string): string | undefined => {
  if (!val) return fallback;
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toISOString();
  } catch {
    return fallback;
  }
};

const formatPublicStore = (s: any) => ({
  id: s.id,
  name: s.name,
  slug: s.slug,
  type: normalizeStoreType(s.type),
  description: s.description || '',
  slogan: s.slogan || '',
  themeColor: s.themeColor || '#2563eb',
  themeColorCustomized: Boolean(s.themeColorCustomized),
  logoUrl: s.logoUrl || null,
  bannerUrl: s.bannerUrl || null,
  whatsapp: s.whatsapp || '',
  phone: s.phone || '',
  city: s.city || '',
  state: normalizeStateUF(s.state),
  address: s.address || '',
  isPublished: s.isPublished !== false,
  features: Array.isArray(s.features) ? s.features : []
});

const mapPgStoreRow = (r: any) => {
  const config = safeJsonParse<Record<string, any>>(r.configuracoes, {});
  return {
    ...config,
    id: r.id,
    name: r.nome,
    slug: r.slug,
    type: normalizeStoreType(r.tipo || config.type),
    description: r.descricao,
    slogan: r.slogan,
    themeColor: r.theme_color,
    logoUrl: r.logo_url,
    bannerUrl: r.banner_url,
    whatsapp: r.whatsapp,
    phone: r.telefone,
    city: r.cidade,
    state: normalizeStateUF(r.estado || config.state),
    address: r.endereco,
    isPublished: r.is_published !== false
  };
};

const mapPgItemRow = (r: any, defaultType: string): StoreItem => {
  const extra = safeJsonParse<Record<string, any>>(r.dados_extras, {});
  const parsedPhotos = safeJsonParse<string[]>(r.fotos, extra.images || []);
  return {
    ...extra,
    id: r.id,
    storeId: r.loja_id,
    title: r.titulo,
    itemType: r.tipo || defaultType,
    price: parseFloat(r.preco ?? r.preco_venda ?? extra.price) || 0,
    promotionalPrice: r.preco_promocional ? parseFloat(r.preco_promocional) : extra.promotionalPrice,
    description: r.descricao || extra.description || '',
    images: Array.isArray(parsedPhotos) ? parsedPhotos : [],
    featured: r.destaque || false,
    status: r.status || 'disponivel',
    brand: r.marca || extra.brand,
    model: r.modelo || extra.model,
    yearFab: r.ano_fabricacao || extra.yearFab,
    yearModel: r.ano_modelo || extra.yearModel,
    propertyType: r.tipo_imovel || extra.propertyType,
    transactionType: r.tipo_transacao || extra.transactionType,
    areaUtil: r.area_util_m2 ? parseFloat(r.area_util_m2) : extra.areaUtil,
    city: r.cidade || extra.city,
    state: r.estado || extra.state,
    category: r.categoria || extra.category,
    createdAt: safeIsoDate(r.created_at, new Date().toISOString())!,
    updatedAt: safeIsoDate(r.updated_at) || extra.updatedAt || safeIsoDate(r.created_at)
  } as unknown as StoreItem;
};

/**
 * GET /api/public/bootstrap
 * Endpoint público estritamente seguro:
 * - Apenas lojas publicadas (isPublished = true)
 * - Campos exclusivamente públicos de loja
 * - Apenas itens disponíveis dessas lojas
 * - ZERO leads (dados pessoais protegidos)
 * - Settings sem chaves Pix ou e-mails administrativos confidenciais
 */
router.get('/bootstrap', async (req: Request, res: Response) => {
  try {
    let rawStores: any[] = [];
    let rawItems: any[] = [];
    let rawSettings: any = null;
    let pgLoaded = false;

    const dbAvailable = await isPostgresAvailable();

    if (dbAvailable) {
      let client: any = null;
      try {
        client = await pool.connect();

        const failedQueries = new Set<string>();
        const safeQuery = (label: string, sql: string, params?: any[]) =>
          client.query(sql, params).catch((qErr: any) => {
            failedQueries.add(label);
            console.error(`[PublicBootstrap] Falha na consulta '${label}':`, sql.slice(0, 60), qErr?.message);
            return { rows: [] as any[] };
          });

        const [storesRes, autosRes, imoveisRes, produtosRes, servicosRes, settingsRes] = await Promise.all([
          client.query('SELECT * FROM usuarios.lojas WHERE is_published IS TRUE OR is_published IS NULL'),
          safeQuery('veiculo', "SELECT * FROM autos.estoque WHERE status != 'inativo'"),
          safeQuery('imovel', "SELECT * FROM imoveis.catalogo WHERE status != 'inativo'"),
          safeQuery('produto', "SELECT * FROM loja.produtos WHERE status != 'inativo'"),
          safeQuery('servico', "SELECT * FROM servicos.catalogo WHERE status != 'inativo'"),
          safeQuery('settings', 'SELECT * FROM usuarios.configuracoes_gerais WHERE chave = $1', ['platform_settings'])
        ]);

        rawStores = storesRes.rows.map(mapPgStoreRow);

        const pgItems = [
          ...autosRes.rows.map((r: any) => mapPgItemRow(r, 'veiculo')),
          ...imoveisRes.rows.map((r: any) => mapPgItemRow(r, 'imovel')),
          ...produtosRes.rows.map((r: any) => mapPgItemRow(r, 'produto')),
          ...servicosRes.rows.map((r: any) => mapPgItemRow(r, 'servico'))
        ];
        const diskItems = diskStorage.getItems().filter(i => (i.status as string) !== 'inativo');
        if (failedQueries.size > 0) {
          console.warn(`[PublicBootstrap] Consultas PG falharam (${Array.from(failedQueries).join(', ')}). Reconciliando com disco.`);
        }
        rawItems = reconcileItems(pgItems, diskItems, { context: 'PublicBootstrap' });

        if (settingsRes.rows.length > 0) {
          rawSettings = safeJsonParse(settingsRes.rows[0].valor, null);
        }

        pgLoaded = true;
      } catch (pgErr: any) {
        console.warn('[PublicBootstrap] Falha ao consultar PostgreSQL, usando disco:', pgErr?.message);
      } finally {
        if (client) client.release();
      }
    }

    if (!pgLoaded) {
      // Fallback em disco
      rawStores = diskStorage.getStores().filter(s => s.isPublished !== false);
      rawItems = diskStorage.getItems().filter(i => (i.status as string) !== 'inativo');
      rawSettings = diskStorage.getSettings();
    }

    // Filtrar apenas lojas publicadas
    const publishedStores = rawStores.filter(s => s.isPublished !== false);
    const publishedStoreIds = new Set(publishedStores.map(s => s.id));

    // Sanitizar rigorosamente campos públicos de lojas (removendo financeiro e contatos do dono)
    const publicStores = publishedStores.map(formatPublicStore);

    // Itens pertencentes exclusivamente a lojas publicadas
    const publicItems = rawItems.filter(i => publishedStoreIds.has(i.storeId));

    // Settings públicas (sem Pix e sem e-mails confidenciais)
    const s = rawSettings || DEFAULT_PLATFORM_SETTINGS;
    const publicSettings = {
      platformName: s.platformName || DEFAULT_PLATFORM_SETTINGS.platformName,
      superAdminName: s.superAdminName || DEFAULT_PLATFORM_SETTINGS.superAdminName,
      defaultTrialDays: s.defaultTrialDays || 7,
      contactEmail: s.contactEmail || 'contato@3facil.com',
      contactPhone: s.contactPhone || s.superAdminPhone || '',
      whatsappSupport: s.whatsappSupport || ''
    };

    res.json({
      stores: publicStores,
      items: publicItems,
      leads: [], // NUNCA inclui leads publicamente
      settings: publicSettings,
      connectedToPostgres: dbAvailable && pgLoaded
    });
  } catch (err: any) {
    console.error('[PublicBootstrap] Erro fatal:', err?.message || err);
    res.status(500).json({
      error: {
        code: 'PUBLIC_BOOTSTRAP_ERROR',
        message: 'Falha ao carregar catálogo público.'
      }
    });
  }
});

/**
 * GET /api/public/store-by-slug/:slug
 * Busca direta de uma loja pelo slug:
 * - Visitantes: retorna apenas se isPublished !== false.
 * - Dono autenticado (lojista com storeId == loja.id) ou superadmin: pode visualizar mesmo se isPublished === false.
 */
router.get('/store-by-slug/:slug', optionalAuthenticateToken, async (req: Request, res: Response) => {
  try {
    const requestedSlug = String(req.params.slug || '').trim().toLowerCase();
    if (!requestedSlug) {
      return res.status(400).json({ error: { code: 'INVALID_SLUG', message: 'Slug inválido.' } });
    }

    let matchedStore: any = null;
    let storeItems: StoreItem[] = [];
    const dbAvailable = await isPostgresAvailable();

    if (dbAvailable) {
      let client: any = null;
      try {
        client = await pool.connect();
        const storeRes = await client.query(
          'SELECT * FROM usuarios.lojas WHERE LOWER(slug) = LOWER($1) LIMIT 1',
          [requestedSlug]
        );
        if (storeRes.rows.length > 0) {
          matchedStore = mapPgStoreRow(storeRes.rows[0]);
          const failedQueries = new Set<string>();
          const safeQuery = (label: string, sql: string, params: any[]) =>
            client.query(sql, params).catch((qErr: any) => {
              failedQueries.add(label);
              console.error(`[PublicStoreBySlug] Falha na consulta '${label}':`, qErr?.message);
              return { rows: [] as any[] };
            });
          const [autosRes, imoveisRes, produtosRes, servicosRes] = await Promise.all([
            safeQuery('veiculo', "SELECT * FROM autos.estoque WHERE loja_id = $1 AND status != 'inativo'", [matchedStore.id]),
            safeQuery('imovel', "SELECT * FROM imoveis.catalogo WHERE loja_id = $1 AND status != 'inativo'", [matchedStore.id]),
            safeQuery('produto', "SELECT * FROM loja.produtos WHERE loja_id = $1 AND status != 'inativo'", [matchedStore.id]),
            safeQuery('servico', "SELECT * FROM servicos.catalogo WHERE loja_id = $1 AND status != 'inativo'", [matchedStore.id])
          ]);
          const pgItems = [
            ...autosRes.rows.map((r: any) => mapPgItemRow(r, 'veiculo')),
            ...imoveisRes.rows.map((r: any) => mapPgItemRow(r, 'imovel')),
            ...produtosRes.rows.map((r: any) => mapPgItemRow(r, 'produto')),
            ...servicosRes.rows.map((r: any) => mapPgItemRow(r, 'servico'))
          ];
          const diskItems = diskStorage
            .getItems()
            .filter(i => i.storeId === matchedStore.id && (i.status as string) !== 'inativo');
          if (failedQueries.size > 0) {
            console.warn(`[PublicStoreBySlug] Consultas PG falharam (${Array.from(failedQueries).join(', ')}). Reconciliando com disco.`);
          }
          storeItems = reconcileItems(pgItems, diskItems, { context: 'PublicStoreBySlug' });
        }
      } catch (pgErr: any) {
        console.warn('[PublicStoreBySlug] Falha ao consultar PG, tentando disco:', pgErr?.message);
      } finally {
        if (client) client.release();
      }
    }

    if (!matchedStore) {
      const diskMatch = diskStorage.getStores().find(s => s.slug?.toLowerCase() === requestedSlug);
      if (diskMatch) {
        matchedStore = diskMatch;
        storeItems = diskStorage
          .getItems()
          .filter(i => i.storeId === diskMatch.id && (i.status as string) !== 'inativo');
      }
    }

    if (!matchedStore) {
      return res.status(404).json({ error: { code: 'STORE_NOT_FOUND', message: 'Loja não encontrada.' } });
    }

    const isPublished = matchedStore.isPublished !== false;
    const isOwnerOrAdmin =
      req.user?.role === 'superadmin' ||
      (req.user?.role === 'lojista' && req.user?.storeId === matchedStore.id);

    if (!isPublished && !isOwnerOrAdmin) {
      return res.status(404).json({
        error: { code: 'STORE_NOT_PUBLISHED', message: 'Esta loja ainda não foi publicada.' }
      });
    }

    res.json({
      store: formatPublicStore(matchedStore),
      items: storeItems
    });
  } catch (err: any) {
    console.error('[PublicStoreBySlug] Erro inesperado:', err?.message || err);
    res.status(500).json({
      error: { code: 'STORE_LOOKUP_ERROR', message: 'Erro ao buscar loja.' }
    });
  }
});

/**
 * GET /api/public/check-slug/:slug
 * Verifica se o endereço curto desejado (3facil.com/nome_da_loja) segue as regras e está disponível
 */
router.get('/check-slug/:slug', async (req: Request, res: Response) => {
  try {
    const raw = String(req.params.slug || '');
    const cleaned = sanitizeStoreSlug(raw, 30);

    if (cleaned.length < 3) {
      return res.json({
        available: false,
        slug: cleaned,
        reason: 'Mínimo de 3 caracteres (sem espaços).'
      });
    }

    if (isReservedStoreSlug(cleaned)) {
      return res.json({
        available: false,
        slug: cleaned,
        reason: 'Endereço reservado pela plataforma.'
      });
    }

    const diskTaken = diskStorage.getStores().some(s => (s.slug || '').toLowerCase() === cleaned);
    let pgTaken = false;
    if (!diskTaken && isPostgresAvailable()) {
      try {
        pgTaken = await storeRepository.slugExists(cleaned);
      } catch {
        pgTaken = false;
      }
    }

    const available = !diskTaken && !pgTaken;
    res.json({
      available,
      slug: cleaned,
      ...(available ? {} : { reason: 'Este endereço já está em uso por outra loja.' })
    });
  } catch {
    res.status(500).json({ available: false, slug: '', reason: 'Erro ao verificar disponibilidade.' });
  }
});

/**
 * GET /api/public/track-order?code=2F371D&slug=resto
 * Acompanhamento público seguro de pedido/solicitação pelo código curto (#XXXXXX) sem necessidade de login.
 * Retorna APENAS status, etapa, resumo do item, modalidade e primeiro nome do cliente (ZERO telefone, e-mail ou endereço completo).
 */
router.get('/track-order', async (req: Request, res: Response) => {
  try {
    const rawCodeInput = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const requestedSlug =
      typeof req.query.slug === 'string' && req.query.slug.trim()
        ? req.query.slug.trim().toLowerCase()
        : undefined;

    const cleanCode = rawCodeInput.replace(/^#/, '').replace(/^lead-/i, '').toUpperCase();
    if (!/^[A-Z0-9-]{4,36}$/.test(cleanCode)) {
      return res.status(400).json({
        error: {
          code: 'INVALID_ORDER_CODE',
          message: 'Informe um código de pedido válido (ex: 2F371D).'
        }
      });
    }

    let matchedStore: any = null;
    let matchedLead: any = null;
    const dbAvailable = await isPostgresAvailable();

    if (dbAvailable) {
      let client: any = null;
      try {
        client = await pool.connect();

        if (requestedSlug) {
          const sRes = await client.query(
            'SELECT * FROM usuarios.lojas WHERE LOWER(slug) = LOWER($1) LIMIT 1',
            [requestedSlug]
          );
          if (sRes.rows.length > 0) {
            matchedStore = mapPgStoreRow(sRes.rows[0]);
          }
        }

        const safeQueryLead = async (sql: string, params: any[]) =>
          client.query(sql, params).catch(() => ({ rows: [] as any[] }));

        const prefixPattern = `${cleanCode}%`;
        const storeFilter = matchedStore ? ' AND loja_id = $2' : '';
        const queryParams = matchedStore ? [prefixPattern, matchedStore.id] : [prefixPattern];

        const [lojaRes, servRes, autoRes, imovRes] = await Promise.all([
          safeQueryLead(
            `SELECT id, loja_id, item_title, COALESCE(NULLIF(item_type, ''), 'produto') as item_type, item_price, client_name, proposal_value, payment_method, order_type, quantity, status, updated_at, created_at FROM loja.pedidos WHERE REPLACE(UPPER(id), 'LEAD-', '') LIKE $1${storeFilter} ORDER BY created_at DESC LIMIT 1`,
            queryParams
          ),
          safeQueryLead(
            `SELECT id, loja_id, item_title, COALESCE(NULLIF(item_type, ''), 'servico') as item_type, item_price, client_name, proposal_value, payment_method, NULL::varchar as order_type, 1 as quantity, status, updated_at, created_at FROM servicos.orcamentos WHERE REPLACE(UPPER(id), 'LEAD-', '') LIKE $1${storeFilter} ORDER BY created_at DESC LIMIT 1`,
            queryParams
          ),
          safeQueryLead(
            `SELECT id, loja_id, item_title, COALESCE(NULLIF(item_type, ''), 'veiculo') as item_type, item_price, client_name, proposal_value, payment_method, NULL::varchar as order_type, 1 as quantity, status, updated_at, created_at FROM autos.propostas WHERE REPLACE(UPPER(id), 'LEAD-', '') LIKE $1${storeFilter} ORDER BY created_at DESC LIMIT 1`,
            queryParams
          ),
          safeQueryLead(
            `SELECT id, loja_id, item_title, COALESCE(NULLIF(item_type, ''), 'imovel') as item_type, item_price, client_name, proposal_value, payment_method, NULL::varchar as order_type, 1 as quantity, status, updated_at, created_at FROM imoveis.propostas WHERE REPLACE(UPPER(id), 'LEAD-', '') LIKE $1${storeFilter} ORDER BY created_at DESC LIMIT 1`,
            queryParams
          )
        ]);

        const candidate = lojaRes.rows[0] || servRes.rows[0] || autoRes.rows[0] || imovRes.rows[0];
        if (candidate) {
          matchedLead = {
            id: candidate.id,
            storeId: candidate.loja_id,
            itemTitle: candidate.item_title,
            itemType: candidate.item_type,
            itemPrice: Number(candidate.item_price) || 0,
            proposalValue: candidate.proposal_value !== null && candidate.proposal_value !== undefined ? Number(candidate.proposal_value) : undefined,
            paymentMethod: candidate.payment_method,
            orderType: candidate.order_type || undefined,
            quantity: candidate.quantity ? Number(candidate.quantity) : 1,
            clientName: candidate.client_name || '',
            status: candidate.status || 'novo',
            createdAt: safeIsoDate(candidate.created_at),
            updatedAt: safeIsoDate(candidate.updated_at),
          };

          if (!matchedStore) {
            const storeLookup = await client.query(
              'SELECT * FROM usuarios.lojas WHERE id = $1 LIMIT 1',
              [candidate.loja_id]
            );
            if (storeLookup.rows.length > 0) {
              matchedStore = mapPgStoreRow(storeLookup.rows[0]);
            }
          }
        }
      } catch (err: any) {
        console.warn('[PublicTrackOrder] Falha ao consultar PG:', err?.message);
      } finally {
        if (client) client.release();
      }
    }

    if (!matchedLead) {
      const diskStores = diskStorage.getStores();
      const targetDiskStore = requestedSlug
        ? diskStores.find((s) => s.slug?.toLowerCase() === requestedSlug)
        : undefined;

      if (!requestedSlug || targetDiskStore) {
        const diskLead = diskStorage.getLeads().find((l) => {
          if (targetDiskStore && l.storeId !== targetDiskStore.id) return false;
          const rawId = (l.id || '').replace(/^lead-/i, '').toUpperCase();
          return rawId.startsWith(cleanCode);
        });

        if (diskLead) {
          matchedLead = diskLead;
          matchedStore =
            targetDiskStore || diskStores.find((s) => s.id === diskLead.storeId) || null;
        }
      }
    }

    if (!matchedLead || !matchedStore || matchedStore.isPublished === false) {
      return res.status(404).json({
        error: {
          code: 'ORDER_NOT_FOUND',
          message: 'Nenhum pedido encontrado com esse código nesta loja. Confira o código e tente novamente.'
        }
      });
    }

    const firstName = String(matchedLead.clientName || 'Cliente').trim().split(/\s+/)[0] || 'Cliente';
    const stageInfo = getOrderStageInfo(matchedLead.status, matchedStore.type || matchedLead.itemType);
    const totalAmount =
      typeof matchedLead.proposalValue === 'number' && matchedLead.proposalValue > 0
        ? matchedLead.proposalValue
        : Number(matchedLead.itemPrice || 0);

    return res.json({
      success: true,
      order: {
        orderCode: formatOrderCode(matchedLead.id),
        firstName,
        storeId: matchedStore.id,
        storeName: matchedStore.name,
        storeSlug: matchedStore.slug,
        storeType: matchedStore.type,
        storeWhatsapp: matchedStore.whatsapp || '',
        storePhone: matchedStore.phone || '',
        itemTitle: matchedLead.itemTitle || 'Pedido na Loja',
        quantity: matchedLead.quantity || 1,
        totalAmount,
        orderType: matchedLead.orderType,
        paymentMethod: matchedLead.paymentMethod,
        paymentLabel: formatPaymentMethodLabel(matchedLead.paymentMethod, matchedLead.orderType),
        status: matchedLead.status || 'novo',
        statusLabel: stageInfo.statusLabel,
        stageIndex: stageInfo.stageIndex,
        isCancelled: stageInfo.isCancelled,
        stages: stageInfo.stages,
        createdAt: matchedLead.createdAt,
        updatedAt: matchedLead.updatedAt || matchedLead.createdAt,
      }
    });
  } catch (err: any) {
    console.error('[PublicTrackOrder] Erro inesperado:', err?.message || err);
    return res.status(500).json({
      error: {
        code: 'ORDER_TRACKING_ERROR',
        message: 'Não foi possível consultar o pedido agora.'
      }
    });
  }
});

/**
 * POST /api/public/analytics-event
 * Registra visita_vitrine e abertura_anuncio reais (sem dados pessoais, ignorando robôs e lojas demo).
 */
router.post('/analytics-event', analyticsEventLimiter, async (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawEvent = typeof body.event === 'string' ? body.event.trim() : '';
    const rawSlug = typeof body.storeSlug === 'string' ? body.storeSlug.trim().toLowerCase() : '';
    const rawItemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';

    if (rawEvent !== 'visita_vitrine' && rawEvent !== 'abertura_anuncio') {
      return res.status(400).json({
        error: { code: 'INVALID_ANALYTICS_EVENT', message: 'Evento inválido.' }
      });
    }

    const cleanSlug = sanitizeStoreSlug(rawSlug, 40);
    if (!cleanSlug || cleanSlug.length < 2) {
      return res.status(400).json({
        error: { code: 'INVALID_STORE_SLUG', message: 'Identificador da loja inválido.' }
      });
    }

    if (rawEvent === 'abertura_anuncio' && (!rawItemId || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(rawItemId))) {
      return res.status(400).json({
        error: { code: 'INVALID_ITEM_ID', message: 'Identificador do anúncio inválido.' }
      });
    }

    // Ignora robôs antes de consultar banco ou disco
    const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    if (isLikelyBotUserAgent(userAgent)) {
      return res.json({ success: true, recorded: false, reason: 'bot_ignored' });
    }

    let matchedStore: any = null;
    const dbAvailable = await isPostgresAvailable();
    if (dbAvailable) {
      let client: any = null;
      try {
        client = await pool.connect();
        const storeRes = await client.query(
          'SELECT id, slug, is_published FROM usuarios.lojas WHERE LOWER(slug) = LOWER($1) LIMIT 1',
          [cleanSlug]
        );
        if (storeRes.rows.length > 0) {
          matchedStore = {
            id: storeRes.rows[0].id,
            slug: storeRes.rows[0].slug,
            isPublished: storeRes.rows[0].is_published !== false,
          };
        }
      } catch {
        // Fallback para disco abaixo
      } finally {
        if (client) client.release();
      }
    }

    if (!matchedStore) {
      const diskStore = diskStorage.getStores().find((s) => (s.slug || '').toLowerCase() === cleanSlug);
      if (diskStore) {
        matchedStore = {
          id: diskStore.id,
          slug: diskStore.slug,
          isPublished: diskStore.isPublished !== false,
        };
      }
    }

    if (!matchedStore || matchedStore.isPublished === false) {
      return res.status(404).json({
        error: { code: 'STORE_NOT_FOUND', message: 'Loja não encontrada.' }
      });
    }

    if (isOfficialDemoStore(matchedStore)) {
      return res.json({ success: true, recorded: false, reason: 'demo_store' });
    }

    if (rawEvent === 'abertura_anuncio') {
      let itemBelongsToStore = diskStorage
        .getItems()
        .some((i) => i.id === rawItemId && i.storeId === matchedStore.id && (i.status as string) !== 'inativo');

      if (!itemBelongsToStore && dbAvailable) {
        try {
          const foundPg = await itemRepository.findItemById(rawItemId);
          itemBelongsToStore = Boolean(foundPg && foundPg.storeId === matchedStore.id);
        } catch {
          itemBelongsToStore = false;
        }
      }

      if (!itemBelongsToStore) {
        return res.status(404).json({
          error: { code: 'ITEM_NOT_FOUND', message: 'Anúncio não encontrado nesta loja.' }
        });
      }
    }

    const result = recordPublicAnalyticsEvent({
      store: matchedStore,
      event: rawEvent as TrackedAnalyticsEvent,
      itemId: rawEvent === 'abertura_anuncio' ? rawItemId : undefined,
      userAgent,
      ip: getClientIp(req),
    });

    return res.json({
      success: true,
      recorded: result.recorded,
      ...(result.reason ? { reason: result.reason } : {}),
    });
  } catch (err: any) {
    console.warn('[PublicAnalyticsEvent] Falha ao registrar evento:', String(err?.message || 'erro').slice(0, 100));
    return res.status(500).json({
      error: { code: 'ANALYTICS_EVENT_ERROR', message: 'Não foi possível registrar o evento agora.' }
    });
  }
});

/**
 * GET /api/health
 * Healthcheck público mínimo
 */
router.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

export default router;
