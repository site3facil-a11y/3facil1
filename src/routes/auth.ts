import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { 
  assertJwtSecret, 
  comparePassword, 
  hashPassword, 
  generateToken, 
  findUserByEmail, 
  findUserById, 
  registerAccount, 
  updateLoginAttempts, 
  DUMMY_HASH 
} from '../../server/authService.js';
import { authenticateToken, TokenPayload } from '../middlewares/auth.js';
import { diskStorage } from '../../server/diskStorage.js';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../../server/emailService.js';
import { getTrustedAppUrl } from '../server/config/env.js';
import { tokenRepository } from '../server/repositories/tokenRepository.js';
import crypto from 'crypto';
import {
  loginLimiter,
  registerIpLimiter,
  forgotPasswordIpLimiter,
  resendVerificationIpLimiter,
  resetPasswordIpLimiter,
  verifyEmailIpLimiter,
  sessionLimiter,
  checkEmailRegistrationRateLimit,
  checkForgotPasswordEmailRateLimit,
  checkResendVerificationRateLimit,
  formatRetryMinutes,
  sendRateLimitResponse,
} from '../server/middlewares/rateLimiters.js';
import { getClientIp } from '../server/utils/clientIp.js';
import { computeTrialWindow, formatTrialDateBr } from '../utils/trial.js';

const router = Router();

// POST /api/auth/login
router.post('/login', loginLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      res.status(401).json({ error: 'Credenciais inválidas.' });
      return;
    }

    const cleanEmail = email.toLowerCase().trim();
    const user = await findUserByEmail(cleanEmail);

    // Comparação em tempo constante para proteger contra enumeração e timing attacks
    if (!user) {
      await comparePassword(password, DUMMY_HASH);
      res.status(401).json({ error: 'Credenciais inválidas.' });
      return;
    }

    // Verificar se a conta está temporariamente bloqueada por 5 tentativas falhas
    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      // Executa compare para manter tempo constante contra timing attacks
      await comparePassword(password, user.password_hash);
      const remainingSeconds = Math.max(1, Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 1000));
      sendRateLimitResponse(res, {
        code: 'ACCOUNT_LOCKED',
        message: `Conta temporariamente bloqueada devido a 5 tentativas incorretas. Tente de novo em ${formatRetryMinutes(remainingSeconds)}.`,
        retryAfterSeconds: remainingSeconds,
      });
      return;
    }

    const isMatch = await comparePassword(password, user.password_hash);

    if (!isMatch) {
      const nextAttempts = (user.failed_attempts || 0) + 1;
      const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await updateLoginAttempts(user.id, nextAttempts, lockedUntil);

      res.status(401).json({ error: 'Credenciais inválidas.' });
      return;
    }

    // Sucesso: zerar tentativas e desbloquear
    await updateLoginAttempts(user.id, 0, null);

    const token = generateToken({
      sub: user.id,
      role: user.role,
      storeId: user.loja_id || null
    });

    res.cookie('auth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({
      success: true,
      token,
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        storeId: user.loja_id || null
      }
    });
  } catch (err: any) {
    console.error('[Auth Route] Erro no processamento de login:', err);
    res.status(500).json({ error: 'Erro interno ao processar login.' });
  }
});

import { validateBody } from '../server/validation/validate.js';
import { registerSchema, normalizeStoreType, normalizeStateUF } from '../server/validation/schemas.js';
import { storeRepository } from '../server/repositories/storeRepository.js';
import { StoreProfile } from '../types/store.js';
import { pool, isPostgresAvailable } from '../../server/postgres.js';
import { sanitizeStoreSlug, isReservedStoreSlug } from '../utils/urlRouting.js';

