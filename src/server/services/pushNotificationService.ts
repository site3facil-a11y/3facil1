import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage, PushTokenRecord } from '../../../server/diskStorage.js';
import { pushTokenRepository } from '../repositories/pushTokenRepository.js';
import { ProposalLead } from '../../types/store.js';

const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const ANDROID_CHANNEL_ID = 'leads_novos';
const REQUEST_TIMEOUT_MS = 8000;
const FIREBASE_SECRET_FILE_RELATIVE = path.join('secrets', 'firebase-service-account.json');

export interface FirebaseServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

export interface PushDispatchResult {
  skipped: boolean;
  reason?: string;
  attempted: number;
  sent: number;
  removedInvalid: number;
  failed: number;
}

interface CachedAccessToken {
  cacheKey: string;
  accessToken: string;
  expiresAtMs: number;
}

let cachedToken: CachedAccessToken | null = null;

export function resetPushTokenCacheForTesting(): void {
  cachedToken = null;
}

type FirebaseConfigCheck =
  | { ok: true; account: FirebaseServiceAccount }
  | { ok: false; source: 'env' | 'file' | 'none'; detail: string };

function sanitizePushErrorMessage(raw: unknown, deviceToken?: string): string {
  let msg = String(raw || 'erro desconhecido');
  if (deviceToken) {
    msg = msg.split(deviceToken).join('[token-omitido]');
  }
  msg = msg.replace(/[A-Za-z0-9:_-]{40,}/g, '[redigido]');
  msg = msg.replace(/\s+/g, ' ').trim();
  return msg.slice(0, 160) || 'erro desconhecido';
}

function parseFirebaseServiceAccountDetailed(
  raw: string
): { ok: true; account: FirebaseServiceAccount } | { ok: false; detail: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, detail: 'valor vazio' };

  let jsonStr = trimmed;
  if (!trimmed.startsWith('{')) {
    try {
      jsonStr = Buffer.from(trimmed, 'base64').toString('utf-8').trim();
    } catch {
      return { ok: false, detail: 'base64 inválido' };
    }
  }

  let parsed: any;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return { ok: false, detail: 'JSON inválido ou malformado (verifique aspas extras ou base64)' };
  }

  const projectId = typeof parsed?.project_id === 'string' ? parsed.project_id.trim() : '';
  const clientEmail = typeof parsed?.client_email === 'string' ? parsed.client_email.trim() : '';
  const privateKeyRaw = typeof parsed?.private_key === 'string' ? parsed.private_key : '';
  const privateKey = privateKeyRaw.replace(/\\n/g, '\n').trim();

  if (!projectId || !/^[a-z0-9-]+$/i.test(projectId) || !clientEmail || !privateKey) {
    return { ok: false, detail: 'campos obrigatórios ausentes ou inválidos (project_id, client_email, private_key)' };
  }

  return { ok: true, account: { projectId, clientEmail, privateKey } };
}

function readFirebaseServiceAccountFromFileDetailed(): FirebaseConfigCheck {
  try {
    const secretsDir = path.resolve(process.cwd(), 'secrets');
    const resolvedFile = path.resolve(process.cwd(), FIREBASE_SECRET_FILE_RELATIVE);
    if (!resolvedFile.startsWith(secretsDir + path.sep)) {
      return { ok: false, source: 'none', detail: 'nenhuma configuração encontrada' };
    }
    if (!fs.existsSync(resolvedFile) || !fs.statSync(resolvedFile).isFile()) {
      return { ok: false, source: 'none', detail: 'FIREBASE_SERVICE_ACCOUNT_JSON e secrets/firebase-service-account.json ausentes' };
    }
    const content = fs.readFileSync(resolvedFile, 'utf-8');
    const parsed = parseFirebaseServiceAccountDetailed(content);
    if (parsed.ok === true) {
      return parsed;
    }
    return { ok: false, source: 'file', detail: `secrets/firebase-service-account.json malformado (${parsed.detail})` };
  } catch {
    return { ok: false, source: 'file', detail: 'erro ao ler secrets/firebase-service-account.json' };
  }
}

function inspectFirebaseServiceAccount(): FirebaseConfigCheck {
  const rawEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawEnv) {
    const parsed = parseFirebaseServiceAccountDetailed(rawEnv);
    if (parsed.ok === true) {
      return parsed;
    }
    return { ok: false, source: 'env', detail: `FIREBASE_SERVICE_ACCOUNT_JSON malformada (${parsed.detail})` };
  }

  return readFirebaseServiceAccountFromFileDetailed();
}

