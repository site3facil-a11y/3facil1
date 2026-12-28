import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { sendEmDiaRecoveryCodeEmail } from '../../../server/emailService.js';
import {
  checkEmDiaRecoveryEmailRateLimit,
  checkEmDiaRecoveryIpRateLimit,
} from '../middlewares/rateLimiters.js';
import { getClientIp } from '../utils/clientIp.js';

const router = Router();

const controlCharsRegex = /[\u0000-\u001F\u007F]/;

const emailSchema = z
  .string({ message: 'E-mail inválido.' })
  .trim()
  .min(3)
  .max(254)
  .refine((val) => !controlCharsRegex.test(val), { message: 'E-mail inválido.' })
  .email('E-mail inválido.')
  .transform((val) => val.toLowerCase());

const codeSchema = z
  .string({ message: 'Código inválido.' })
  .regex(/^\d{6}$/, 'Código deve ter exatamente 6 números.');

const emDiaRecoveryRequestSchema = z
  .object({
    email: emailSchema,
    codigo: codeSchema.optional(),
    code: codeSchema.optional(),
  })
  .refine(
    (data) => {
      const hasCodigo = data.codigo !== undefined;
      const hasCode = data.code !== undefined;
      if (!hasCodigo && !hasCode) return false;
      if (hasCodigo && hasCode) return data.codigo === data.code;
      return true;
    },
    { message: 'Informe um código numérico de 6 dígitos.' }
  )
  .transform((data) => ({
    email: data.email,
    code: (data.codigo ?? data.code) as string,
  }));

/**
 * POST /api/em-dia/recuperacao-senha
 * Envia o código de recuperação de senha (6 números) do aplicativo Em Dia
 * reutilizando o envio de e-mail já configurado no servidor do site.
 */
router.post('/recuperacao-senha', async (req: Request, res: Response): Promise<void> => {
  // 1. Proteção contra abuso por endereço de rede (antes de qualquer processamento)
  const clientIp = getClientIp(req);
  const ipLimit = checkEmDiaRecoveryIpRateLimit(clientIp);
  if (!ipLimit.allowed) {
    res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
    res.status(429).json({
      success: false,
      error: 'Muitas solicitações em pouco tempo. Aguarde alguns minutos e tente novamente.',
    });
    return;
  }

  // 2. Validação estrita do e-mail e do código de 6 dígitos
  const parsed = emDiaRecoveryRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: 'Informe um e-mail válido e um código numérico de 6 dígitos.',
    });
    return;
  }

  const { email, code } = parsed.data;

  // 3. Proteção contra abuso por e-mail de destino (janela curta)
  const emailLimit = checkEmDiaRecoveryEmailRateLimit(email);
  if (!emailLimit.allowed) {
    res.setHeader('Retry-After', String(emailLimit.retryAfterSeconds));
    res.status(429).json({
      success: false,
      error: 'Muitas solicitações para este e-mail em pouco tempo. Aguarde alguns minutos e tente novamente.',
    });
    return;
  }

  // 4. Envio reutilizando o serviço de e-mail existente (sem registrar o código em log)
  try {
    const result = await sendEmDiaRecoveryCodeEmail(email, code);

    if (result.notConfigured) {
      res.status(503).json({
        success: false,
        error: 'Serviço de e-mail indisponível no momento. Tente novamente em instantes.',
      });
      return;
    }

    if (!result.success) {
      res.status(502).json({
        success: false,
        error: 'Não foi possível enviar o e-mail no momento. Tente novamente em instantes.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Código de recuperação enviado por e-mail.',
    });
  } catch {
    res.status(500).json({
      success: false,
      error: 'Não foi possível enviar o e-mail no momento. Tente novamente em instantes.',
    });
  }
});

export default router;
