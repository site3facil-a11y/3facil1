import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { authenticateToken } from '../../middlewares/auth.js';
import { leadLimiter } from '../middlewares/rateLimiters.js';
import { validateBody } from '../validation/validate.js';
import {
  createLeadSchema,
  updateLeadStatusSchema,
  patchLeadSchema,
  createLeadMessageSchema,
} from '../validation/schemas.js';
import { leadRepository, SupportedLeadType } from '../repositories/leadRepository.js';
import { leadMessageRepository } from '../repositories/leadMessageRepository.js';
import { itemRepository } from '../repositories/itemRepository.js';
import { storeRepository } from '../repositories/storeRepository.js';
import { isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { AppError } from '../errors/AppError.js';
import { LeadMessage, ProposalLead } from '../../types/store.js';
import { sendLeadReplyEmail, sendNewLeadEmail } from '../../../server/emailService.js';
import { getTrustedAppUrl } from '../config/env.js';

const router = Router();

function attachDiskMessageSummary(leads: ProposalLead[]): ProposalLead[] {
  const allMsgs = diskStorage.getLeadMessages();
  const byLead = new Map<string, LeadMessage[]>();
  for (const m of allMsgs) {
    const arr = byLead.get(m.leadId) || [];
    arr.push(m);
    byLead.set(m.leadId, arr);
  }

  return leads.map((lead) => {
    const msgs = (byLead.get(lead.id) || []).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const unreadCount = msgs.filter((m) => m.senderRole === 'cliente' && !m.isRead).length;
    const last = msgs[msgs.length - 1];
    return {
      ...lead,
      unreadCount,
      lastMessagePreview: last ? last.content.slice(0, 140) : lead.clientMessage?.slice(0, 140) || undefined,
      lastMessageAt: last ? last.createdAt : lead.createdAt,
    };
  });
}

/**
 * POST /api/leads
 * Público com rate limit próprio e validação rigorosa (cliente enviando proposta do catálogo).
 */
router.post(
  '/leads',
  leadLimiter,
  validateBody(createLeadSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawLead = req.body as ProposalLead;
      const cleanStoreId = rawLead.storeId.trim();

      // 1. Validar se a loja existe
      const pgReady = await isPostgresAvailable();
      let storeExists = false;

      if (pgReady) {
        const dbStore = await storeRepository.findById(cleanStoreId).catch(() => null);
        storeExists = Boolean(dbStore);
      } else {
        storeExists = diskStorage.getStores().some((s) => s.id === cleanStoreId);
      }

      if (!storeExists) {
        throw AppError.notFound('A loja destinatária informada não foi encontrada.', 'RESOURCE_NOT_FOUND');
      }

      // 2. Se itemId foi enviado (e não for 'geral'), validar se o item pertence a esta loja
      if (rawLead.itemId && rawLead.itemId.trim() !== 'geral') {
        const cleanItemId = rawLead.itemId.trim();
        let itemStoreId: string | undefined;

        if (pgReady) {
          const dbItem = await itemRepository.findItemById(cleanItemId).catch(() => null);
          itemStoreId = dbItem?.storeId;
        } else {
          const diskItem = diskStorage.getItems().find((i) => i.id === cleanItemId);
          itemStoreId = diskItem?.storeId;
        }

        if (!itemStoreId || itemStoreId !== cleanStoreId) {
          throw AppError.badRequest('O item informado não pertence à loja indicada.');
        }
      }

      // 3. Gerar SEMPRE ID novo no servidor (impede overwrite de leads existentes)
      const leadId = `lead-${crypto.randomUUID()}`;
      const nowIso = new Date().toISOString();

      const lead: ProposalLead = {
        ...rawLead,
        id: leadId,
        storeId: cleanStoreId,
        clientName: rawLead.clientName.trim(),
        clientPhone: rawLead.clientPhone.trim(),
        clientEmail: rawLead.clientEmail ? rawLead.clientEmail.trim().toLowerCase() : '',
        itemTitle: rawLead.itemTitle ? rawLead.itemTitle.trim().slice(0, 200) : 'Interesse no Anúncio',
        clientMessage: rawLead.clientMessage ? rawLead.clientMessage.trim().slice(0, 2000) : '',
        status: 'novo',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      // Preparar mensagem inicial no inbox caso o cliente tenha enviado texto
      const initialMessage: LeadMessage | null = lead.clientMessage
        ? {
            id: `msg-${crypto.randomUUID()}`,
            leadId: lead.id,
            storeId: cleanStoreId,
            senderRole: 'cliente',
            senderName: lead.clientName,
            channel: lead.leadOrigin === 'whatsapp' ? 'whatsapp_log' : 'app',
            content: lead.clientMessage,
            isRead: false,
            createdAt: nowIso,
          }
        : null;

      // 4. PostgreSQL é a fonte da verdade
      if (pgReady) {
        await leadRepository.createLead(lead);
        if (initialMessage) {
          await leadMessageRepository.createMessage(initialMessage).catch((err) => {
            console.warn('[LeadRoutes] Aviso ao gravar mensagem inicial do lead no PostgreSQL:', err);
          });
        }
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para registro de propostas.');
      }

      // Salva no disco apenas após confirmação
      diskStorage.saveLead(lead);
      if (initialMessage) {
        diskStorage.saveLeadMessage(initialMessage);
      }

      // Responde 201 imediatamente ao cliente para nunca travar a navegação
      res.status(201).json({ success: true, lead });

      // Dispara notificação por e-mail ao lojista em segundo plano (não atrasa resposta do lead)
      setImmediate(async () => {
        try {
          let storeToNotify = diskStorage.getStores().find((s) => s.id === cleanStoreId);
          if (!storeToNotify && pgReady) {
            storeToNotify = (await storeRepository.findById(cleanStoreId).catch(() => null)) || undefined;
          }
          if (storeToNotify) {
            const appUrl = getTrustedAppUrl();
            await sendNewLeadEmail(storeToNotify, lead, appUrl);
          }
        } catch (leadEmailErr) {
          console.warn('[LeadRoutes] Aviso ao disparar notificação de lead por e-mail:', leadEmailErr);
        }
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/leads
 * Autenticado: Lojista vê apenas da sua loja, superadmin vê todos (ou ?storeId=).
 * Mantém retorno em array quando sem parâmetros de paginação para compatibilidade web,
 * e retorna objeto paginado quando ?page, ?limit, ?paginated=true, ?status ou ?q forem informados.
 */
router.get('/leads', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuper = req.user?.role === 'superadmin';
    const userStoreId = req.user?.storeId;

    if (!isSuper && (req.user?.role !== 'lojista' || !userStoreId)) {
      throw AppError.forbidden('Acesso negado aos leads.');
    }

    const requestedStoreId = typeof req.query.storeId === 'string' ? req.query.storeId.trim() : undefined;
    if (!isSuper && requestedStoreId && requestedStoreId !== userStoreId) {
      throw AppError.forbidden('Acesso negado: você só pode consultar leads da sua própria loja.');
    }

    const effectiveStoreId = isSuper ? requestedStoreId : userStoreId;
    const status = typeof req.query.status === 'string' && req.query.status.trim() && req.query.status !== 'todos'
      ? req.query.status.trim()
      : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;

    const wantsPaginated =
      req.query.paginated === 'true' ||
      req.query.page !== undefined ||
      req.query.limit !== undefined;

    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = wantsPaginated
      ? Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20))
      : 500;

    const pgReady = await isPostgresAvailable();
    let leads: ProposalLead[] = [];
    let total = 0;
    let totalPages = 1;

    if (pgReady) {
      const pgRes = await leadRepository.listLeads({
        storeId: effectiveStoreId,
        status,
        q,
        page,
        limit,
      });
      const msgSummary = await leadMessageRepository.getUnreadSummaryByStore(effectiveStoreId).catch(() => ({} as Record<string, any>));
      leads = pgRes.leads.map((lead) => {
        const s = msgSummary[lead.id];
        return {
          ...lead,
          unreadCount: s ? s.unreadCount : lead.status === 'novo' && lead.clientMessage ? 1 : 0,
          lastMessagePreview: s?.lastMessagePreview || lead.clientMessage?.slice(0, 140) || undefined,
          lastMessageAt: s?.lastMessageAt || lead.updatedAt || lead.createdAt,
        };
      });
      total = pgRes.total;
      totalPages = pgRes.totalPages;
    } else {
      let diskLeads = diskStorage.getLeads();
      if (effectiveStoreId) diskLeads = diskLeads.filter((l) => l.storeId === effectiveStoreId);
      if (status) diskLeads = diskLeads.filter((l) => l.status === status);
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

      diskLeads = attachDiskMessageSummary(diskLeads);
      diskLeads.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      total = diskLeads.length;
      totalPages = Math.max(1, Math.ceil(total / limit));
      leads = wantsPaginated ? diskLeads.slice((page - 1) * limit, page * limit) : diskLeads;
    }

    if (!wantsPaginated) {
      return res.json(leads);
    }

    const unreadTotal = leads.reduce((acc, l) => acc + (l.unreadCount || 0), 0);
    return res.json({
      success: true,
      items: leads,
      leads,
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
 * GET /api/leads/:id
 * Detalhe de um lead específico + histórico de mensagens.
 */
router.get('/leads/:id', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const pgReady = await isPostgresAvailable();

    const lead = pgReady
      ? await leadRepository.findFullLeadById(id).catch(() => null)
      : diskStorage.getLeads().find((l) => l.id === id) || null;

    const resolvedLead = lead || diskStorage.getLeads().find((l) => l.id === id) || null;
    if (!resolvedLead) {
      throw AppError.notFound('Lead não encontrado.');
    }

    if (req.user?.role !== 'superadmin' && req.user?.storeId !== resolvedLead.storeId) {
      throw AppError.forbidden('Acesso negado: este lead pertence a outra loja.');
    }

    const messages = pgReady
      ? await leadMessageRepository.listMessages(id).catch(() => diskStorage.getLeadMessages(id))
      : diskStorage.getLeadMessages(id);

    return res.json({
      success: true,
      lead: resolvedLead,
      messages,
    });
  } catch (err) {
    next(err);
  }
});

async function handleUpdateLead(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { status, notes } = req.body as { status?: ProposalLead['status']; notes?: string };

    const pgReady = await isPostgresAvailable();
    const diskLead = diskStorage.getLeads().find((l) => l.id === id);
    const dbLead = pgReady ? await leadRepository.findFullLeadById(id).catch(() => null) : null;

    const targetStoreId = dbLead?.storeId || diskLead?.storeId;
    const targetType = (dbLead?.itemType || diskLead?.itemType) as SupportedLeadType | undefined;

    if (!targetStoreId) {
      throw AppError.notFound('Lead não encontrado.');
    }

    if (req.user?.role !== 'superadmin' && req.user?.storeId !== targetStoreId) {
      throw AppError.forbidden('Acesso negado: este lead pertence a outra loja.');
    }

    if (pgReady) {
      await leadRepository.updateLead(id, { status, notes }, targetType);
    } else if (process.env.NODE_ENV === 'production') {
      throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para atualização de lead.');
    }

    const updatedList = diskStorage.updateLead(id, { status, notes });
    const updatedLead =
      (pgReady ? await leadRepository.findFullLeadById(id).catch(() => null) : null) ||
      updatedList.find((l) => l.id === id) ||
      null;

    res.json({
      success: true,
      message: 'Lead atualizado com sucesso.',
      lead: updatedLead,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/leads/:id
 * Autenticado: apenas o dono da loja do lead ou superadmin.
 */
router.put('/leads/:id', authenticateToken, validateBody(updateLeadStatusSchema), handleUpdateLead);

/**
 * PATCH /api/leads/:id
 * Atualização parcial de status e/ou notas internas do CRM.
 */
router.patch('/leads/:id', authenticateToken, validateBody(patchLeadSchema), handleUpdateLead);

/**
 * GET /api/leads/:id/messages
 * Lista mensagens de atendimento do lead (App do Lojista).
 */
router.get('/leads/:id/messages', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const pgReady = await isPostgresAvailable();
    const diskLead = diskStorage.getLeads().find((l) => l.id === id);
    const dbLead = pgReady ? await leadRepository.findFullLeadById(id).catch(() => null) : null;

    const targetStoreId = dbLead?.storeId || diskLead?.storeId;
    if (!targetStoreId) {
      throw AppError.notFound('Lead não encontrado.');
    }

    if (req.user?.role !== 'superadmin' && req.user?.storeId !== targetStoreId) {
      throw AppError.forbidden('Acesso negado: este lead pertence a outra loja.');
    }

    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));

    let messages = pgReady
      ? await leadMessageRepository.listMessages(id, page, limit).catch(() => diskStorage.getLeadMessages(id))
      : diskStorage.getLeadMessages(id);

    // Se o lead tem clientMessage mas ainda não existe registro no histórico, inclui sinteticamente
    const rawLead = dbLead || diskLead;
    if (messages.length === 0 && rawLead?.clientMessage) {
      messages = [
        {
          id: `seed-${rawLead.id}`,
          leadId: rawLead.id,
          storeId: rawLead.storeId,
          senderRole: 'cliente',
          senderName: rawLead.clientName,
          channel: rawLead.leadOrigin === 'whatsapp' ? 'whatsapp_log' : 'app',
          content: rawLead.clientMessage,
          isRead: Boolean(rawLead.lastReadAt),
          createdAt: rawLead.createdAt,
        },
      ];
    }

    return res.json({
      success: true,
      leadId: id,
      messages,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/leads/:id/messages
 * Envia resposta ou nota do lojista para o lead. Quando channel === 'email', também dispara e-mail ao cliente.
 */
router.post(
  '/leads/:id/messages',
  authenticateToken,
  validateBody(createLeadMessageSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { content, channel, subject } = req.body as {
        content: string;
        channel: LeadMessage['channel'];
        subject?: string;
      };

      const pgReady = await isPostgresAvailable();
      const diskLead = diskStorage.getLeads().find((l) => l.id === id);
      const dbLead = pgReady ? await leadRepository.findFullLeadById(id).catch(() => null) : null;
      const resolvedLead = dbLead || diskLead;

      if (!resolvedLead) {
        throw AppError.notFound('Lead não encontrado.');
      }

      if (req.user?.role !== 'superadmin' && req.user?.storeId !== resolvedLead.storeId) {
        throw AppError.forbidden('Acesso negado: este lead pertence a outra loja.');
      }

      const store = pgReady
        ? (await storeRepository.findById(resolvedLead.storeId).catch(() => null)) ||
          diskStorage.findStoreById(resolvedLead.storeId)
        : diskStorage.findStoreById(resolvedLead.storeId);

      const nowIso = new Date().toISOString();
      const newMessage: LeadMessage = {
        id: `msg-${crypto.randomUUID()}`,
        leadId: resolvedLead.id,
        storeId: resolvedLead.storeId,
        senderRole: 'lojista',
        senderName: store?.ownerName || store?.name || 'Lojista',
        channel: channel || 'app',
        content: content.trim(),
        isRead: true,
        createdAt: nowIso,
      };

      if (pgReady) {
        await leadMessageRepository.createMessage(newMessage);
        await leadMessageRepository.markRead(resolvedLead.id, resolvedLead.storeId).catch(() => 0);
        await leadRepository.updateLead(
          resolvedLead.id,
          { lastReadAt: nowIso },
          resolvedLead.itemType as SupportedLeadType
        );
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para envio de mensagem.');
      }

      diskStorage.saveLeadMessage(newMessage);
      diskStorage.markLeadMessagesRead(resolvedLead.id, resolvedLead.storeId);

      let emailStatus: { sent: boolean; message?: string } | undefined;
      if (channel === 'email' && store) {
        const mailResult = await sendLeadReplyEmail(store, resolvedLead, newMessage.content, subject).catch((err) => ({
          success: false,
          message: err?.message || 'Erro ao enviar e-mail ao cliente.',
        }));
        emailStatus = { sent: mailResult.success, message: mailResult.message };
      }

      return res.status(201).json({
        success: true,
        message: newMessage,
        ...(emailStatus ? { emailStatus } : {}),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/leads/:id/read
 * Marca mensagens pendentes do cliente como lidas pelo lojista.
 */
router.patch('/leads/:id/read', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const pgReady = await isPostgresAvailable();
    const diskLead = diskStorage.getLeads().find((l) => l.id === id);
    const dbLead = pgReady ? await leadRepository.findFullLeadById(id).catch(() => null) : null;
    const resolvedLead = dbLead || diskLead;

    if (!resolvedLead) {
      throw AppError.notFound('Lead não encontrado.');
    }

    if (req.user?.role !== 'superadmin' && req.user?.storeId !== resolvedLead.storeId) {
      throw AppError.forbidden('Acesso negado: este lead pertence a outra loja.');
    }

    const nowIso = new Date().toISOString();
    let markedRead = 0;

    if (pgReady) {
      markedRead = await leadMessageRepository.markRead(id, resolvedLead.storeId).catch(() => 0);
      await leadRepository.updateLead(id, { lastReadAt: nowIso }, resolvedLead.itemType as SupportedLeadType);
    }
    const diskMarked = diskStorage.markLeadMessagesRead(id, resolvedLead.storeId);
    markedRead = Math.max(markedRead, diskMarked);

    return res.json({
      success: true,
      leadId: id,
      markedRead,
      lastReadAt: nowIso,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/leads/:id
 * Autenticado: apenas o dono da loja do lead ou superadmin.
 */
router.delete(
  '/leads/:id',
  authenticateToken,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const diskLead = diskStorage.getLeads().find((l) => l.id === id);
      const dbLead = await leadRepository.findLeadById(id).catch(() => null);

      const targetStoreId = dbLead?.storeId || diskLead?.storeId;
      const targetType = (dbLead?.itemType || diskLead?.itemType) as SupportedLeadType | undefined;

      if (!targetStoreId) {
        throw AppError.notFound('Lead não encontrado.');
      }

      if (req.user?.role !== 'superadmin' && req.user?.storeId !== targetStoreId) {
        throw AppError.forbidden('Acesso negado: este lead pertence a outra loja.');
      }

      const pgReady = await isPostgresAvailable();
      if (pgReady) {
        await leadRepository.deleteLead(id, targetType);
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para exclusão de lead.');
      }

      diskStorage.deleteLead(id);

      res.json({ success: true, message: 'Lead excluído com sucesso.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
