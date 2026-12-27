import fs from 'fs';
import pg from 'pg';
import { INITIAL_STORES, INITIAL_ITEMS, INITIAL_LEADS, DEFAULT_PLATFORM_SETTINGS } from '../src/data/demoStores.js';
import { StoreProfile, StoreItem, ProposalLead, VehicleItem, RealEstateItem, ProductItem, ServiceItem } from '../src/types/store.js';

const { Pool } = pg;

const isRunningInDocker = () => {
  return fs.existsSync('/.dockerenv') || process.env.RUNNING_IN_DOCKER === 'true';
};

// Configuração do Pool PostgreSQL
const getPoolConfig = () => {
  const inDocker = isRunningInDocker();

  if (process.env.DATABASE_URL) {
    let connectionString = process.env.DATABASE_URL;
    if (inDocker && (connectionString.includes('@127.0.0.1:') || connectionString.includes('@localhost:'))) {
      connectionString = connectionString
        .replace('@127.0.0.1:', '@host.docker.internal:')
        .replace('@localhost:', '@host.docker.internal:');
    }
    return {
      connectionString,
      ssl: process.env.NODE_ENV === 'production' && !connectionString.includes('localhost') && !connectionString.includes('127.0.0.1') && !connectionString.includes('host.docker.internal')
        ? { rejectUnauthorized: false }
        : false,
    };
  }

  let host = process.env.DB_HOST;
  if (!host || host === '127.0.0.1' || host === 'localhost') {
    host = inDocker ? 'host.docker.internal' : (host || '127.0.0.1');
  }

  return {
    host,
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || 'tresfacil_app_user',
    password: process.env.DB_PASSWORD || 'SuaSenhaSeguraAqui123!',
    database: process.env.DB_NAME || '3facil_db',
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  };
};

export const pool = new Pool(getPoolConfig());

// Evitar que erros em conexões ociosas ou quedas de rede derrubem o processo Node.js
pool.on('error', (err) => {
  console.warn('[PostgreSQL Pool] Evento de aviso em cliente ocioso:', err?.message || err);
});

let isDbInitialized = false;
let isPostgresAvailableFlag: boolean | null = null;
let lastDbCheckTime = 0;
const DB_RETRY_INTERVAL_MS = 20000; // 20 segundos

export function isDbConnected(): boolean {
  return isPostgresAvailableFlag === true && isDbInitialized;
}

export function isPostgresAvailable(): boolean {
  return isPostgresAvailableFlag === true || (isPostgresAvailableFlag === null && isDbInitialized);
}

// Obter cliente direto do Pool (compatibilidade com versões anteriores)
export async function getPostgresClient() {
  return await pool.connect();
}

// Executar callback com liberação automática de cliente (compatibilidade com versões anteriores)
export async function withPostgres<T>(callback: (client: any) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    return await callback(client);
  } finally {
    client.release();
  }
}

// Interceptar connect para não travar cada requisição HTTP quando o banco estiver indisponível
const originalPoolConnect = pool.connect.bind(pool);
pool.connect = (async (...args: any[]) => {
  const now = Date.now();
  if (isPostgresAvailableFlag === false && (now - lastDbCheckTime < DB_RETRY_INTERVAL_MS)) {
    throw new Error('PostgreSQL indisponível temporariamente (modo fallback em disco ativo)');
  }

  try {
    const client = await (originalPoolConnect as any)(...args);
    isPostgresAvailableFlag = true;
    lastDbCheckTime = now;
    return client;
  } catch (err: any) {
    isPostgresAvailableFlag = false;
    lastDbCheckTime = now;
    throw err;
  }
}) as any;

