import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { Request, Response } from 'express';
import { getClientIp } from '../utils/clientIp.js';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const isTestEnv = () => Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');
const shouldSkipRateLimit = () => (process.env.RATE_LIMIT_ENABLED === 'true' ? false : isTestEnv());

const clientIpKeyGenerator = (req: Request): string => ipKeyGenerator(getClientIp(req));

export function formatRetryMinutes(retryAfterSeconds: number): string {
  const mins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `${mins} ${mins === 1 ? 'minuto' : 'minutos'}`;
}

export function sendRateLimitResponse(
  res: Response,
  payload: { code: string; message: string; retryAfterSeconds: number }
): void {
  const seconds = Math.max(1, Math.ceil(payload.retryAfterSeconds));
  res.setHeader('Retry-After', String(seconds));
  res.status(429).json({
    error: {
      code: payload.code,
      message: payload.message,
      retryAfterSeconds: seconds,
    },
  });
}

function resolveRetryAfterSeconds(req: Request, res: Response, windowMs: number): number {
  const rateLimitInfo = (req as any).rateLimit;
  if (rateLimitInfo?.resetTime instanceof Date) {
    const diff = Math.ceil((rateLimitInfo.resetTime.getTime() - Date.now()) / 1000);
    if (Number.isFinite(diff) && diff > 0) return diff;
  }

  const headerVal = res.getHeader('Retry-After');
  const parsed = Number(Array.isArray(headerVal) ? headerVal[0] : headerVal);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.ceil(parsed);
  }

  return Math.max(1, Math.ceil(windowMs / 1000));
}

function buildRateLimitOptions(config: {
  windowMs: number;
  max: number;
  code: string;
  message: (retryAfterSeconds: number) => string;
  skipSuccessfulRequests?: boolean;
}) {
  return {
    windowMs: config.windowMs,
    max: config.max,
    skip: shouldSkipRateLimit,
    skipSuccessfulRequests: config.skipSuccessfulRequests ?? false,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientIpKeyGenerator,
    handler: (req: Request, res: Response) => {
      const retryAfterSeconds = resolveRetryAfterSeconds(req, res, config.windowMs);
      sendRateLimitResponse(res, {
        code: config.code,
        message: config.message(retryAfterSeconds),
        retryAfterSeconds,
      });
    },
  };
}

export const globalLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: 15 * MINUTE_MS,
    max: 300,
    code: 'TOO_MANY_REQUESTS',
    message: (s) => `Muitas requisições. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

/**
 * POST /api/auth/login: 10 falhas por 15 min por IP (logins bem-sucedidos não contam).
 */
export const loginLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: 15 * MINUTE_MS,
    max: 10,
    skipSuccessfulRequests: true,
    code: 'TOO_MANY_LOGIN_ATTEMPTS',
    message: (s) => `Muitas tentativas de login. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

/**
 * POST /api/auth/register: 5 cadastros por hora por IP.
 */
export const registerIpLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: HOUR_MS,
    max: 5,
    code: 'TOO_MANY_REGISTRATIONS',
    message: (s) => `Muitas tentativas de cadastro. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

/**
 * POST /api/auth/forgot-password: 5 solicitações por hora por IP.
 */
export const forgotPasswordIpLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: HOUR_MS,
    max: 5,
    code: 'TOO_MANY_PASSWORD_RESETS',
    message: (s) => `Muitas solicitações de redefinição de senha. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

/**
 * POST /api/auth/resend-verification: 5 solicitações por hora por IP.
 */
export const resendVerificationIpLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: HOUR_MS,
    max: 5,
    code: 'TOO_MANY_VERIFICATION_RESENDS',
    message: (s) => `Muitos reenvios de confirmação. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

/**
 * POST /api/auth/reset-password: 20 tentativas por hora por IP.
 */
export const resetPasswordIpLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: HOUR_MS,
    max: 20,
    code: 'TOO_MANY_PASSWORD_RESET_ATTEMPTS',
    message: (s) => `Muitas tentativas de redefinição de senha. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

/**
 * GET /api/auth/verify-email: 20 tentativas por hora por IP.
 */
export const verifyEmailIpLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: HOUR_MS,
    max: 20,
    code: 'TOO_MANY_VERIFY_EMAIL_ATTEMPTS',
    message: (s) => `Muitas tentativas de verificação de e-mail. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

/**
 * GET /api/auth/me, POST /api/auth/refresh, POST /api/auth/logout: 120 req / 15 min por IP.
 */
export const sessionLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: 15 * MINUTE_MS,
    max: 120,
    code: 'TOO_MANY_SESSION_REQUESTS',
    message: (s) => `Muitas consultas de sessão. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

