import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../errors/AppError.js';
import { translateZodIssueToPtBr } from '../../utils/friendlyErrors.js';

export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // 1. Zod Validation Error
  if (err instanceof ZodError) {
    console.warn(`[Validation Error] ${req.method} ${req.path}:`, err.issues);
    const details = err.issues.map((i) => ({
      field: i.path.join('.'),
      message: translateZodIssueToPtBr({
        path: i.path,
        code: i.code,
        message: i.message
      })
    }));
    const uniqueMessages = Array.from(new Set(details.map((d) => d.message).filter(Boolean)));
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message:
          uniqueMessages.length > 0
            ? uniqueMessages.join(' ')
            : 'Confira os campos destacados e tente novamente.',
        details
      }
    });
    return;
  }

  // 2. Multer Upload Errors (LIMIT_FILE_SIZE -> 413, outros -> 400)
  if (err instanceof multer.MulterError || err?.name === 'MulterError') {
    console.warn(`[Upload Error] ${req.method} ${req.path}:`, err?.code, err?.message);
    const isSizeLimit = err.code === 'LIMIT_FILE_SIZE';
    res.status(isSizeLimit ? 413 : 400).json({
      error: {
        code: err.code || 'UPLOAD_ERROR',
        message: isSizeLimit
          ? 'O arquivo enviado ultrapassa o limite de 5MB. Escolha uma imagem menor.'
          : 'Não foi possível enviar o arquivo. Tente novamente com uma imagem JPG, PNG ou WebP.'
      }
    });
    return;
  }

  // 3. Custom AppError (Operational)
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details
      }
    });
    return;
  }

  // 4. PostgreSQL Known Errors (detalhe técnico fica somente no log do servidor)
  if (err?.code === '23505') {
    console.warn(`[DB Duplicate] ${req.method} ${req.path}:`, err?.constraint, err?.detail);
    res.status(409).json({
      error: {
        code: 'DUPLICATE_ENTRY',
        message: 'Já existe um cadastro com essas informações. Verifique os dados e tente novamente.'
      }
    });
    return;
  }

  if (err?.code === '23503') {
    console.warn(`[DB FK] ${req.method} ${req.path}:`, err?.constraint, err?.detail);
    const isLojaFk = err?.detail?.includes('loja_id') || err?.constraint?.includes('loja_id');
    res.status(404).json({
      error: {
        code: 'RESOURCE_NOT_FOUND',
        message: isLojaFk
          ? 'Não foi possível encontrar a loja selecionada. Atualize a página e tente novamente.'
          : 'Não foi possível encontrar o registro relacionado.'
      }
    });
    return;
  }

  if (err?.code === '23502') {
    console.error(`[DB Not-Null] ${req.method} ${req.path}:`, err?.column, err?.table);
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Faltou preencher um campo obrigatório. Revise o formulário e tente novamente.'
      }
    });
    return;
  }

  if (
    err?.code === 'ECONNREFUSED' ||
    err?.code === '57P01' ||
    err?.code === 'ENOTFOUND' ||
    err?.message?.includes('PostgreSQL indisponível') ||
    err?.message?.includes('Connection terminated')
  ) {
    console.error(`[DB Unavailable] ${req.method} ${req.path}:`, err?.code || err?.message);
    res.status(503).json({
      error: {
        code: 'DB_UNAVAILABLE',
        message: 'O servidor está temporariamente indisponível. Aguarde alguns instantes e tente novamente.'
      }
    });
    return;
  }

  // 5. Fallback: Erro Inesperado (500) - NUNCA expõe stack trace
  console.error('[Unhandled Server Error]:', err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Não foi possível concluir a ação no servidor agora. Tente novamente em instantes.'
    }
  });
};
