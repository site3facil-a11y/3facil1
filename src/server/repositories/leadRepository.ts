import { PoolClient } from 'pg';
import { pool } from '../../../server/postgres.js';
import { ProposalLead } from '../../types/store.js';

export const LEAD_TABLES = {
  veiculo: 'autos.propostas',
  imovel: 'imoveis.propostas',
  produto: 'loja.pedidos',
  servico: 'servicos.orcamentos'
} as const;

export type SupportedLeadType = keyof typeof LEAD_TABLES;

export interface ListLeadsFilters {
  storeId?: string;
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedLeadsResult {
  leads: ProposalLead[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const UNIFIED_LEADS_SQL = `
  SELECT id, loja_id, item_id, item_title, COALESCE(NULLIF(item_type, ''), 'veiculo') as item_type, item_price,
         client_name, client_phone, client_email, client_message, proposal_value, payment_method, trade_details,
         NULL::varchar as order_type, NULL::text as delivery_address, NULL::int as quantity, NULL::varchar as change_for,
         NULL::varchar as preferred_date, NULL::varchar as preferred_period, NULL::varchar as preferred_time,
         NULL::varchar as service_location_type, NULL::varchar as appointment_status, NULL::text as appointment_note,
         NULL::timestamptz as appointment_updated_at,
         status, COALESCE(notes, '') as notes, last_read_at, updated_at, created_at
  FROM autos.propostas
  UNION ALL
  SELECT id, loja_id, item_id, item_title, COALESCE(NULLIF(item_type, ''), 'imovel') as item_type, item_price,
         client_name, client_phone, client_email, client_message, proposal_value, payment_method, trade_details,
         NULL::varchar as order_type, NULL::text as delivery_address, NULL::int as quantity, NULL::varchar as change_for,
         NULL::varchar as preferred_date, NULL::varchar as preferred_period, NULL::varchar as preferred_time,
         NULL::varchar as service_location_type, NULL::varchar as appointment_status, NULL::text as appointment_note,
         NULL::timestamptz as appointment_updated_at,
         status, COALESCE(notes, '') as notes, last_read_at, updated_at, created_at
  FROM imoveis.propostas
  UNION ALL
  SELECT id, loja_id, item_id, item_title, COALESCE(NULLIF(item_type, ''), 'produto') as item_type, item_price,
         client_name, client_phone, client_email, client_message, proposal_value, payment_method, trade_details,
         order_type, delivery_address, quantity, change_for,
         NULL::varchar as preferred_date, NULL::varchar as preferred_period, NULL::varchar as preferred_time,
         NULL::varchar as service_location_type, NULL::varchar as appointment_status, NULL::text as appointment_note,
         NULL::timestamptz as appointment_updated_at,
         status, COALESCE(notes, '') as notes, last_read_at, updated_at, created_at
  FROM loja.pedidos
  UNION ALL
  SELECT id, loja_id, item_id, item_title, COALESCE(NULLIF(item_type, ''), 'servico') as item_type, item_price,
         client_name, client_phone, client_email, client_message, proposal_value, payment_method, trade_details,
         NULL::varchar as order_type, NULL::text as delivery_address, NULL::int as quantity, NULL::varchar as change_for,
         preferred_date, preferred_period, preferred_time,
         service_location_type, appointment_status, appointment_note,
         appointment_updated_at,
         status, COALESCE(notes, '') as notes, last_read_at, updated_at, created_at
  FROM servicos.orcamentos
`;

function mapRowToLead(row: any): ProposalLead {
  return {
    id: row.id,
    storeId: row.loja_id,
    itemId: row.item_id || '',
    itemTitle: row.item_title || 'Interesse no Anúncio',
    itemType: (row.item_type || 'produto') as ProposalLead['itemType'],
    itemPrice: row.item_price !== undefined && row.item_price !== null ? Number(row.item_price) : 0,
    clientName: row.client_name || '',
    clientPhone: row.client_phone || '',
    clientEmail: row.client_email || '',
    clientMessage: row.client_message || '',
    proposalValue:
      row.proposal_value !== undefined && row.proposal_value !== null
        ? Number(row.proposal_value)
        : undefined,
    paymentMethod: (row.payment_method || 'outro') as ProposalLead['paymentMethod'],
    tradeDetails: row.trade_details || undefined,
    orderType: row.order_type || undefined,
    deliveryAddress: row.delivery_address || undefined,
    quantity: row.quantity !== undefined && row.quantity !== null ? Number(row.quantity) : undefined,
    changeFor: row.change_for || undefined,
    preferredDate: row.preferred_date || undefined,
    preferredPeriod: row.preferred_period || undefined,
    preferredTime: row.preferred_time || undefined,
    serviceLocationType: row.service_location_type || undefined,
    appointmentStatus: row.appointment_status || undefined,
    appointmentNote: row.appointment_note || undefined,
    appointmentUpdatedAt: row.appointment_updated_at
      ? new Date(row.appointment_updated_at).toISOString()
      : undefined,
    notes: row.notes || undefined,
    status: (row.status || 'novo') as ProposalLead['status'],
    lastReadAt: row.last_read_at ? new Date(row.last_read_at).toISOString() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
  };
}

export const leadRepository = {
  async findLeadById(id: string): Promise<{ id: string; storeId: string; itemType: SupportedLeadType } | null> {
    const client = await pool.connect();
    try {
      const res = await client.query(`
        SELECT id, loja_id as "storeId", 'veiculo' as type FROM autos.propostas WHERE id = $1
        UNION ALL
        SELECT id, loja_id as "storeId", 'imovel' as type FROM imoveis.propostas WHERE id = $1
        UNION ALL
        SELECT id, loja_id as "storeId", 'produto' as type FROM loja.pedidos WHERE id = $1
        UNION ALL
        SELECT id, loja_id as "storeId", 'servico' as type FROM servicos.orcamentos WHERE id = $1
        LIMIT 1
      `, [id]);

      if (res.rows.length === 0) return null;
      return {
        id: res.rows[0].id,
        storeId: res.rows[0].storeId,
        itemType: res.rows[0].type as SupportedLeadType
      };
    } finally {
      client.release();
    }
  },

  async findFullLeadById(id: string): Promise<ProposalLead | null> {
    const client = await pool.connect();
    try {
      const res = await client.query(
        `SELECT * FROM (${UNIFIED_LEADS_SQL}) as all_leads WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (res.rows.length === 0) return null;
      return mapRowToLead(res.rows[0]);
    } finally {
      client.release();
    }
  },

  async listLeads(filters: ListLeadsFilters): Promise<PaginatedLeadsResult> {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
    const offset = (page - 1) * limit;

    const params: any[] = [];
    const conditions: string[] = [];

    if (filters.storeId) {
      params.push(filters.storeId);
      conditions.push(`loja_id = $${params.length}`);
    }
    if (filters.status && filters.status !== 'todos') {
      params.push(filters.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filters.q && filters.q.trim()) {
      const rawQ = filters.q.trim();
      const normalizedCode = rawQ.replace(/^#/, '').replace(/^lead-/i, '').toUpperCase();
      params.push(`%${rawQ}%`);
      const textIdx = params.length;
      params.push(`${normalizedCode}%`);
      const codePrefixIdx = params.length;
      conditions.push(
        `(client_name ILIKE $${textIdx} OR client_phone ILIKE $${textIdx} OR COALESCE(client_email, '') ILIKE $${textIdx} OR COALESCE(item_title, '') ILIKE $${textIdx} OR COALESCE(client_message, '') ILIKE $${textIdx} OR id ILIKE $${textIdx} OR REPLACE(UPPER(id), 'LEAD-', '') LIKE $${codePrefixIdx})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const client = await pool.connect();
    try {
      const countRes = await client.query(
        `SELECT COUNT(*)::int as total FROM (${UNIFIED_LEADS_SQL}) as all_leads ${whereClause}`,
        params
      );
      const total = Number(countRes.rows[0]?.total || 0);

      const listParams = [...params, limit, offset];
      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;

      const rowsRes = await client.query(
        `SELECT * FROM (${UNIFIED_LEADS_SQL}) as all_leads ${whereClause} ORDER BY created_at DESC LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        listParams
      );

      return {
        leads: rowsRes.rows.map(mapRowToLead),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit))
      };
    } finally {
      client.release();
    }
  },

  async createLead(lead: ProposalLead, existingClient?: PoolClient): Promise<void> {
    const client = existingClient || (await pool.connect());
    const shouldRelease = !existingClient;

    try {
      const type = (lead.itemType as SupportedLeadType) || 'produto';
      const createdAt = new Date(lead.createdAt || Date.now());

      if (type === 'produto') {
        try {
          await client.query(`
            INSERT INTO loja.pedidos (
              id, loja_id, item_id, item_title, item_type, item_price,
              client_name, client_phone, client_email,
              client_message, proposal_value, payment_method, trade_details,
              order_type, delivery_address, quantity, change_for,
              status, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
          `, [
            lead.id, lead.storeId, lead.itemId, lead.itemTitle, lead.itemType, lead.itemPrice || 0,
            lead.clientName, lead.clientPhone, lead.clientEmail || '',
            lead.clientMessage || '', lead.proposalValue || null, lead.paymentMethod || 'outro',
            lead.tradeDetails || '', lead.orderType || 'entrega', lead.deliveryAddress || null,
            lead.quantity || 1, lead.changeFor !== undefined && lead.changeFor !== null ? String(lead.changeFor) : null,
            lead.status || 'novo', createdAt
          ]);
          return;
        } catch {}
      }

      if (type === 'servico') {
        try {
          await client.query(`
            INSERT INTO servicos.orcamentos (
              id, loja_id, item_id, item_title, item_type, item_price,
              client_name, client_phone, client_email,
              client_message, proposal_value, payment_method, trade_details,
              preferred_date, preferred_period, preferred_time,
              service_location_type, appointment_status, appointment_note, appointment_updated_at,
              status, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
          `, [
            lead.id, lead.storeId, lead.itemId, lead.itemTitle, lead.itemType, lead.itemPrice || 0,
            lead.clientName, lead.clientPhone, lead.clientEmail || '',
            lead.clientMessage || '', lead.proposalValue || null, lead.paymentMethod || 'outro',
            lead.tradeDetails || '',
            lead.preferredDate || null, lead.preferredPeriod || null, lead.preferredTime || null,
            lead.serviceLocationType || null, lead.appointmentStatus || null, lead.appointmentNote || null,
            lead.appointmentUpdatedAt ? new Date(lead.appointmentUpdatedAt) : null,
            lead.status || 'novo', createdAt
          ]);
          return;
        } catch {}
      }

      const table = LEAD_TABLES[type] || 'loja.pedidos';
      await client.query(`
        INSERT INTO ${table} (
          id, loja_id, item_id, item_title, item_type, item_price,
          client_name, client_phone, client_email,
          client_message, proposal_value, payment_method, trade_details, status, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      `, [
        lead.id, lead.storeId, lead.itemId, lead.itemTitle, lead.itemType, lead.itemPrice || 0,
        lead.clientName, lead.clientPhone, lead.clientEmail || '',
        lead.clientMessage || '', lead.proposalValue || null, lead.paymentMethod || 'outro',
        lead.tradeDetails || '', lead.status || 'novo', createdAt
      ]);
    } finally {
      if (shouldRelease) {
        client.release();
      }
    }
  },

  async updateLeadStatus(id: string, status: string, itemType?: SupportedLeadType): Promise<boolean> {
    return this.updateLead(id, { status }, itemType);
  },

  async updateLead(
    id: string,
    updates: {
      status?: string;
      notes?: string;
      lastReadAt?: string;
      preferredDate?: string;
      preferredPeriod?: string;
      preferredTime?: string;
      serviceLocationType?: string;
      appointmentStatus?: string;
      appointmentNote?: string;
      appointmentUpdatedAt?: string;
    },
    itemType?: SupportedLeadType
  ): Promise<boolean> {
    const client = await pool.connect();
    try {
      const statusParam = updates.status ?? null;
      const notesParam = updates.notes ?? null;
      const lastReadParam = updates.lastReadAt ? new Date(updates.lastReadAt) : null;

      const hasSchedulingUpdate =
        updates.preferredDate !== undefined ||
        updates.preferredPeriod !== undefined ||
        updates.preferredTime !== undefined ||
        updates.serviceLocationType !== undefined ||
        updates.appointmentStatus !== undefined ||
        updates.appointmentNote !== undefined ||
        updates.appointmentUpdatedAt !== undefined;

      if (itemType === 'servico' && hasSchedulingUpdate) {
        const res = await client.query(
          `UPDATE servicos.orcamentos SET
             status = COALESCE($1, status),
             notes = COALESCE($2, notes),
             last_read_at = COALESCE($3, last_read_at),
             preferred_date = COALESCE($4, preferred_date),
             preferred_period = COALESCE($5, preferred_period),
             preferred_time = COALESCE($6, preferred_time),
             service_location_type = COALESCE($7, service_location_type),
             appointment_status = COALESCE($8, appointment_status),
             appointment_note = COALESCE($9, appointment_note),
             appointment_updated_at = COALESCE($10, appointment_updated_at),
             updated_at = CURRENT_TIMESTAMP
           WHERE id = $11`,
          [
            statusParam,
            notesParam,
            lastReadParam,
            updates.preferredDate ?? null,
            updates.preferredPeriod ?? null,
            updates.preferredTime ?? null,
            updates.serviceLocationType ?? null,
            updates.appointmentStatus ?? null,
            updates.appointmentNote ?? null,
            updates.appointmentUpdatedAt ? new Date(updates.appointmentUpdatedAt) : null,
            id,
          ]
        );
        return (res.rowCount || 0) > 0;
      }

      if (itemType && LEAD_TABLES[itemType]) {
        const table = LEAD_TABLES[itemType];
        const res = await client.query(
          `UPDATE ${table} SET
             status = COALESCE($1, status),
             notes = COALESCE($2, notes),
             last_read_at = COALESCE($3, last_read_at),
             updated_at = CURRENT_TIMESTAMP
           WHERE id = $4`,
          [statusParam, notesParam, lastReadParam, id]
        );
        return (res.rowCount || 0) > 0;
      }

      const res = await client.query(`
        WITH u1 AS (UPDATE autos.propostas SET status = COALESCE($1, status), notes = COALESCE($2, notes), last_read_at = COALESCE($3, last_read_at), updated_at = CURRENT_TIMESTAMP WHERE id = $4 RETURNING 1),
             u2 AS (UPDATE imoveis.propostas SET status = COALESCE($1, status), notes = COALESCE($2, notes), last_read_at = COALESCE($3, last_read_at), updated_at = CURRENT_TIMESTAMP WHERE id = $4 RETURNING 1),
             u3 AS (UPDATE loja.pedidos SET status = COALESCE($1, status), notes = COALESCE($2, notes), last_read_at = COALESCE($3, last_read_at), updated_at = CURRENT_TIMESTAMP WHERE id = $4 RETURNING 1),
             u4 AS (UPDATE servicos.orcamentos SET status = COALESCE($1, status), notes = COALESCE($2, notes), last_read_at = COALESCE($3, last_read_at), updated_at = CURRENT_TIMESTAMP WHERE id = $4 RETURNING 1)
        SELECT COUNT(*) FROM (
          SELECT * FROM u1 UNION ALL SELECT * FROM u2 UNION ALL SELECT * FROM u3 UNION ALL SELECT * FROM u4
        ) t
      `, [statusParam, notesParam, lastReadParam, id]);

      return parseInt(res.rows[0].count, 10) > 0;
    } finally {
      client.release();
    }
  },

  async deleteLead(id: string, itemType?: SupportedLeadType): Promise<boolean> {
    const client = await pool.connect();
    try {
      await client.query('DELETE FROM usuarios.lead_messages WHERE lead_id = $1', [id]).catch(() => {});

      if (itemType && LEAD_TABLES[itemType]) {
        const table = LEAD_TABLES[itemType];
        const res = await client.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
        return (res.rowCount || 0) > 0;
      }

      const res = await client.query(`
        WITH d1 AS (DELETE FROM autos.propostas WHERE id = $1 RETURNING 1),
             d2 AS (DELETE FROM imoveis.propostas WHERE id = $1 RETURNING 1),
             d3 AS (DELETE FROM loja.pedidos WHERE id = $1 RETURNING 1),
             d4 AS (DELETE FROM servicos.orcamentos WHERE id = $1 RETURNING 1)
        SELECT COUNT(*) FROM (
          SELECT * FROM d1 UNION ALL SELECT * FROM d2 UNION ALL SELECT * FROM d3 UNION ALL SELECT * FROM d4
        ) t
      `, [id]);

      return parseInt(res.rows[0].count, 10) > 0;
    } finally {
      client.release();
    }
  }
};