// POST /api/auth/register (Cadastro público blindado)
router.post('/register', registerIpLimiter, validateBody(registerSchema), async (req: Request, res: Response): Promise<void> => {
  try {
    // 1. Verificação Honeypot (antibot silencioso)
    const honeypot = req.body.website_hp || req.body.hp_field;
    if (honeypot && String(honeypot).trim().length > 0) {
      res.status(400).json({ error: 'Cadastro inválido.' });
      return;
    }

    // 2. Verificação Cloudflare Turnstile (se configurado em ambiente)
    if (process.env.TURNSTILE_SECRET_KEY) {
      const turnstileToken = req.body.turnstileToken || req.body['cf-turnstile-response'];
      if (!turnstileToken) {
        res.status(400).json({ error: 'Validação de segurança (Turnstile) obrigatória.' });
        return;
      }
      try {
        const formData = new URLSearchParams();
        formData.append('secret', process.env.TURNSTILE_SECRET_KEY);
        formData.append('response', turnstileToken);
        const clientIp = getClientIp(req);
        if (clientIp) formData.append('remoteip', clientIp);

        const cfRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          body: formData,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });
        const cfData = await cfRes.json() as any;
        if (!cfData.success) {
          res.status(400).json({ error: 'Falha na verificação de segurança antibot (Turnstile).' });
          return;
        }
      } catch (cfErr: any) {
        console.warn('[Auth Register] Erro ao validar Turnstile:', cfErr.message);
        res.status(400).json({ error: 'Erro ao validar desafio de segurança antibot.' });
        return;
      }
    }

    // 3. Extração estrita dos campos permitidos (ignora id, role, plan, isVerified, etc. enviados pelo cliente)
    const { name, storeName, slug: requestedRawSlug, email, password, whatsapp, phone, address, city, state, type = 'produto' } = req.body;
    const finalName = (name || storeName || 'Minha Loja').trim();
    const cleanEmail = email.toLowerCase().trim();
    const cleanAddress = typeof address === 'string' ? address.trim().slice(0, 255) : '';

    // 4. Rate limit por e-mail normalizado: máximo 3 cadastros por dia
    const emailLimit = checkEmailRegistrationRateLimit(cleanEmail);
    if (!emailLimit.allowed) {
      sendRateLimitResponse(res, {
        code: 'TOO_MANY_REGISTRATIONS_EMAIL',
        message: `Este e-mail já tentou o cadastro várias vezes hoje. Tente de novo em ${formatRetryMinutes(emailLimit.retryAfterSeconds)}.`,
        retryAfterSeconds: emailLimit.retryAfterSeconds,
      });
      return;
    }

    // 5. Verificar duplicidade de e-mail
    const existing = await findUserByEmail(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'Este e-mail já está cadastrado. Use outro ou faça login.' });
      return;
    }

    // 6. Preparar dados do pré-cadastro pendente (loja e conta só nascem após confirmação do e-mail)
    const postgresActive = isPostgresAvailable();
    const diskSlugs = new Set(diskStorage.getStores().map(s => (s.slug || '').toLowerCase()));
    const isSlugTaken = async (candidate: string): Promise<boolean> => {
      if (diskSlugs.has(candidate.toLowerCase())) return true;
      if (postgresActive) {
        try {
          return await storeRepository.slugExists(candidate);
        } catch {
          return false;
        }
      }
      return false;
    };

    let finalSlug = '';
    const hasExplicitSlug = typeof requestedRawSlug === 'string' && requestedRawSlug.trim().length > 0;

    if (hasExplicitSlug) {
      const cleaned = sanitizeStoreSlug(requestedRawSlug, 30);
      if (cleaned.length < 3 || isReservedStoreSlug(cleaned)) {
        res.status(400).json({
          error: isReservedStoreSlug(cleaned)
            ? 'Este endereço é reservado pela plataforma. Escolha outro nome para sua loja.'
            : 'O endereço da loja deve ter entre 3 e 30 caracteres (sem espaços).'
        });
        return;
      }
      if (await isSlugTaken(cleaned)) {
        res.status(409).json({
          error: `O endereço 3facil.com/${cleaned} já está em uso. Escolha outro nome curto para sua loja.`
        });
        return;
      }
      finalSlug = cleaned;
    } else {
      let baseSlug = sanitizeStoreSlug(finalName, 30);
      if (baseSlug.length < 3) baseSlug = `loja_${Date.now().toString(36).slice(-4)}`;
      if (isReservedStoreSlug(baseSlug)) baseSlug = `${baseSlug.slice(0, 24)}_loja`;

      finalSlug = baseSlug;
      let suffixCounter = 2;
      while (await isSlugTaken(finalSlug)) {
        finalSlug = `${baseSlug.slice(0, 26)}_${suffixCounter}`;
        suffixCounter += 1;
      }
    }

    const passwordHash = await hashPassword(password);
    const sanitizedType = normalizeStoreType(type);
    const normalizedState = normalizeStateUF(state);
    const nowIso = new Date().toISOString();

    const isProduction = process.env.NODE_ENV === 'production';
    const allowDiskFallback = process.env.ALLOW_DISK_FALLBACK_IN_PRODUCTION === 'true';

    if (isProduction && !postgresActive && !allowDiskFallback) {
      res.status(503).json({
        error: {
          message: 'Serviço de banco de dados indisponível em ambiente de produção.',
          code: 'DB_UNAVAILABLE'
        }
      });
      return;
    }

    // 7. Gera token criptografado e grava APENAS o pré-cadastro pendente (24 horas, uso único)
    const rawVerificationToken = crypto.randomBytes(32).toString('hex');
    const verificationTokenHash = crypto.createHash('sha256').update(rawVerificationToken).digest('hex');
    const verificationExpiresAt = Date.now() + 24 * 60 * 60 * 1000;

    try {
      await tokenRepository.savePendingRegistration({
        tokenHash: verificationTokenHash,
        email: cleanEmail,
        passwordHash,
        name: finalName,
        slug: finalSlug,
        type: sanitizedType,
        whatsapp: String(whatsapp || '').slice(0, 20),
        phone: String(phone || whatsapp || '').slice(0, 20),
        address: cleanAddress,
        city: (city || 'São Paulo').trim(),
        state: normalizedState,
        expiresAt: verificationExpiresAt,
        createdAt: nowIso
      });
    } catch (txErr: any) {
      const isSchemaError = txErr?.code === '42703' || txErr?.code === '42P01' ||
        /column .* does not exist|relation .* does not exist/i.test(txErr?.message || '');

      console.error('[Auth Register] Erro ao salvar pré-cadastro pendente:', {
        code: txErr?.code,
        message: txErr?.message,
        schemaError: isSchemaError
      });

      res.status(503).json({
        error: {
          message: isSchemaError
            ? 'Erro de esquema no banco de dados. Coluna ou tabela não encontrada.'
            : 'Serviço de banco de dados temporariamente indisponível.',
          code: isSchemaError ? 'DB_SCHEMA_ERROR' : 'DB_UNAVAILABLE'
        }
      });
      return;
    }

    const trialWindow = computeTrialWindow(nowIso);
    const previewStore: StoreProfile = {
      id: 'pending',
      name: finalName,
      slug: finalSlug,
      type: sanitizedType,
      description: '',
      slogan: '',
      themeColor: '#2563eb',
      email: cleanEmail,
      whatsapp: whatsapp || '',
      phone: phone || whatsapp || '',
      address: cleanAddress,
      city: city || 'São Paulo',
      state: normalizedState,
      ownerName: finalName,
      ownerEmail: cleanEmail,
      ownerPhone: whatsapp || '',
      plan: 'starter',
      monthlyFee: 30,
      subscriptionStatus: 'trial',
      nextDueDate: trialWindow.trialEndsAt,
      trialStartedAt: trialWindow.trialStartedAt,
      trialEndsAt: trialWindow.trialEndsAt,
      trialStatus: 'em_degustacao',
      isPublished: false,
      enableWhatsApp: true,
      enableEmailProposal: true,
      currency: 'BRL',
      createdAt: nowIso
    };

    const appUrl = getTrustedAppUrl();
    const verificationUrl = `${appUrl}/api/auth/verify-email?token=${rawVerificationToken}`;

    // 8. Envio de e-mail de confirmação
    let emailQueued = false;
    try {
      const emailResult = await sendWelcomeEmail(previewStore, verificationUrl, appUrl);
      if (emailResult?.success && !emailResult?.simulated) {
        emailQueued = true;
        console.log(`[Auth Register] E-mail de confirmação despachado para ${cleanEmail}`);
      } else if (emailResult?.simulated) {
        emailQueued = false;
        console.warn(`[Auth Register] E-mail de confirmação não enviado (modo simulado) para ${cleanEmail}: ${emailResult.message}`);
      } else {
        emailQueued = false;
        console.warn(`[Auth Register] Falha ao enviar e-mail de confirmação para ${cleanEmail}: ${emailResult?.message || 'erro desconhecido'}`);
      }
    } catch (emailErr: any) {
      emailQueued = false;
      console.warn(`[Auth Register] Falha ao enviar e-mail de confirmação para ${cleanEmail}: ${emailErr?.message || 'erro desconhecido'}`);
    }

    res.status(201).json({
      success: true,
      pendingConfirmation: true,
      emailQueued,
      user: {
        email: cleanEmail,
        role: 'lojista',
        emailVerified: false
      },
      store: {
        name: previewStore.name,
        slug: previewStore.slug,
        type: previewStore.type,
        address: previewStore.address || '',
        city: previewStore.city,
        state: previewStore.state,
        whatsapp: previewStore.whatsapp,
        email: previewStore.email,
        ownerName: previewStore.ownerName,
        plan: previewStore.plan,
        monthlyFee: previewStore.monthlyFee,
        subscriptionStatus: previewStore.subscriptionStatus,
        trialStartedAt: previewStore.trialStartedAt,
        trialEndsAt: previewStore.trialEndsAt,
        trialStatus: previewStore.trialStatus,
        isPublished: false
      }
    });
  } catch (err: any) {
    console.error('[Auth Route] Erro inesperado ao registrar pré-cadastro:', err);
    res.status(500).json({ error: 'Erro interno ao processar cadastro.' });
  }
});

