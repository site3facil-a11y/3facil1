import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { authenticateToken, requireSuperAdmin, requireStoreOwner } from '../../middlewares/auth.js';
import { validateBody } from '../validation/validate.js';
import { createStoreSchema, updateStoreSchema, billingActionSchema, normalizeStoreType, normalizeStateUF } from '../validation/schemas.js';
import { storeRepository } from '../repositories/storeRepository.js';
import { isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage, hashTokenSha256 } from '../../../server/diskStorage.js';
import { AppError } from '../errors/AppError.js';
import { StoreProfile } from '../../types/store.js';
import { sendStoreInviteEmail } from '../../../server/emailService.js';
import { getTrustedAppUrl } from '../config/env.js';
import { tokenRepository } from '../repositories/tokenRepository.js';
import { applyBillingAction } from '../../utils/billing.js';
import { fetchStoreVisitsFromGa4 } from '../services/analyticsService.js';
import { getStoreItemAnalytics } from '../services/itemAnalyticsService.js';
import { itemRepository } from '../repositories/itemRepository.js';
import { leadRepository } from '../repositories/leadRepository.js';
import { reconcileItems } from '../utils/itemReconciliation.js';
import { buildPopularItemsRanking } from '../../utils/merchantAssistant.js';
import { ProposalLead, StoreItem } from '../../types/store.js';

const router = Router();

/**
 * POST /api/stores
 * Restrito estritamente ao Super Admin. Cria uma nova loja e gera convite seguro para o lojista definir sua senha.
 */
