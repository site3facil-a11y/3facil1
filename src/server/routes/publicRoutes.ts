import { Router, Request, Response } from 'express';
import { pool, isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { DEFAULT_PLATFORM_SETTINGS } from '../../data/demoStores.js';
import { StoreProfile, StoreItem } from '../../types/store.js';
import { normalizeStoreType, normalizeStateUF } from '../validation/schemas.js';
import { optionalAuthenticateToken } from '../../middlewares/auth.js';
import { storeRepository } from '../repositories/storeRepository.js';
import { sanitizeStoreSlug, isReservedStoreSlug } from '../../utils/urlRouting.js';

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
    createdAt: safeIsoDate(r.created_at, new Date().toISOString())!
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

        const safeQuery = (sql: string, params?: any[]) =>
          client.query(sql, params).catch((qErr: any) => {
            console.warn('[PublicBootstrap] Falha não fatal na consulta:', sql.slice(0, 60), qErr?.message);
            return { rows: [] as any[] };
          });

        const [storesRes, autosRes, imoveisRes, produtosRes, servicosRes, settingsRes] = await Promise.all([
          client.query('SELECT * FROM usuarios.lojas WHERE is_published IS TRUE OR is_published IS NULL'),
          safeQuery("SELECT * FROM autos.estoque WHERE status != 'inativo'"),
          safeQuery("SELECT * FROM imoveis.catalogo WHERE status != 'inativo'"),
          safeQuery("SELECT * FROM loja.produtos WHERE status != 'inativo'"),
          safeQuery("SELECT * FROM servicos.catalogo WHERE status != 'inativo'"),
          safeQuery('SELECT * FROM usuarios.configuracoes_gerais WHERE chave = $1', ['platform_settings'])
        ]);

        rawStores = storesRes.rows.map(mapPgStoreRow);

        rawItems = [
          ...autosRes.rows.map((r: any) => mapPgItemRow(r, 'veiculo')),
          ...imoveisRes.rows.map((r: any) => mapPgItemRow(r, 'imovel')),
          ...produtosRes.rows.map((r: any) => mapPgItemRow(r, 'produto')),
          ...servicosRes.rows.map((r: any) => mapPgItemRow(r, 'servico'))
        ];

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
          const safeQuery = (sql: string, params: any[]) =>
            client.query(sql, params).catch(() => ({ rows: [] as any[] }));
          const [autosRes, imoveisRes, produtosRes, servicosRes] = await Promise.all([
            safeQuery("SELECT * FROM autos.estoque WHERE loja_id = $1 AND status != 'inativo'", [matchedStore.id]),
            safeQuery("SELECT * FROM imoveis.catalogo WHERE loja_id = $1 AND status != 'inativo'", [matchedStore.id]),
            safeQuery("SELECT * FROM loja.produtos WHERE loja_id = $1 AND status != 'inativo'", [matchedStore.id]),
            safeQuery("SELECT * FROM servicos.catalogo WHERE loja_id = $1 AND status != 'inativo'", [matchedStore.id])
          ]);
          storeItems = [
            ...autosRes.rows.map((r: any) => mapPgItemRow(r, 'veiculo')),
            ...imoveisRes.rows.map((r: any) => mapPgItemRow(r, 'imovel')),
            ...produtosRes.rows.map((r: any) => mapPgItemRow(r, 'produto')),
            ...servicosRes.rows.map((r: any) => mapPgItemRow(r, 'servico'))
          ];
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
 * GET /api/health
 * Healthcheck público mínimo
 */
router.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

export default router;
