// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import express from 'express';
import http from 'http';
import type { ProposalLead, StoreItem, StoreProfile } from '../src/types/store';
import { isOfficialDemoStore } from '../src/utils/demoMode';
import { parseAppUrl } from '../src/utils/urlRouting';

const demoVehicleStore: StoreProfile = {
  id: 'store-veiculos',
  slug: 'autoprime-motors',
  type: 'veiculo',
  name: 'AutoPrime Veículos',
  slogan: 'Seminovos selecionados',
  description: 'Loja demo de veículos',
  themeColor: '#2563eb',
  phone: '91999990001',
  whatsapp: '91999990001',
  email: 'contato@autoprime-demo.com',
  instagram: '@autoprime',
  city: 'São Paulo',
  state: 'SP',
  enableWhatsApp: true,
  enableEmailProposal: true,
  currency: 'BRL',
  ownerName: 'AutoPrime',
  ownerEmail: 'contato@autoprime-demo.com',
  ownerPhone: '91999990001',
  plan: 'pro',
  monthlyFee: 30,
  subscriptionStatus: 'ativo',
  billingStatus: 'pagante',
  nextDueDate: '2026-12-31',
  isPublished: true,
  createdAt: '2026-10-01T00:00:00.000Z',
};

const demoProductStore: StoreProfile = {
  ...demoVehicleStore,
  id: 'store-produtos',
  slug: 'techzone-eletronicos',
  type: 'produto',
  name: 'TechZone Eletrônicos & Áudio',
};

const realClientStore: StoreProfile = {
  ...demoVehicleStore,
  id: 'store-cliente-real',
  slug: 'elianicosta',
  name: 'Eliani Costa',
  email: 'eliani@cliente-real.com',
  ownerEmail: 'eliani@cliente-real.com',
};

const demoVehicleItem: StoreItem = {
  id: 'veh-demo-1',
  storeId: 'store-veiculos',
  itemType: 'veiculo',
  title: 'Honda Civic Touring 2024',
  description: 'Veículo de demonstração completo',
  images: ['/placeholder-car.jpg'],
  featured: true,
  createdAt: '2026-10-01T00:00:00.000Z',
  brand: 'Honda',
  model: 'Civic Touring',
  yearFab: 2024,
  yearModel: 2024,
  mileage: 12000,
  fuel: 'flex',
  transmission: 'automatico',
  color: 'Branco',
  price: 165000,
  accessories: ['Ar-condicionado digital', 'Teto solar'],
  status: 'disponivel',
};

const demoProductItem: StoreItem = {
  id: 'prod-demo-1',
  storeId: 'store-produtos',
  itemType: 'produto',
  title: 'Fone Bluetooth Studio Pro',
  description: 'Produto de demonstração',
  images: ['/placeholder-prod.jpg'],
  featured: false,
  createdAt: '2026-10-01T00:00:00.000Z',
  category: 'Áudio',
  sku: 'TZ-01',
  price: 499,
  inStock: true,
  stockQuantity: 10,
  condition: 'novo',
  status: 'ativo',
};

const realStoreItem: StoreItem = {
  ...demoVehicleItem,
  id: 'veh-real-1',
  storeId: 'store-cliente-real',
  title: 'Toyota Corolla Cross 2024',
};

const demoLead: ProposalLead = {
  id: 'lead-demo-1',
  storeId: 'store-veiculos',
  itemId: 'veh-demo-1',
  itemTitle: 'Honda Civic Touring 2024',
  itemType: 'veiculo',
  itemPrice: 165000,
  proposalValue: 160000,
  clientName: 'Visitante Demo',
  clientEmail: 'demo@exemplo.com',
  clientPhone: '11999998888',
  clientMessage: 'Lead de exemplo',
  paymentMethod: 'pix',
  status: 'novo',
  createdAt: '2026-12-01T10:00:00.000Z',
};

const getStoreAnalyticsVisitsMock = vi.fn().mockResolvedValue({
  configured: true,
  visits: 120,
  periodLabel: 'Últimos 30 dias',
});
const getLeadDetailsMock = vi.fn().mockResolvedValue({ success: true, lead: demoLead, messages: [] });

