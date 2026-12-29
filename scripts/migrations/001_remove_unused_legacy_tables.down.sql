-- Reversão (DOWN) da migração 001_remove_unused_legacy_tables.up.sql
-- Recria fielmente as tabelas e a coluna/FK exatamente como definidas originalmente
-- em scripts/init_3facil_db.sql.

BEGIN;

CREATE TABLE IF NOT EXISTS usuarios.cobrancas_pix (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loja_id UUID NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
    valor NUMERIC(10, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'cancelado', 'estornado')),
    txid VARCHAR(100),
    payload_pix TEXT,
    comprovante_url TEXT,
    data_vencimento TIMESTAMPTZ NOT NULL,
    data_pagamento TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loja.categorias (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loja_id UUID NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
    nome VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE IF EXISTS loja.produtos
    ADD COLUMN IF NOT EXISTS categoria_id UUID REFERENCES loja.categorias(id) ON DELETE SET NULL;

COMMIT;
