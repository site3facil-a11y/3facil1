import { pool } from '../../../server/postgres.js';
import type { PushTokenRecord } from '../../../server/diskStorage.js';

function mapPushTokenRow(row: any): PushTokenRecord {
  return {
    token: row.token,
    userId: row.user_id,
    storeId: row.loja_id,
    platform: row.platform as PushTokenRecord['platform'],
    appVersion: row.app_version || '',
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

export const pushTokenRepository = {
  async upsert(entry: {
    token: string;
    userId: string;
    storeId: string;
    platform: 'android' | 'ios' | 'web';
    appVersion: string;
  }): Promise<PushTokenRecord> {
    const client = await pool.connect();
    try {
      const res = await client.query(
        `INSERT INTO usuarios.push_tokens (
           token, user_id, loja_id, platform, app_version, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT (token) DO UPDATE SET
           user_id = EXCLUDED.user_id,
           loja_id = EXCLUDED.loja_id,
           platform = EXCLUDED.platform,
           app_version = EXCLUDED.app_version,
           updated_at = CURRENT_TIMESTAMP
         RETURNING token, user_id, loja_id, platform, app_version, created_at, updated_at`,
        [entry.token, entry.userId, entry.storeId, entry.platform, entry.appVersion]
      );
      return mapPushTokenRow(res.rows[0]);
    } finally {
      client.release();
    }
  },

  async removeByUserAndToken(userId: string, token: string): Promise<boolean> {
    const client = await pool.connect();
    try {
      const res = await client.query(
        `DELETE FROM usuarios.push_tokens
         WHERE token = $1 AND user_id = $2`,
        [token, userId]
      );
      return (res.rowCount || 0) > 0;
    } finally {
      client.release();
    }
  },

  async removeByToken(token: string): Promise<boolean> {
    const client = await pool.connect();
    try {
      const res = await client.query(
        `DELETE FROM usuarios.push_tokens
         WHERE token = $1`,
        [token]
      );
      return (res.rowCount || 0) > 0;
    } finally {
      client.release();
    }
  },

  async findByStoreId(storeId: string): Promise<PushTokenRecord[]> {
    const client = await pool.connect();
    try {
      const res = await client.query(
        `SELECT token, user_id, loja_id, platform, app_version, created_at, updated_at
         FROM usuarios.push_tokens
         WHERE loja_id = $1`,
        [storeId]
      );
      return res.rows.map(mapPushTokenRow);
    } finally {
      client.release();
    }
  },
};
