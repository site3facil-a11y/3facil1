import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { authenticateToken } from '../../middlewares/auth.js';
import { leadLimiter } from '../middlewares/rateLimiters.js';
import { verifyAntiBotSubmission } from '../middlewares/antiBot.js';
import { validateBody } from '../validation/validate.js';
import {
  createLeadSchema,
  updateLeadStatusSchema,
  patchLeadSchema,
  createLeadMessageSchema,
  normalizeStoreType,
} from '../validation/schemas.js';
import { isOfficialDemoStore } from '../../utils/demoMode.js';
import { leadRepository, SupportedLeadType } from '../repositories/leadRepository.js';
import { leadMessageRepository } from '../repositories/leadMessageRepository.js';
import { itemRepository } from '../repositories/itemRepository.js';
import { storeRepository } from '../repositories/storeRepository.js';
import { isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { AppError } from '../errors/AppError.js';
import { LeadMessage, OrderCartLine, ProposalLead, StoreItem, StoreProfile } from '../../types/store.js';
import { sendLeadReplyEmail, sendNewLeadEmail, sendServiceScheduleEmail } from '../../../server/emailService.js';
import { sendNewLeadPushNotification } from '../services/pushNotificationService.js';
import { getTrustedAppUrl } from '../config/env.js';
import {
  formatCartOrderCrmMessage,
  formatPaymentMethodLabel,
  formatPreferredDatePtBr,
  formatPreferredPeriodLabel,
  formatServiceLocationLabel,
} from '../../utils/formatters.js';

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
 * Público com rate limit próprio e validação rigorosa (cliente enviando proposta do catálogo ou pedido de carrinho).
 */
router.post(
  '/leads',
  leadLimiter,
  validateBody(createLeadSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const antiBot = await verifyAntiBotSubmission(req, res, {
        contextLabel: 'Proposta',
        honeypotErrorMessage: 'Envio de proposta inválido.'
      });
      if (!antiBot.allowed) {
        return;
      }

      const rawLead = req.body as ProposalLead & {
        cartItems?: Array<{ itemId: string; quantity: number; notes?: string }>;
      };
      const cleanStoreId = rawLead.storeId.trim();

      // 1. Validar se a loja existe
      const pgReady = await isPostgresAvailable();
      let targetStore: StoreProfile | null = null;

      if (pgReady) {
        targetStore = await storeRepository.findById(cleanStoreId).catch(() => null);
      } else {
        targetStore = diskStorage.getStores().find((s) => s.id === cleanStoreId) || null;
      }

      if (!targetStore) {
        throw AppError.notFound('A loja destinatária informada não foi encontrada.', 'RESOURCE_NOT_FOUND');
      }

      if (isOfficialDemoStore(targetStore)) {
        res.status(403).json({
          error: {
            code: 'DEMO_STORE_READ_ONLY',
            message: 'Esta loja está em modo demonstração somente leitura e não aceita propostas ou registros.',
          },
        });
        return;
      }

      const normalizedStoreType = normalizeStoreType(targetStore.type || targetStore.storeType);
      const hasCartItems = Array.isArray(rawLead.cartItems) && rawLead.cartItems.length > 0;

      // 2. Se for pedido multi-item do carrinho, validar exclusivamente para perfil 'produto' e recalcular preços no servidor
      let authoritativeCartLines: OrderCartLine[] | undefined;
      let resolvedItemId = rawLead.itemId ? rawLead.itemId.trim() : 'geral';
      let resolvedItemTitle = rawLead.itemTitle ? rawLead.itemTitle.trim().slice(0, 200) : 'Interesse no Anúncio';
      let resolvedItemType: ProposalLead['itemType'] = rawLead.itemType || normalizedStoreType;
      let resolvedItemPrice = rawLead.itemPrice || 0;
      let resolvedProposalValue = rawLead.proposalValue;
      let resolvedQuantity = rawLead.quantity || 1;
      let resolvedOrderType = rawLead.orderType;
      let resolvedDeliveryAddress = rawLead.deliveryAddress ? rawLead.deliveryAddress.trim() : undefined;
      let resolvedTradeDetails = rawLead.tradeDetails;
      let resolvedClientMessage = rawLead.clientMessage ? rawLead.clientMessage.trim().slice(0, 2000) : '';

      if (hasCartItems) {
        if (normalizedStoreType !== 'produto') {
          throw AppError.badRequest('O carrinho de compras é exclusivo para lojas do perfil de produtos.');
        }

        const effectiveOrderType: 'entrega' | 'retirada' = rawLead.orderType === 'retirada' ? 'retirada' : 'entrega';
        if (effectiveOrderType === 'entrega' && (!resolvedDeliveryAddress || resolvedDeliveryAddress.length < 5)) {
          throw AppError.badRequest('Informe o endereço completo para entrega do pedido.');
        }
        if (effectiveOrderType === 'retirada') {
          resolvedDeliveryAddress = undefined;
        }

        const resolvedLines: OrderCartLine[] = [];
        let calculatedTotal = 0;
        let calculatedQuantity = 0;

        for (const reqItem of rawLead.cartItems!) {
          const cleanItemId = reqItem.itemId.trim();
          let fullItem: StoreItem | null = null;

          if (pgReady) {
            fullItem = await itemRepository.findFullItemById(cleanItemId, 'produto').catch(() => null);
          } else {
            fullItem = diskStorage.getItems().find((i) => i.id === cleanItemId) || null;
          }

          if (!fullItem || fullItem.storeId !== cleanStoreId) {
            throw AppError.badRequest('Um ou mais itens do carrinho não pertencem à loja selecionada.');
          }
          if (fullItem.itemType !== 'produto') {
            throw AppError.badRequest('Apenas produtos podem ser adicionados ao carrinho de compras.');
          }
          if (
            (fullItem.status as string) === 'inativo' ||
            fullItem.status === 'pausado' ||
            fullItem.status === 'esgotado' ||
            fullItem.inStock === false
          ) {
            throw AppError.badRequest(`O produto "${fullItem.title}" não está disponível no momento.`);
          }

          const promo =
            typeof fullItem.promotionalPrice === 'number' && fullItem.promotionalPrice > 0
              ? fullItem.promotionalPrice
              : 0;
          const basePrice = typeof fullItem.price === 'number' && fullItem.price >= 0 ? fullItem.price : 0;
          const unitPrice = Math.round((promo > 0 ? promo : basePrice) * 100) / 100;

          const lineQty = reqItem.quantity;
          calculatedQuantity += lineQty;
          calculatedTotal += unitPrice * lineQty;

          resolvedLines.push({
            itemId: fullItem.id,
            title: fullItem.title,
            quantity: lineQty,
            unitPrice,
            notes: reqItem.notes?.trim() || undefined,
          });
        }

        calculatedTotal = Math.round(calculatedTotal * 100) / 100;
        authoritativeCartLines = resolvedLines;

        resolvedItemId = resolvedLines.length === 1 ? resolvedLines[0].itemId : 'geral';
        resolvedItemType = 'produto';
        resolvedItemPrice = calculatedTotal;
        resolvedProposalValue = calculatedTotal;
        resolvedQuantity = calculatedQuantity;
        resolvedOrderType = effectiveOrderType;

        const summaryTitle =
          resolvedLines.length === 1
            ? `${resolvedLines[0].quantity}x ${resolvedLines[0].title}`
            : `Pedido (${resolvedLines.length} itens / ${calculatedQuantity} un.): ${resolvedLines
                .map((l) => `${l.quantity}x ${l.title}`)
                .join(', ')}`;
        resolvedItemTitle = summaryTitle.slice(0, 200);

        const paymentLabel = formatPaymentMethodLabel(rawLead.paymentMethod);
        const changeSuffix =
          rawLead.paymentMethod === 'dinheiro_entrega' && rawLead.changeFor
            ? ` | Troco para: ${rawLead.changeFor}`
            : '';
        resolvedTradeDetails = `[Modalidade: ${
          effectiveOrderType === 'retirada' ? 'Retirada no Balcão' : 'Entrega em Domicílio'
        } | Itens: ${calculatedQuantity} un. | Pagamento: ${paymentLabel}${changeSuffix}]`.slice(0, 2000);

        resolvedClientMessage = formatCartOrderCrmMessage({
          items: resolvedLines.map((l) => ({
            title: l.title || 'Produto',
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            notes: l.notes,
          })),
          totalAmount: calculatedTotal,
          clientName: rawLead.clientName.trim(),
          clientPhone: rawLead.clientPhone.trim(),
          clientEmail: rawLead.clientEmail ? rawLead.clientEmail.trim().toLowerCase() : '',
          orderType: effectiveOrderType,
          deliveryAddress: resolvedDeliveryAddress,
          paymentMethod: rawLead.paymentMethod || 'outro',
          changeFor: rawLead.changeFor ?? undefined,
          customerNotes: rawLead.clientMessage,
        });
      } else if (rawLead.itemId && rawLead.itemId.trim() !== 'geral') {
        // 2b. Fluxo clássico de item único: validar se o item pertence a esta loja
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

      // 2c. Se for agendamento de serviço, força status inicial seguro ('pendente') e formata resumo de data/local
      let resolvedAppointmentStatus: ProposalLead['appointmentStatus'] | undefined;
      if (resolvedItemType === 'servico' && (rawLead.preferredDate || rawLead.serviceLocationType)) {
        resolvedAppointmentStatus = 'pendente';
        const dateLabel = formatPreferredDatePtBr(rawLead.preferredDate) || 'A combinar';
        const timePart = rawLead.preferredTime ? ` às ${rawLead.preferredTime}` : '';
        const periodPart = rawLead.preferredPeriod ? ` (${formatPreferredPeriodLabel(rawLead.preferredPeriod)})` : '';
        const locLabel = formatServiceLocationLabel(rawLead.serviceLocationType);
        resolvedTradeDetails = `[Agendamento: ${dateLabel}${timePart}${periodPart} | Local: ${locLabel}]`.slice(0, 2000);
        if (!resolvedClientMessage) {
          resolvedClientMessage = `Solicitação de agendamento para ${dateLabel}${timePart}${periodPart} — ${locLabel}.`;
        }
      }

      // 3. Gerar SEMPRE ID novo no servidor (impede overwrite de leads existentes)
      const leadId = `lead-${crypto.randomUUID()}`;
      const nowIso = new Date().toISOString();

      const lead: ProposalLead = {
        ...rawLead,
        id: leadId,
        storeId: cleanStoreId,
        itemId: resolvedItemId,
        itemTitle: resolvedItemTitle,
        itemType: resolvedItemType,
        itemPrice: resolvedItemPrice,
        proposalValue: resolvedProposalValue,
        quantity: resolvedQuantity,
        orderType: resolvedOrderType,
        deliveryAddress: resolvedDeliveryAddress,
        tradeDetails: resolvedTradeDetails,
        cartItems: authoritativeCartLines,
        preferredDate: rawLead.preferredDate ? rawLead.preferredDate.trim() : undefined,
        preferredPeriod: rawLead.preferredPeriod,
        preferredTime: rawLead.preferredTime ? rawLead.preferredTime.trim() : undefined,
        serviceLocationType: rawLead.serviceLocationType,
        appointmentStatus: resolvedAppointmentStatus,
        appointmentNote: undefined,
        appointmentUpdatedAt: undefined,
        clientName: rawLead.clientName.trim(),
        clientPhone: rawLead.clientPhone.trim(),
        clientEmail: rawLead.clientEmail ? rawLead.clientEmail.trim().toLowerCase() : '',
        clientMessage: resolvedClientMessage,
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

      // Dispara notificação por e-mail e push ao lojista em segundo plano (isolados entre si; não atrasam resposta do lead)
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

        try {
          await sendNewLeadPushNotification(cleanStoreId, { id: lead.id, itemTitle: lead.itemTitle });
        } catch (leadPushErr) {
          console.warn('[LeadRoutes] Aviso ao disparar notificação push de lead:', leadPushErr);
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
        const codeNeedle = needle.replace(/^#/, '').replace(/^lead-/i, '');
        diskLeads = diskLeads.filter((l) => {
          const rawCode = (l.id || '').replace(/^lead-/i, '').toLowerCase();
          return (
            (l.id || '').toLowerCase().includes(needle) ||
            (codeNeedle.length > 0 && rawCode.startsWith(codeNeedle)) ||
            (l.clientName || '').toLowerCase().includes(needle) ||
            (l.clientPhone || '').toLowerCase().includes(needle) ||
            (l.clientEmail || '').toLowerCase().includes(needle) ||
            (l.itemTitle || '').toLowerCase().includes(needle) ||
            (l.clientMessage || '').toLowerCase().includes(needle)
          );
        });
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
    const {
      status,
      notes,
      appointmentStatus,
      preferredDate,
      preferredPeriod,
      preferredTime,
      serviceLocationType,
      appointmentNote,
      notifyEmail,
    } = req.body as {
      status?: ProposalLead['status'];
      notes?: string;
      appointmentStatus?: ProposalLead['appointmentStatus'];
      preferredDate?: string;
      preferredPeriod?: ProposalLead['preferredPeriod'];
      preferredTime?: string;
      serviceLocationType?: ProposalLead['serviceLocationType'];
      appointmentNote?: string;
      notifyEmail?: boolean;
    };

    const pgReady = await isPostgresAvailable();
    const diskLead = diskStorage.getLeads().find((l) => l.id === id);
    const dbLead = pgReady ? await leadRepository.findFullLeadById(id).catch(() => null) : null;

    const existingLead = dbLead || diskLead;
    const targetStoreId = existingLead?.storeId;
    const targetType = existingLead?.itemType as SupportedLeadType | undefined;

    if (!targetStoreId) {
      throw AppError.notFound('Lead não encontrado.');
    }

    if (req.user?.role !== 'superadmin' && req.user?.storeId !== targetStoreId) {
      throw AppError.forbidden('Acesso negado: este lead pertence a outra loja.');
    }

    const hasScheduleChanges =
      appointmentStatus !== undefined ||
      preferredDate !== undefined ||
      preferredPeriod !== undefined ||
      preferredTime !== undefined ||
      serviceLocationType !== undefined ||
      appointmentNote !== undefined;

    const appointmentUpdatedAt = hasScheduleChanges ? new Date().toISOString() : undefined;

    const updatePayload = {
      status,
      notes,
      appointmentStatus,
      preferredDate,
      preferredPeriod,
      preferredTime,
      serviceLocationType,
      appointmentNote,
      appointmentUpdatedAt,
    };

    if (pgReady) {
      await leadRepository.updateLead(id, updatePayload, targetType);
    } else if (process.env.NODE_ENV === 'production') {
      throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para atualização de lead.');
    }

    const updatedList = diskStorage.updateLead(id, updatePayload);
    const updatedLead =
      (pgReady ? await leadRepository.findFullLeadById(id).catch(() => null) : null) ||
      updatedList.find((l) => l.id === id) ||
      null;

    // Registrar evento no histórico do CRM e opcionalmente notificar o cliente por e-mail
    let emailSent = false;
    if (
      updatedLead &&
      (appointmentStatus === 'confirmado' || appointmentStatus === 'reagendado')
    ) {
      const dateTxt = formatPreferredDatePtBr(updatedLead.preferredDate) || 'A combinar';
      const timeTxt = updatedLead.preferredTime ? ` às ${updatedLead.preferredTime}` : '';
      const periodTxt = updatedLead.preferredPeriod
        ? ` (${formatPreferredPeriodLabel(updatedLead.preferredPeriod)})`
        : '';
      const locTxt = formatServiceLocationLabel(updatedLead.serviceLocationType);
      const summaryContent =
        appointmentStatus === 'confirmado'
          ? `Agendamento confirmado para ${dateTxt}${timeTxt}${periodTxt} — ${locTxt}.${updatedLead.appointmentNote ? ` Obs: ${updatedLead.appointmentNote}` : ''}`
          : `Agendamento reagendado para ${dateTxt}${timeTxt}${periodTxt} — ${locTxt}.${updatedLead.appointmentNote ? ` Motivo/Obs: ${updatedLead.appointmentNote}` : ''}`;

      const scheduleLogMsg: LeadMessage = {
        id: `msg-${crypto.randomUUID()}`,
        leadId: updatedLead.id,
        storeId: updatedLead.storeId,
        senderRole: 'lojista',
        senderName: 'Agenda do CRM',
        channel: 'app',
        content: summaryContent,
        isRead: true,
        createdAt: appointmentUpdatedAt || new Date().toISOString(),
      };

      if (pgReady) {
        await leadMessageRepository.createMessage(scheduleLogMsg).catch(() => {});
      }
      diskStorage.saveLeadMessage(scheduleLogMsg);

      if (notifyEmail) {
        const targetStore = pgReady
          ? (await storeRepository.findById(updatedLead.storeId).catch(() => null)) ||
            diskStorage.findStoreById(updatedLead.storeId)
          : diskStorage.findStoreById(updatedLead.storeId);

        if (targetStore) {
          const mailRes = await sendServiceScheduleEmail(
            targetStore,
            updatedLead,
            appointmentStatus
          ).catch(() => ({ success: false }));
          emailSent = Boolean(mailRes.success);
        }
      }
    }

    res.json({
      success: true,
      message: 'Lead atualizado com sucesso.',
      lead: updatedLead,
      ...(hasScheduleChanges ? { emailSent } : {}),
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