let activeStoreMock: StoreProfile = demoVehicleStore;
let storeItemsMock: StoreItem[] = [demoVehicleItem];
let storeLeadsMock: ProposalLead[] = [demoLead];

const mockContext = {
  get stores() {
    return [demoVehicleStore, demoProductStore, realClientStore];
  },
  get activeStore() {
    return activeStoreMock;
  },
  get currentStore() {
    return activeStoreMock;
  },
  get items() {
    return storeItemsMock;
  },
  get currentStoreItems() {
    return storeItemsMock;
  },
  get leads() {
    return storeLeadsMock;
  },
  get currentStoreLeads() {
    return storeLeadsMock;
  },
  currentUser: null,
  plans: [],
  platformSettings: {
    platformName: '3facil.com',
    supportWhatsApp: '91999990000',
    supportEmail: 'contato@3facil.com',
  },
  deleteItem: vi.fn(),
  toggleItemFeatured: vi.fn(),
  updateItemStatus: vi.fn(),
  updateLeadStatus: vi.fn(),
  updateLeadSchedule: vi.fn(),
  addLeadNote: vi.fn(),
  deleteLead: vi.fn(),
  updateStore: vi.fn(),
  exportDataJSON: vi.fn().mockReturnValue('{}'),
  importDataJSON: vi.fn().mockReturnValue(true),
  resetToDefaults: vi.fn(),
  exportStoreJSON: vi.fn().mockReturnValue('{}'),
  addLead: vi.fn(),
  theme: 'light' as const,
};

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => mockContext,
}));

vi.mock('../src/services/apiService', () => ({
  apiService: {
    getStoreAnalyticsVisits: (...args: any[]) => getStoreAnalyticsVisitsMock(...args),
    getLeadDetails: (...args: any[]) => getLeadDetailsMock(...args),
    updateStoreProfile: vi.fn().mockResolvedValue({ success: true }),
    uploadImage: vi.fn().mockResolvedValue({ success: true, url: '' }),
  },
}));

vi.mock('../src/server/repositories/storeRepository.js', () => ({
  storeRepository: {
    findById: vi.fn().mockImplementation(async (id: string) => {
      if (id === 'store-veiculos') return demoVehicleStore;
      if (id === 'store-cliente-real') return realClientStore;
      return null;
    }),
  },
}));

vi.mock('../server/postgres.js', () => ({
  isPostgresAvailable: vi.fn().mockResolvedValue(false),
}));

vi.mock('../server/diskStorage.js', () => ({
  diskStorage: {
    getStores: () => [demoVehicleStore, demoProductStore, realClientStore],
    getItems: () => [demoVehicleItem, demoProductItem, realStoreItem],
    getLeads: () => [demoLead],
    getLeadMessages: () => [],
    saveLead: vi.fn(),
    saveLeadMessage: vi.fn(),
  },
}));

import { PublicStoreView } from '../src/components/public/PublicStoreView';
import { AdminDashboard } from '../src/components/admin/AdminDashboard';
import leadRoutes from '../src/server/routes/leadRoutes';

