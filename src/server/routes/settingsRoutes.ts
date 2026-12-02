import { Router, Request, Response, NextFunction } from 'express';
import { authenticateToken, optionalAuthenticateToken, requireSuperAdmin } from '../../middlewares/auth.js';
import { validateBody } from '../validation/validate.js';
import { updateSettingsSchema } from '../validation/schemas.js';
import { pool, isPostgresAvailable } from '../../../server/postgres.js';
import { diskStorage } from '../../../server/diskStorage.js';
import { hashPassword } from '../../../server/authService.js';
import { DEFAULT_PLATFORM_SETTINGS } from '../../data/demoStores.js';
import { SaaSPlatformSettings } from '../../types/store.js';
import { AppError } from '../errors/AppError.js';

const router = Router();

/**
 * GET /api/settings
 * Retorna configurações gerais da plataforma.
 * Dados financeiros e credenciais são omitidos para não-superadmins.
 */
router.get('/settings', optionalAuthenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    let settings = diskStorage.getSettings();

    const dbAvailable = await isPostgresAvailable();
    if (dbAvailable) {
      const client = await pool.connect();
      try {
        const resDb = await client.query('SELECT valor FROM usuarios.configuracoes_gerais WHERE chave = $1', ['platform_settings']);
        if (resDb.rows.length > 0) {
          const val = resDb.rows[0].valor;
          settings = typeof val === 'string' ? JSON.parse(val) : val;
        }
      } finally {
        client.release();
      }
    }

    const safeSettings = { ...(settings || DEFAULT_PLATFORM_SETTINGS) };
    delete (safeSettings as any).superAdminPassword;

    if (req.user?.role !== 'superadmin') {
      delete (safeSettings as any).pixKey;
      delete (safeSettings as any).pixBeneficiary;
      delete (safeSettings as any).superAdminEmail;
    }

    res.json(safeSettings);
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/settings
 * Apenas Super Admin pode alterar configurações da plataforma e chave Pix.
 * Se superAdminPassword for informado, atualiza com hash bcrypt na conta de autenticação (nunca salva senha em texto claro).
 */
router.put(
  '/settings',
  authenticateToken,
  requireSuperAdmin,
  validateBody(updateSettingsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const current = diskStorage.getSettings() || DEFAULT_PLATFORM_SETTINGS;
      const { superAdminPassword: rawNewPassword, ...settingsBody } = req.body || {};

      let newPasswordHash: string | null = null;
      if (typeof rawNewPassword === 'string' && rawNewPassword.trim().length > 0) {
        const trimmedPass = rawNewPassword.trim();
        if (trimmedPass.length < 6 || trimmedPass.length > 128) {
          throw AppError.badRequest('A senha do Super Admin deve ter entre 6 e 128 caracteres.');
        }
        newPasswordHash = await hashPassword(trimmedPass);
      }

      const updated: SaaSPlatformSettings = {
        ...current,
        ...settingsBody
      };
      delete (updated as any).superAdminPassword;

      const dbAvailable = await isPostgresAvailable();
      if (dbAvailable) {
        const client = await pool.connect();
        try {
          await client.query(`
            INSERT INTO usuarios.configuracoes_gerais (id, chave, valor)
            VALUES ('saas_config', 'platform_settings', $1)
            ON CONFLICT (chave) DO UPDATE SET
              valor = EXCLUDED.valor,
              updated_at = CURRENT_TIMESTAMP
          `, [JSON.stringify(updated)]);

          if (newPasswordHash) {
            const subId = req.user?.sub || req.user?.userId;
            const targetEmail = (updated.superAdminEmail || '').toLowerCase().trim();
            await client.query(`
              UPDATE usuarios.contas
              SET password_hash = $1, failed_attempts = 0, locked_until = NULL, updated_at = CURRENT_TIMESTAMP
              WHERE role = 'superadmin' AND (id::text = $2 OR ($3 <> '' AND LOWER(TRIM(email)) = $3))
            `, [newPasswordHash, subId || '', targetEmail]);
          }
        } catch (dbErr: any) {
          throw new AppError(503, 'DB_UNAVAILABLE', 'Falha ao gravar configurações no PostgreSQL.');
        } finally {
          client.release();
        }
      } else if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DISK_FALLBACK_IN_PRODUCTION !== 'true') {
        throw new AppError(503, 'DB_UNAVAILABLE', 'Banco de dados PostgreSQL indisponível.');
      }

      if (newPasswordHash) {
        const subId = req.user?.sub || req.user?.userId;
        const targetEmail = (updated.superAdminEmail || '').toLowerCase().trim();
        const diskAccounts = diskStorage.getAccounts();
        const matchingDisk = diskAccounts.find(
          (a) => a.role === 'superadmin' && (a.id === subId || (targetEmail && a.email.toLowerCase().trim() === targetEmail))
        ) || diskAccounts.find((a) => a.role === 'superadmin');

        if (matchingDisk) {
          diskStorage.updateAccount(matchingDisk.id, {
            password_hash: newPasswordHash,
            failed_attempts: 0,
            locked_until: null
          });
        }
      }

      diskStorage.saveSettings(updated);

      res.json({ success: true, settings: updated });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
