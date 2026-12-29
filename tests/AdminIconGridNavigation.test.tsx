// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import type { ProposalLead, StoreItem, StoreProfile } from '../src/types/store';

const mockStore: StoreProfile = {
  id: 'store-alpha',
  slug: 'alpha-auto',
  type: 'veiculo',
  name: 'Alpha Auto',
  slogan: 'Seminovos de qualidade',
  description: 'Concessionária em Belém',
  themeColor: '#2563eb',
  phone: '91999990000',
  whatsapp: '91999990000',
  email: 'alpha@teste.com',
  city: 'Belém',
  state: 'PA',
  enableWhatsApp: true,
  enableEmailProposal: true,
  currency: 'BRL',
  ownerName: 'Carlos Silva',
  ownerEmail: 'alpha@teste.com',
  ownerPhone: '91999990000',
  plan: 'pro',
  monthlyFee: 30,
  subscriptionStatus: 'ativo',
  billingStatus: 'pagante',
  nextDueDate: '2026-12-31',
  isPublished: true,
  createdAt: '2026-10-01T00:00:00.000Z',
};

const mockItem: StoreItem = {
  id: 'item-1',
  storeId: 'store-alpha',
  itemType: 'produto',
  title: 'Produto Exemplo',
  description: 'Descrição teste',
  images: [],
  featured: false,
  createdAt: '2026-10-01T00:00:00.000Z',
  category: 'Geral',
  sku: 'PRD-01',
  price: 150,
  inStock: true,
  stockQuantity: 5,
  condition: 'novo',
  status: 'ativo',
};

const mockLeads: ProposalLead[] = [
  {
    id: 'lead-1',
    storeId: 'store-alpha',
    itemId: 'item-1',
    itemTitle: 'Produto Exemplo',
    itemType: 'produto',
    itemPrice: 150,
    proposalValue: 150,
    clientName: 'Maria',
    clientEmail: 'maria@cliente.com',
    clientPhone: '91988881111',
    clientMessage: 'Tenho interesse',
    paymentMethod: 'pix',
    status: 'novo',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'lead-2',
    storeId: 'store-alpha',
    itemId: 'item-1',
    itemTitle: 'Produto Exemplo',
    itemType: 'produto',
    itemPrice: 150,
    proposalValue: 140,
    clientName: 'João',
    clientEmail: 'joao@cliente.com',
    clientPhone: '91988882222',
    clientMessage: 'Aceita proposta?',
    paymentMethod: 'pix',
    status: 'novo',
    createdAt: '2026-12-02T10:00:00.000Z',
  },
  {
    id: 'lead-3',
    storeId: 'store-alpha',
    itemId: 'item-1',
    itemTitle: 'Produto Exemplo',
    itemType: 'produto',
    itemPrice: 150,
    proposalValue: 150,
    clientName: 'Ana',
    clientEmail: 'ana@cliente.com',
    clientPhone: '91988883333',
    clientMessage: 'Fechado!',
    paymentMethod: 'pix',
    status: 'fechado',
    createdAt: '2026-12-03T10:00:00.000Z',
  },
];

const mockContext = {
  stores: [mockStore],
  activeStore: mockStore,
  currentStore: mockStore,
  items: [mockItem],
  currentStoreItems: [mockItem],
  leads: mockLeads,
  currentStoreLeads: mockLeads,
  plans: [],
  platformSettings: {
    platformName: '3facil.com',
    supportWhatsApp: '91999990000',
    supportEmail: 'contato@3facil.com',
    pixKey: 'contato@3facil.com',
    pixKeyType: 'email',
    pixReceiverName: '3facil',
    pixCity: 'Belém',
  },
  isPostgresConnected: true,
  postgresStats: null,
  refreshDatabaseStatus: vi.fn().mockResolvedValue(undefined),
  updateStore: vi.fn(),
  updateStoreSubscription: vi.fn(),
  markPaymentReceived: vi.fn(),
  toggleStorePublished: vi.fn(),
  deleteStore: vi.fn(),
  updatePlatformSettings: vi.fn(),
  getDatabaseStats: vi.fn().mockReturnValue({
    usuariosDB: { stores: 1, leads: 3 },
    autoDB: { items: 1 },
    imoveisDB: { items: 0 },
    lojaDB: { items: 0 },
    servicosDB: { items: 0 },
    totalSizeBytes: 1024,
  }),
  exportDatabaseJSON: vi.fn().mockReturnValue('{}'),
  importDatabaseJSON: vi.fn(),
  resetDatabase: vi.fn(),
  upsertStoreInState: vi.fn(),
  deleteItem: vi.fn(),
  toggleItemFeatured: vi.fn(),
  updateItemStatus: vi.fn(),
  updateLeadStatus: vi.fn(),
  updateLeadSchedule: vi.fn(),
  addLeadNote: vi.fn(),
  deleteLead: vi.fn(),
  exportDataJSON: vi.fn().mockReturnValue('{}'),
  importDataJSON: vi.fn().mockReturnValue(true),
  resetToDefaults: vi.fn(),
  exportStoreJSON: vi.fn().mockReturnValue('{}'),
  theme: 'light' as const,
};

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => mockContext,
}));

