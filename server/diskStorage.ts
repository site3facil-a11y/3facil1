import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { INITIAL_STORES, INITIAL_ITEMS, INITIAL_LEADS, DEFAULT_PLATFORM_SETTINGS } from '../src/data/demoStores.js';
import { StoreProfile, StoreItem, ProposalLead, LeadMessage, SaaSPlatformSettings } from '../src/types/store.js';

// Diretório de armazenamento persistente em disco (tolerante a reinicializações de PM2 e quedas de banco)
const DATA_DIR = path.join(process.cwd(), 'database_storage');

const STORES_FILE = path.join(DATA_DIR, 'stores.json');
const ITEMS_FILE = path.join(DATA_DIR, 'items.json');
const LEADS_FILE = path.join(DATA_DIR, 'leads.json');
const LEAD_MESSAGES_FILE = path.join(DATA_DIR, 'lead_messages.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const RESETS_FILE = path.join(DATA_DIR, 'password_resets.json');
const CONTAS_FILE = path.join(DATA_DIR, 'contas.json');
const EMAIL_VERIFICATIONS_FILE = path.join(DATA_DIR, 'email_verifications.json');
const PENDING_REGISTRATIONS_FILE = path.join(DATA_DIR, 'pending_registrations.json');
const PUSH_TOKENS_FILE = path.join(DATA_DIR, 'push_tokens.json');

export interface UserAccount {
  id: string;
  email: string;
  password_hash: string;
  role: 'superadmin' | 'lojista';
  loja_id?: string | null;
  created_at: string;
  failed_attempts: number;
  locked_until: string | null;
  email_verified?: boolean;
}

export interface PasswordResetToken {
  tokenHash: string; // Hash SHA-256 do token criptográfico para segurança em repouso
  token?: string; // Legado para retrocompatibilidade
  email: string;
  role: 'store' | 'superadmin' | 'lojista';
  storeId?: string;
  targetName?: string;
  expiresAt: number;
}

export interface EmailVerificationToken {
  tokenHash: string;
  email: string;
  storeId: string;
  expiresAt: number;
  used?: boolean;
}

export interface PendingRegistration {
  tokenHash: string;
  email: string;
  passwordHash: string;
  name: string;
  slug: string;
  type: 'veiculo' | 'imovel' | 'produto' | 'servico';
  whatsapp: string;
  phone: string;
  address?: string;
  city: string;
  state: string;
  expiresAt: number;
  createdAt: string;
}

export interface PushTokenRecord {
  token: string;
  userId: string;
  storeId: string;
  platform: 'android' | 'ios' | 'web';
  appVersion: string;
  createdAt: string;
  updatedAt: string;
}

export function hashTokenSha256(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

// Garantir que a pasta database_storage exista
function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch (err) {
    console.error('[DiskStorage] Erro ao criar diretório de dados:', err);
  }
}

// Leitura segura com fallback
function readJsonFile<T>(filePath: string, defaultValue: T): T {
  ensureDataDir();
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      if (content && content.trim().length > 0) {
        return JSON.parse(content);
      }
    }
  } catch (err) {
    console.error(`[DiskStorage] Erro ao ler ${filePath}, preservando backup do arquivo corrompido:`, err);
    try {
      if (fs.existsSync(filePath)) {
        const backupPath = `${filePath}.corrupt.${Date.now()}.bak`;
        fs.copyFileSync(filePath, backupPath);
        console.warn(`[DiskStorage] Backup criado em ${backupPath}`);
      }
    } catch (backupErr) {
      console.error(`[DiskStorage] Falha ao criar backup de ${filePath}:`, backupErr);
    }
  }
  return defaultValue;
}

