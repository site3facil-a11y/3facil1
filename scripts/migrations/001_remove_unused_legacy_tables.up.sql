-- Migração reversível (UP): remove exclusivamente tabelas/coluna antigas sem nenhuma
-- leitura ou escrita no código atual da plataforma 3facil.com.
--
-- ATENÇÃO: Antes de executar em produção, confirme que não há dados a preservar:
--   SELECT COUNT(*) FROM usuarios.cobrancas_pix;
--   SELECT COUNT(*) FROM loja.categorias;
--   SELECT COUNT(*) FROM loja.produtos WHERE categoria_id IS NOT NULL;
--
-- Reversão completa disponível em: 001_remove_unused_legacy_tables.down.sql

BEGIN;

-- 1. Remove a coluna/FK antiga loja.produtos.categoria_id (sem uso no código atual)
ALTER TABLE IF EXISTS loja.produtos
    DROP COLUMN IF EXISTS categoria_id;

-- 2. Remove a tabela antiga loja.categorias (sem leitura/escrita no código atual)
DROP TABLE IF EXISTS loja.categorias;

-- 3. Remove a tabela antiga usuarios.cobrancas_pix (sem leitura/escrita no código atual)
DROP TABLE IF EXISTS usuarios.cobrancas_pix;

COMMIT;