// Função para executar migrações versionadas de banco de dados
export async function runMigrations(client: any): Promise<void> {
  // 1. Criar tabela de controle de versão de migrações
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      id VARCHAR(100) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 2. Lista ordenada de migrações versionadas
  const migrations = [
    {
      id: '001_initial_schema_and_column_fixes',
      description: 'Garante colunas essenciais em usuarios.contas e usuarios.lojas com compatibilidade para bancos legados',
      up: async (dbClient: any) => {
        // Colunas em usuarios.contas:
        // Contas antigas ficam verificadas (DEFAULT TRUE temporário), contas novas não (ALTER DEFAULT FALSE)
        await dbClient.query(`
          ALTER TABLE usuarios.contas ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE;
          ALTER TABLE usuarios.contas ALTER COLUMN email_verified SET DEFAULT FALSE;
          ALTER TABLE usuarios.contas ADD COLUMN IF NOT EXISTS nome VARCHAR(150);
          ALTER TABLE usuarios.contas ADD COLUMN IF NOT EXISTS failed_attempts INT NOT NULL DEFAULT 0;
          ALTER TABLE usuarios.contas ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ NULL;
          ALTER TABLE usuarios.contas ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
          ALTER TABLE usuarios.contas ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
          ALTER TABLE usuarios.contas ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'lojista';
          ALTER TABLE usuarios.contas ADD COLUMN IF NOT EXISTS loja_id VARCHAR(100);
          ALTER TABLE usuarios.contas ALTER COLUMN nome DROP NOT NULL;
          ALTER TABLE usuarios.contas ALTER COLUMN senha_hash DROP NOT NULL;
        `);

        // Colunas em usuarios.lojas:
        await dbClient.query(`
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS owner_name VARCHAR(150);
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS owner_email VARCHAR(255);
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS owner_phone VARCHAR(50);
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS vencimento_mensalidade VARCHAR(30);
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS data_ultimo_pagamento VARCHAR(30);
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS configuracoes JSONB NOT NULL DEFAULT '{}'::jsonb;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS plano_tier VARCHAR(20) NOT NULL DEFAULT 'pro';
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS mensalidade NUMERIC(10, 2) NOT NULL DEFAULT 30.00;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS status_assinatura VARCHAR(20) NOT NULL DEFAULT 'ativo';
        `);
      }
    },
    {
      id: '002_auth_tokens_tables',
      description: 'Cria tabelas persistentes no PostgreSQL para tokens de verificação de e-mail e redefinição de senha',
      up: async (dbClient: any) => {
        await dbClient.query(`
          CREATE TABLE IF NOT EXISTS usuarios.email_verification_tokens (
            token_hash VARCHAR(64) PRIMARY KEY,
            email VARCHAR(255) NOT NULL,
            store_id VARCHAR(100),
            expires_at TIMESTAMPTZ NOT NULL,
            used BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS idx_email_verification_email
            ON usuarios.email_verification_tokens (LOWER(TRIM(email)));

          CREATE TABLE IF NOT EXISTS usuarios.password_reset_tokens (
            token_hash VARCHAR(64) PRIMARY KEY,
            email VARCHAR(255) NOT NULL,
            role VARCHAR(20) NOT NULL DEFAULT 'lojista',
            store_id VARCHAR(100),
            target_name VARCHAR(150),
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS idx_password_reset_email
            ON usuarios.password_reset_tokens (LOWER(TRIM(email)));
        `);
      }
    },
    {
      id: '003_crm_notes_and_lead_messages',
      description: 'Adiciona notes/last_read_at/updated_at nas tabelas de leads e cria usuarios.lead_messages para inbox do app do lojista',
      up: async (dbClient: any) => {
        await dbClient.query(`
          ALTER TABLE autos.propostas ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
          ALTER TABLE autos.propostas ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ NULL;
          ALTER TABLE autos.propostas ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

          ALTER TABLE imoveis.propostas ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
          ALTER TABLE imoveis.propostas ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ NULL;
          ALTER TABLE imoveis.propostas ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

          ALTER TABLE loja.pedidos ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
          ALTER TABLE loja.pedidos ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ NULL;
          ALTER TABLE loja.pedidos ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ NULL;
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

          CREATE TABLE IF NOT EXISTS usuarios.lead_messages (
            id VARCHAR(100) PRIMARY KEY,
            lead_id VARCHAR(100) NOT NULL,
            loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
            sender_role VARCHAR(20) NOT NULL,
            sender_name VARCHAR(150),
            channel VARCHAR(30) NOT NULL DEFAULT 'app',
            content TEXT NOT NULL,
            is_read BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS idx_lead_messages_lead_created
            ON usuarios.lead_messages (lead_id, created_at);

          CREATE INDEX IF NOT EXISTS idx_lead_messages_store_unread
            ON usuarios.lead_messages (loja_id, is_read);
        `);
      }
    },
    {
      id: '004_pending_registrations',
      description: 'Cria tabela usuarios.pending_registrations para criar loja e conta somente após confirmação do e-mail',
      up: async (dbClient: any) => {
        await dbClient.query(`
          CREATE TABLE IF NOT EXISTS usuarios.pending_registrations (
            token_hash VARCHAR(64) PRIMARY KEY,
            email VARCHAR(255) NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            name VARCHAR(150) NOT NULL,
            slug VARCHAR(100) NOT NULL,
            type VARCHAR(20) NOT NULL DEFAULT 'produto',
            whatsapp VARCHAR(30) NOT NULL,
            phone VARCHAR(30) DEFAULT '',
            city VARCHAR(100) DEFAULT 'São Paulo',
            state VARCHAR(10) DEFAULT 'SP',
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS idx_pending_registrations_email
            ON usuarios.pending_registrations (LOWER(TRIM(email)));
        `);
      }
    },
    {
      id: '005_pending_registration_address',
      description: 'Adiciona coluna address na tabela usuarios.pending_registrations',
      up: async (dbClient: any) => {
        await dbClient.query(`
          ALTER TABLE usuarios.pending_registrations
          ADD COLUMN IF NOT EXISTS address VARCHAR(255) DEFAULT '';
        `);
      }
    },
    {
      id: '006_service_scheduling_columns',
      description: 'Adiciona colunas de agendamento e confirmação em servicos.orcamentos',
      up: async (dbClient: any) => {
        await dbClient.query(`
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS preferred_date VARCHAR(20);
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS preferred_period VARCHAR(30);
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS preferred_time VARCHAR(20);
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS service_location_type VARCHAR(30);
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS appointment_status VARCHAR(30);
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS appointment_note TEXT;
          ALTER TABLE servicos.orcamentos ADD COLUMN IF NOT EXISTS appointment_updated_at TIMESTAMPTZ NULL;
        `);
      }
    },
    {
      id: '007_push_tokens',
      description: 'Cria tabela usuarios.push_tokens para notificações push (FCM) do aplicativo do lojista',
      up: async (dbClient: any) => {
        await dbClient.query(`
          CREATE TABLE IF NOT EXISTS usuarios.push_tokens (
            token VARCHAR(512) PRIMARY KEY,
            user_id VARCHAR(120) NOT NULL,
            loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
            platform VARCHAR(20) NOT NULL,
            app_version VARCHAR(50) NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS idx_push_tokens_user_id
            ON usuarios.push_tokens (user_id);

          CREATE INDEX IF NOT EXISTS idx_push_tokens_loja_id
            ON usuarios.push_tokens (loja_id);
        `);
      }
    },
    {
      id: '008_trial_3_months',
      description: 'Adiciona colunas de degustação de 3 meses e controle idempotente de e-mail de contrato em usuarios.lojas (sem efeito retroativo)',
      up: async (dbClient: any) => {
        await dbClient.query(`
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_ends_at DATE NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_status VARCHAR(30) NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_contract_email_sent_at TIMESTAMPTZ NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_contract_email_attempts INT NOT NULL DEFAULT 0;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_contract_email_last_error TEXT NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_contract_email_last_attempt_at TIMESTAMPTZ NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_contract_email_next_retry_at TIMESTAMPTZ NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS trial_contract_accepted_at TIMESTAMPTZ NULL;

          CREATE INDEX IF NOT EXISTS idx_lojas_trial_status_ends_at
            ON usuarios.lojas (trial_status, trial_ends_at)
            WHERE trial_status IS NOT NULL;
        `);
      }
    },
    {
      id: '009_client_billing_control',
      description: 'Adiciona colunas de controle de cobrança e histórico de pagamentos em usuarios.lojas (sem alterar cadastros existentes)',
      up: async (dbClient: any) => {
        await dbClient.query(`
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS billing_status VARCHAR(30) NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS billing_due_date DATE NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS amount_due NUMERIC(10, 2) NULL;
          ALTER TABLE usuarios.lojas ADD COLUMN IF NOT EXISTS billing_history JSONB NOT NULL DEFAULT '[]'::jsonb;
        `);
      }
    },
    {
      id: '010_demo_stores_and_imoveis_certo',
      description: 'Marca as 4 lojas de demonstração como teste/demo e renomeia 3Fácil Imóveis para Imóveis Certo (mantendo o slug 3facil-imoveis)',
      up: async (dbClient: any) => {
        await dbClient.query(`
          UPDATE usuarios.lojas
          SET
            billing_status = 'teste',
            amount_due = 0,
            configuracoes = CASE
              WHEN jsonb_typeof(configuracoes) = 'object'
              THEN configuracoes || '{"billingStatus":"teste","amountDue":0}'::jsonb
              ELSE configuracoes
            END
          WHERE id IN ('store-veiculos', 'store-imoveis', 'store-produtos', 'store-servicos')
            AND billing_status IS NULL;

          UPDATE usuarios.lojas
          SET
            nome = 'Imóveis Certo',
            configuracoes = CASE
              WHEN jsonb_typeof(configuracoes) = 'object'
              THEN jsonb_set(configuracoes, '{name}', '"Imóveis Certo"'::jsonb)
              ELSE configuracoes
            END
          WHERE id = 'store-imoveis'
            AND nome = '3Fácil Imóveis';
        `);
      }
    }
  ];

  for (const migration of migrations) {
    const checkRes = await client.query('SELECT 1 FROM public.schema_migrations WHERE id = $1', [migration.id]);
    if (checkRes.rows.length === 0) {
      console.log(`[PostgreSQL Migration] Aplicando migração ${migration.id}: ${migration.description}...`);
      await client.query('BEGIN');
      try {
        await migration.up(client);
        await client.query('INSERT INTO public.schema_migrations (id) VALUES ($1)', [migration.id]);
        await client.query('COMMIT');
        console.log(`[PostgreSQL Migration] Migração ${migration.id} aplicada com sucesso.`);
      } catch (migErr) {
        await client.query('ROLLBACK');
        console.error(`[PostgreSQL Migration] Erro crítico ao aplicar migração ${migration.id}:`, migErr);
        throw migErr;
      }
    }
  }
}