export function getFirebaseServiceAccount(): FirebaseServiceAccount | null {
  const checked = inspectFirebaseServiceAccount();
  return checked.ok ? checked.account : null;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function createSignedJwt(account: FirebaseServiceAccount): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: account.clientEmail,
      scope: FCM_SCOPE,
      aud: OAUTH_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(account.privateKey));
  return `${signingInput}.${signature}`;
}

async function getAccessToken(account: FirebaseServiceAccount): Promise<string> {
  const cacheKey = `${account.projectId}:${account.clientEmail}`;
  if (cachedToken && cachedToken.cacheKey === cacheKey && cachedToken.expiresAtMs > Date.now() + 60_000) {
    return cachedToken.accessToken;
  }

  const assertion = createSignedJwt(account);
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const res = await fetch(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`Falha ao autenticar no Firebase OAuth2 (HTTP ${res.status}).`);
  }

  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Resposta OAuth2 do Firebase sem access_token.');
  }

  const expiresInSec = Number(data.expires_in) > 0 ? Number(data.expires_in) : 3600;
  cachedToken = {
    cacheKey,
    accessToken: data.access_token,
    expiresAtMs: Date.now() + expiresInSec * 1000,
  };
  return data.access_token;
}

export function isInvalidFcmTokenResponse(httpStatus: number, payload: any): boolean {
  const errObj = payload?.error;
  if (!errObj || typeof errObj !== 'object') return false;

  const statusText = typeof errObj.status === 'string' ? errObj.status.toUpperCase() : '';
  const messageText = typeof errObj.message === 'string' ? errObj.message : '';
  const details = Array.isArray(errObj.details) ? errObj.details : [];

  const detailCodes = details
    .map((d: any) => (typeof d?.errorCode === 'string' ? d.errorCode.toUpperCase() : ''))
    .filter(Boolean);

  if (detailCodes.includes('UNREGISTERED')) {
    return true;
  }

  if (httpStatus === 404 && (statusText === 'NOT_FOUND' || /not found|not registered/i.test(messageText))) {
    return true;
  }

  if (
    (detailCodes.includes('INVALID_ARGUMENT') || statusText === 'INVALID_ARGUMENT' || httpStatus === 400) &&
    /registration token|not a valid fcm|invalid.*token/i.test(messageText)
  ) {
    return true;
  }

  return false;
}

export function buildNewLeadFcmMessage(deviceToken: string, lead: Pick<ProposalLead, 'id' | 'itemTitle'>) {
  const rawTitle = (lead.itemTitle || '').trim();
  const safeItemTitle = (rawTitle || 'Novo interesse na sua vitrine').slice(0, 160);

  return {
    message: {
      token: deviceToken,
      notification: {
        title: 'Nova proposta recebida',
        body: safeItemTitle,
      },
      data: {
        leadId: String(lead.id),
      },
      android: {
        priority: 'high',
        notification: {
          channel_id: ANDROID_CHANNEL_ID,
        },
      },
    },
  };
}

async function listTokensForStore(storeId: string): Promise<PushTokenRecord[]> {
  const pgReady = await isPostgresAvailable();
  if (pgReady) {
    try {
      return await pushTokenRepository.findByStoreId(storeId);
    } catch {
      return diskStorage.getPushTokensByStore(storeId);
    }
  }
  return diskStorage.getPushTokensByStore(storeId);
}

async function deleteInvalidToken(token: string): Promise<void> {
  const pgReady = await isPostgresAvailable();
  if (pgReady) {
    await pushTokenRepository.removeByToken(token).catch(() => false);
  }
  diskStorage.removePushTokenByValue(token);
}

/**
 * Envia notificação push via FCM HTTP v1 para todos os aparelhos registrados do lojista.
 * - Pula silenciosamente se FIREBASE_SERVICE_ACCOUNT_JSON não estiver configurada.
 * - Envia somente título curto + nome do item + leadId + canal Android "leads_novos" (sem PII do cliente).
 * - Remove automaticamente tokens reportados como inválidos/expirados pelo Firebase.
 * - Nunca propaga exceções para impedir a gravação do lead ou outros avisos.
 */