describe('Modo demonstração somente leitura', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activeStoreMock = demoVehicleStore;
    storeItemsMock = [demoVehicleItem];
    storeLeadsMock = [demoLead];
  });

  afterEach(() => {
    cleanup();
  });

  it('isOfficialDemoStore identifica exclusivamente as 4 lojas oficiais de demonstração', () => {
    expect(isOfficialDemoStore({ id: 'store-veiculos', slug: 'qualquer' })).toBe(true);
    expect(isOfficialDemoStore({ id: 'store-imoveis', slug: 'qualquer' })).toBe(true);
    expect(isOfficialDemoStore({ id: 'store-produtos', slug: 'qualquer' })).toBe(true);
    expect(isOfficialDemoStore({ id: 'store-servicos', slug: 'qualquer' })).toBe(true);

    expect(isOfficialDemoStore({ slug: 'autoprime-motors' })).toBe(true);
    expect(isOfficialDemoStore({ slug: '3facil-imoveis' })).toBe(true);
    expect(isOfficialDemoStore({ slug: 'techzone-eletronicos' })).toBe(true);
    expect(isOfficialDemoStore({ slug: 'studio-arch-design' })).toBe(true);

    expect(isOfficialDemoStore({ id: 'store-cliente-real', slug: 'elianicosta' })).toBe(false);
    expect(isOfficialDemoStore({ id: 'sua-corretora', slug: 'sua-corretora' })).toBe(false);
    expect(isOfficialDemoStore({ id: 'store-123', slug: 'moisescoutinho' })).toBe(false);
    expect(isOfficialDemoStore(null)).toBe(false);
  });

  it('parseAppUrl reconhece rotas de painel administrativo demo somente leitura', () => {
    expect(parseAppUrl('/painel-demo', '').isDemoAdminRoute).toBe(true);
    expect(parseAppUrl('/painel-demo', '').isAdminRoute).toBe(true);
    expect(parseAppUrl('/autoprime-motors', '?admin=true&demo=true').isDemoAdminRoute).toBe(true);
    expect(parseAppUrl('/admin', '?demo=true').isDemoAdminRoute).toBe(true);

    expect(parseAppUrl('/autoprime-motors', '').isDemoAdminRoute).toBe(false);
    expect(parseAppUrl('/autoprime-motors', '?admin=true').isDemoAdminRoute).toBe(false);
    expect(parseAppUrl('/elianicosta', '').isDemoAdminRoute).toBe(false);
  });

  it('vitrine demo de veículos exibe aviso, abre anúncio normalmente e desativa ações de escrita', async () => {
    const onOpenDemoAdmin = vi.fn();
    const { container } = render(
      <PublicStoreView onOpenAdmin={vi.fn()} onOpenDemoAdmin={onOpenDemoAdmin} />
    );

    const banner = screen.getByTestId('demo-readonly-banner');
    expect(banner.textContent).toMatch(/Modo demonstração somente leitura/i);

    fireEvent.click(screen.getByTestId('demo-store-open-admin-btn'));
    expect(onOpenDemoAdmin).toHaveBeenCalledWith('store-veiculos');

    // Nenhum link clicável para wa.me na vitrine demo
    expect(container.querySelectorAll('a[href*="wa.me"]').length).toBe(0);

    // Botões de ação da vitrine ficam desativados (hero e rodapé)
    expect(screen.getAllByRole('button', { name: /Acompanhar Pedido/i }).every((b) => b.hasAttribute('disabled'))).toBe(true);
    expect(screen.getAllByRole('button', { name: /QR Code/i }).every((b) => b.hasAttribute('disabled'))).toBe(true);
    expect(screen.getByRole('button', { name: /Chamar no WhatsApp/i }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /WhatsApp Loja/i }).hasAttribute('disabled')).toBe(true);

    // Botão primário que abre o anúncio continua funcionando
    const openAdBtn = screen.getByTestId('item-primary-button');
    expect(openAdBtn.hasAttribute('disabled')).toBe(false);
    fireEvent.click(openAdBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Gerar Card Status/i })).not.toBeNull();
    });

    // Dentro do modal de anúncio, botões de ação ficam desativados
    expect(screen.getByRole('button', { name: /Gerar Card Status/i }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Compartilhar/i }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Enviar Proposta Formal/i }).hasAttribute('disabled')).toBe(true);
    expect(screen.getAllByRole('button', { name: /WhatsApp/i }).every((btn) => btn.hasAttribute('disabled'))).toBe(true);
    expect(document.querySelectorAll('a[href*="wa.me"]').length).toBe(0);
  });

  it('vitrine demo de produtos (TechZone) mantém Detalhes ativo e desativa Adicionar ao carrinho', async () => {
    activeStoreMock = demoProductStore;
    storeItemsMock = [demoProductItem];

    render(<PublicStoreView onOpenAdmin={vi.fn()} />);

    expect(screen.getByTestId('demo-readonly-banner')).not.toBeNull();
    const addBtn = screen.getByRole('button', { name: /Adicionar/i });
    expect(addBtn.hasAttribute('disabled')).toBe(true);

    const detailsBtn = screen.getByTestId('item-primary-button');
    expect(detailsBtn.hasAttribute('disabled')).toBe(false);
    fireEvent.click(detailsBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Adicionar ao Carrinho/i })).not.toBeNull();
    });
    expect(screen.getByRole('button', { name: /Adicionar ao Carrinho/i }).hasAttribute('disabled')).toBe(true);
  });

  it('loja real de cliente não exibe aviso de demonstração e mantém botões ativos', () => {
    activeStoreMock = realClientStore;
    storeItemsMock = [realStoreItem];

    render(<PublicStoreView onOpenAdmin={vi.fn()} />);

    expect(screen.queryByTestId('demo-readonly-banner')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Acompanhar Pedido/i }).every((b) => !b.hasAttribute('disabled'))).toBe(true);
    expect(screen.getAllByRole('button', { name: /QR Code/i }).every((b) => !b.hasAttribute('disabled'))).toBe(true);
    expect(screen.getByRole('button', { name: /Chamar no WhatsApp/i }).hasAttribute('disabled')).toBe(false);
  });

  it('AdminDashboard em modo readOnly exibe aviso, navega entre abas e bloqueia botões e consultas autenticadas', async () => {
    render(
      <AdminDashboard
        readOnly={true}
        onOpenNewItemModal={vi.fn()}
        onEditItem={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
      />
    );

    const banner = screen.getByTestId('demo-admin-readonly-banner');
    expect(banner.textContent).toMatch(/Demonstração somente leitura/i);
    expect(getStoreAnalyticsVisitsMock).not.toHaveBeenCalled();

    // Aba Anúncios: Novo Anúncio desativado
    const newItemBtn = screen.getByRole('button', { name: /Novo Anúncio/i });
    expect(newItemBtn.hasAttribute('disabled')).toBe(true);

    // Navegar para CRM
    const navGrid = screen.getByTestId('merchant-nav-grid');
    fireEvent.click(within(navGrid).getByRole('button', { name: /CRM & Funil de Vendas/i }));
    await waitFor(() => {
      expect(screen.getByText(/Visitante Demo/i)).not.toBeNull();
    });
    expect(getLeadDetailsMock).not.toHaveBeenCalled();

    // Navegar para Configurações: fieldset e botão Salvar desativados
    fireEvent.click(within(navGrid).getByRole('button', { name: /Configurações, Senha & Perfil/i }));
    const saveSettingsBtn = screen.getByRole('button', { name: /desativado no modo demo/i });
    expect(saveSettingsBtn.hasAttribute('disabled')).toBe(true);
    const fieldset = saveSettingsBtn.closest('fieldset');
    expect(fieldset?.hasAttribute('disabled')).toBe(true);

    // Navegar para Backup: botões desativados
    fireEvent.click(within(navGrid).getByRole('button', { name: /Backup & JSON/i }));
    const downloadBtn = screen.getByRole('button', { name: /Baixar Arquivo JSON/i });
    expect(downloadBtn.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Restaurar Backup/i }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Restaurar Modelos Padrão/i }).hasAttribute('disabled')).toBe(true);
  });

  it('backend POST /api/leads recusa registros para lojas oficiais de demonstração com HTTP 403', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api', leadRoutes);
    app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(err.statusCode || 500).json({ error: { code: err.code || 'INTERNAL', message: err.message } });
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as { port: number };

    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId: 'store-veiculos',
          itemId: 'veh-demo-1',
          itemTitle: 'Honda Civic Touring 2024',
          itemType: 'veiculo',
          itemPrice: 165000,
          proposalValue: 160000,
          clientName: 'Teste Demo',
          clientEmail: 'teste@exemplo.com',
          clientPhone: '11999998888',
          clientMessage: 'Tentativa em loja demo',
          paymentMethod: 'pix',
          form_started_at: Date.now() - 5000,
        }),
      });

      const data = await response.json();
      expect(response.status).toBe(403);
      expect(data.error?.code).toBe('DEMO_STORE_READ_ONLY');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