function escapeHtmlSafe(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// GET /api/auth/verify-email?token=...
router.get('/verify-email', verifyEmailIpLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';

    if (!rawToken) {
      res.status(400).json({ error: 'Token de confirmação não fornecido.' });
      return;
    }

    // 1. Primeiro verifica se é um pré-cadastro pendente (fluxo principal: loja só nasce após confirmação)
    const pending = await tokenRepository.consumePendingRegistration(rawToken);
    if (pending) {
      const cleanEmail = pending.email.toLowerCase().trim();
      const existingUser = await findUserByEmail(cleanEmail);
      if (existingUser) {
        res.status(409).json({ error: 'Este e-mail já foi confirmado e cadastrado anteriormente.' });
        return;
      }

      const pgReady = isPostgresAvailable();
      const diskSlugs = new Set(diskStorage.getStores().map(s => (s.slug || '').toLowerCase()));
      const isSlugTakenNow = async (candidate: string): Promise<boolean> => {
        if (diskSlugs.has(candidate.toLowerCase())) return true;
        if (pgReady) {
          try {
            return await storeRepository.slugExists(candidate);
          } catch {
            return false;
          }
        }
        return false;
      };

      let finalSlug = sanitizeStoreSlug(pending.slug || pending.name, 30);
      if (finalSlug.length < 3 || isReservedStoreSlug(finalSlug)) {
        finalSlug = `loja_${Date.now().toString(36).slice(-4)}`;
      }
      const baseSlug = finalSlug;
      let counter = 2;
      while (await isSlugTakenNow(finalSlug)) {
        finalSlug = `${baseSlug.slice(0, 26)}_${counter}`;
        counter += 1;
      }

      const newStoreId = `store-${crypto.randomUUID()}`;
      const accountId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const trialWindow = computeTrialWindow(pending.createdAt || nowIso);
      const nextDueDate = trialWindow.trialEndsAt;

      const newStore: StoreProfile = {
        id: newStoreId,
        name: pending.name,
        slug: finalSlug,
        type: normalizeStoreType(pending.type),
        description: '',
        slogan: '',
        themeColor: '#2563eb',
        email: cleanEmail,
        whatsapp: pending.whatsapp || '',
        phone: pending.phone || pending.whatsapp || '',
        address: pending.address || '',
        city: pending.city || 'São Paulo',
        state: normalizeStateUF(pending.state),
        ownerName: pending.name,
        ownerEmail: cleanEmail,
        ownerPhone: pending.whatsapp || '',
        plan: 'starter',
        monthlyFee: 30,
        subscriptionStatus: 'trial',
        nextDueDate,
        trialStartedAt: trialWindow.trialStartedAt,
        trialEndsAt: trialWindow.trialEndsAt,
        trialStatus: 'em_degustacao',
        trialContractEmailSentAt: null,
        trialContractEmailAttempts: 0,
        trialContractEmailLastError: null,
        trialContractEmailLastAttemptAt: null,
        trialContractEmailNextRetryAt: null,
        trialContractAcceptedAt: null,
        isPublished: true, // Criada e publicada imediatamente após confirmação do e-mail
        enableWhatsApp: true,
        enableEmailProposal: true,
        currency: 'BRL',
        createdAt: nowIso
      };

      if (pgReady) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');

          await client.query(`
            INSERT INTO usuarios.lojas (
              id, nome, slug, tipo, descricao, slogan, theme_color,
              whatsapp, email, telefone, cidade, estado, endereco,
              plano_tier, mensalidade, status_assinatura, vencimento_mensalidade,
              owner_name, owner_email, owner_phone, password_hash,
              configuracoes, is_published,
              trial_started_at, trial_ends_at, trial_status, trial_contract_email_sent_at, trial_contract_email_attempts,
              created_at, updated_at
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7,
              $8, $9, $10, $11, $12, $13,
              $14, $15, $16, $17,
              $18, $19, $20, $21,
              $22, $23,
              $24, $25, $26, $27, $28,
              $29, $30
            )
          `, [
            newStoreId,
            newStore.name,
            newStore.slug,
            newStore.type,
            '',
            '',
            '#2563eb',
            String(newStore.whatsapp || '').slice(0, 20),
            cleanEmail,
            String(newStore.phone || '').slice(0, 20),
            newStore.city,
            newStore.state,
            newStore.address || '',
            'starter',
            30,
            'trial',
            nextDueDate,
            newStore.ownerName,
            cleanEmail,
            newStore.ownerPhone,
            pending.passwordHash,
            JSON.stringify(newStore),
            true,
            new Date(trialWindow.trialStartedAt),
            trialWindow.trialEndsAt,
            'em_degustacao',
            null,
            0,
            nowIso,
            nowIso
          ]);

          await client.query(`
            INSERT INTO usuarios.contas (
              id, email, password_hash, role, loja_id, failed_attempts, locked_until, nome, email_verified, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          `, [
            accountId,
            cleanEmail,
            pending.passwordHash,
            'lojista',
            newStoreId,
            0,
            null,
            pending.name,
            true,
            nowIso,
            nowIso
          ]);

          await client.query('COMMIT');
        } catch (txErr: any) {
          await client.query('ROLLBACK').catch(() => {});
          console.error('[Auth Verify] Erro na transação PostgreSQL ao efetivar loja:', txErr?.message);
          res.status(503).json({ error: 'Erro ao criar loja após confirmação. Tente novamente em instantes.' });
          return;
        } finally {
          client.release();
        }
      } else if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DISK_FALLBACK_IN_PRODUCTION !== 'true') {
        res.status(503).json({ error: 'Banco de dados indisponível em produção.' });
        return;
      }

      diskStorage.saveStore(newStore);
      diskStorage.saveAccount({
        id: accountId,
        email: cleanEmail,
        password_hash: pending.passwordHash,
        role: 'lojista',
        loja_id: newStoreId,
        failed_attempts: 0,
        locked_until: null,
        email_verified: true,
        created_at: nowIso
      });

      const token = generateToken({
        sub: accountId,
        role: 'lojista',
        storeId: newStoreId
      });

      res.cookie('auth_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      if (req.headers.accept?.includes('text/html') && !req.headers.accept?.includes('application/json')) {
        const appUrl = getTrustedAppUrl();
        const panelUrl = `${appUrl}/?admin=true&store=${encodeURIComponent(newStoreId)}`;
        const storeUrl = `${appUrl}/${encodeURIComponent(newStore.slug)}`;
        res.send(`
          <!DOCTYPE html>
          <html lang="pt-BR">
          <head>
            <meta charset="UTF-8">
            <title>Loja Criada e Confirmada - 3Fácil</title>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <script src="https://cdn.tailwindcss.com"></script>
          </head>
          <body class="bg-slate-50 min-h-screen flex items-center justify-center p-4">
            <div class="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-md w-full p-8 text-center">
              <div class="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">✓</div>
              <h1 class="text-2xl font-bold text-slate-800 mb-2">E-mail Confirmado!</h1>
              <p class="text-slate-600 mb-4">A loja <strong>${escapeHtmlSafe(newStore.name)}</strong> foi criada e já está online no endereço <strong>3facil.com/${escapeHtmlSafe(newStore.slug)}</strong>.</p>
              <p class="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3 mb-6">Sua degustação gratuita de 3 meses está ativa até <strong>${escapeHtmlSafe(formatTrialDateBr(newStore.trialEndsAt))}</strong>, sem cartão de crédito e sem cobrança automática.</p>
              <div class="space-y-3">
                <a href="${escapeHtmlSafe(panelUrl)}" class="inline-block w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition">Acessar Painel da Loja</a>
                <a href="${escapeHtmlSafe(storeUrl)}" class="inline-block w-full py-3 px-6 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-xl transition">Abrir Vitrine Pública</a>
              </div>
            </div>
          </body>
          </html>
        `);
        return;
      }

      res.json({
        success: true,
        verified: true,
        created: true,
        token,
        accessToken: token,
        message: 'E-mail confirmado com sucesso e loja criada e publicada!',
        storeId: newStoreId,
        store: newStore,
        user: {
          id: accountId,
          email: cleanEmail,
          role: 'lojista',
          storeId: newStoreId,
          emailVerified: true
        }
      });
      return;
    }

    // 2. Retrocompatibilidade: verifica token de contas legadas já existentes no banco
    const verification = await tokenRepository.consumeEmailVerificationToken(rawToken);
    if (!verification) {
      res.status(400).json({ error: 'Link de confirmação expirado ou inválido. Por favor, solicite um novo link.' });
      return;
    }

    const account = diskStorage.findAccountByEmail(verification.email);
    if (account) {
      diskStorage.updateAccount(account.id, { email_verified: true });
    }

    if (verification.storeId) {
      const stores = diskStorage.getStores();
      const storeIdx = stores.findIndex(s => s.id === verification.storeId);
      if (storeIdx >= 0) {
        stores[storeIdx].isPublished = true;
        diskStorage.saveStores(stores);
      }
    }

    if (isPostgresAvailable()) {
      try {
        const client = await pool.connect();
        try {
          await client.query(
            'UPDATE usuarios.contas SET email_verified = TRUE, updated_at = CURRENT_TIMESTAMP WHERE email = $1',
            [verification.email]
          );
          if (verification.storeId) {
            await client.query(
              'UPDATE usuarios.lojas SET is_published = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
              [verification.storeId]
            );
          }
        } finally {
          client.release();
        }
      } catch (pgErr: any) {
        console.warn('[Auth Verify] Aviso ao sincronizar verificação no PostgreSQL:', pgErr.message);
      }
    }

    if (req.headers.accept?.includes('text/html') && !req.headers.accept?.includes('application/json')) {
      const panelUrl = verification.storeId
        ? `${getTrustedAppUrl()}/?admin=true&store=${encodeURIComponent(verification.storeId)}`
        : `${getTrustedAppUrl()}/painel`;
      res.send(`
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
          <meta charset="UTF-8">
          <title>Cadastro Confirmado - 3Fácil</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <script src="https://cdn.tailwindcss.com"></script>
        </head>
        <body class="bg-slate-50 min-h-screen flex items-center justify-center p-4">
          <div class="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-md w-full p-8 text-center">
            <div class="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">✓</div>
            <h1 class="text-2xl font-bold text-slate-800 mb-2">E-mail Confirmado!</h1>
            <p class="text-slate-600 mb-6">Sua conta foi verificada com sucesso e sua vitrine já está online e publicada.</p>
            <a href="${escapeHtmlSafe(panelUrl)}" class="inline-block w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition">Acessar Painel da Loja</a>
          </div>
        </body>
        </html>
      `);
      return;
    }

    res.json({
      success: true,
      verified: true,
      message: 'E-mail confirmado com sucesso e vitrine publicada!',
      storeId: verification.storeId
    });
  } catch (err: any) {
    console.error('[Auth] Erro ao verificar e-mail:', err);
    res.status(500).json({ error: 'Erro interno ao validar confirmação de e-mail.' });
  }
});