router.post(
  '/stores',
  authenticateToken,
  requireSuperAdmin,
  validateBody(createStoreSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawStore = req.body;
      const cleanEmail = (rawStore.ownerEmail || rawStore.email).toLowerCase().trim();
      const normalizedType = normalizeStoreType(rawStore.type);
      const normalizedState = normalizeStateUF(rawStore.state);

      const pgReady = isPostgresAvailable();

      // Garante slug único tanto em disco quanto no PostgreSQL
      let candidateSlug = String(rawStore.slug || 'loja')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, '_')
        .replace(/[^a-z0-9_-]+/g, '')
        .replace(/^[_-]+|[_-]+$/g, '')
        .slice(0, 30);
      if (candidateSlug.length < 2) {
        candidateSlug = `loja_${Date.now().toString(36).slice(-4)}`;
      }

      const baseSlug = candidateSlug;
      const diskSlugs = new Set(diskStorage.getStores().map(s => (s.slug || '').toLowerCase()));
      let counter = 2;
      while (diskSlugs.has(candidateSlug.toLowerCase()) || (pgReady && await storeRepository.slugExists(candidateSlug))) {
        candidateSlug = `${baseSlug.slice(0, 26)}_${counter}`;
        counter += 1;
      }

      // O servidor sempre gera o ID da loja — nunca aceita ID do cliente
      const newStoreId = `store-${crypto.randomUUID()}`;
      const newStore: StoreProfile = {
        id: newStoreId,
        name: rawStore.name,
        slug: candidateSlug,
        type: normalizedType,
        slogan: rawStore.slogan || '',
        description: rawStore.description || '',
        themeColor: rawStore.themeColor || '#2563eb',
        logoUrl: rawStore.logoUrl || null,
        bannerUrl: rawStore.bannerUrl || null,
        whatsapp: rawStore.whatsapp,
        phone: rawStore.phone || rawStore.whatsapp,
        email: rawStore.email.toLowerCase().trim(),
        ownerName: rawStore.ownerName || rawStore.name,
        ownerEmail: cleanEmail,
        ownerPhone: rawStore.ownerPhone || rawStore.whatsapp,
        city: rawStore.city || '',
        state: normalizedState,
        plan: rawStore.plan || 'pro',
        planName: rawStore.planName || 'Profissional',
        monthlyFee: rawStore.monthlyFee ?? 30,
        subscriptionStatus: rawStore.subscriptionStatus || 'ativo',
        nextDueDate: rawStore.nextDueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        isPublished: rawStore.isPublished !== false,
        enableWhatsApp: rawStore.enableWhatsApp !== false,
        enableEmailProposal: rawStore.enableEmailProposal !== false,
        currency: rawStore.currency || 'BRL',
        internalNotes: rawStore.internalNotes || '',
        createdAt: new Date().toISOString()
      };

      if (pgReady) {
        try {
          await storeRepository.createStore(newStore);
        } catch (pgErr: any) {
          console.error('[StoreRoutes] Erro ao gravar nova loja no PostgreSQL:', {
            code: pgErr?.code,
            message: pgErr?.message,
            detail: pgErr?.detail,
            storeType: normalizedType
          });
          if (pgErr?.code === '23505') {
            throw AppError.conflict('Já existe uma loja cadastrada com este identificador (slug).');
          }
          throw new AppError(503, 'DB_UNAVAILABLE', 'Erro ao gravar nova loja no banco de dados PostgreSQL.');
        }
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para gravação de loja.');
      }

      diskStorage.saveStore(newStore);

      // Gera token de convite criptograficamente seguro (SHA-256) para o lojista definir a sua própria senha
      const rawInviteToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashTokenSha256(rawInviteToken);
      const expiresAt = Date.now() + 24 * 60 * 60 * 1000;

      await tokenRepository.saveResetToken({
        tokenHash,
        email: cleanEmail,
        role: 'lojista',
        storeId: newStore.id,
        targetName: newStore.ownerName || newStore.name,
        expiresAt
      });

      // Disparo do e-mail de convite em segundo plano
      const appUrl = getTrustedAppUrl();
      const inviteUrl = `${appUrl}/?token=${rawInviteToken}&reset=true`;

      setImmediate(async () => {
        try {
          const result = await sendStoreInviteEmail(newStore, inviteUrl, appUrl);
          if (result.success && !result.simulated) {
            console.log(`[StoreRoutes] E-mail de convite para ${cleanEmail} despachado.`);
          } else {
            console.warn(`[StoreRoutes] Convite para ${cleanEmail} não enviado (simulado=${Boolean(result.simulated)}): ${result.message}`);
          }
        } catch (err: any) {
          console.error(`[StoreRoutes] Falha no disparo de convite para ${newStore.id}:`, err?.message || 'Erro desconhecido');
        }
      });

      res.status(201).json({
        success: true,
        store: newStore,
        emailQueued: true
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/stores/:id
 * Apenas pelo dono da loja ou superadmin.
 * Campos sensíveis (mensalidade, status_assinatura, plano, vencimentos, is_published) só o superadmin altera.
 */
router.put(
  '/stores/:id',
  authenticateToken,
  requireStoreOwner('id'),
  validateBody(updateStoreSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const updates = req.body as Partial<StoreProfile>;

      // 1. Verificar se a loja existe
      let existing = diskStorage.getStores().find(s => s.id === id);
      if (!existing) {
        existing = await storeRepository.findById(id);
      }
      if (!existing) {
        throw AppError.notFound('Loja não encontrada.');
      }

      // 2. Proteção de campos sensíveis para lojistas normais
      if (req.user?.role !== 'superadmin') {
        delete (updates as any).mensalidade;
        delete (updates as any).status_assinatura;
        delete (updates as any).plano;
        delete (updates as any).vencimentos;
        delete (updates as any).vencimento_mensalidade;
        delete (updates as any).data_ultimo_pagamento;
        delete (updates as any).is_published;
        delete (updates as any).billing_status;
        delete (updates as any).billing_due_date;
        delete (updates as any).amount_due;
        delete (updates as any).billing_history;
        delete (updates as any).billingStatus;
        delete (updates as any).billingDueDate;
        delete (updates as any).amountDue;
        delete (updates as any).billingHistory;

        updates.monthlyFee = existing.monthlyFee;
        updates.subscriptionStatus = existing.subscriptionStatus;
        updates.plan = existing.plan;
        updates.nextDueDate = existing.nextDueDate;
        updates.lastPaymentDate = existing.lastPaymentDate;
        updates.isPublished = existing.isPublished;
        updates.billingStatus = existing.billingStatus;
        updates.billingDueDate = existing.billingDueDate;
        updates.amountDue = existing.amountDue;
        updates.billingHistory = existing.billingHistory;
      }

      if (updates.type) {
        updates.type = normalizeStoreType(updates.type);
      }
      if (updates.state) {
        updates.state = normalizeStateUF(updates.state);
      }

      for (const mediaKey of ['logoUrl', 'bannerUrl'] as const) {
        const val = updates[mediaKey];
        if (typeof val === 'string' && val.trim()) {
          const trimmed = val.trim();
          if (/^(javascript|vbscript):/i.test(trimmed)) {
            throw AppError.badRequest('URL de imagem inválida.');
          }
        }
      }

      if (
        typeof updates.themeColor === 'string' &&
        updates.themeColor.trim().toLowerCase() !== (existing.themeColor || '').trim().toLowerCase() &&
        updates.themeColorCustomized === undefined
      ) {
        updates.themeColorCustomized = true;
      }

      const merged: StoreProfile = { ...existing, ...updates };

      // 3. PostgreSQL é a fonte da verdade
      const pgReady = isPostgresAvailable();
      let dbUpdated: StoreProfile | null = null;
      if (pgReady) {
        dbUpdated = await storeRepository.updateStore(id, merged);
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para atualização de loja.');
      }

      diskStorage.saveStore(dbUpdated || merged);

      res.json({
        success: true,
        store: dbUpdated || merged
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/stores/:id
 * Apenas pelo dono da loja ou superadmin.
 */
router.delete(
  '/stores/:id',
  authenticateToken,
  requireStoreOwner('id'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      let existing = diskStorage.getStores().find(s => s.id === id);
      if (!existing) {
        existing = await storeRepository.findById(id);
      }
      if (!existing) {
        throw AppError.notFound('Loja não encontrada para exclusão.');
      }

      const pgReady = await isPostgresAvailable();
      if (pgReady) {
        await storeRepository.deleteStore(id);
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para exclusão de loja.');
      }

      diskStorage.deleteStore(id);

      res.json({ success: true, message: 'Loja e todos os seus itens associados foram removidos com sucesso.' });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/stores/:id/billing
 * Restrito estritamente ao Super Admin. Registra ações de cobrança e histórico imutável no cliente.
 */
router.post(
  '/stores/:id/billing',
  authenticateToken,
  requireSuperAdmin,
  validateBody(billingActionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const pgReady = await isPostgresAvailable();

      let existing: StoreProfile | null | undefined = null;
      if (pgReady) {
        existing = await storeRepository.findById(id);
      }
      if (!existing) {
        existing = diskStorage.getStores().find(s => s.id === id) || null;
      }
      if (!existing) {
        throw AppError.notFound('Loja não encontrada.');
      }

      const { updatedStore, entry } = applyBillingAction(existing, req.body, {
        performedBy: req.user?.userId || req.user?.sub || 'superadmin',
      });

      let dbUpdated: StoreProfile | null = null;
      if (pgReady) {
        dbUpdated = await storeRepository.updateStore(id, {
          billingStatus: updatedStore.billingStatus,
          billingDueDate: updatedStore.billingDueDate,
          amountDue: updatedStore.amountDue,
          billingHistory: updatedStore.billingHistory,
          subscriptionStatus: updatedStore.subscriptionStatus,
          nextDueDate: updatedStore.nextDueDate,
          lastPaymentDate: updatedStore.lastPaymentDate,
          isPublished: updatedStore.isPublished,
          trialStatus: updatedStore.trialStatus,
        });
      } else if (process.env.NODE_ENV === 'production') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível para registrar cobrança.');
      }

      const finalStore = dbUpdated || updatedStore;
      diskStorage.saveStore(finalStore);

      res.json({
        success: true,
        store: finalStore,
        entry,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/stores/:id/analytics-visits
 * Retorna visitas da vitrine puxadas do Google Analytics 4 SOMENTE para a loja solicitada.
 * Protegido por autenticação e checagem de propriedade (lojista dono ou superadmin).
 */
router.get(
  '/stores/:id/analytics-visits',
  authenticateToken,
  requireStoreOwner('id'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        throw AppError.badRequest('ID da loja inválido.');
      }

      const pgReady = isPostgresAvailable();
      let store: StoreProfile | null = null;
      if (pgReady) {
        store = await storeRepository.findById(id).catch(() => null);
      }
      if (!store) {
        store = diskStorage.getStores().find((s) => s.id === id) || null;
      }
      if (!store) {
        throw AppError.notFound('Loja não encontrada.');
      }

      const rawDays = Number(req.query.days);
      const allowedDays = [7, 30, 90].includes(rawDays) ? rawDays : 30;
      const result = await fetchStoreVisitsFromGa4(store.slug, allowedDays);

      res.json({
        success: true,
        ...result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/stores/:id/popular-items
 * Ranking simples dos anúncios mais procurados (abertura_anuncio e propostas reais) e itens parados sem procura.
 * Protegido por autenticação e checagem de propriedade (lojista dono ou superadmin).
 */
router.get(
  '/stores/:id/popular-items',
  authenticateToken,
  requireStoreOwner('id'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        throw AppError.badRequest('ID da loja inválido.');
      }

      const pgReady = isPostgresAvailable();
      let store: StoreProfile | null = null;
      if (pgReady) {
        store = await storeRepository.findById(id).catch(() => null);
      }
      if (!store) {
        store = diskStorage.getStores().find((s) => s.id === id) || null;
      }
      if (!store) {
        throw AppError.notFound('Loja não encontrada.');
      }

      const rawDays = Number(req.query.days);
      const allowedDays = [7, 30, 90].includes(rawDays) ? rawDays : 30;

      const diskItems = diskStorage.getItems().filter((i) => i.storeId === id);
      let storeItems: StoreItem[] = diskItems;

      if (pgReady) {
        try {
          const pgItems: StoreItem[] = [];
          let page = 1;
          while (page <= 10) {
            const batch = await itemRepository.listItems({ storeId: id, page, limit: 100 });
            pgItems.push(...batch.items);
            if (batch.items.length < 100) break;
            page += 1;
          }
          storeItems = reconcileItems(pgItems, diskItems, { context: 'StorePopularItems' });
        } catch {
          storeItems = diskItems;
        }
      }

      const diskLeads = diskStorage.getLeads().filter((l) => l.storeId === id);
      let storeLeads: ProposalLead[] = diskLeads;

      if (pgReady) {
        try {
          const pgLeads: ProposalLead[] = [];
          let page = 1;
          while (page <= 10) {
            const batch = await leadRepository.listLeads({ storeId: id, page, limit: 200 });
            pgLeads.push(...batch.leads);
            if (batch.leads.length < 200) break;
            page += 1;
          }
          const byId = new Map<string, ProposalLead>();
          for (const lead of diskLeads) byId.set(lead.id, lead);
          for (const lead of pgLeads) byId.set(lead.id, lead);
          storeLeads = Array.from(byId.values());
        } catch {
          storeLeads = diskLeads;
        }
      }

      const analyticsSummary = getStoreItemAnalytics(store.id, allowedDays);
      const ranking = buildPopularItemsRanking({
        items: storeItems,
        leads: storeLeads,
        opensByItemId: analyticsSummary.opensByItemId,
        lastOpenedAtByItemId: analyticsSummary.lastOpenedAtByItemId,
        periodDays: allowedDays,
      });

      res.json({
        success: true,
        storeId: store.id,
        periodLabel: analyticsSummary.periodLabel,
        days: analyticsSummary.days,
        totalVisits: analyticsSummary.totalVisits,
        totalOpens: ranking.totalOpens,
        totalProposals: ranking.totalProposals,
        topItem: ranking.topItem,
        items: ranking.items,
        staleItems: ranking.staleItems,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
