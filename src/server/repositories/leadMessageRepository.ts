import { PoolClient } from 'pg';
import { pool } from '../../../server/postgres.js';
import { LeadMessage, MessageChannel } from '../../types/store.js';

function mapMessageRow(row: any): LeadMessage {
  return {
    id: row.id,
    leadId: row.lead_id,
    storeId: row.loja_id,
    senderRole: row.sender_role as LeadMessage['senderRole'],
    senderName: row.sender_name || '',
    channel: (row.channel || 'app') as MessageChannel,
    content: row.content || '',
    isRead: Boolean(row.is_read),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
  };
}

export interface LeadMessageSummary {
  unreadCount: number;
  lastMessagePreview?: string;
  lastMessageAt?: string;
}

export const leadMessageRepository = {
  async createMessage(msg: LeadMessage, existingClient?: PoolClient): Promise<LeadMessage> {
    const client = existingClient || (await pool.connect());
    const shouldRelease = !existingClient;
    try {
      await client.query(
        `INSERT INTO usuarios.lead_messages (
           id, lead_id, loja_id, sender_role, sender_name, channel, content, is_read, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          msg.id,
          msg.leadId,
          msg.storeId,
          msg.senderRole,
          msg.senderName || '',
          msg.channel || 'app',
          msg.content,
          Boolean(msg.isRead),
          new Date(msg.createdAt || Date.now()),
        ]
      );
      return msg;
    } finally {
      if (shouldRelease) client.release();
    }
  },

  async listMessages(leadId: string, page = 1, limit = 100): Promise<LeadMessage[]> {
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    const safeOffset = Math.max(0, (Math.max(1, Number(page) || 1) - 1) * safeLimit);

    const client = await pool.connect();
    try {
      const res = await client.query(
        `SELECT id, lead_id, loja_id, sender_role, sender_name, channel, content, is_read, created_at
         FROM usuarios.lead_messages
         WHERE lead_id = $1
         ORDER BY created_at ASC
         LIMIT $2 OFFSET $3`,
        [leadId, safeLimit, safeOffset]
      );
      return res.rows.map(mapMessageRow);
    } finally {
      client.release();
    }
  },

  async markRead(leadId: string, storeId: string): Promise<number> {
    const client = await pool.connect();
    try {
      const res = await client.query(
        `UPDATE usuarios.lead_messages
         SET is_read = TRUE
         WHERE lead_id = $1 AND loja_id = $2 AND sender_role = 'cliente' AND is_read = FALSE`,
        [leadId, storeId]
      );
      return res.rowCount || 0;
    } finally {
      client.release();
    }
  },

  async getUnreadSummaryByStore(storeId?: string): Promise<Record<string, LeadMessageSummary>> {
    const client = await pool.connect();
    try {
      const params: any[] = [];
      const whereClause = storeId ? (params.push(storeId), `WHERE loja_id = $1`) : '';

      const res = await client.query(
        `SELECT
           lead_id,
           SUM(CASE WHEN sender_role = 'cliente' AND is_read = FALSE THEN 1 ELSE 0 END)::int as unread_count,
           (ARRAY_AGG(content ORDER BY created_at DESC))[1] as last_content,
           MAX(created_at) as last_at
         FROM usuarios.lead_messages
         ${whereClause}
         GROUP BY lead_id`,
        params
      );

      const summary: Record<string, LeadMessageSummary> = {};
      for (const row of res.rows) {
        summary[row.lead_id] = {
          unreadCount: Number(row.unread_count || 0),
          lastMessagePreview: row.last_content ? String(row.last_content).slice(0, 140) : undefined,
          lastMessageAt: row.last_at ? new Date(row.last_at).toISOString() : undefined,
        };
      }
      return summary;
    } finally {
      client.release();
    }
  }
};