// POST /api/auth/resend-verification (5/hora por IP e 3/hora por e-mail, resposta genérica)
router.post('/resend-verification', resendVerificationIpLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    const cleanEmail = typeof email === 'string' ? email.toLowerCase().trim() : '';

    const genericResponse = {
      success: true,
      message: 'Se o e-mail estiver cadastrado e ainda não verificado, um novo link de confirmação foi enviado.'
    };

    if (!cleanEmail || !cleanEmail.includes('@')) {
      res.json(genericResponse);
      return;
    }

    const resendLimit = checkResendVerificationRateLimit(cleanEmail);
    if (!resendLimit.allowed) {
      sendRateLimitResponse(res, {
        code: 'TOO_MANY_VERIFICATION_RESENDS_EMAIL',
        message: `Muitos reenvios de confirmação para este e-mail. Tente de novo em ${formatRetryMinutes(resendLimit.retryAfterSeconds)}.`,
        retryAfterSeconds: resendLimit.retryAfterSeconds,
      });
      return;
    }

    const appUrl = getTrustedAppUrl();

    // 1. Verifica primeiro se existe um pré-cadastro pendente aguardando confirmação
    const pending = await tokenRepository.findPendingRegistrationByEmail(cleanEmail);
    if (pending) {
      const rawVerificationToken = crypto.randomBytes(32).toString('hex');
      const verificationTokenHash = crypto.createHash('sha256').update(rawVerificationToken).digest('hex');
      const verificationExpiresAt = Date.now() + 24 * 60 * 60 * 1000;

      await tokenRepository.savePendingRegistration({
        ...pending,
        tokenHash: verificationTokenHash,
        expiresAt: verificationExpiresAt
      });

      const verificationUrl = `${appUrl}/api/auth/verify-email?token=${rawVerificationToken}`;
      const trialWindow = computeTrialWindow(pending.createdAt);
      const previewStore: StoreProfile = {
        id: 'pending',
        name: pending.name,
        slug: pending.slug,
        type: normalizeStoreType(pending.type),
        description: '',
        slogan: '',
        themeColor: '#2563eb',
        email: cleanEmail,
        whatsapp: pending.whatsapp,
        phone: pending.phone || pending.whatsapp,
        address: pending.address || '',
        city: pending.city,
        state: pending.state,
        ownerName: pending.name,
        ownerEmail: cleanEmail,
        ownerPhone: pending.whatsapp,
        plan: 'starter',
        monthlyFee: 30,
        subscriptionStatus: 'trial',
        nextDueDate: trialWindow.trialEndsAt,
        trialStartedAt: trialWindow.trialStartedAt,
        trialEndsAt: trialWindow.trialEndsAt,
        trialStatus: 'em_degustacao',
        isPublished: false,
        enableWhatsApp: true,
        enableEmailProposal: true,
        currency: 'BRL',
        createdAt: pending.createdAt
      };

      try {
        await sendWelcomeEmail(previewStore, verificationUrl, appUrl);
      } catch (emailErr: any) {
        console.warn(`[Auth Resend] Aviso ao reenviar confirmação de pré-cadastro: ${emailErr?.message || 'erro'}`);
      }

      res.json(genericResponse);
      return;
    }

    // 2. Retrocompatibilidade com contas já existentes ainda não verificadas
    const account = await findUserByEmail(cleanEmail);
    if (!account || account.email_verified) {
      res.json(genericResponse);
      return;
    }

    const rawVerificationToken = crypto.randomBytes(32).toString('hex');
    const verificationTokenHash = crypto.createHash('sha256').update(rawVerificationToken).digest('hex');
    const verificationExpiresAt = Date.now() + 24 * 60 * 60 * 1000;

    await tokenRepository.saveEmailVerificationToken({
      tokenHash: verificationTokenHash,
      email: cleanEmail,
      storeId: account.loja_id || '',
      expiresAt: verificationExpiresAt,
      used: false
    });

    const verificationUrl = `${appUrl}/api/auth/verify-email?token=${rawVerificationToken}`;

    let store = account.loja_id ? diskStorage.findStoreById(account.loja_id) : null;
    if (!store && account.loja_id && isPostgresAvailable()) {
      store = await storeRepository.findById(account.loja_id).catch(() => null);
    }
    if (store) {
      try {
        const emailResult = await sendWelcomeEmail(store, verificationUrl, appUrl);
        if (emailResult?.success && !emailResult?.simulated) {
          console.log(`[Auth Resend] Link de confirmação reenviado para ${cleanEmail}`);
        } else if (emailResult?.simulated) {
          console.warn(`[Auth Resend] Link de confirmação não reenviado (modo simulado) para ${cleanEmail}: ${emailResult.message}`);
        } else {
          console.warn(`[Auth Resend] Falha ao reenviar confirmação para ${cleanEmail}: ${emailResult?.message || 'erro desconhecido'}`);
        }
      } catch (emailErr: any) {
        console.warn(`[Auth Resend] Aviso ao reenviar confirmação: ${emailErr?.message || 'erro'}`);
      }
    }

    res.json(genericResponse);
  } catch (err: any) {
    console.error('[Auth] Erro ao reenviar confirmação:', err);
    res.json({
      success: true,
      message: 'Se o e-mail estiver cadastrado e ainda não verificado, um novo link de confirmação foi enviado.'
    });
  }
});

