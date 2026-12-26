import { pool, isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { sendTrialEndedContractEmail } from '../../../server/emailService.js';
import { getTrustedAppUrl } from '../config/env.js';
import { StoreProfile } from '../../types/store.js';
import { normalizeYmdDate, getTodayInBelem, isTrialExpired } from '../../utils/trial.js';
import { normalizeStoreType, normalizeStateUF } from '../validation/schemas.js';

const RETRY_BACKOFF_MINUTES = [15, 60, 240, 720, 1440]; // 15m, 1h, 4h, 12h, 24h

export interface TrialSweepResult {
  checked: number;
  transitioned: number;
  emailsSent: number;
  emailsFailed: number;
  skippedLocked: boolean;
}

type ContractEmailSender = (
  store: StoreProfile,
  appUrl?: string
) => Promise<{ success: boolean; message: string; simulated?: boolean; queueId?: string }>;

let isSweepRunning = false;

function getNextRetryIso(attempts: number, now: Date): string {
  const idx = Math.max(0, Math.min(attempts - 1, RETRY_BACKOFF_MINUTES.length - 1));
  const waitMs = RETRY_BACKOFF_MINUTES[idx] * 60 * 1000;
  return new Date(now.getTime() + waitMs).toISOString();
}

function mapPgStoreRow(r: any): StoreProfile {
  const config = typeof r.configuracoes === 'string' ? JSON.parse(r.configuracoes) : (r.configuracoes || {});
  return {
    ...config,
    id: r.id,
    name: r.nome,
    slug: r.slug,
    type: normalizeStoreType(r.tipo || config.type),
    description: r.descricao || '',
    slogan: r.slogan || '',
    themeColor: r.theme_color || '#2563eb',
    logoUrl: r.logo_url,
    bannerUrl: r.banner_url,
    whatsapp: r.whatsapp || '',
    email: r.email || r.owner_email || '',
    phone: r.telefone || '',
    address: r.endereco || config.address || '',
    city: r.cidade || 'São Paulo',
    state: normalizeStateUF(r.estado || config.state),
    plan: r.plano || r.plano_tier || 'starter',
    monthlyFee: parseFloat(r.mensalidade) || 30,
    subscriptionStatus: r.status_assinatura,
    nextDueDate: normalizeYmdDate(r.vencimento_mensalidade) || config.nextDueDate || '',
    lastPaymentDate: r.data_ultimo_pagamento ? new Date(r.data_ultimo_pagamento).toISOString() : undefined,
    ownerName: r.owner_name || r.nome,
    ownerEmail: r.owner_email || r.email || '',
    ownerPhone: r.owner_phone || r.whatsapp || '',
    isPublished: r.is_published !== false,
    trialStartedAt: r.trial_started_at ? new Date(r.trial_started_at).toISOString() : (config.trialStartedAt ?? null),
    trialEndsAt: normalizeYmdDate(r.trial_ends_at) || normalizeYmdDate(config.trialEndsAt) || null,
    trialStatus: r.trial_status ?? config.trialStatus ?? null,
    trialContractEmailSentAt: r.trial_contract_email_sent_at ? new Date(r.trial_contract_email_sent_at).toISOString() : null,
    trialContractEmailAttempts: Number(r.trial_contract_email_attempts ?? 0),
    trialContractEmailLastError: r.trial_contract_email_last_error ?? null,
    trialContractEmailLastAttemptAt: r.trial_contract_email_last_attempt_at ? new Date(r.trial_contract_email_last_attempt_at).toISOString() : null,
    trialContractEmailNextRetryAt: r.trial_contract_email_next_retry_at ? new Date(r.trial_contract_email_next_retry_at).toISOString() : null,
    trialContractAcceptedAt: r.trial_contract_accepted_at ? new Date(r.trial_contract_accepted_at).toISOString() : null,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
  } as StoreProfile;
}

async function processExpiredTrialsPostgres(
  now: Date,
  sendContractEmailFn: ContractEmailSender
): Promise<TrialSweepResult> {
  const result: TrialSweepResult = {
    checked: 0,
    transitioned: 0,
    emailsSent: 0,
    emailsFailed: 0,
    skippedLocked: false,
  };

  const todayBelem = getTodayInBelem(now);
  const nowIso = now.toISOString();
  const appUrl = getTrustedAppUrl();

  const client = await pool.connect();
  let candidateIds: string[] = [];
  try {
    const res = await client.query(
      `SELECT id
       FROM usuarios.lojas
       WHERE trial_status IN ('em_degustacao', 'aguardando_decisao')
         AND trial_ends_at IS NOT NULL
         AND trial_ends_at <= $1::date
         AND trial_contract_email_sent_at IS NULL
         AND (trial_contract_email_next_retry_at IS NULL OR trial_contract_email_next_retry_at <= $2::timestamptz)
       ORDER BY trial_ends_at ASC
       LIMIT 50`,
      [todayBelem, nowIso]
    );
    candidateIds = res.rows.map((r: any) => r.id);
    result.checked = candidateIds.length;
  } finally {
    client.release();
  }

  for (const storeId of candidateIds) {
    // 1. Transição e reserva atômica da tentativa (idempotente entre réplicas/execuções simultâneas)
    let claimedStore: StoreProfile | null = null;
    let wasTransitioned = false;
    let attempts = 0;

    const claimClient = await pool.connect();
    try {
      await claimClient.query('BEGIN');
      const lockRes = await claimClient.query(
        `SELECT * FROM usuarios.lojas
         WHERE id = $1
           AND trial_status IN ('em_degustacao', 'aguardando_decisao')
           AND trial_ends_at IS NOT NULL
           AND trial_ends_at <= $2::date
           AND trial_contract_email_sent_at IS NULL
           AND (trial_contract_email_next_retry_at IS NULL OR trial_contract_email_next_retry_at <= $3::timestamptz)
         FOR UPDATE SKIP LOCKED`,
        [storeId, todayBelem, nowIso]
      );

      if (lockRes.rows.length === 0) {
        await claimClient.query('ROLLBACK');
        continue;
      }

      const row = lockRes.rows[0];
      wasTransitioned = row.trial_status === 'em_degustacao';
      attempts = Number(row.trial_contract_email_attempts || 0) + 1;
      const nextRetryIso = getNextRetryIso(attempts, now);

      const configPatch = {
        trialStatus: 'aguardando_decisao',
        subscriptionStatus: row.status_assinatura === 'trial' ? 'pendente' : row.status_assinatura,
        trialContractEmailAttempts: attempts,
        trialContractEmailLastAttemptAt: nowIso,
        trialContractEmailNextRetryAt: nextRetryIso,
      };

      const updRes = await claimClient.query(
        `UPDATE usuarios.lojas
         SET trial_status = 'aguardando_decisao',
             status_assinatura = CASE WHEN status_assinatura = 'trial' THEN 'pendente' ELSE status_assinatura END,
             trial_contract_email_attempts = $2,
             trial_contract_email_last_attempt_at = $3::timestamptz,
             trial_contract_email_next_retry_at = $4::timestamptz,
             configuracoes = COALESCE(configuracoes, '{}'::jsonb) || $5::jsonb,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING *`,
        [storeId, attempts, nowIso, nextRetryIso, JSON.stringify(configPatch)]
      );

      await claimClient.query('COMMIT');
      claimedStore = mapPgStoreRow(updRes.rows[0]);
      if (wasTransitioned) result.transitioned += 1;
    } catch (claimErr) {
      await claimClient.query('ROLLBACK').catch(() => {});
      console.warn('[TrialService] Erro ao reservar vencimento da degustação no PostgreSQL:', claimErr);
      continue;
    } finally {
      claimClient.release();
    }

    if (!claimedStore) continue;

    // 2. Disparo do e-mail único de fim de degustação + contrato (fora da transação SQL)
    let sendRes: { success: boolean; message: string; simulated?: boolean };
    try {
      sendRes = await sendContractEmailFn(claimedStore, appUrl);
    } catch (err: any) {
      sendRes = { success: false, message: err?.message || 'Erro desconhecido ao enviar e-mail.' };
    }

    const finClient = await pool.connect();
    try {
      if (sendRes.success && !sendRes.simulated) {
        const sentPatch = {
          trialContractEmailSentAt: nowIso,
          trialContractEmailLastError: null,
          trialContractEmailNextRetryAt: null,
        };
        const finRes = await finClient.query(
          `UPDATE usuarios.lojas
           SET trial_contract_email_sent_at = $2::timestamptz,
               trial_contract_email_last_error = NULL,
               trial_contract_email_next_retry_at = NULL,
               configuracoes = COALESCE(configuracoes, '{}'::jsonb) || $3::jsonb,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING *`,
          [storeId, nowIso, JSON.stringify(sentPatch)]
        );
        if (finRes.rows[0]) {
          diskStorage.saveStore(mapPgStoreRow(finRes.rows[0]));
        }
        result.emailsSent += 1;
      } else {
        const errText = (sendRes.simulated ? `Modo simulado: ${sendRes.message}` : sendRes.message || 'Falha no envio').slice(0, 500);
        const failPatch = {
          trialContractEmailLastError: errText,
        };
        const failRes = await finClient.query(
          `UPDATE usuarios.lojas
           SET trial_contract_email_last_error = $2,
               configuracoes = COALESCE(configuracoes, '{}'::jsonb) || $3::jsonb,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING *`,
          [storeId, errText, JSON.stringify(failPatch)]
        );
        if (failRes.rows[0]) {
          diskStorage.saveStore(mapPgStoreRow(failRes.rows[0]));
        }
        result.emailsFailed += 1;
      }
    } finally {
      finClient.release();
    }
  }

  return result;
}

async function processExpiredTrialsDisk(
  now: Date,
  sendContractEmailFn: ContractEmailSender
): Promise<TrialSweepResult> {
  const result: TrialSweepResult = {
    checked: 0,
    transitioned: 0,
    emailsSent: 0,
    emailsFailed: 0,
    skippedLocked: false,
  };

  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const appUrl = getTrustedAppUrl();

  const stores = diskStorage.getStores();
  const candidates = stores.filter((s) => {
    if (s.trialStatus !== 'em_degustacao' && s.trialStatus !== 'aguardando_decisao') return false;
    if (!isTrialExpired(s.trialEndsAt, now)) return false;
    if (s.trialContractEmailSentAt) return false;
    if (s.trialContractEmailNextRetryAt) {
      const retryMs = new Date(s.trialContractEmailNextRetryAt).getTime();
      if (!Number.isNaN(retryMs) && retryMs > nowMs) return false;
    }
    return true;
  });

  result.checked = candidates.length;

  for (const store of candidates) {
    const wasTransitioned = store.trialStatus === 'em_degustacao';
    const nextAttempts = Number(store.trialContractEmailAttempts || 0) + 1;
    const nextRetryIso = getNextRetryIso(nextAttempts, now);

    // Reserva estado de vencimento antes do envio (se o e-mail falhar, o vencimento NÃO é perdido)
    const claimed: StoreProfile = {
      ...store,
      trialStatus: 'aguardando_decisao',
      subscriptionStatus: store.subscriptionStatus === 'trial' ? 'pendente' : store.subscriptionStatus,
      trialContractEmailAttempts: nextAttempts,
      trialContractEmailLastAttemptAt: nowIso,
      trialContractEmailNextRetryAt: nextRetryIso,
    };
    diskStorage.saveStore(claimed);
    if (wasTransitioned) result.transitioned += 1;

    let sendRes: { success: boolean; message: string; simulated?: boolean };
    try {
      sendRes = await sendContractEmailFn(claimed, appUrl);
    } catch (err: any) {
      sendRes = { success: false, message: err?.message || 'Erro desconhecido ao enviar e-mail.' };
    }

    if (sendRes.success && !sendRes.simulated) {
      diskStorage.saveStore({
        ...claimed,
        trialContractEmailSentAt: nowIso,
        trialContractEmailLastError: null,
        trialContractEmailNextRetryAt: null,
      });
      result.emailsSent += 1;
    } else {
      const errText = (sendRes.simulated ? `Modo simulado: ${sendRes.message}` : sendRes.message || 'Falha no envio').slice(0, 500);
      diskStorage.saveStore({
        ...claimed,
        trialContractEmailLastError: errText,
      });
      result.emailsFailed += 1;
    }
  }

  return result;
}

/**
 * Rotina idempotente de vencimento de degustação de 3 meses e disparo único do e-mail de contrato.
 * - Ignora clientes antigos (trial_status null/undefined).
 * - Nunca duplica e-mails ou mudanças de estado.
 * - Em caso de falha no e-mail, mantém o vencimento e agenda nova tentativa segura (backoff exponencial).
 */
export async function processExpiredTrials(options?: {
  now?: Date;
  sendContractEmailFn?: ContractEmailSender;
}): Promise<TrialSweepResult> {
  if (isSweepRunning) {
    return { checked: 0, transitioned: 0, emailsSent: 0, emailsFailed: 0, skippedLocked: true };
  }

  isSweepRunning = true;
  const now = options?.now || new Date();
  const sender = options?.sendContractEmailFn || sendTrialEndedContractEmail;

  try {
    const pgReady = await isPostgresAvailable();
    if (pgReady) {
      return await processExpiredTrialsPostgres(now, sender);
    }
    return await processExpiredTrialsDisk(now, sender);
  } catch (err: any) {
    console.warn('[TrialService] Erro na rotina de vencimento da degustação:', err?.message || err);
    return { checked: 0, transitioned: 0, emailsSent: 0, emailsFailed: 0, skippedLocked: false };
  } finally {
    isSweepRunning = false;
  }
}

export function startTrialExpirationScheduler(): void {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST === 'true') return;

  const INITIAL_DELAY_MS = 10_000;
  const INTERVAL_MS = 60 * 60 * 1000; // Verifica a cada 1 hora

  const initialTimer = setTimeout(() => {
    processExpiredTrials().catch(() => {});
  }, INITIAL_DELAY_MS);
  initialTimer.unref();

  const periodicTimer = setInterval(() => {
    processExpiredTrials().catch(() => {});
  }, INTERVAL_MS);
  periodicTimer.unref();
}