export const leadLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: HOUR_MS,
    max: 10,
    code: 'TOO_MANY_PROPOSALS',
    message: (s) => `Limite de propostas por hora atingido. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

export const emailLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: HOUR_MS,
    max: 10,
    code: 'TOO_MANY_EMAILS',
    message: (s) => `Limite de envio de e-mails atingido. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

/**
 * Rate limit para diagnóstico de e-mail: máximo 6 requisições por minuto por IP.
 */
export const emailDiagnosticLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: MINUTE_MS,
    max: 6,
    code: 'TOO_MANY_DIAGNOSTICS',
    message: (s) => `Limite de testes de diagnóstico atingido. Tente de novo em ${formatRetryMinutes(s)}.`,
  })
);

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

function consumeSlidingWindow(
  store: Map<string, number[]>,
  key: string,
  max: number,
  windowMs: number
): RateLimitCheckResult {
  const normalizedKey = key.toLowerCase().trim();
  const now = Date.now();
  const recent = (store.get(normalizedKey) || []).filter((ts) => now - ts < windowMs);

  if (recent.length >= max) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(normalizedKey, recent);
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  store.set(normalizedKey, recent);
  return { allowed: true, retryAfterSeconds: 0 };
}

const emailRegistrationLog: Map<string, number[]> = new Map();
const forgotPasswordEmailLog: Map<string, number[]> = new Map();
const resendVerificationLog: Map<string, number[]> = new Map();
const emDiaRecoveryEmailLog: Map<string, number[]> = new Map();
const emDiaRecoveryIpLog: Map<string, number[]> = new Map();

const EM_DIA_RECOVERY_WINDOW_MS = 15 * MINUTE_MS;
const EM_DIA_RECOVERY_MAX_PER_EMAIL = 3;
const EM_DIA_RECOVERY_MAX_PER_IP = 10;

/**
 * Rate limit por e-mail normalizado no cadastro: máximo 3 tentativas por dia.
 */
export function checkEmailRegistrationRateLimit(email: string): RateLimitCheckResult {
  return consumeSlidingWindow(emailRegistrationLog, email, 3, DAY_MS);
}

/**
 * Rate limit por e-mail normalizado em esqueci minha senha: máximo 3 por hora.
 */
export function checkForgotPasswordEmailRateLimit(email: string): RateLimitCheckResult {
  return consumeSlidingWindow(forgotPasswordEmailLog, email, 3, HOUR_MS);
}

/**
 * Rate limit por e-mail normalizado em reenvio de confirmação: máximo 3 por hora.
 */
export function checkResendVerificationRateLimit(email: string): RateLimitCheckResult {
  return consumeSlidingWindow(resendVerificationLog, email, 3, HOUR_MS);
}

/**
 * Rate limit por e-mail normalizado para recuperação de senha do Em Dia: máximo 3 envios por 15 minutos.
 */
export function checkEmDiaRecoveryEmailRateLimit(email: string): RateLimitCheckResult {
  if (shouldSkipRateLimit()) return { allowed: true, retryAfterSeconds: 0 };
  return consumeSlidingWindow(emDiaRecoveryEmailLog, email, EM_DIA_RECOVERY_MAX_PER_EMAIL, EM_DIA_RECOVERY_WINDOW_MS);
}

/**
 * Rate limit por endereço de rede (IP) para recuperação de senha do Em Dia: máximo 10 envios por 15 minutos.
 */
export function checkEmDiaRecoveryIpRateLimit(ip: string): RateLimitCheckResult {
  if (shouldSkipRateLimit()) return { allowed: true, retryAfterSeconds: 0 };
  return consumeSlidingWindow(emDiaRecoveryIpLog, ip, EM_DIA_RECOVERY_MAX_PER_IP, EM_DIA_RECOVERY_WINDOW_MS);
}

/**
 * Utilitário para testes automatizados isolarem os contadores em memória.
 */
export function resetEmailRateLimits(): void {
  emailRegistrationLog.clear();
  forgotPasswordEmailLog.clear();
  resendVerificationLog.clear();
  emDiaRecoveryEmailLog.clear();
  emDiaRecoveryIpLog.clear();
}

/**
 * POST /api/public/analytics-event: 60 eventos por minuto por IP (protege contra flood/robôs).
 */
export const analyticsEventLimiter = rateLimit(
  buildRateLimitOptions({
    windowMs: MINUTE_MS,
    max: 60,
    code: 'TOO_MANY_ANALYTICS_EVENTS',
    message: (s) => `Muitas requisições de leitura. Tente novamente em ${formatRetryMinutes(s)}.`,
  })
);