// POST /api/auth/refresh
router.post('/refresh', sessionLimiter, async (req: Request, res: Response): Promise<void> => {
  const authHeader = req.headers['authorization'];
  const token = (authHeader && authHeader.split(' ')[1]) || req.body?.token;

  if (!token) {
    res.status(401).json({ error: 'Token não fornecido para renovação.' });
    return;
  }

  try {
    const secret = assertJwtSecret();
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as TokenPayload;
    const sub = decoded.sub || decoded.userId;

    if (!sub) {
      res.status(401).json({ error: 'Token inválido.' });
      return;
    }

    const newToken = generateToken({
      sub,
      role: decoded.role,
      storeId: decoded.storeId || null
    });

    res.json({
      success: true,
      token: newToken,
      accessToken: newToken
    });
  } catch (err) {
    res.status(403).json({ error: 'Token expirado ou inválido para renovação.' });
  }
});

// GET /api/auth/me
router.get('/me', sessionLimiter, authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const sub = req.user?.sub || req.user?.userId;
    if (!sub) {
      res.status(401).json({ error: 'Não autenticado.' });
      return;
    }

    const user = await findUserById(sub);

    res.json({
      success: true,
      user: {
        id: sub,
        email: user?.email || '',
        role: req.user?.role,
        storeId: req.user?.storeId || user?.loja_id || null
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Erro ao consultar perfil do usuário.' });
  }
});

// POST /api/auth/logout
router.post('/logout', sessionLimiter, (req: Request, res: Response): void => {
  res.clearCookie('auth_token');
  res.json({
    success: true,
    message: 'Sessão encerrada com sucesso.'
  });
});

// POST /api/auth/forgot-password (5/hora por IP e 3/hora por e-mail; token SHA-256, 30min)
router.post('/forgot-password', forgotPasswordIpLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    const cleanEmail = typeof email === 'string' ? email.toLowerCase().trim() : '';

    // Resposta padrão estritamente idêntica para impedir enumeração de usuários
    const genericResponse = {
      success: true,
      message: 'Se este e-mail estiver cadastrado em nossa plataforma, as instruções para redefinição foram enviadas.'
    };

    if (!cleanEmail || !cleanEmail.includes('@')) {
      res.json(genericResponse);
      return;
    }

    const forgotLimit = checkForgotPasswordEmailRateLimit(cleanEmail);
    if (!forgotLimit.allowed) {
      sendRateLimitResponse(res, {
        code: 'TOO_MANY_PASSWORD_RESETS_EMAIL',
        message: `Muitas solicitações de redefinição para este e-mail. Tente de novo em ${formatRetryMinutes(forgotLimit.retryAfterSeconds)}.`,
        retryAfterSeconds: forgotLimit.retryAfterSeconds,
      });
      return;
    }

    const user = await findUserByEmail(cleanEmail);
    if (!user) {
      // Computação constante de tempo para proteger contra timing attacks
      crypto.createHash('sha256').update(cleanEmail).digest('hex');
      res.json(genericResponse);
      return;
    }

    // 1. Gera token criptograficamente seguro (32 bytes = 64 hex chars)
    const rawToken = crypto.randomBytes(32).toString('hex');
    // 2. Guarda apenas o hash SHA-256 do token em disco/banco
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    // 3. Expiração de 30 minutos
    const expiresAt = Date.now() + 30 * 60 * 1000;

    // Salva hash e invalida tokens anteriores do usuário (uso único)
    await tokenRepository.saveResetToken({
      tokenHash,
      email: cleanEmail,
      role: user.role === 'superadmin' ? 'superadmin' : 'store',
      storeId: user.loja_id || undefined,
      expiresAt
    });

    const appUrl = getTrustedAppUrl();
    const resetLink = `${appUrl}/?reset-token=${rawToken}`;

    // Disparo de e-mail seguro
    await sendPasswordResetEmail(
      cleanEmail,
      resetLink,
      user.email,
      user.role === 'superadmin' ? 'superadmin' : 'store'
    );

    res.json(genericResponse);
  } catch (err: any) {
    console.error('[Auth] Erro em forgot-password:', err);
    res.json({
      success: true,
      message: 'Se este e-mail estiver cadastrado em nossa plataforma, as instruções para redefinição foram enviadas.'
    });
  }
});

