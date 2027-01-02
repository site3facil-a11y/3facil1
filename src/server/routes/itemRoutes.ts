import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { authenticateToken } from '../../middlewares/auth.js';
import { validateBody } from '../validation/validate.js';
import { createItemSchema } from '../validation/schemas.js';
import { itemRepository, SupportedItemType } from '../repositories/itemRepository.js';
import { isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { AppError } from '../errors/AppError.js';
import { StoreItem } from '../../types/store.js';
import { reconcileItems } from '../utils/itemReconciliation.js';

const router = Router();

const ALLOWED_ITEM_TYPES = new Set<SupportedItemType>(['veiculo', 'imovel', 'produto', 'servico']);

/**
 * GET /api/items
 * Lista anúncios paginados e filtrados da loja autenticada (ou loja informada por superadmin).
 */
router.get('/items', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuper = req.user?.role === 'superadmin';
    const userStoreId = req.user?.storeId;

    if (!isSuper && (!userStoreId || req.user?.role !== 'lojista')) {
      throw AppError.forbidden('Acesso negado aos anúncios.');
    }

    const requestedStoreId = typeof req.query.storeId === 'string' ? req.query.storeId.trim() : undefined;
    if (!isSuper && requestedStoreId && requestedStoreId !== userStoreId) {
      throw AppError.forbidden('Acesso negado: você só pode listar anúncios da sua própria loja.');
    }

    const effectiveStoreId = isSuper ? requestedStoreId : userStoreId;
    const rawItemType = typeof req.query.itemType === 'string' ? req.query.itemType.trim() : undefined;
    const itemType = rawItemType && ALLOWED_ITEM_TYPES.has(rawItemType as SupportedItemType)
      ? (rawItemType as SupportedItemType)
      : undefined;
    const status = typeof req.query.status === 'string' && req.query.status.trim() && req.query.status !== 'todos'
      ? req.query.status.trim()
      : undefined;
    const featured = req.query.featured === 'true' ? true : req.query.featured === 'false' ? false : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

    const pgReady = await isPostgresAvailable();
    if (pgReady) {
      const result = await itemRepository.listItems({
        storeId: effectiveStoreId,
        itemType,
        status,
        featured,
        q,
        page: 1,
        limit: 1000,
      });
      let diskItems = diskStorage.getItems();
      if (effectiveStoreId) diskItems = diskItems.filter((i) => i.storeId === effectiveStoreId);
      if (itemType) diskItems = diskItems.filter((i) => i.itemType === itemType);
      if (status) diskItems = diskItems.filter((i) => i.status === status);
      if (featured !== undefined) diskItems = diskItems.filter((i) => Boolean(i.featured) === featured);
      if (q) {
        const needle = q.toLowerCase();
        diskItems = diskItems.filter(
          (i) =>
            (i.title || '').toLowerCase().includes(needle) ||
            (i.description || '').toLowerCase().includes(needle)
        );
      }

      const reconciled = reconcileItems(result.items, diskItems, { context: 'GET /api/items' });
      reconciled.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const total = reconciled.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const paged = reconciled.slice((page - 1) * limit, page * limit);
      return res.json({ success: true, items: paged, total, page, limit, totalPages });
    }

    let items = diskStorage.getItems();
    if (effectiveStoreId) items = items.filter((i) => i.storeId === effectiveStoreId);
    if (itemType) items = items.filter((i) => i.itemType === itemType);
    if (status) items = items.filter((i) => i.status === status);
    if (featured !== undefined) items = items.filter((i) => Boolean(i.featured) === featured);
    if (q) {
      const needle = q.toLowerCase();
      items = items.filter(
        (i) =>
          (i.title || '').toLowerCase().includes(needle) ||
          (i.description || '').toLowerCase().includes(needle)
      );
    }

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = items.slice((page - 1) * limit, page * limit);

    return res.json({
      success: true,
      items: paged,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/items/:id
 * Detalhe de anúncio com validação estrita de propriedade da loja.
 */
router.get('/items/:id', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const isSuper = req.user?.role === 'superadmin';
    const userStoreId = req.user?.storeId;

    const pgReady = await isPostgresAvailable();
    const pgItem = pgReady
      ? await itemRepository.findFullItemById(id).catch(() => null)
      : null;
    const diskItem = diskStorage.getItems().find((i) => i.id === id) || null;

    const candidates = reconcileItems(
      pgItem ? [pgItem] : [],
      diskItem ? [diskItem] : [],
      { context: 'GET /api/items/:id' }
    );
    const resolvedItem = candidates[0] || null;
    if (!resolvedItem) {
      throw AppError.notFound('Anúncio não encontrado.');
    }

    if (!isSuper && resolvedItem.storeId !== userStoreId) {
      throw AppError.forbidden('Acesso negado: este anúncio pertence a outra loja.');
    }

    return res.json({ success: true, item: resolvedItem });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/items
 * Criação ou edição de item do catálogo.
 * O item DEVE pertencer à loja do usuário autenticado.
 * Se o ID já existir, impede apropriação por outra loja.
 */
router.post(
  '/items',
  authenticateToken,
  validateBody(createItemSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawItem = req.body as StoreItem;
      const isSuper = req.user?.role === 'superadmin';
      const userStoreId = req.user?.storeId;

      // 1. Se o id foi fornecido, verificar se já existe em outra loja
      if (rawItem.id) {
        const diskItem = diskStorage.getItems().find(i => i.id === rawItem.id);
        const dbItem = await itemRepository.findItemById(rawItem.id).catch(() => null);
        const existingStoreId = dbItem?.storeId || diskItem?.storeId;

        if (existingStoreId) {
          if (!isSuper && existingStoreId !== userStoreId) {
            throw AppError.forbidden('Você não tem permissão para editar este anúncio.');
          }
          // Nunca permite alterar o storeId de um item existente
          rawItem.storeId = existingStoreId;
        }
      }

      // 2. Se for novo item e o usuário for lojista, valida correspondência exata do storeId
      if (!isSuper) {
        if (!userStoreId) {
          throw AppError.forbidden('Sua conta ainda não está vinculada a uma loja.');
        }
        if (rawItem.storeId && rawItem.storeId !== userStoreId) {
          throw AppError.forbidden('Não foi possível salvar: este anúncio não pertence à sua loja.');
        }
        rawItem.storeId = userStoreId;
      }

      const nowIso = new Date().toISOString();
      const item: StoreItem = {
        ...rawItem,
        id: rawItem.id || `item-${crypto.randomUUID()}`,
        createdAt: rawItem.createdAt || nowIso,
        updatedAt: nowIso
      };

      // 3. PostgreSQL é a fonte primária para escritas; em produção falha se PG indisponível
      const pgReady = await isPostgresAvailable();
      let pgSaved = false;
      if (pgReady) {
        try {
          await itemRepository.upsertItem(item);
          pgSaved = true;
        } catch (dbErr: any) {
          console.error('[ItemRoutes] Falha ao gravar item no PostgreSQL:', dbErr);
          if (dbErr instanceof AppError) throw dbErr;
          throw new AppError(503, 'DB_UNAVAILABLE', 'Não foi possível salvar o anúncio agora. Aguarde alguns instantes e tente novamente.');
        }
      } else if (process.env.NODE_ENV === 'production') {
        console.error('[ItemRoutes] PostgreSQL indisponível ao criar/editar item.');
        throw new AppError(503, 'DB_UNAVAILABLE', 'Não foi possível salvar o anúncio agora. Aguarde alguns instantes e tente novamente.');
      }

      // Grava espelho em disco e confirma resultado
      const diskResult = diskStorage.saveItemChecked(item);
      if (!diskResult.success) {
        if (!pgSaved) {
          console.error(`[ItemRoutes] Falha ao gravar item '${item.id}' em disco.`);
          throw new AppError(500, 'STORAGE_WRITE_FAILED', 'Não foi possível salvar o anúncio agora. Tente novamente em instantes.');
        }
        console.error(`[ItemRoutes] ATENÇÃO: item '${item.id}' salvo no PostgreSQL, mas falha ao espelhar em disco.`);
      }

      res.status(201).json({
        success: true,
        item,
        persistedTo: pgSaved ? (diskResult.success ? 'postgres+disk' : 'postgres') : 'disk'
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/items/:id
 * Edição explícita de item
 */
router.put(
  '/items/:id',
  authenticateToken,
  validateBody(createItemSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const rawItem = req.body as StoreItem;
      const isSuper = req.user?.role === 'superadmin';
      const userStoreId = req.user?.storeId;

      const diskItem = diskStorage.getItems().find(i => i.id === id);
      const dbItem = await itemRepository.findItemById(id).catch(() => null);
      const existingStoreId = dbItem?.storeId || diskItem?.storeId;

      if (!existingStoreId) {
        throw AppError.notFound('Anúncio não encontrado para atualização.');
      }

      if (!isSuper && existingStoreId !== userStoreId) {
        throw AppError.forbidden('Você não tem permissão para editar este anúncio.');
      }

      const item: StoreItem = {
        ...rawItem,
        id,
        storeId: existingStoreId,
        updatedAt: new Date().toISOString()
      };

      const pgReady = await isPostgresAvailable();
      let pgSaved = false;
      if (pgReady) {
        try {
          await itemRepository.upsertItem(item);
          pgSaved = true;
        } catch (dbErr: any) {
          console.error('[ItemRoutes] Falha ao atualizar item no PostgreSQL:', dbErr);
          if (dbErr instanceof AppError) throw dbErr;
          throw new AppError(503, 'DB_UNAVAILABLE', 'Não foi possível atualizar o anúncio agora. Aguarde alguns instantes e tente novamente.');
        }
      } else if (process.env.NODE_ENV === 'production') {
        console.error('[ItemRoutes] PostgreSQL indisponível ao atualizar item.');
        throw new AppError(503, 'DB_UNAVAILABLE', 'Não foi possível atualizar o anúncio agora. Aguarde alguns instantes e tente novamente.');
      }

      const diskResult = diskStorage.saveItemChecked(item);
      if (!diskResult.success) {
        if (!pgSaved) {
          console.error(`[ItemRoutes] Falha ao atualizar item '${item.id}' em disco.`);
          throw new AppError(500, 'STORAGE_WRITE_FAILED', 'Não foi possível atualizar o anúncio agora. Tente novamente em instantes.');
        }
        console.error(`[ItemRoutes] ATENÇÃO: item '${item.id}' atualizado no PostgreSQL, mas falha ao espelhar em disco.`);
      }

      // Apagar arquivos de imagens removidas na edição
      const oldPhotos = ((diskItem as any)?.images || (dbItem?.data as any)?.fotos || []) as string[];
      const newPhotos = (item.images || []) as string[];
      if (Array.isArray(oldPhotos) && Array.isArray(newPhotos)) {
        const removedPhotos = oldPhotos.filter(p => !newPhotos.includes(p));
        const uploadsDir = process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads');
        for (const photoUrl of removedPhotos) {
          if (typeof photoUrl === 'string' && photoUrl.startsWith('/uploads/')) {
            const filename = path.basename(photoUrl);
            const filePath = path.join(uploadsDir, filename);
            const base = filename.replace(/\.(webp|jpg|jpeg|png)$/i, '');
            const thumbJpg = path.join(uploadsDir, `${base}-thumb.jpg`);
            const thumbWebp = path.join(uploadsDir, `${base}-thumb.webp`);
            try {
              if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
              if (fs.existsSync(thumbJpg)) fs.unlinkSync(thumbJpg);
              if (fs.existsSync(thumbWebp)) fs.unlinkSync(thumbWebp);
            } catch {}
          }
        }
      }

      res.json({
        success: true,
        item,
        persistedTo: pgSaved ? (diskResult.success ? 'postgres+disk' : 'postgres') : 'disk'
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/items/:id
 * O item DEVE pertencer a uma loja do usuário autenticado.
 */
router.delete(
  '/items/:id',
  authenticateToken,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const diskItem = diskStorage.getItems().find(i => i.id === id);
      const dbItem = await itemRepository.findItemById(id).catch(() => null);

      const targetStoreId = dbItem?.storeId || diskItem?.storeId;
      const targetType = (dbItem?.itemType || diskItem?.itemType || 'produto') as SupportedItemType;

      if (!targetStoreId) {
        throw AppError.notFound('Anúncio não encontrado.');
      }

      if (req.user?.role !== 'superadmin' && req.user?.storeId !== targetStoreId) {
        throw AppError.forbidden('Você não tem permissão para excluir este anúncio.');
      }

      const pgReady = await isPostgresAvailable();
      if (pgReady) {
        await itemRepository.deleteItem(id, targetType);
      } else if (process.env.NODE_ENV === 'production') {
        console.error('[ItemRoutes] PostgreSQL indisponível ao excluir item.');
        throw new AppError(503, 'DB_UNAVAILABLE', 'Não foi possível excluir o anúncio agora. Aguarde alguns instantes e tente novamente.');
      }

      diskStorage.deleteItem(id);

      // Apagar arquivos de imagem associados ao item do disco
      const photosToDelete: string[] = ((diskItem as any)?.images || (dbItem?.data as any)?.fotos || []) as string[];
      if (Array.isArray(photosToDelete)) {
        const uploadsDir = process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads');
        for (const photoUrl of photosToDelete) {
          if (typeof photoUrl === 'string' && photoUrl.startsWith('/uploads/')) {
            const filename = path.basename(photoUrl);
            const filePath = path.join(uploadsDir, filename);
            const base = filename.replace(/\.(webp|jpg|jpeg|png)$/i, '');
            const thumbJpg = path.join(uploadsDir, `${base}-thumb.jpg`);
            const thumbWebp = path.join(uploadsDir, `${base}-thumb.webp`);
            try {
              if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
              if (fs.existsSync(thumbJpg)) fs.unlinkSync(thumbJpg);
              if (fs.existsSync(thumbWebp)) fs.unlinkSync(thumbWebp);
            } catch {}
          }
        }
      }

      res.json({ success: true, message: 'Item excluído com sucesso.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
