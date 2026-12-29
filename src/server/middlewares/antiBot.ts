import type { Request, Response } from 'express';
import { getClientIp } from '../utils/clientIp.js';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TIMEOUT_MS = 6000;
const MIN_FORM_FILL_MS = 600;
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;

export interface AntiBotOptions {
  /** Rótulo amigável para mensagens de erro (ex: "Cadastro", "Proposta") */
  contextLabel: string;
  /** Mensagem retornada quando honeypot é acionado */
  honeypotErrorMessage?: string;
  /** Mensagem retornada quando o envio é rápido demais para um humano */
  tooFastErrorMessage?: string;
  /** Ignora tempo mínimo de preenchimento se explicitamente desativado */
  skipDwellCheck?: boolean;
}

export interface AntiBotResult {
  allowed: boolean;
  reason?: 'honeypot' | 'too_fast' | 'turnstile_missing' | 'turnstile_failed' | 'turnstile_error';
}

/**
 * Verificação invisível contra robôs para formulários públicos:
 * 1. Campo armadilha (honeypot: `website_hp` ou `hp_field`).
 * 2. Tempo mínimo de preenchimento (quando `form_started_at` é enviado pelo navegador).
 * 3. Cloudflare Turnstile invisível (quando `TURNSTILE_SECRET_KEY` está configurada no servidor).
 *
 * Nunca registra tokens, IPs completos ou dados pessoais nos logs.
 */
export async function verifyAntiBotSubmission(
  req: Request,
  res: Response,
  options: AntiBotOptions
): Promise<AntiBotResult> {
  const body = (req.body && typeof req.body === 'object') ? req.body : {};

  // 1. Campo armadilha (honeypot)
  const honeypotValue = body.website_hp ?? body.hp_field;
  if (honeypotValue !== undefined && honeypotValue !== null && String(honeypotValue).trim().length > 0) {
    res.status(400).json({
      error: options.honeypotErrorMessage || `${options.contextLabel} inválido.`
    });
    return { allowed: false, reason: 'honeypot' };
  }

  // 2. Tempo mínimo invisível de preenchimento (só avaliado quando enviado pelo cliente)
  if (!options.skipDwellCheck && body.form_started_at !== undefined && body.form_started_at !== null && body.form_started_at !== '') {
    const startedAt = Number(body.form_started_at);
    const now = Date.now();
    if (Number.isFinite(startedAt) && startedAt > 0) {
      const elapsed = now - startedAt;
      // Bloqueia envios impossíveis (< 600ms) ou timestamps muito no futuro (> 60s)
      if (elapsed < MIN_FORM_FILL_MS && elapsed > -60000) {
        res.status(400).json({
          error: options.tooFastErrorMessage || 'Envio muito rápido. Revise os dados e tente novamente.'
        });
        return { allowed: false, reason: 'too_fast' };
      }
      // Ignora silenciosamente timestamps obsoletos (> 24h) para não bloquear abas deixadas abertas
      if (elapsed < -60000 && Math.abs(elapsed) <= MAX_FORM_AGE_MS) {
        res.status(400).json({
          error: options.tooFastErrorMessage || 'Não foi possível validar o envio. Recarregue a página e tente novamente.'
        });
        return { allowed: false, reason: 'too_fast' };
      }
    }
  }

  // 3. Cloudflare Turnstile invisível (ativo quando TURNSTILE_SECRET_KEY está definida)
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (secretKey) {
    const rawToken = body.turnstileToken ?? body['cf-turnstile-response'];
    const turnstileToken = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!turnstileToken) {
      res.status(400).json({
        error: 'Validação de segurança (Turnstile) obrigatória.'
      });
      return { allowed: false, reason: 'turnstile_missing' };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TURNSTILE_TIMEOUT_MS);

    try {
      const formData = new URLSearchParams();
      formData.append('secret', secretKey);
      formData.append('response', turnstileToken);
      const clientIp = getClientIp(req);
      if (clientIp) {
        formData.append('remoteip', clientIp);
      }

      const cfRes = await fetch(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        body: formData,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: controller.signal
      });
      const cfData = (await cfRes.json().catch(() => null)) as { success?: boolean; 'error-codes'?: string[] } | null;

      if (!cfRes.ok || !cfData?.success) {
        const errorCodes = Array.isArray(cfData?.['error-codes']) ? cfData!['error-codes'].slice(0, 3).join(',') : 'unknown';
        console.warn(`[AntiBot] Verificação Turnstile recusada (${options.contextLabel}): status=${cfRes.status} codes=${errorCodes}`);
        res.status(400).json({
          error: 'Falha na verificação de segurança antibot (Turnstile).'
        });
        return { allowed: false, reason: 'turnstile_failed' };
      }
    } catch (cfErr: any) {
      console.warn(`[AntiBot] Erro ao consultar Turnstile (${options.contextLabel}):`, String(cfErr?.message || 'erro desconhecido').slice(0, 120));
      res.status(400).json({
        error: 'Erro ao validar desafio de segurança antibot.'
      });
      return { allowed: false, reason: 'turnstile_error' };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return { allowed: true };
}