// POST /api/auth/reset-password (20/hora por IP; validação SHA-256, hash bcrypt e invalidação total)
router.post('/reset-password', resetPasswordIpLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ error: 'Token ou nova senha inválidos (mínimo 6 caracteres).' });
      return;
    }

    const rawToken = typeof token === 'string' ? token.trim() : '';
    const resetData = await tokenRepository.getResetToken(rawToken);

    if (!resetData || resetData.expiresAt < Date.now()) {
      res.status(400).json({ error: 'Link de redefinição expirado ou inválido. Por favor, solicite um novo link.' });
      return;
    }

    // Troca de senha por hash bcrypt seguro (custo >= 12)
    const passwordHash = await hashPassword(newPassword);

    const user = await findUserByEmail(resetData.email);
    if (user) {
      const diskAcc = diskStorage.findAccountById(user.id) || diskStorage.findAccountByEmail(resetData.email);
      if (diskAcc) {
        diskStorage.updateAccount(diskAcc.id, {
          password_hash: passwordHash,
          failed_attempts: 0,
          locked_until: null
        });
      }

      // Sincroniza com Postgres se conectado
      if (isPostgresAvailable()) {
        try {
          const { pool } = await import('../../server/postgres.js');
          const client = await pool.connect();
          try {
            await client.query(
              'UPDATE usuarios.contas SET password_hash = $1, failed_attempts = 0, locked_until = NULL, updated_at = CURRENT_TIMESTAMP WHERE id::text = $2 OR LOWER(TRIM(email)) = $3',
              [passwordHash, user.id, resetData.email.toLowerCase().trim()]
            );
            if (user.loja_id) {
              await client.query(
                'UPDATE usuarios.lojas SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
                [passwordHash, user.loja_id]
              );
            }
          } finally {
            client.release();
          }
        } catch (pgErr: any) {
          console.warn('[Auth] Postgres indisponível para sincronizar reset:', pgErr.message);
        }
      }
    } else {
      // Cria conta para lojista existente que definiu a senha via link de convite
      const newAccountId = crypto.randomUUID();
      const newAccount = {
        id: newAccountId,
        email: resetData.email,
        password_hash: passwordHash,
        role: (resetData.role as 'lojista' | 'superadmin') || 'lojista',
        loja_id: resetData.storeId,
        failed_attempts: 0,
        locked_until: null,
        created_at: new Date().toISOString()
      };
      diskStorage.saveAccount(newAccount);

      if (isPostgresAvailable()) {
        try {
          const { pool } = await import('../../server/postgres.js');
          const client = await pool.connect();
          try {
            await client.query(
              `INSERT INTO usuarios.contas (id, email, password_hash, role, loja_id, failed_attempts, locked_until)
               VALUES ($1, $2, $3, $4, $5, 0, NULL)
               ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, failed_attempts = 0, locked_until = NULL`,
              [newAccountId, resetData.email, passwordHash, resetData.role || 'lojista', resetData.storeId || null]
            );
            if (resetData.storeId) {
              await client.query(
                'UPDATE usuarios.lojas SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
                [passwordHash, resetData.storeId]
              );
            }
          } finally {
            client.release();
          }
        } catch (pgErr: any) {
          console.warn('[Auth] Postgres indisponível para criar conta pós-convite:', pgErr.message);
        }
      }
    }

    // Remove eventual superAdminPassword legado em texto claro do settings.json
    if (resetData.role === 'superadmin') {
      const settings = diskStorage.getSettings();
      if ('superAdminPassword' in settings) {
        delete (settings as any).superAdminPassword;
        diskStorage.saveSettings(settings);
      }
    }

    // Invalida todos os tokens associados ao e-mail (garante uso único)
    await tokenRepository.invalidateUserResetTokens(resetData.email);

    res.json({
      success: true,
      message: 'Senha redefinida com sucesso. Faça login com suas novas credenciais.'
    });
  } catch (err: any) {
    console.error('[Auth] Erro ao redefinir senha:', err);
    res.status(500).json({ error: 'Erro interno ao redefinir senha.' });
  }
});

export default router;