vi.mock('../src/services/apiService', () => ({
  apiService: {
    getEmailStatus: vi.fn().mockResolvedValue({ configured: false, provider: 'none' }),
    getSystemAccounts: vi.fn().mockResolvedValue({ success: true, accounts: [], source: 'PostgreSQL' }),
    getSystemInfo: vi.fn().mockResolvedValue({ success: true, version: '1.0.0' }),
    checkForUpdates: vi.fn().mockResolvedValue({ success: true, hasUpdate: false, commitsBehind: 0 }),
    getBillingInvoices: vi.fn().mockResolvedValue({ success: true, invoices: [] }),
    updateStoreProfile: vi.fn().mockResolvedValue({ success: true }),
    uploadImage: vi.fn().mockResolvedValue({ success: true, url: '' }),
  },
}));

import { MasterPlatformManager } from '../src/components/admin/MasterPlatformManager';
import { AdminDashboard } from '../src/components/admin/AdminDashboard';

const COLORED_BORDER_STRIP_REGEX = /\bborder-(blue|amber|orange|emerald|sky|purple|rose|red|indigo)-(400|500|600|700)\b/;

describe('Navegação em Grade de Ícones (Painel Master e Painel do Lojista)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('Painel Master exibe grade compacta de ícones acima dos cartões de métricas, com contadores, sem faixa colorida em volta dos cartões e todas as áreas acessíveis', async () => {
    render(
      <MasterPlatformManager
        onSelectStoreAndGoToAdmin={vi.fn()}
        onSelectStoreAndGoToPublic={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
      />
    );

    // KPIs do topo continuam intactos
    expect(screen.getByText(/MRR/i)).not.toBeNull();
    expect(screen.getByText(/Clientes & Lojas/i)).not.toBeNull();
    expect(screen.getByText(/Catálogo Hospedado/i)).not.toBeNull();
    expect(screen.getByText(/Propostas Geradas/i)).not.toBeNull();

    // Grade compacta de ícones responsiva (2 no mobile, 4 tablet, 8 desktop)
    const grid = screen.getByTestId('master-nav-grid');
    const kpis = screen.getByTestId('master-kpi-cards');
    expect(grid.className).toContain('grid');
    expect(grid.className).toContain('grid-cols-2');
    expect(grid.className).toContain('sm:grid-cols-4');
    expect(grid.className).toContain('lg:grid-cols-8');

    // Grade aparece ANTES dos cartões de métricas
    expect(Boolean(grid.compareDocumentPosition(kpis) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    // Todos os botões em grade compacta e sem borda colorida em volta do cartão
    const buttons = within(grid).getAllByRole('button');
    expect(buttons.length).toBe(8);
    buttons.forEach((btn) => {
      expect(btn.className).not.toMatch(COLORED_BORDER_STRIP_REGEX);
      expect(btn.className).toContain('min-h-[78px]');
      expect(btn.innerHTML).toContain('w-9 h-9');
    });

    // Verifica rótulos e contadores
    const clientsBtn = within(grid).getByRole('button', { name: /Gestão de Clientes & Mensalidades/i });
    const proposalsBtn = within(grid).getByRole('button', { name: /Todas as Propostas & Leads/i });
    const plansBtn = within(grid).getByRole('button', { name: /^Clientes & Mensalidades$/i });
    const databasesBtn = within(grid).getByRole('button', { name: /Bancos de Dados Segregados/i });
    const emailsBtn = within(grid).getByRole('button', { name: /Envio de E-mails & SMTP/i });
    const accountsBtn = within(grid).getByRole('button', { name: /Contas de Acesso & E-mails/i });
    const updateBtn = within(grid).getByRole('button', { name: /Atualizar Sistema da Nuvem/i });
    const cacheBtn = within(grid).getByRole('button', { name: /Limpar Cache & Forçar PostgreSQL/i });

    expect(within(clientsBtn).getByText('1')).not.toBeNull();
    expect(within(proposalsBtn).getByText('3')).not.toBeNull();
    expect(within(databasesBtn).getByText('5 DBs')).not.toBeNull();
    expect(cacheBtn).not.toBeNull();

    // Cartões de números (KPIs) têm cores de função nos detalhes e bordas neutras
    expect(screen.getByText(/MRR/i)).not.toBeNull();
    expect(screen.getByText(/Clientes & Lojas/i)).not.toBeNull();
    expect(screen.getByText(/Catálogo Hospedado/i)).not.toBeNull();
    expect(screen.getByText(/Propostas Geradas/i)).not.toBeNull();

    const masterKpiCards = Array.from(kpis.children) as HTMLElement[];
    expect(masterKpiCards.length).toBe(4);
    masterKpiCards.forEach((card) => {
      expect(card.className).not.toMatch(COLORED_BORDER_STRIP_REGEX);
      expect(card.className).toContain('border-slate-200');
    });

    // Cores específicas de cada métrica no Master com degradê no fundo e no ícone: verde, azul, roxo, laranja/amber
    expect(masterKpiCards[0].className).toContain('bg-gradient-to-br');
    expect(masterKpiCards[0].className).toContain('from-emerald-100/60');
    expect(masterKpiCards[0].innerHTML).toContain('bg-gradient-to-br from-emerald-600 to-emerald-400');
    const masterMrr = masterKpiCards[0].querySelector('.text-2xl');
    expect(masterMrr?.textContent).toMatch(/R\$\s*30/i);
    expect(masterMrr?.className).toContain('text-emerald-600');

    expect(masterKpiCards[1].className).toContain('bg-gradient-to-br');
    expect(masterKpiCards[1].className).toContain('from-blue-100/60');
    expect(masterKpiCards[1].innerHTML).toContain('bg-gradient-to-br from-blue-600 to-blue-400');
    const masterStores = masterKpiCards[1].querySelector('.text-2xl');
    expect(masterStores?.textContent).toContain('1');
    expect(masterStores?.className).toContain('text-blue-600');

    expect(masterKpiCards[2].className).toContain('bg-gradient-to-br');
    expect(masterKpiCards[2].className).toContain('from-purple-100/60');
    expect(masterKpiCards[2].innerHTML).toContain('bg-gradient-to-br from-purple-600 to-purple-400');
    const masterCatalog = masterKpiCards[2].querySelector('.text-2xl');
    expect(masterCatalog?.textContent).toContain('1');
    expect(masterCatalog?.className).toContain('text-purple-600');

    expect(masterKpiCards[3].className).toContain('bg-gradient-to-br');
    expect(masterKpiCards[3].className).toContain('from-amber-100/60');
    expect(masterKpiCards[3].innerHTML).toContain('bg-gradient-to-br from-amber-600 to-amber-400');
    const masterLeads = masterKpiCards[3].querySelector('.text-2xl');
    expect(masterLeads?.textContent).toContain('3');
    expect(masterLeads?.className).toContain('text-amber-600');

    // Navegação entre todas as áreas
    fireEvent.click(proposalsBtn);
    expect(proposalsBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(plansBtn);
    expect(plansBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(databasesBtn);
    expect(databasesBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(emailsBtn);
    await waitFor(() => {
      expect(emailsBtn.getAttribute('aria-pressed')).toBe('true');
    });

    fireEvent.click(accountsBtn);
    await waitFor(() => {
      expect(accountsBtn.getAttribute('aria-pressed')).toBe('true');
    });

    fireEvent.click(updateBtn);
    await waitFor(() => {
      expect(updateBtn.getAttribute('aria-pressed')).toBe('true');
    });

    fireEvent.click(clientsBtn);
    expect(clientsBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('Painel do Lojista exibe grade compacta de ícones acima dos cartões de métricas, com selo de leads novos e todas as áreas acessíveis', async () => {
    render(
      <AdminDashboard
        onOpenNewItemModal={vi.fn()}
        onEditItem={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
      />
    );

    // Grade compacta de ícones responsiva
    const grid = screen.getByTestId('merchant-nav-grid');
    const kpis = screen.getByTestId('merchant-kpi-cards');
    expect(grid.className).toContain('grid');
    expect(grid.className).toContain('grid-cols-2');
    expect(grid.className).toContain('sm:grid-cols-4');

    // Grade aparece ANTES dos cartões de métricas
    expect(Boolean(grid.compareDocumentPosition(kpis) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    const buttons = within(grid).getAllByRole('button');
    expect(buttons.length).toBe(4);
    buttons.forEach((btn) => {
      expect(btn.className).not.toMatch(COLORED_BORDER_STRIP_REGEX);
      expect(btn.className).toContain('min-h-[78px]');
      expect(btn.innerHTML).toContain('w-9 h-9');
    });

    const itemsBtn = within(grid).getByRole('button', { name: /Gerenciar Anúncios/i });
    const crmBtn = within(grid).getByRole('button', { name: /CRM & Funil de Vendas/i });
    const settingsBtn = within(grid).getByRole('button', { name: /Configurações, Senha & Perfil/i });
    const backupBtn = within(grid).getByRole('button', { name: /Backup & JSON/i });

    // Contadores e selo de leads novos (2 leads com status 'novo')
    expect(within(itemsBtn).getByText('1')).not.toBeNull();
    const newLeadsBadge = within(crmBtn).getByTestId('crm-new-leads-badge');
    expect(newLeadsBadge.textContent).toBe('2');
    expect(within(crmBtn).getByText('(3)')).not.toBeNull();

    // Cartões de números (KPIs) usam degradê da cor da marca do lojista e bordas neutras
    expect(screen.getByText(/Itens Anunciados/i)).not.toBeNull();
    expect(screen.getByText(/Valor do Inventário/i)).not.toBeNull();
    expect(screen.getByText(/Propostas Recebidas/i)).not.toBeNull();
    expect(screen.getByText(/Finalizado/i)).not.toBeNull();
    expect(screen.queryByText(/Chave na Mão/i)).toBeNull();
    expect(screen.queryByText(/Canais de Conversão/i)).toBeNull();
    expect(screen.queryByText(/WhatsApp & E-mail/i)).toBeNull();
    expect(screen.getByText(/Visitas à Loja/i)).not.toBeNull();
    expect(screen.getByText(/Últimos 30 dias/i)).not.toBeNull();

    const merchantKpiCards = Array.from(kpis.children) as HTMLElement[];
    expect(merchantKpiCards.length).toBe(5);
    const backgrounds = merchantKpiCards.map((card) => card.style.background);
    expect(new Set(backgrounds).size).toBe(5);
    merchantKpiCards.forEach((card) => {
      expect(card.className).not.toMatch(COLORED_BORDER_STRIP_REGEX);
      expect(card.className).toContain('border-slate-200');
      expect(card.style.background).toContain('linear-gradient');
      expect(card.style.background).toContain('90deg');
      expect(card.querySelector('.w-9.h-9')).toBeNull();
      const iconSvg = card.querySelector('svg');
      expect(iconSvg).not.toBeNull();
      expect(iconSvg?.getAttribute('class')).toContain('text-white');
      const titleEl = card.querySelector('span.text-sm');
      expect(titleEl).not.toBeNull();
      expect(card.querySelector('.sm\\:text-3xl')).not.toBeNull();
      expect(card.querySelector('.sm\\:text-sm')).not.toBeNull();
    });
    // Primeiro cartão começa na cor forte da marca (#2563eb = rgb(37, 99, 235))
    expect(backgrounds[0]).toContain('rgb(37, 99, 235)');
    // Cada cartão continua exatamente na cor onde o anterior terminou
    const extractStops = (bg: string) => bg.match(/rgb\(\d+,\s*\d+,\s*\d+\)/g) || [];
    for (let i = 0; i < 4; i++) {
      const currentStops = extractStops(backgrounds[i]);
      const nextStops = extractStops(backgrounds[i + 1]);
      expect(currentStops.length).toBe(2);
      expect(nextStops.length).toBe(2);
      expect(nextStops[0]).toBe(currentStops[1]);
    }

    const merchantItemsNumber = merchantKpiCards[0].querySelector('.sm\\:text-3xl');
    expect(merchantItemsNumber?.textContent).toContain('1');
    const merchantInventoryNumber = merchantKpiCards[1].querySelector('.sm\\:text-3xl');
    expect(merchantInventoryNumber?.textContent).toMatch(/R\$\s*150/i);
    const merchantProposalsNumber = merchantKpiCards[2].querySelector('.sm\\:text-3xl');
    expect(merchantProposalsNumber?.textContent).toContain('3');
    expect(merchantKpiCards[3].textContent).toContain('Finalizado');
    expect(merchantKpiCards[3].textContent).toContain('fechada');
    expect(merchantKpiCards[4].textContent).toContain('Visitas à Loja');
    expect(merchantKpiCards[4].textContent).toContain('Últimos 30 dias');

    // Navegação entre todas as áreas
    fireEvent.click(crmBtn);
    expect(crmBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(settingsBtn);
    expect(settingsBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(backupBtn);
    expect(backupBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(itemsBtn);
    expect(itemsBtn.getAttribute('aria-pressed')).toBe('true');
  });
});
