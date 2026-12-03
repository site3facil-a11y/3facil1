import { useState, useEffect, useCallback, useMemo } from 'react';
import { CartItem, ProductItem, StoreItem, StoreType } from '../types/store';
import { normalizeImageUrl } from '../utils/formatters';

const CART_STORAGE_PREFIX = '3facil_cart_';
const MAX_ITEM_QTY = 999;

export function getCartStorageKey(storeId: string): string {
  return `${CART_STORAGE_PREFIX}${storeId}`;
}

export function getProductEffectivePrice(item: Pick<ProductItem, 'price' | 'promotionalPrice'>): number {
  const promo =
    typeof item.promotionalPrice === 'number' && item.promotionalPrice > 0
      ? item.promotionalPrice
      : 0;
  const base = typeof item.price === 'number' && item.price >= 0 ? item.price : 0;
  return Math.round((promo > 0 ? promo : base) * 100) / 100;
}

function readStoredCart(storeId?: string | null): CartItem[] {
  if (typeof window === 'undefined' || !storeId) return [];
  try {
    const raw = localStorage.getItem(getCartStorageKey(storeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (it): it is CartItem =>
          Boolean(it) &&
          typeof it.itemId === 'string' &&
          it.itemId.trim().length > 0 &&
          typeof it.quantity === 'number' &&
          Number.isFinite(it.quantity) &&
          it.quantity > 0
      )
      .map((it) => ({
        itemId: it.itemId,
        title: typeof it.title === 'string' ? it.title : 'Produto',
        price: typeof it.price === 'number' && Number.isFinite(it.price) ? it.price : 0,
        promotionalPrice:
          typeof it.promotionalPrice === 'number' && it.promotionalPrice > 0
            ? it.promotionalPrice
            : undefined,
        unitPrice:
          typeof it.unitPrice === 'number' && Number.isFinite(it.unitPrice)
            ? it.unitPrice
            : typeof it.price === 'number'
            ? it.price
            : 0,
        quantity: Math.min(MAX_ITEM_QTY, Math.max(1, Math.floor(it.quantity))),
        imageUrl: typeof it.imageUrl === 'string' ? it.imageUrl : undefined,
        category: typeof it.category === 'string' ? it.category : undefined,
        sku: typeof it.sku === 'string' ? it.sku : undefined,
        notes: typeof it.notes === 'string' ? it.notes.slice(0, 300) : undefined,
      }));
  } catch {
    return [];
  }
}

function writeStoredCart(storeId: string, items: CartItem[]): void {
  if (typeof window === 'undefined' || !storeId) return;
  try {
    if (items.length === 0) {
      localStorage.removeItem(getCartStorageKey(storeId));
    } else {
      localStorage.setItem(getCartStorageKey(storeId), JSON.stringify(items));
    }
  } catch {
    // Ignora falha de quota ou modo privado
  }
}

export function useStoreCart(
  storeId: string | undefined | null,
  storeType: StoreType | undefined | null,
  catalogItems: StoreItem[] = []
) {
  const isEnabled = storeType === 'produto' && Boolean(storeId);
  const [rawItems, setRawItems] = useState<CartItem[]>(() =>
    isEnabled && storeId ? readStoredCart(storeId) : []
  );
  const [lastAddedItemId, setLastAddedItemId] = useState<string | null>(null);

  // Recarrega o carrinho isolado quando a loja ativa mudar
  useEffect(() => {
    if (!isEnabled || !storeId) {
      setRawItems([]);
      return;
    }
    setRawItems(readStoredCart(storeId));
  }, [storeId, isEnabled]);

  // Persiste no localStorage da loja específica
  useEffect(() => {
    if (!isEnabled || !storeId) return;
    writeStoredCart(storeId, rawItems);
  }, [rawItems, storeId, isEnabled]);

  // Sincroniza título e preço atualizado com os itens carregados no catálogo
  const items = useMemo<CartItem[]>(() => {
    if (!isEnabled) return [];
    if (catalogItems.length === 0) return rawItems;

    const catalogById = new Map<string, StoreItem>();
    for (const ci of catalogItems) {
      catalogById.set(ci.id, ci);
    }

    return rawItems.map((cartIt) => {
      const live = catalogById.get(cartIt.itemId);
      if (!live || live.itemType !== 'produto') return cartIt;
      const unitPrice = getProductEffectivePrice(live);
      const imageUrl =
        live.images && live.images.length > 0 && live.images[0]?.trim()
          ? normalizeImageUrl(live.images[0].trim())
          : cartIt.imageUrl;
      return {
        ...cartIt,
        title: live.title,
        price: live.price,
        promotionalPrice: live.promotionalPrice,
        unitPrice,
        imageUrl,
        category: live.category,
        sku: live.sku,
      };
    });
  }, [rawItems, catalogItems, isEnabled]);

  const totalItemsCount = useMemo(
    () => items.reduce((acc, it) => acc + it.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () => Math.round(items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0) * 100) / 100,
    [items]
  );

  const addToCart = useCallback(
    (item: StoreItem, quantity = 1, notes?: string) => {
      if (!isEnabled || item.itemType !== 'produto') return;
      const safeQty = Math.min(MAX_ITEM_QTY, Math.max(1, Math.floor(quantity)));
      const unitPrice = getProductEffectivePrice(item);
      const imageUrl =
        item.images && item.images.length > 0 && item.images[0]?.trim()
          ? normalizeImageUrl(item.images[0].trim())
          : undefined;

      setRawItems((prev) => {
        const idx = prev.findIndex((x) => x.itemId === item.id);
        if (idx >= 0) {
          const updated = [...prev];
          const existing = updated[idx];
          updated[idx] = {
            ...existing,
            title: item.title,
            price: item.price,
            promotionalPrice: item.promotionalPrice,
            unitPrice,
            imageUrl: imageUrl || existing.imageUrl,
            quantity: Math.min(MAX_ITEM_QTY, existing.quantity + safeQty),
            notes: notes !== undefined ? notes.trim().slice(0, 300) : existing.notes,
          };
          return updated;
        }
        return [
          ...prev,
          {
            itemId: item.id,
            title: item.title,
            price: item.price,
            promotionalPrice: item.promotionalPrice,
            unitPrice,
            quantity: safeQty,
            imageUrl,
            category: item.category,
            sku: item.sku,
            notes: notes?.trim() ? notes.trim().slice(0, 300) : undefined,
          },
        ];
      });

      setLastAddedItemId(item.id);
      setTimeout(() => {
        setLastAddedItemId((curr) => (curr === item.id ? null : curr));
      }, 1500);
    },
    [isEnabled]
  );

  const updateQuantity = useCallback(
    (itemId: string, nextQty: number) => {
      if (!isEnabled) return;
      if (nextQty <= 0) {
        setRawItems((prev) => prev.filter((it) => it.itemId !== itemId));
        return;
      }
      const safeQty = Math.min(MAX_ITEM_QTY, Math.floor(nextQty));
      setRawItems((prev) =>
        prev.map((it) => (it.itemId === itemId ? { ...it, quantity: safeQty } : it))
      );
    },
    [isEnabled]
  );

  const updateItemNotes = useCallback(
    (itemId: string, notes: string) => {
      if (!isEnabled) return;
      const clean = notes.slice(0, 300);
      setRawItems((prev) =>
        prev.map((it) => (it.itemId === itemId ? { ...it, notes: clean } : it))
      );
    },
    [isEnabled]
  );

  const removeFromCart = useCallback(
    (itemId: string) => {
      if (!isEnabled) return;
      setRawItems((prev) => prev.filter((it) => it.itemId !== itemId));
    },
    [isEnabled]
  );

  const clearCart = useCallback(() => {
    setRawItems([]);
    if (storeId) {
      writeStoredCart(storeId, []);
    }
  }, [storeId]);

  const getItemQuantity = useCallback(
    (itemId: string): number => {
      if (!isEnabled) return 0;
      return items.find((it) => it.itemId === itemId)?.quantity || 0;
    },
    [items, isEnabled]
  );

  return {
    isEnabled,
    items,
    totalItemsCount,
    subtotal,
    lastAddedItemId,
    addToCart,
    updateQuantity,
    updateItemNotes,
    removeFromCart,
    clearCart,
    getItemQuantity,
  };
}