export function resetDbInitializedForTesting(): void {
  isDbInitialized = false;
  isPostgresAvailableFlag = null;
}

// Função para inicializar schemas e tabelas automaticamente caso não existam
export async function initDatabase(force: boolean = false) {
  if (isDbInitialized && !force) return true;

  try {
    const client = await pool.connect();
    try {
      // 1. Criar Schemas
      await client.query(`
        CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
        CREATE EXTENSION IF NOT EXISTS "pgcrypto";

        CREATE SCHEMA IF NOT EXISTS usuarios;
        CREATE SCHEMA IF NOT EXISTS autos;
        CREATE SCHEMA IF NOT EXISTS imoveis;
        CREATE SCHEMA IF NOT EXISTS loja;
        CREATE SCHEMA IF NOT EXISTS servicos;
      `);

      // 2. Criar tabelas no schema usuarios
      await client.query(`
        CREATE TABLE IF NOT EXISTS usuarios.contas (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          nome VARCHAR(150),
          email VARCHAR(255) UNIQUE NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          senha_hash VARCHAR(255),
          telefone VARCHAR(20),
          documento VARCHAR(20),
          role VARCHAR(20) NOT NULL DEFAULT 'lojista',
          loja_id VARCHAR(100),
          failed_attempts INT NOT NULL DEFAULT 0,
          locked_until TIMESTAMPTZ NULL,
          email_verified BOOLEAN NOT NULL DEFAULT FALSE,
          ativo BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS usuarios.lojas (
          id VARCHAR(100) PRIMARY KEY,
          nome VARCHAR(150) NOT NULL,
          slug VARCHAR(100) UNIQUE NOT NULL,
          tipo VARCHAR(20) NOT NULL,
          descricao TEXT,
          slogan TEXT,
          theme_color VARCHAR(20) DEFAULT '#2563eb',
          logo_url TEXT,
          banner_url TEXT,
          whatsapp VARCHAR(20) NOT NULL,
          email VARCHAR(255),
          telefone VARCHAR(20),
          instagram VARCHAR(50),
          cidade VARCHAR(100),
          estado VARCHAR(2),
          endereco TEXT,
          plano_tier VARCHAR(20) NOT NULL DEFAULT 'pro',
          mensalidade NUMERIC(10, 2) NOT NULL DEFAULT 30.00,
          status_assinatura VARCHAR(20) NOT NULL DEFAULT 'ativo',
          vencimento_mensalidade VARCHAR(30),
          data_ultimo_pagamento VARCHAR(30),
          owner_name VARCHAR(150),
          owner_email VARCHAR(255),
          owner_phone VARCHAR(50),
          password_hash VARCHAR(255),
          configuracoes JSONB NOT NULL DEFAULT '{}'::jsonb,
          is_published BOOLEAN NOT NULL DEFAULT TRUE,
          trial_started_at TIMESTAMPTZ NULL,
          trial_ends_at DATE NULL,
          trial_status VARCHAR(30) NULL,
          trial_contract_email_sent_at TIMESTAMPTZ NULL,
          trial_contract_email_attempts INT NOT NULL DEFAULT 0,
          trial_contract_email_last_error TEXT NULL,
          trial_contract_email_last_attempt_at TIMESTAMPTZ NULL,
          trial_contract_email_next_retry_at TIMESTAMPTZ NULL,
          trial_contract_accepted_at TIMESTAMPTZ NULL,
          billing_status VARCHAR(30) NULL,
          billing_due_date DATE NULL,
          amount_due NUMERIC(10, 2) NULL,
          billing_history JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS usuarios.platform_settings (
          id VARCHAR(50) PRIMARY KEY DEFAULT 'main_settings',
          platform_name VARCHAR(100) NOT NULL DEFAULT '3facil.com',
          superadmin_name VARCHAR(150),
          superadmin_email VARCHAR(255),
          superadmin_phone VARCHAR(20),
          pix_key VARCHAR(255),
          pix_key_type VARCHAR(20) DEFAULT 'email',
          pix_beneficiary VARCHAR(255),
          default_trial_days INT NOT NULL DEFAULT 7,
          configuracoes_gerais JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS usuarios.configuracoes_gerais (
          id VARCHAR(100) PRIMARY KEY,
          chave VARCHAR(100) UNIQUE NOT NULL,
          valor JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS usuarios.email_verification_tokens (
          token_hash VARCHAR(64) PRIMARY KEY,
          email VARCHAR(255) NOT NULL,
          store_id VARCHAR(100),
          expires_at TIMESTAMPTZ NOT NULL,
          used BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS usuarios.password_reset_tokens (
          token_hash VARCHAR(64) PRIMARY KEY,
          email VARCHAR(255) NOT NULL,
          role VARCHAR(20) NOT NULL DEFAULT 'lojista',
          store_id VARCHAR(100),
          target_name VARCHAR(150),
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS usuarios.pending_registrations (
          token_hash VARCHAR(64) PRIMARY KEY,
          email VARCHAR(255) NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          name VARCHAR(150) NOT NULL,
          slug VARCHAR(100) NOT NULL,
          type VARCHAR(20) NOT NULL DEFAULT 'produto',
          whatsapp VARCHAR(30) NOT NULL,
          phone VARCHAR(30) DEFAULT '',
          address VARCHAR(255) DEFAULT '',
          city VARCHAR(100) DEFAULT 'Belém',
          state VARCHAR(10) DEFAULT 'PA',
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS usuarios.push_tokens (
          token VARCHAR(512) PRIMARY KEY,
          user_id VARCHAR(120) NOT NULL,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          platform VARCHAR(20) NOT NULL,
          app_version VARCHAR(50) NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // 3. Criar tabelas no schema autos
      await client.query(`
        CREATE TABLE IF NOT EXISTS autos.estoque (
          id VARCHAR(100) PRIMARY KEY,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          titulo VARCHAR(200) NOT NULL,
          tipo VARCHAR(20) NOT NULL DEFAULT 'veiculo',
          preco NUMERIC(12, 2) NOT NULL,
          preco_promocional NUMERIC(12, 2),
          descricao TEXT,
          fotos JSONB NOT NULL DEFAULT '[]'::jsonb,
          destaque BOOLEAN NOT NULL DEFAULT FALSE,
          status VARCHAR(20) NOT NULL DEFAULT 'disponivel',
          marca VARCHAR(100),
          modelo VARCHAR(100),
          ano_fabricacao INT,
          ano_modelo INT,
          quilometragem INT DEFAULT 0,
          combustivel VARCHAR(30),
          cambio VARCHAR(30),
          cor VARCHAR(50),
          placa_final VARCHAR(10),
          blindado BOOLEAN DEFAULT FALSE,
          tabela_fipe_valor NUMERIC(12, 2),
          opcionais JSONB DEFAULT '[]'::jsonb,
          dados_extras JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS autos.propostas (
          id VARCHAR(100) PRIMARY KEY,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          item_id VARCHAR(100),
          item_title VARCHAR(200),
          item_type VARCHAR(20) NOT NULL DEFAULT 'veiculo',
          item_price NUMERIC(12, 2) DEFAULT 0,
          client_name VARCHAR(150) NOT NULL,
          client_phone VARCHAR(20) NOT NULL,
          client_email VARCHAR(255),
          client_message TEXT,
          proposal_value NUMERIC(12, 2),
          payment_method VARCHAR(50) DEFAULT 'outro',
          trade_details TEXT,
          status VARCHAR(30) NOT NULL DEFAULT 'novo',
          notes TEXT DEFAULT '',
          last_read_at TIMESTAMPTZ NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // 4. Criar tabelas no schema imoveis
      await client.query(`
        CREATE TABLE IF NOT EXISTS imoveis.catalogo (
          id VARCHAR(100) PRIMARY KEY,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          titulo VARCHAR(200) NOT NULL,
          tipo VARCHAR(20) NOT NULL DEFAULT 'imovel',
          preco NUMERIC(12, 2) NOT NULL,
          preco_promocional NUMERIC(12, 2),
          descricao TEXT,
          fotos JSONB NOT NULL DEFAULT '[]'::jsonb,
          destaque BOOLEAN NOT NULL DEFAULT FALSE,
          status VARCHAR(20) NOT NULL DEFAULT 'disponivel',
          tipo_imovel VARCHAR(50),
          tipo_transacao VARCHAR(20),
          area_util_m2 NUMERIC(10, 2),
          area_total_m2 NUMERIC(10, 2),
          quartos INT DEFAULT 0,
          suites INT DEFAULT 0,
          banheiros INT DEFAULT 0,
          vagas_garagem INT DEFAULT 0,
          valor_condominio NUMERIC(10, 2),
          valor_iptu NUMERIC(10, 2),
          bairro VARCHAR(100),
          cidade VARCHAR(100),
          estado VARCHAR(2),
          endereco_completo TEXT,
          caracteristicas JSONB DEFAULT '[]'::jsonb,
          dados_extras JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS imoveis.propostas (
          id VARCHAR(100) PRIMARY KEY,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          item_id VARCHAR(100),
          item_title VARCHAR(200),
          item_type VARCHAR(20) NOT NULL DEFAULT 'imovel',
          item_price NUMERIC(12, 2) DEFAULT 0,
          client_name VARCHAR(150) NOT NULL,
          client_phone VARCHAR(20) NOT NULL,
          client_email VARCHAR(255),
          client_message TEXT,
          proposal_value NUMERIC(12, 2),
          payment_method VARCHAR(50) DEFAULT 'outro',
          trade_details TEXT,
          status VARCHAR(30) NOT NULL DEFAULT 'novo',
          notes TEXT DEFAULT '',
          last_read_at TIMESTAMPTZ NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // 5. Criar tabelas no schema loja (Produtos)
      await client.query(`
        CREATE TABLE IF NOT EXISTS loja.produtos (
          id VARCHAR(100) PRIMARY KEY,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          titulo VARCHAR(200) NOT NULL,
          tipo VARCHAR(20) NOT NULL DEFAULT 'produto',
          preco NUMERIC(10, 2) NOT NULL,
          preco_promocional NUMERIC(10, 2),
          descricao TEXT,
          fotos JSONB NOT NULL DEFAULT '[]'::jsonb,
          destaque BOOLEAN NOT NULL DEFAULT FALSE,
          status VARCHAR(20) NOT NULL DEFAULT 'disponivel',
          sku VARCHAR(60),
          categoria VARCHAR(100),
          estoque_quantidade INT DEFAULT 0,
          em_estoque BOOLEAN DEFAULT TRUE,
          condicao VARCHAR(30) DEFAULT 'novo',
          dados_extras JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS loja.pedidos (
          id VARCHAR(100) PRIMARY KEY,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          item_id VARCHAR(100),
          item_title VARCHAR(200),
          item_type VARCHAR(20) NOT NULL DEFAULT 'produto',
          item_price NUMERIC(12, 2) DEFAULT 0,
          client_name VARCHAR(150) NOT NULL,
          client_phone VARCHAR(20) NOT NULL,
          client_email VARCHAR(255),
          client_message TEXT,
          proposal_value NUMERIC(12, 2),
          payment_method VARCHAR(50) DEFAULT 'outro',
          trade_details TEXT,
          order_type VARCHAR(20),
          delivery_address TEXT,
          quantity INTEGER DEFAULT 1,
          change_for VARCHAR(50),
          status VARCHAR(30) NOT NULL DEFAULT 'novo',
          notes TEXT DEFAULT '',
          last_read_at TIMESTAMPTZ NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        -- Garantir colunas de entrega e quantidade em bancos já existentes
        ALTER TABLE loja.pedidos ADD COLUMN IF NOT EXISTS order_type VARCHAR(20);
        ALTER TABLE loja.pedidos ADD COLUMN IF NOT EXISTS delivery_address TEXT;
        ALTER TABLE loja.pedidos ADD COLUMN IF NOT EXISTS quantity INTEGER DEFAULT 1;
        ALTER TABLE loja.pedidos ADD COLUMN IF NOT EXISTS change_for VARCHAR(50);
      `);

      // 6. Criar tabelas no schema servicos
      await client.query(`
        CREATE TABLE IF NOT EXISTS servicos.catalogo (
          id VARCHAR(100) PRIMARY KEY,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          titulo VARCHAR(200) NOT NULL,
          tipo VARCHAR(20) NOT NULL DEFAULT 'servico',
          preco NUMERIC(10, 2),
          preco_promocional NUMERIC(10, 2),
          descricao TEXT,
          fotos JSONB NOT NULL DEFAULT '[]'::jsonb,
          destaque BOOLEAN NOT NULL DEFAULT FALSE,
          status VARCHAR(20) NOT NULL DEFAULT 'disponivel',
          tipo_preco VARCHAR(30) DEFAULT 'fixo',
          duracao_estimada VARCHAR(100),
          itens_inclusos JSONB DEFAULT '[]'::jsonb,
          dados_extras JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS servicos.orcamentos (
          id VARCHAR(100) PRIMARY KEY,
          loja_id VARCHAR(100) NOT NULL REFERENCES usuarios.lojas(id) ON DELETE CASCADE,
          item_id VARCHAR(100),
          item_title VARCHAR(200),
          item_type VARCHAR(20) NOT NULL DEFAULT 'servico',
          item_price NUMERIC(12, 2) DEFAULT 0,
          client_name VARCHAR(150) NOT NULL,
          client_phone VARCHAR(20) NOT NULL,
          client_email VARCHAR(255),
          client_message TEXT,
          proposal_value NUMERIC(12, 2),
          payment_method VARCHAR(50) DEFAULT 'outro',
          trade_details TEXT,
          preferred_date VARCHAR(20),
          preferred_period VARCHAR(30),
          preferred_time VARCHAR(20),
          service_location_type VARCHAR(30),
          appointment_status VARCHAR(30),
          appointment_note TEXT,
          appointment_updated_at TIMESTAMPTZ NULL,
          status VARCHAR(30) NOT NULL DEFAULT 'novo',
          notes TEXT DEFAULT '',
          last_read_at TIMESTAMPTZ NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // Executar migrações versionadas após criação de todas as tabelas base
      await runMigrations(client);

      // 7. Garantir configurações padrão da plataforma
      await client.query(`
        INSERT INTO usuarios.configuracoes_gerais (id, chave, valor)
        VALUES ('saas_config', 'platform_settings', $1)
        ON CONFLICT (chave) DO NOTHING
      `, [JSON.stringify(DEFAULT_PLATFORM_SETTINGS)]);

      // 8. Semeador de demonstração: apenas com SEED_DEMO=true e NODE_ENV !== 'production'
      const shouldSeedDemo = process.env.SEED_DEMO === 'true' && process.env.NODE_ENV !== 'production';
      if (shouldSeedDemo) {
        const storesCount = await client.query('SELECT COUNT(*) FROM usuarios.lojas');
        if (parseInt(storesCount.rows[0].count, 10) === 0) {
          console.log('[PostgreSQL] Semeando dados iniciais das lojas e produtos (SEED_DEMO ativo)...');
          await seedDatabase(client);
        }
      }

      isDbInitialized = true;
      console.log('[PostgreSQL] Banco de dados 3facil_db conectado e inicializado com sucesso em todos os 5 schemas.');
      return true;
    } finally {
      client.release();
    }
  } catch (error: any) {
    isPostgresAvailableFlag = false;
    lastDbCheckTime = Date.now();
    console.info(`[PostgreSQL] Servidor PostgreSQL local não ativo (${error?.message || error}). Utilizando persistência segura em disco (database_storage/).`);
    return false;
  }
}

// Semeador de dados iniciais
export async function seedDatabase(clientParam?: any) {
  const client = clientParam || (await pool.connect());
  const shouldRelease = !clientParam;

  try {
    // Inserir Configurações Globais
    await client.query(`
      INSERT INTO usuarios.platform_settings (
        id, platform_name, superadmin_name, superadmin_email, superadmin_phone,
        pix_key, pix_key_type, pix_beneficiary, default_trial_days, configuracoes_gerais
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (id) DO UPDATE SET
        platform_name = EXCLUDED.platform_name,
        pix_key = EXCLUDED.pix_key,
        updated_at = CURRENT_TIMESTAMP
    `, [
      'main_settings',
      DEFAULT_PLATFORM_SETTINGS.platformName,
      DEFAULT_PLATFORM_SETTINGS.superAdminName,
      DEFAULT_PLATFORM_SETTINGS.superAdminEmail,
      DEFAULT_PLATFORM_SETTINGS.superAdminPhone,
      DEFAULT_PLATFORM_SETTINGS.pixKey,
      DEFAULT_PLATFORM_SETTINGS.pixKeyType,
      DEFAULT_PLATFORM_SETTINGS.pixBeneficiary,
      DEFAULT_PLATFORM_SETTINGS.defaultTrialDays || 7,
      JSON.stringify(DEFAULT_PLATFORM_SETTINGS)
    ]);

    await client.query(`
      INSERT INTO usuarios.configuracoes_gerais (id, chave, valor)
      VALUES ('saas_config', 'platform_settings', $1)
      ON CONFLICT (chave) DO UPDATE SET
        valor = EXCLUDED.valor,
        updated_at = CURRENT_TIMESTAMP
    `, [JSON.stringify(DEFAULT_PLATFORM_SETTINGS)]);

    // Inserir Lojas
    for (const store of INITIAL_STORES) {
      await client.query(`
        INSERT INTO usuarios.lojas (
          id, nome, slug, tipo, descricao, slogan, theme_color, logo_url, banner_url,
          whatsapp, email, telefone, instagram, cidade, estado, endereco,
          plano_tier, mensalidade, status_assinatura, vencimento_mensalidade,
          data_ultimo_pagamento, owner_name, owner_email, owner_phone,
          configuracoes, is_published, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
        ON CONFLICT (id) DO UPDATE SET
          nome = EXCLUDED.nome,
          whatsapp = EXCLUDED.whatsapp,
          mensalidade = EXCLUDED.mensalidade,
          status_assinatura = EXCLUDED.status_assinatura,
          is_published = EXCLUDED.is_published
      `, [
        store.id,
        store.name,
        store.slug,
        store.type,
        store.description,
        store.slogan || '',
        store.themeColor || '#2563eb',
        store.logoUrl || '',
        store.bannerUrl || '',
        store.whatsapp,
        store.email,
        store.phone,
        store.instagram || '',
        store.city,
        store.state,
        store.address || '',
        store.plan || 'pro',
        store.monthlyFee || 30.00,
        store.subscriptionStatus || 'ativo',
        store.nextDueDate || '2026-09-15',
        store.lastPaymentDate || '2026-08-15',
        store.ownerName || 'Lojista',
        store.ownerEmail || store.email,
        store.ownerPhone || store.whatsapp,
        JSON.stringify(store),
        store.isPublished !== false,
        new Date(store.createdAt || Date.now())
      ]);
    }

    // Inserir Itens distribuídos por schema
    for (const item of INITIAL_ITEMS) {
      if (item.itemType === 'veiculo') {
        const v = item as VehicleItem;
        await client.query(`
          INSERT INTO autos.estoque (
            id, loja_id, titulo, tipo, preco, preco_promocional, descricao, fotos,
            destaque, status, marca, modelo, ano_fabricacao, ano_modelo, quilometragem,
            combustivel, cambio, cor, placa_final, blindado,
            tabela_fipe_valor, opcionais, dados_extras, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)
          ON CONFLICT (id) DO NOTHING
        `, [
          v.id,
          v.storeId,
          v.title,
          'veiculo',
          v.price,
          null,
          v.description,
          JSON.stringify(v.images || []),
          v.featured || false,
          v.status || 'disponivel',
          v.brand || '',
          v.model || '',
          v.yearFab || 2023,
          v.yearModel || 2024,
          v.mileage || 0,
          v.fuel || 'flex',
          v.transmission || 'automatico',
          v.color || '',
          v.plateEnd || '',
          false,
          v.fipePrice || null,
          JSON.stringify(v.accessories || []),
          JSON.stringify(v),
          new Date(v.createdAt || Date.now())
        ]);
      } else if (item.itemType === 'imovel') {
        const im = item as RealEstateItem;
        await client.query(`
          INSERT INTO imoveis.catalogo (
            id, loja_id, titulo, tipo, preco, preco_promocional, descricao, fotos,
            destaque, status, tipo_imovel, tipo_transacao, area_util_m2, area_total_m2,
            quartos, suites, banheiros, vagas_garagem, valor_condominio, valor_iptu,
            bairro, cidade, estado, endereco_completo, caracteristicas, dados_extras, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
          ON CONFLICT (id) DO NOTHING
        `, [
          im.id,
          im.storeId,
          im.title,
          'imovel',
          im.price,
          null,
          im.description,
          JSON.stringify(im.images || []),
          im.featured || false,
          im.status || 'disponivel',
          im.propertyType || 'apartamento',
          im.transactionType || 'venda',
          im.areaUtil || 80,
          im.areaTotal || 100,
          im.bedrooms || 2,
          im.suites || 1,
          im.bathrooms || 2,
          im.garageSpots || 1,
          im.condoFee || 0,
          im.iptu || 0,
          im.neighborhood || '',
          im.city || 'Belém',
          im.state || 'PA',
          im.address || '',
          JSON.stringify(im.amenities || []),
          JSON.stringify(im),
          new Date(im.createdAt || Date.now())
        ]);
      } else if (item.itemType === 'produto') {
        const pr = item as ProductItem;
        await client.query(`
          INSERT INTO loja.produtos (
            id, loja_id, titulo, tipo, preco, preco_promocional, descricao, fotos,
            destaque, status, sku, categoria, estoque_quantidade, em_estoque,
            condicao, dados_extras, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
          ON CONFLICT (id) DO NOTHING
        `, [
          pr.id,
          pr.storeId,
          pr.title,
          'produto',
          pr.price,
          pr.promotionalPrice || null,
          pr.description,
          JSON.stringify(pr.images || []),
          pr.featured || false,
          pr.status || 'ativo',
          pr.sku || '',
          pr.category || 'Geral',
          pr.stockQuantity || 10,
          pr.inStock !== false,
          pr.condition || 'novo',
          JSON.stringify(pr),
          new Date(pr.createdAt || Date.now())
        ]);
      } else if (item.itemType === 'servico') {
        const sr = item as ServiceItem;
        await client.query(`
          INSERT INTO servicos.catalogo (
            id, loja_id, titulo, tipo, preco, preco_promocional, descricao, fotos,
            destaque, status, tipo_preco, duracao_estimada,
            itens_inclusos, dados_extras, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          ON CONFLICT (id) DO NOTHING
        `, [
          sr.id,
          sr.storeId,
          sr.title,
          'servico',
          sr.price || 0,
          null,
          sr.description,
          JSON.stringify(sr.images || []),
          sr.featured || false,
          sr.status || 'ativo',
          sr.priceType || 'fixo',
          sr.estimatedDuration || 'A combinar',
          JSON.stringify(sr.includedItems || []),
          JSON.stringify(sr),
          new Date(sr.createdAt || Date.now())
        ]);
      }
    }

    // Inserir Leads distribuídos
    for (const lead of INITIAL_LEADS) {
      const table = lead.itemType === 'veiculo' ? 'autos.propostas'
                  : lead.itemType === 'imovel' ? 'imoveis.propostas'
                  : lead.itemType === 'produto' ? 'loja.pedidos'
                  : 'servicos.orcamentos';

      await client.query(`
        INSERT INTO ${table} (
          id, loja_id, item_id, item_title, item_type, item_price,
          client_name, client_phone, client_email,
          client_message, proposal_value, payment_method, trade_details, status, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        ON CONFLICT (id) DO NOTHING
      `, [
        lead.id,
        lead.storeId,
        lead.itemId,
        lead.itemTitle,
        lead.itemType,
        lead.itemPrice || 0,
        lead.clientName,
        lead.clientPhone,
        lead.clientEmail || '',
        lead.clientMessage || '',
        lead.proposalValue || null,
        lead.paymentMethod || 'outro',
        lead.tradeDetails || '',
        lead.status || 'novo',
        new Date(lead.createdAt || Date.now())
      ]);
    }
  } finally {
    if (shouldRelease) client.release();
  }
}
