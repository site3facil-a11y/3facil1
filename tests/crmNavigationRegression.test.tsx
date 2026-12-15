// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import App from '../src/App';
import type { ProposalLead, StoreItem, StoreProfile } from '../src/types/store';

const { mockUpdateLeadStatus, mockStore, mockItem, mockLead } = vi.hoisted(() => {
  const store: StoreProfile = {
    id: 'store-resto',
    slug: 'resto',
    type: 'produto',
    name: 'resto',
    slogan: 'Pratos feitos na hora',
    description: 'Restaurante',
    themeColor: '#2563eb',
    phone: '91988232345',
    whatsapp: '91988232345',
    email: 'resto@teste.com',
    city: 'Belém',
    state: 'PA',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Alberto',
    ownerEmail: 'resto@teste.com',
    ownerPhone: '91988232345',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    nextDueDate: '2026-12-31',
    isPublished: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  const item: StoreItem = {
    id: 'item-1',
    storeId: 'store-resto',
    itemType: 'produto',
    title: 'frango com macarrao',
    description: 'Prato do dia',
    images: [],
    featured: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    category: 'Geral',
    sku: 'FR-01',
    price: 20,
    inStock: true,
    stockQuantity: 10,
    condition: 'novo',
    status: 'ativo',
  };

  const lead: ProposalLead = {
    id: 'lead-alberto',
    storeId: 'store-resto',
    itemId: 'item-1',
    itemTitle: 'Pedido (2 itens / 2 un.): 1x frango com macarrao, 1x bife com arroz',
    itemType: 'produto',
    itemPrice: 40,
    proposalValue: 40,
    clientName: 'alberto',
    clientEmail: 'alberto@cliente.com',
    clientPhone: '91988232345',
    clientMessage: 'ITENS DO PEDIDO:\n- 1x frango com macarrao (R$ 20,00/un.) = R$ 20,00',
    paymentMethod: 'pix',
    orderType: 'retirada',
    status: 'novo',
    createdAt: '2026-12-04T08:00:00.000Z',
  };

  return {
    mockUpdateLeadStatus: vi.fn().mockResolvedValue(true),
    mockStore: store,
    mockItem: item,
    mockLead: lead,
  };
});

vi.mock('../src/services/apiService', () => ({
  apiService: {
    getMe: vi.fn().mockResolvedValue({
      success: true,
      user: {
        id: 'store-resto',
        email: 'resto@teste.com',
        role: 'lojista',
        storeId: 'store-resto',
      },
    }),
    getBootstrap: vi.fn().mockResolvedValue({
      stores: [mockStore],
      items: [mockItem],
      leads: [mockLead],
      connectedToPostgres: true,
    }),
    getStoreBySlug: vi.fn().mockResolvedValue({ found: false }),
    checkHealth: vi.fn().mockResolvedValue({ connected: true, stats: null }),
    updateLeadStatus: (...args: unknown[]) => mockUpdateLeadStatus(...args),
    logout: vi.fn(),
  },
}));

describe('Regressão de Navegação no CRM Kanban em URL com slug (/resto)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.history.replaceState(null, '', '/resto');
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('mantém o lojista no CRM Kanban ao clicar em Avançar e Recuar etapa mesmo com slug na URL', async () => {
    render(<App />);

    // Aguarda hidratar sessão e lojas e exibe botão Painel da Loja
    const adminBtn = await screen.findByRole('button', { name: /Painel da Loja/i }, { timeout: 5000 });
    fireEvent.click(adminBtn);

    // Aguarda carregar AdminDashboard (lazy) e clica na aba CRM & Funil de Vendas
    const crmTabBtn = await screen.findByRole('button', { name: /CRM & Funil de Vendas/i }, { timeout: 5000 });
    fireEvent.click(crmTabBtn);

    // Aguarda carregar CRMKanban (lazy) com o lead "alberto"
    expect(await screen.findByText('alberto', {}, { timeout: 5000 })).not.toBeNull();
    expect(screen.getByText(/Gestão de Pedidos e Clientes/i)).not.toBeNull();

    // Clica na seta Avançar para "Em Preparo / Rota"
    const advanceBtn = await screen.findByTitle('Avançar para: Em Preparo / Rota');
    fireEvent.click(advanceBtn);

    await waitFor(() => {
      expect(mockUpdateLeadStatus).toHaveBeenCalledWith('lead-alberto', 'em_contato');
    });

    // Deve permanecer no CRM Kanban (não pode sair para vitrine pública nem voltar à aba de anúncios)
    expect(screen.getByText(/Gestão de Pedidos e Clientes/i)).not.toBeNull();
    expect(screen.queryByText(/FILTROS DO CATÁLOGO/i)).toBeNull();

    // Agora a seta Recuar etapa deve aparecer; clica nela para voltar à etapa anterior
    const backBtn = await screen.findByTitle('Recuar etapa');
    fireEvent.click(backBtn);

    await waitFor(() => {
      expect(mockUpdateLeadStatus).toHaveBeenCalledWith('lead-alberto', 'novo');
    });

    // Continua no CRM Kanban e exibe novamente a seta Avançar, mantendo URL e título de painel
    expect(screen.getByText(/Gestão de Pedidos e Clientes/i)).not.toBeNull();
    expect(await screen.findByTitle('Avançar para: Em Preparo / Rota')).not.toBeNull();
    expect(screen.queryByText(/FILTROS DO CATÁLOGO/i)).toBeNull();
    expect(window.location.pathname + window.location.search).toBe('/resto?admin=true');
    expect(document.title).toContain('Painel: resto');
  });
});
