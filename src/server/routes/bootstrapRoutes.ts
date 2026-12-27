import { Router, Request, Response } from 'express';
import { pool, isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { authenticateToken } from '../../middlewares/auth.js';
import { DEFAULT_PLATFORM_SETTINGS } from '../../data/demoStores.js';
import { StoreProfile, StoreItem, ProposalLead } from '../../types/store.js';
import { normalizeStoreType, normalizeStateUF } from '../validation/schemas.js';
import { normalizeYmdDate } from '../../utils/trial.js';
import { normalizeBillingHistory } from '../../utils/billing.js';
import { reconcileItems } from '../utils/itemReconciliation.js';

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

/**
 * GET /api/bootstrap (Autenticado)
 * - Lojista: recebe exclusivamente a sua própria loja, seus itens e seus leads.
 *   Settings: campos públicos e operacionais apenas.
 * - Super Admin: recebe todas as lojas, todos os itens, todos os leads e settings completas.
 */
router.get('/bootstrap', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userRole = req.user?.role;
    const userStoreId = req.user?.storeId;

    if (userRole !== 'superadmin' && !(userRole === 'lojista' && userStoreId)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Acesso negado.' } });
    }

    let allStores: StoreProfile[] = [];
    let allItems: StoreItem[] = [];
    let allLeads: ProposalLead[] = [];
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
            console.error(`[Bootstrap] Falha na consulta '${label}':`, sql.slice(0, 60), qErr?.message);
            return { rows: [] as any[] };
          });

        const isLojista = userRole === 'lojista' && !!userStoreId;
        const storeWhere = isLojista ? ' WHERE id = $1' : '';
        const itemWhere = isLojista ? ' WHERE loja_id = $1' : '';
        const tenantParams = isLojista ? [userStoreId] : undefined;

        const [storesRes, autosRes, imoveisRes, produtosRes, servicosRes, autosL, imoveisL, produtosL, servicosL, settingsRes] = await Promise.all([
          client.query(`SELECT * FROM usuarios.lojas${storeWhere}`, tenantParams),
          safeQuery('veiculo', `SELECT * FROM autos.estoque${itemWhere}`, tenantParams),
          safeQuery('imovel', `SELECT * FROM imoveis.catalogo${itemWhere}`, tenantParams),
          safeQuery('produto', `SELECT * FROM loja.produtos${itemWhere}`, tenantParams),
          safeQuery('servico', `SELECT * FROM servicos.catalogo${itemWhere}`, tenantParams),
          safeQuery('autos_leads', `SELECT * FROM autos.propostas${itemWhere}`, tenantParams),
          safeQuery('imoveis_leads', `SELECT * FROM imoveis.propostas${itemWhere}`, tenantParams),
          safeQuery('produtos_leads', `SELECT * FROM loja.pedidos${itemWhere}`, tenantParams),
          safeQuery('servicos_leads', `SELECT * FROM servicos.orcamentos${itemWhere}`, tenantParams),
          safeQuery('settings', 'SELECT * FROM usuarios.configuracoes_gerais WHERE chave = $1', ['platform_settings'])
        ]);

        allStores = storesRes.rows.map((r: any) => {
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
            email: r.email || r.owner_email || '',
            phone: r.telefone,
            city: r.cidade,
            state: normalizeStateUF(r.estado || config.state),
            address: r.endereco,
            plan: r.plano || r.plano_tier,
            monthlyFee: parseFloat(r.mensalidade) || 30,
            subscriptionStatus: r.status_assinatura,
            nextDueDate: safeIsoDate(r.vencimento_mensalidade),
            lastPaymentDate: safeIsoDate(r.data_ultimo_pagamento),
            ownerName: r.owner_name,
            ownerEmail: r.owner_email || r.email || '',
            ownerPhone: r.owner_phone,
            isPublished: r.is_published !== false,
            trialStartedAt: safeIsoDate(r.trial_started_at) || config.trialStartedAt || null,
            trialEndsAt: normalizeYmdDate(r.trial_ends_at) || normalizeYmdDate(config.trialEndsAt) || null,
            trialStatus: r.trial_status ?? config.trialStatus ?? null,
            trialContractEmailSentAt: safeIsoDate(r.trial_contract_email_sent_at) || config.trialContractEmailSentAt || null,
            trialContractEmailAttempts: r.trial_contract_email_attempts ?? config.trialContractEmailAttempts ?? 0,
            trialContractEmailLastError: r.trial_contract_email_last_error ?? config.trialContractEmailLastError ?? null,
            trialContractEmailLastAttemptAt: safeIsoDate(r.trial_contract_email_last_attempt_at) || config.trialContractEmailLastAttemptAt || null,
            trialContractEmailNextRetryAt: safeIsoDate(r.trial_contract_email_next_retry_at) || config.trialContractEmailNextRetryAt || null,
            trialContractAcceptedAt: safeIsoDate(r.trial_contract_accepted_at) || config.trialContractAcceptedAt || null,
            billingStatus: r.billing_status ?? config.billingStatus ?? null,
            billingDueDate: normalizeYmdDate(r.billing_due_date) || normalizeYmdDate(config.billingDueDate) || null,
            amountDue: r.amount_due !== null && r.amount_due !== undefined ? Number(r.amount_due) : (config.amountDue ?? null),
            billingHistory: normalizeBillingHistory(r.billing_history ?? config.billingHistory),
            createdAt: safeIsoDate(r.created_at, new Date().toISOString())!
          } as StoreProfile;
        });

        const formatItem = (r: any, defaultType: string): StoreItem => {
          const extra = safeJsonParse<Record<string, any>>(r.dados_extras, {});
          const parsedPhotos = safeJsonParse<string[]>(r.fotos, extra.images || []);
          const parsedIncluded = safeJsonParse<string[]>(r.itens_inclusos, extra.includedItems || []);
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
            version: r.versao || extra.version,
            yearFab: r.ano_fabricacao || extra.yearFab,
            yearModel: r.ano_modelo || extra.yearModel,
            mileage: r.quilometragem ?? extra.mileage,
            fuel: r.combustivel || extra.fuel,
            transmission: r.cambio || extra.transmission,
            color: r.cor || extra.color,
            plateEnd: r.placa_final || extra.plateEnd,
            propertyType: r.tipo_imovel || extra.propertyType,
            transactionType: r.tipo_transacao || extra.transactionType,
            areaUtil: r.area_util_m2 ? parseFloat(r.area_util_m2) : extra.areaUtil,
            areaTotal: r.area_total_m2 ? parseFloat(r.area_total_m2) : extra.areaTotal,
            bedrooms: r.quartos ?? extra.bedrooms,
            suites: r.suites ?? extra.suites,
            bathrooms: r.banheiros ?? extra.bathrooms,
            garageSpots: r.vagas_garagem ?? extra.garageSpots,
            condoFee: r.valor_condominio ? parseFloat(r.valor_condominio) : extra.condoFee,
            iptu: r.valor_iptu ? parseFloat(r.valor_iptu) : extra.iptu,
            neighborhood: r.bairro || extra.neighborhood,
            city: r.cidade || extra.city,
            state: r.estado || extra.state,
            address: r.endereco_completo || extra.address,
            sku: r.sku || extra.sku,
            category: r.categoria || extra.category,
            stockQuantity: r.estoque_quantidade ?? extra.stockQuantity,
            inStock: r.em_estoque !== false,
            condition: r.condicao || extra.condition,
            priceType: r.tipo_preco || extra.priceType,
            estimatedDuration: r.duracao_estimada || extra.estimatedDuration,
            includedItems: Array.isArray(parsedIncluded) ? parsedIncluded : [],
            createdAt: safeIsoDate(r.created_at, new Date().toISOString())!,
            updatedAt: safeIsoDate(r.updated_at) || extra.updatedAt || safeIsoDate(r.created_at)
          } as StoreItem;
        };

        const pgItems: StoreItem[] = [
          ...autosRes.rows.map((r: any) => formatItem(r, 'veiculo')),
          ...imoveisRes.rows.map((r: any) => formatItem(r, 'imovel')),
          ...produtosRes.rows.map((r: any) => formatItem(r, 'produto')),
          ...servicosRes.rows.map((r: any) => formatItem(r, 'servico'))
        ];

        const diskItems = diskStorage.getItems().filter((i) =>
          isLojista ? i.storeId === userStoreId : true
        );
        if (failedQueries.size > 0) {
          console.warn(`[Bootstrap] Consultas PG falharam (${Array.from(failedQueries).join(', ')}). Reconciliando com disco.`);
        }
        allItems = reconcileItems(pgItems, diskItems, { context: 'Bootstrap' });

        const formatLead = (r: any, defaultType: string): ProposalLead => ({
          id: r.id,
          storeId: r.loja_id,
          itemId: r.item_id || r.imovel_id || r.veiculo_id,
          itemTitle: r.item_title || 'Interesse',
          itemType: r.item_type || defaultType,
          itemPrice: parseFloat(r.item_price || r.valor_ofertado) || 0,
          clientName: r.client_name || r.cliente_nome || 'Cliente',
          clientPhone: r.client_phone || r.cliente_telefone || '',
          clientEmail: r.client_email || r.cliente_email || '',
          clientMessage: r.client_message || r.mensagem || '',
          proposalValue: r.proposal_value ? parseFloat(r.proposal_value) : undefined,
          paymentMethod: r.payment_method || 'outro',
          tradeDetails: r.trade_details || '',
          orderType: r.order_type,
          deliveryAddress: r.delivery_address,
          quantity: r.quantity ? parseInt(r.quantity, 10) : 1,
          changeFor: r.change_for ? String(r.change_for) : undefined,
          status: r.status || 'novo',
          createdAt: safeIsoDate(r.created_at, new Date().toISOString())!
        });

        allLeads = [
          ...autosL.rows.map((r: any) => formatLead(r, 'veiculo')),
          ...imoveisL.rows.map((r: any) => formatLead(r, 'imovel')),
          ...produtosL.rows.map((r: any) => formatLead(r, 'produto')),
          ...servicosL.rows.map((r: any) => formatLead(r, 'servico'))
        ];

        if (settingsRes.rows.length > 0) {
          rawSettings = safeJsonParse(settingsRes.rows[0].valor, null);
        }

        pgLoaded = true;
      } catch (pgErr: any) {
        console.warn('[Bootstrap] Falha ao consultar PostgreSQL, ativando fallback em disco:', pgErr?.message);
      } finally {
        if (client) client.release();
      }
    }

    if (!pgLoaded) {
      // Fallback em disco
      allStores = diskStorage.getStores().map(s => ({
        ...s,
        type: normalizeStoreType(s.type),
        state: normalizeStateUF(s.state)
      }));
      allItems = diskStorage.getItems();
      allLeads = diskStorage.getLeads();
      rawSettings = diskStorage.getSettings();
    } else if (userRole === 'lojista' && userStoreId && !allStores.some(s => s.id === userStoreId)) {
      // Rede de segurança: caso a loja recém-criada esteja apenas em disco durante transição
      const diskMatch = diskStorage.getStores().find(s => s.id === userStoreId);
      if (diskMatch) {
        allStores.push({
          ...diskMatch,
          type: normalizeStoreType(diskMatch.type),
          state: normalizeStateUF(diskMatch.state)
        });
      }
    }

    // Filtros de RBAC
    let filteredStores: StoreProfile[] = [];
    let filteredItems: StoreItem[] = [];
    let filteredLeads: ProposalLead[] = [];

    if (userRole === 'superadmin') {
      filteredStores = allStores;
      filteredItems = allItems;
      filteredLeads = allLeads;
    } else if (userRole === 'lojista' && userStoreId) {
      filteredStores = allStores.filter(s => s.id === userStoreId);
      filteredItems = allItems.filter(i => i.storeId === userStoreId);
      filteredLeads = allLeads.filter(l => l.storeId === userStoreId);
    } else {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Acesso negado.' } });
    }

    // Sanitizar credenciais e histórico financeiro restrito ao superadmin
    const sanitizedStores = filteredStores.map(s => {
      const { password, password_hash, ...safeStore } = s as any;
      if (userRole !== 'superadmin') {
        delete safeStore.billingHistory;
      }
      return safeStore;
    });

    const s = rawSettings || DEFAULT_PLATFORM_SETTINGS;
    const returnedSettings = { ...s };

    // Lojista não pode ver chave Pix e e-mails do superadmin
    if (userRole !== 'superadmin') {
      delete (returnedSettings as any).pixKey;
      delete (returnedSettings as any).pixBeneficiary;
      delete (returnedSettings as any).superAdminEmail;
      delete (returnedSettings as any).superAdminPassword;
    }

    res.json({
      stores: sanitizedStores,
      items: filteredItems,
      leads: filteredLeads,
      settings: returnedSettings,
      connectedToPostgres: dbAvailable && pgLoaded
    });
  } catch (err: any) {
    console.error('[Bootstrap] Erro fatal ao processar bootstrap autenticado:', err?.message || err);
    res.status(500).json({
      error: {
        code: 'BOOTSTRAP_ERROR',
        message: 'Erro interno ao processar carregamento de dados autenticados.'
      }
    });
  }
});

export default router;
