import { Router, Request, Response, NextFunction } from 'express';
import { authenticateToken } from '../../middlewares/auth.js';
import { isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { storeRepository } from '../repositories/storeRepository.js';
import { itemRepository } from '../repositories/itemRepository.js';
import { leadRepository } from '../repositories/leadRepository.js';
import { leadMessageRepository } from '../repositories/leadMessageRepository.js';
import { AppError } from '../errors/AppError.js';
import { LeadMessage, ProposalLead, StoreItem, StoreProfile } from '../../types/store.js';
import { validateBody } from '../validation/validate.js';
import { registerPushTokenSchema, unregisterPushTokenSchema } from '../validation/schemas.js';
import { pushTokenRepository } from '../repositories/pushTokenRepository.js';

const router = Router();

function resolveAuthorizedStoreId(req: Request): string {
  const isSuper = req.user?.role === 'superadmin';
  const userStoreId = req.user?.storeId;
  const requestedStoreId = typeof req.query.storeId === 'string' ? req.query.storeId.trim() : '';

  if (!isSuper) {
    if (req.user?.role !== 'lojista' || !userStoreId) {
      throw AppError.forbidden('Acesso restrito a contas de lojista.');
    }
    if (requestedStoreId && requestedStoreId !== userStoreId) {
      throw AppError.forbidden('Acesso negado: não é possível consultar dados de outra loja.');
    }
    return userStoreId;
  }

  if (requestedStoreId) return requestedStoreId;
  if (userStoreId) return userStoreId;
  const firstStore = diskStorage.getStores()[0];
  if (!firstStore) {
    throw AppError.notFound('Nenhuma loja encontrada.');
  }
  return firstStore.id;
}

function enrichLeadsWithDiskMessages(leads: ProposalLead[]): ProposalLead[] {
  const msgs = diskStorage.getLeadMessages();
  const grouped = new Map<string, LeadMessage[]>();
  for (const m of msgs) {
    const arr = grouped.get(m.leadId) || [];
    arr.push(m);
    grouped.set(m.leadId, arr);
  }

  return leads.map((lead) => {
    const thread = (grouped.get(lead.id) || []).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const unread = thread.filter((m) => m.senderRole === 'cliente' && !m.isRead).length;
    const last = thread[thread.length - 1];
    return {
      ...lead,
      unreadCount: thread.length > 0 ? unread : (lead.status === 'novo' && lead.clientMessage ? 1 : 0),
      lastMessagePreview: last?.content?.slice(0, 140) || lead.clientMessage?.slice(0, 140) || undefined,
      lastMessageAt: last?.createdAt || lead.updatedAt || lead.createdAt,
    };
  });
}

/**
 * GET /api/app/lojista/dashboard
 * Resumo consolidado para a home do aplicativo do lojista (Anúncios + CRM + Mensagens).
 */
router.get('/app/lojista/dashboard', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const storeId = resolveAuthorizedStoreId(req);
    const pgReady = await isPostgresAvailable();

    let store: StoreProfile | null = null;
    let items: StoreItem[] = [];
    let leads: ProposalLead[] = [];

    if (pgReady) {
      store = await storeRepository.findById(storeId).catch(() => null);
      const itemsRes = await itemRepository.listItems({ storeId, page: 1, limit: 100 });
      items = itemsRes.items;
      const leadsRes = await leadRepository.listLeads({ storeId, page: 1, limit: 200 });
      const msgSummary = await leadMessageRepository.getUnreadSummaryByStore(storeId).catch(() => ({} as Record<string, any>));
      leads = leadsRes.leads.map((lead) => {
        const s = msgSummary[lead.id];
        return {
          ...lead,
          unreadCount: s ? s.unreadCount : lead.status === 'novo' && lead.clientMessage ? 1 : 0,
          lastMessagePreview: s?.lastMessagePreview || lead.clientMessage?.slice(0, 140) || undefined,
          lastMessageAt: s?.lastMessageAt || lead.updatedAt || lead.createdAt,
        };
      });
    } else {
      store = diskStorage.findStoreById(storeId);
      items = diskStorage.getItems().filter((i) => i.storeId === storeId);
      leads = enrichLeadsWithDiskMessages(diskStorage.getLeads().filter((l) => l.storeId === storeId));
    }

    if (!store) {
      throw AppError.notFound('Loja não encontrada.');
    }

    const activeItems = items.filter((i) => (i.status as string) !== 'inativo' && i.status !== 'pausado');
    const featuredItems = items.filter((i) => Boolean(i.featured));

    const byStatus: Record<string, number> = {};
    let pipelineValue = 0;
    let unreadLeads = 0;
    let unreadMessages = 0;

    for (const lead of leads) {
      const st = lead.status || 'novo';
      byStatus[st] = (byStatus[st] || 0) + 1;
      pipelineValue += Number(lead.proposalValue || lead.itemPrice || 0);
      if ((lead.unreadCount || 0) > 0) {
        unreadLeads += 1;
        unreadMessages += lead.unreadCount || 0;
      }
    }

    const recentLeads = [...leads]
      .sort(
        (a, b) =>
          new Date(b.lastMessageAt || b.createdAt).getTime() -
          new Date(a.lastMessageAt || a.createdAt).getTime()
      )
      .slice(0, 5);

    return res.json({
      success: true,
      store: {
        id: store.id,
        name: store.name,
        slug: store.slug,
        type: store.type,
        whatsapp: store.whatsapp,
        isPublished: store.isPublished,
        subscriptionStatus: store.subscriptionStatus,
      },
      itemsStats: {
        total: items.length,
        active: activeItems.length,
        featured: featuredItems.length,
      },
      crmStats: {
        total: leads.length,
        pipelineValue,
        unreadLeads,
        unreadMessages,
        byStatus,
      },
      recentLeads,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/app/lojista/inbox
 * Caixa de entrada paginada de conversas/leads ordenada pela atividade mais recente.
 */
router.get('/app/lojista/inbox', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const storeId = resolveAuthorizedStoreId(req);
    const unreadOnly = req.query.unreadOnly === 'true';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

    const pgReady = await isPostgresAvailable();
    let conversations: ProposalLead[] = [];

    if (pgReady) {
      const leadsRes = await leadRepository.listLeads({ storeId, q, page: 1, limit: 200 });
      const msgSummary = await leadMessageRepository.getUnreadSummaryByStore(storeId).catch(() => ({} as Record<string, any>));
      conversations = leadsRes.leads.map((lead) => {
        const s = msgSummary[lead.id];
        return {
          ...lead,
          unreadCount: s ? s.unreadCount : lead.status === 'novo' && lead.clientMessage ? 1 : 0,
          lastMessagePreview: s?.lastMessagePreview || lead.clientMessage?.slice(0, 140) || undefined,
          lastMessageAt: s?.lastMessageAt || lead.updatedAt || lead.createdAt,
        };
      });
    } else {
      let diskLeads = diskStorage.getLeads().filter((l) => l.storeId === storeId);
      if (q) {
        const needle = q.toLowerCase();
        diskLeads = diskLeads.filter(
          (l) =>
            (l.clientName || '').toLowerCase().includes(needle) ||
            (l.clientPhone || '').toLowerCase().includes(needle) ||
            (l.itemTitle || '').toLowerCase().includes(needle) ||
            (l.clientMessage || '').toLowerCase().includes(needle)
        );
      }
      conversations = enrichLeadsWithDiskMessages(diskLeads);
    }

    if (unreadOnly) {
      conversations = conversations.filter((c) => (c.unreadCount || 0) > 0);
    }

    conversations.sort(
      (a, b) =>
        new Date(b.lastMessageAt || b.createdAt).getTime() -
        new Date(a.lastMessageAt || a.createdAt).getTime()
    );

    const total = conversations.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = conversations.slice((page - 1) * limit, page * limit);
    const unreadTotal = conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

    return res.json({
      success: true,
      items: paged,
      total,
      page,
      limit,
      totalPages,
      unreadTotal,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/app/lojista/push-token
 * Registra ou atualiza o token FCM do aparelho ligado à conta do lojista logado.
 * Se o mesmo token já estiver em outra conta, é reatribuído para a conta mais recente.
 */
router.post(
  '/app/lojista/push-token',
  authenticateToken,
  validateBody(registerPushTokenSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId || req.user?.sub;
      const storeId = req.user?.storeId;

      if (req.user?.role !== 'lojista' || !userId || !storeId) {
        throw AppError.forbidden('Acesso restrito a contas de lojista.');
      }

      const { token, platform, appVersion } = req.body as {
        token: string;
        platform: 'android' | 'ios' | 'web';
        appVersion: string;
      };

      const pgReady = await isPostgresAvailable();
      let saved;

      if (pgReady) {
        saved = await pushTokenRepository.upsert({ token, userId, storeId, platform, appVersion });
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para registro de notificações push.');
      }

      const diskSaved = diskStorage.upsertPushToken({ token, userId, storeId, platform, appVersion });
      const result = saved || diskSaved;

      return res.status(200).json({
        success: true,
        registered: true,
        platform: result.platform,
        appVersion: result.appVersion,
        updatedAt: result.updatedAt,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/app/lojista/push-token
 * Remove o token FCM do aparelho no logout do aplicativo, apenas se pertencer à conta autenticada.
 */
router.delete(
  '/app/lojista/push-token',
  authenticateToken,
  validateBody(unregisterPushTokenSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId || req.user?.sub;
      const storeId = req.user?.storeId;

      if (req.user?.role !== 'lojista' || !userId || !storeId) {
        throw AppError.forbidden('Acesso restrito a contas de lojista.');
      }

      const { token } = req.body as { token: string };
      const pgReady = await isPostgresAvailable();
      let pgRemoved = false;

      if (pgReady) {
        pgRemoved = await pushTokenRepository.removeByUserAndToken(userId, token);
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para desvinculação de notificações push.');
      }

      const diskRemoved = diskStorage.removePushToken(userId, token);

      return res.status(200).json({
        success: true,
        removed: Boolean(pgRemoved || diskRemoved),
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
