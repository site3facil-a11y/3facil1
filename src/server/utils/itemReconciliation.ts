import { StoreItem } from '../../types/store.js';

export interface ReconciliationOptions {
  context?: string;
  logger?: Pick<typeof console, 'warn' | 'info'>;
}

function getItemTimestampMs(item: Partial<StoreItem> & { updatedAt?: string; createdAt?: string }): number {
  const raw = item.updatedAt || item.createdAt;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Reconcilia itens vindos do PostgreSQL e do armazenamento em disco.
 * - Se um item existe nas duas bases, preserva a versão com timestamp mais recente (updatedAt || createdAt)
 *   e registra a divergência em log.
 * - Se um item existe apenas no disco (ex.: gravado em contingência), preserva o registro e registra em log
 *   para que um anúncio publicado nunca suma silenciosamente.
 */
export function reconcileItems(
  pgItems: StoreItem[],
  diskItems: StoreItem[],
  options: ReconciliationOptions = {}
): StoreItem[] {
  const context = options.context || 'ItemSync';
  const logger = options.logger || console;

  const merged = new Map<string, StoreItem>();
  for (const pgItem of pgItems) {
    if (!pgItem?.id) continue;
    merged.set(pgItem.id, pgItem);
  }

  for (const diskItem of diskItems) {
    if (!diskItem?.id) continue;
    const existingPg = merged.get(diskItem.id);

    if (!existingPg) {
      merged.set(diskItem.id, diskItem);
      logger.warn(
        `[${context}] Divergência detectada: item '${diskItem.id}' (loja '${diskItem.storeId}') existia apenas em disco e foi preservado.`
      );
      continue;
    }

    const pgTs = getItemTimestampMs(existingPg);
    const diskTs = getItemTimestampMs(diskItem);

    if (diskTs > pgTs) {
      merged.set(diskItem.id, diskItem);
      logger.warn(
        `[${context}] Divergência resolvida a favor do DISCO (mais recente): item '${diskItem.id}' (loja '${diskItem.storeId}') | disco=${diskItem.updatedAt || diskItem.createdAt} | pg=${existingPg.updatedAt || existingPg.createdAt}`
      );
    } else if (pgTs > diskTs) {
      logger.warn(
        `[${context}] Divergência resolvida a favor do POSTGRES (mais recente): item '${diskItem.id}' (loja '${diskItem.storeId}') | pg=${existingPg.updatedAt || existingPg.createdAt} | disco=${diskItem.updatedAt || diskItem.createdAt}`
      );
    }
  }

  return Array.from(merged.values());
}