// Escrita atômica e segura em disco
function writeJsonFile<T>(filePath: string, data: T): boolean {
  ensureDataDir();
  try {
    const tempPath = `${filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, filePath);
    return true;
  } catch (err) {
    console.error(`[DiskStorage] Erro ao salvar dados em ${filePath}:`, err);
    try {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
      return true;
    } catch (e) {
      console.error(`[DiskStorage] Falha crítica de escrita em ${filePath}:`, e);
      return false;
    }
  }
}

function sanitizeStore(store: any): StoreProfile {
  if (!store || typeof store !== 'object') return store;
  const clone = { ...store };
  delete clone.password;
  return clone as StoreProfile;
}

export const diskStorage = {
  // Lojas
  getStores(): StoreProfile[] {
    if (!fs.existsSync(STORES_FILE)) {
      const sanitized = INITIAL_STORES.map(sanitizeStore);
      writeJsonFile(STORES_FILE, sanitized);
      return sanitized;
    }
    const raw = readJsonFile<StoreProfile[]>(STORES_FILE, []);
    return raw.map(sanitizeStore);
  },

  saveStores(stores: StoreProfile[]): boolean {
    const sanitized = stores.map(sanitizeStore);
    return writeJsonFile(STORES_FILE, sanitized);
  },

  saveStore(store: StoreProfile): StoreProfile[] {
    const safe = sanitizeStore(store);
    const stores = this.getStores();
    const existingIndex = stores.findIndex((s) => s.id === safe.id);
    let updatedStores: StoreProfile[];
    if (existingIndex >= 0) {
      updatedStores = [...stores];
      updatedStores[existingIndex] = { ...updatedStores[existingIndex], ...safe };
    } else {
      updatedStores = [safe, ...stores];
    }
    this.saveStores(updatedStores);
    return updatedStores;
  },

  findStoreById(id: string): StoreProfile | null {
    const stores = this.getStores();
    return stores.find((s) => s.id === id) || null;
  },

  deleteStore(storeId: string): StoreProfile[] {
    const stores = this.getStores();
    const filtered = stores.filter((s) => s.id !== storeId);
    this.saveStores(filtered);
    
    // Também remove itens e leads dessa loja
    const items = this.getItems().filter((i) => i.storeId !== storeId);
    this.saveItems(items);
    const leads = this.getLeads().filter((l) => l.storeId !== storeId);
    this.saveLeads(leads);
    const messages = this.getLeadMessages().filter((m) => m.storeId !== storeId);
    this.saveLeadMessages(messages);
    const pushTokens = this.getPushTokens().filter((p) => p.storeId !== storeId);
    this.savePushTokens(pushTokens);

    return filtered;
  },

  // Itens (Veículos, Imóveis, Produtos, Serviços)
  getItems(): StoreItem[] {
    if (!fs.existsSync(ITEMS_FILE)) {
      writeJsonFile(ITEMS_FILE, [...INITIAL_ITEMS]);
      return [...INITIAL_ITEMS];
    }
    return readJsonFile<StoreItem[]>(ITEMS_FILE, []);
  },

  saveItems(items: StoreItem[]): boolean {
    return writeJsonFile(ITEMS_FILE, items);
  },

  saveItem(item: StoreItem): StoreItem[] {
    return this.saveItemChecked(item).items;
  },

  saveItemChecked(item: StoreItem): { success: boolean; items: StoreItem[] } {
    const items = this.getItems();
    const existingIndex = items.findIndex((i) => i.id === item.id);
    let updatedItems: StoreItem[];
    if (existingIndex >= 0) {
      updatedItems = [...items];
      updatedItems[existingIndex] = { ...updatedItems[existingIndex], ...item };
    } else {
      updatedItems = [item, ...items];
    }
    const success = this.saveItems(updatedItems);
    return { success, items: updatedItems };
  },

  deleteItem(itemId: string): StoreItem[] {
    const items = this.getItems();
    const filtered = items.filter((i) => i.id !== itemId);
    this.saveItems(filtered);
    return filtered;
  },

  // Leads e Propostas
  getLeads(): ProposalLead[] {
    const leads = readJsonFile<ProposalLead[]>(LEADS_FILE, [...INITIAL_LEADS]);
    if (!fs.existsSync(LEADS_FILE)) {
      writeJsonFile(LEADS_FILE, leads);
    }
    return leads;
  },

  saveLeads(leads: ProposalLead[]): boolean {
    return writeJsonFile(LEADS_FILE, leads);
  },

  saveLead(lead: ProposalLead): ProposalLead[] {
    const leads = this.getLeads();
    const existingIndex = leads.findIndex((l) => l.id === lead.id);
    let updatedLeads: ProposalLead[];
    if (existingIndex >= 0) {
      updatedLeads = [...leads];
      updatedLeads[existingIndex] = { ...updatedLeads[existingIndex], ...lead };
    } else {
      updatedLeads = [lead, ...leads];
    }
    this.saveLeads(updatedLeads);
    return updatedLeads;
  },

  updateLeadStatus(leadId: string, status: ProposalLead['status']): ProposalLead[] {
    return this.updateLead(leadId, { status });
  },

  updateLead(
    leadId: string,
    updates: {
      status?: ProposalLead['status'];
      notes?: string;
      lastReadAt?: string;
      preferredDate?: string;
      preferredPeriod?: ProposalLead['preferredPeriod'];
      preferredTime?: string;
      serviceLocationType?: ProposalLead['serviceLocationType'];
      appointmentStatus?: ProposalLead['appointmentStatus'];
      appointmentNote?: string;
      appointmentUpdatedAt?: string;
    }
  ): ProposalLead[] {
    const leads = this.getLeads();
    const nowIso = new Date().toISOString();
    const updated = leads.map((l) => {
      if (l.id !== leadId) return l;
      return {
        ...l,
        ...(updates.status !== undefined ? { status: updates.status } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
        ...(updates.lastReadAt !== undefined ? { lastReadAt: updates.lastReadAt } : {}),
        ...(updates.preferredDate !== undefined ? { preferredDate: updates.preferredDate } : {}),
        ...(updates.preferredPeriod !== undefined ? { preferredPeriod: updates.preferredPeriod } : {}),
        ...(updates.preferredTime !== undefined ? { preferredTime: updates.preferredTime } : {}),
        ...(updates.serviceLocationType !== undefined ? { serviceLocationType: updates.serviceLocationType } : {}),
        ...(updates.appointmentStatus !== undefined ? { appointmentStatus: updates.appointmentStatus } : {}),
        ...(updates.appointmentNote !== undefined ? { appointmentNote: updates.appointmentNote } : {}),
        ...(updates.appointmentUpdatedAt !== undefined ? { appointmentUpdatedAt: updates.appointmentUpdatedAt } : {}),
        updatedAt: nowIso,
      };
    });
    this.saveLeads(updated);
    return updated;
  },

  deleteLead(leadId: string): ProposalLead[] {
    const leads = this.getLeads();
    const filtered = leads.filter((l) => l.id !== leadId);
    this.saveLeads(filtered);
    const messages = this.getLeadMessages().filter((m) => m.leadId !== leadId);
    this.saveLeadMessages(messages);
    return filtered;
  },

  // Mensagens de Leads (Inbox / Atendimento do Lojista)
  getLeadMessages(leadId?: string): LeadMessage[] {
    const msgs = readJsonFile<LeadMessage[]>(LEAD_MESSAGES_FILE, []);
    if (!fs.existsSync(LEAD_MESSAGES_FILE)) {
      writeJsonFile(LEAD_MESSAGES_FILE, msgs);
    }
    if (leadId) {
      return msgs
        .filter((m) => m.leadId === leadId)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }
    return msgs;
  },

  getMessagesByStore(storeId: string): LeadMessage[] {
    return this.getLeadMessages().filter((m) => m.storeId === storeId);
  },

  saveLeadMessages(messages: LeadMessage[]): boolean {
    return writeJsonFile(LEAD_MESSAGES_FILE, messages);
  },

  saveLeadMessage(message: LeadMessage): LeadMessage {
    const msgs = this.getLeadMessages();
    msgs.push(message);
    this.saveLeadMessages(msgs);
    return message;
  },

  markLeadMessagesRead(leadId: string, storeId?: string): number {
    const msgs = this.getLeadMessages();
    let updatedCount = 0;
    const next = msgs.map((m) => {
      if (m.leadId === leadId && (!storeId || m.storeId === storeId) && m.senderRole === 'cliente' && !m.isRead) {
        updatedCount += 1;
        return { ...m, isRead: true };
      }
      return m;
    });
    if (updatedCount > 0) {
      this.saveLeadMessages(next);
    }
    this.updateLead(leadId, { lastReadAt: new Date().toISOString() });
    return updatedCount;
  },

  // Configurações do SaaS Master
  getSettings(): SaaSPlatformSettings {
    const settings = readJsonFile<SaaSPlatformSettings>(SETTINGS_FILE, { ...DEFAULT_PLATFORM_SETTINGS });
    if (!fs.existsSync(SETTINGS_FILE)) {
      writeJsonFile(SETTINGS_FILE, settings);
    }
    return settings;
  },

  saveSettings(settings: SaaSPlatformSettings): boolean {
    return writeJsonFile(SETTINGS_FILE, settings);
  },

  // Tokens de redefinição de senha ("Esqueci minha senha") - Protegidos com SHA-256
  getResetTokens(): PasswordResetToken[] {
    return readJsonFile<PasswordResetToken[]>(RESETS_FILE, []);
  },

  saveResetTokens(tokens: PasswordResetToken[]): boolean {
    return writeJsonFile(RESETS_FILE, tokens);
  },

  saveResetToken(tokenData: PasswordResetToken): void {
    // Invalida e remove tokens anteriores ativos do mesmo e-mail (garante uso único e apenas 1 token pendente)
    const cleanEmail = tokenData.email.toLowerCase().trim();
    const tokens = this.getResetTokens().filter(t => t.expiresAt > Date.now() && t.email.toLowerCase().trim() !== cleanEmail);
    tokens.push(tokenData);
    this.saveResetTokens(tokens);
  },

  getResetToken(tokenOrHash: string): PasswordResetToken | null {
    const tokens = this.getResetTokens();
    const hash = hashTokenSha256(tokenOrHash);
    const found = tokens.find(t => 
      (t.tokenHash === hash || t.tokenHash === tokenOrHash || t.token === tokenOrHash) && 
      t.expiresAt > Date.now()
    );
    return found || null;
  },

  deleteResetToken(tokenOrHash: string): void {
    const hash = hashTokenSha256(tokenOrHash);
    const tokens = this.getResetTokens().filter(t => 
      t.tokenHash !== hash && t.tokenHash !== tokenOrHash && t.token !== tokenOrHash
    );
    this.saveResetTokens(tokens);
  },

  invalidateUserResetTokens(email: string): void {
    const cleanEmail = email.toLowerCase().trim();
    const tokens = this.getResetTokens().filter(t => t.email.toLowerCase().trim() !== cleanEmail);
    this.saveResetTokens(tokens);
  },

  // Contas de Usuários (Superadmin e Lojistas)
  getAccounts(): UserAccount[] {
    return readJsonFile<UserAccount[]>(CONTAS_FILE, []);
  },

  saveAccounts(accounts: UserAccount[]): boolean {
    return writeJsonFile(CONTAS_FILE, accounts);
  },

  findAccountByEmail(email: string): UserAccount | null {
    const accounts = this.getAccounts();
    const cleanEmail = email.toLowerCase().trim();
    return accounts.find(a => a.email.toLowerCase().trim() === cleanEmail) || null;
  },

  findAccountById(id: string): UserAccount | null {
    const accounts = this.getAccounts();
    return accounts.find(a => a.id === id) || null;
  },

  saveAccount(account: UserAccount): UserAccount {
    const accounts = this.getAccounts();
    const cleanEmail = account.email.toLowerCase().trim();
    const existingIndex = accounts.findIndex(a => a.id === account.id || a.email.toLowerCase().trim() === cleanEmail);
    if (existingIndex >= 0) {
      accounts[existingIndex] = { ...accounts[existingIndex], ...account };
    } else {
      accounts.push(account);
    }
    this.saveAccounts(accounts);
    return account;
  },

  updateAccount(id: string, updates: Partial<UserAccount>): UserAccount | null {
    const accounts = this.getAccounts();
    const index = accounts.findIndex(a => a.id === id);
    if (index >= 0) {
      accounts[index] = { ...accounts[index], ...updates };
      this.saveAccounts(accounts);
      return accounts[index];
    }
    return null;
  },

  // Tokens de verificação de e-mail de novos cadastros
  getEmailVerificationTokens(): EmailVerificationToken[] {
    return readJsonFile<EmailVerificationToken[]>(EMAIL_VERIFICATIONS_FILE, []);
  },

  saveEmailVerificationTokens(tokens: EmailVerificationToken[]): boolean {
    return writeJsonFile(EMAIL_VERIFICATIONS_FILE, tokens);
  },

  saveEmailVerificationToken(tokenData: EmailVerificationToken): void {
    const cleanEmail = tokenData.email.toLowerCase().trim();
    const tokens = this.getEmailVerificationTokens().filter(t => t.expiresAt > Date.now() && t.email.toLowerCase().trim() !== cleanEmail);
    tokens.push(tokenData);
    this.saveEmailVerificationTokens(tokens);
  },

  getEmailVerificationToken(tokenOrHash: string): EmailVerificationToken | null {
    const hash = hashTokenSha256(tokenOrHash);
    const tokens = this.getEmailVerificationTokens();
    const found = tokens.find(t => 
      (t.tokenHash === hash || t.tokenHash === tokenOrHash) &&
      t.expiresAt > Date.now() &&
      !t.used
    );
    return found || null;
  },

  consumeEmailVerificationToken(tokenOrHash: string): EmailVerificationToken | null {
    const hash = hashTokenSha256(tokenOrHash);
    const tokens = this.getEmailVerificationTokens();
    const index = tokens.findIndex(t => 
      (t.tokenHash === hash || t.tokenHash === tokenOrHash) &&
      t.expiresAt > Date.now() &&
      !t.used
    );
    if (index >= 0) {
      const consumed = { ...tokens[index], used: true };
      tokens[index] = consumed;
      this.saveEmailVerificationTokens(tokens);
      return consumed;
    }
    return null;
  },

  // Pré-cadastros pendentes de confirmação por e-mail (loja só é criada após confirmar e-mail)
  getPendingRegistrations(): PendingRegistration[] {
    return readJsonFile<PendingRegistration[]>(PENDING_REGISTRATIONS_FILE, []);
  },

  savePendingRegistrations(items: PendingRegistration[]): boolean {
    return writeJsonFile(PENDING_REGISTRATIONS_FILE, items);
  },

  savePendingRegistration(pending: PendingRegistration): void {
    const cleanEmail = pending.email.toLowerCase().trim();
    const list = this.getPendingRegistrations().filter(
      (p) => p.expiresAt > Date.now() && p.email.toLowerCase().trim() !== cleanEmail
    );
    list.push({ ...pending, email: cleanEmail });
    this.savePendingRegistrations(list);
  },

  findPendingRegistrationByEmail(email: string): PendingRegistration | null {
    const cleanEmail = email.toLowerCase().trim();
    const list = this.getPendingRegistrations();
    return list.find((p) => p.email.toLowerCase().trim() === cleanEmail && p.expiresAt > Date.now()) || null;
  },

  consumePendingRegistration(tokenOrHash: string): PendingRegistration | null {
    const hash = hashTokenSha256(tokenOrHash);
    const list = this.getPendingRegistrations();
    const index = list.findIndex(
      (p) => (p.tokenHash === hash || p.tokenHash === tokenOrHash) && p.expiresAt > Date.now()
    );
    if (index >= 0) {
      const consumed = list[index];
      const remaining = list.filter((_, i) => i !== index && list[i].expiresAt > Date.now());
      this.savePendingRegistrations(remaining);
      return consumed;
    }
    return null;
  },

  // Tokens de push (FCM) do Aplicativo do Lojista
  getPushTokens(): PushTokenRecord[] {
    return readJsonFile<PushTokenRecord[]>(PUSH_TOKENS_FILE, []);
  },

  savePushTokens(tokens: PushTokenRecord[]): boolean {
    return writeJsonFile(PUSH_TOKENS_FILE, tokens);
  },

  getPushTokensByStore(storeId: string): PushTokenRecord[] {
    return this.getPushTokens().filter((t) => t.storeId === storeId);
  },

  upsertPushToken(entry: {
    token: string;
    userId: string;
    storeId: string;
    platform: 'android' | 'ios' | 'web';
    appVersion: string;
  }): PushTokenRecord {
    const cleanToken = entry.token.trim();
    const nowIso = new Date().toISOString();
    const tokens = this.getPushTokens();
    const existing = tokens.find((t) => t.token === cleanToken);
    const record: PushTokenRecord = {
      token: cleanToken,
      userId: entry.userId,
      storeId: entry.storeId,
      platform: entry.platform,
      appVersion: entry.appVersion,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    // Mantém apenas 1 registro por endereço de aparelho; se já existia em outra conta, reatribui para a conta mais recente
    const next = tokens.filter((t) => t.token !== cleanToken);
    next.push(record);
    this.savePushTokens(next);
    return record;
  },

  removePushToken(userId: string, token: string): boolean {
    const cleanToken = token.trim();
    const tokens = this.getPushTokens();
    const next = tokens.filter((t) => !(t.token === cleanToken && t.userId === userId));
    if (next.length === tokens.length) return false;
    this.savePushTokens(next);
    return true;
  },

  removePushTokenByValue(token: string): boolean {
    const cleanToken = token.trim();
    const tokens = this.getPushTokens();
    const next = tokens.filter((t) => t.token !== cleanToken);
    if (next.length === tokens.length) return false;
    this.savePushTokens(next);
    return true;
  },

  // Resetar tudo para os dados padrão
  resetToDefaults() {
    this.saveStores([...INITIAL_STORES]);
    this.saveItems([...INITIAL_ITEMS]);
    this.saveLeads([...INITIAL_LEADS]);
    this.saveSettings({ ...DEFAULT_PLATFORM_SETTINGS });
  }
};