export async function sendNewLeadPushNotification(
  storeId: string,
  lead: Pick<ProposalLead, 'id' | 'itemTitle'>
): Promise<PushDispatchResult> {
  let attempted = 0;
  let sent = 0;
  let removedInvalid = 0;
  let failed = 0;

  try {
    const configCheck = inspectFirebaseServiceAccount();
    if (configCheck.ok === false) {
      console.warn(
        `[PushService] loja=${storeId} lead=${lead.id} | Configuração do Firebase indisponível: ${configCheck.detail}. Resumo: tentados=0 enviados=0 falharam=0 removidos=0 motivo=missing_config`
      );
      return { skipped: true, reason: 'missing_config', attempted: 0, sent: 0, removedInvalid: 0, failed: 0 };
    }

    const account = configCheck.account;
    const records = await listTokensForStore(storeId);
    if (records.length === 0) {
      console.info(
        `[PushService] loja=${storeId} lead=${lead.id} | Nenhum aparelho registrado para esta loja. Resumo: tentados=0 enviados=0 falharam=0 removidos=0 motivo=no_tokens`
      );
      return { skipped: true, reason: 'no_tokens', attempted: 0, sent: 0, removedInvalid: 0, failed: 0 };
    }

    const accessToken = await getAccessToken(account);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.projectId)}/messages:send`;

    const uniqueTokens = Array.from(new Set(records.map((r) => r.token).filter(Boolean)));
    attempted = uniqueTokens.length;

    await Promise.allSettled(
      uniqueTokens.map(async (deviceToken) => {
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(buildNewLeadFcmMessage(deviceToken, lead)),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          });

          if (res.ok) {
            sent += 1;
            return;
          }

          const errPayload = await res.json().catch(() => null);
          const fcmStatus = typeof errPayload?.error?.status === 'string' ? errPayload.error.status : '';
          const fcmDetailCode = Array.isArray(errPayload?.error?.details)
            ? errPayload.error.details.find((d: any) => typeof d?.errorCode === 'string')?.errorCode || ''
            : '';
          const fcmCodeLabel = fcmDetailCode || fcmStatus;
          const codePart = fcmCodeLabel ? ` code=${fcmCodeLabel}` : '';
          const rawMsg = typeof errPayload?.error?.message === 'string' ? errPayload.error.message : '';
          const msgPart = rawMsg ? ` motivo="${sanitizePushErrorMessage(rawMsg, deviceToken)}"` : '';

          if (isInvalidFcmTokenResponse(res.status, errPayload)) {
            await deleteInvalidToken(deviceToken);
            removedInvalid += 1;
            const remaining = Math.max(0, uniqueTokens.length - removedInvalid);
            console.warn(
              `[PushService] loja=${storeId} lead=${lead.id} | Aparelho removido por token inválido (status=${res.status}${codePart}). restaram=${remaining}`
            );
            return;
          }

          failed += 1;
          console.warn(
            `[PushService] loja=${storeId} lead=${lead.id} | Firebase recusou o envio (status=${res.status}${codePart}${msgPart}).`
          );
        } catch (sendErr: any) {
          failed += 1;
          console.warn(
            `[PushService] loja=${storeId} lead=${lead.id} | Erro de comunicação com o Firebase: ${sanitizePushErrorMessage(sendErr?.message || 'erro desconhecido', deviceToken)}`
          );
        }
      })
    );

    if (sent > 0 && failed === 0 && removedInvalid === 0) {
      console.info(
        `[PushService] loja=${storeId} lead=${lead.id} | Resumo: tentados=${attempted} enviados=${sent} falharam=${failed} removidos=${removedInvalid}`
      );
    } else if (sent > 0) {
      console.warn(
        `[PushService] loja=${storeId} lead=${lead.id} | Resumo: tentados=${attempted} enviados=${sent} falharam=${failed} removidos=${removedInvalid}`
      );
    } else {
      const reasonSummary = removedInvalid === attempted ? 'all_tokens_invalid' : 'fcm_error';
      console.warn(
        `[PushService] loja=${storeId} lead=${lead.id} | Resumo: tentados=${attempted} enviados=0 falharam=${failed} removidos=${removedInvalid} motivo=${reasonSummary}`
      );
    }

    return {
      skipped: false,
      attempted,
      sent,
      removedInvalid,
      failed,
    };
  } catch (err: any) {
    console.warn(
      `[PushService] loja=${storeId} lead=${lead.id} | Falha ao enviar notificação push de novo lead: ${sanitizePushErrorMessage(err?.message || 'erro desconhecido')} | Resumo: tentados=${attempted} enviados=${sent} falharam=${Math.max(failed, 1)} removidos=${removedInvalid} motivo=error`
    );
    return { skipped: false, reason: 'error', attempted, sent, removedInvalid, failed: Math.max(failed, 1) };
  }
}
