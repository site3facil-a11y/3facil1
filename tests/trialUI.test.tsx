// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AdminDashboard } from '../src/components/admin/AdminDashboard';
import { LandingPageView } from '../src/components/landing/LandingPageView';
import { StoreProfile } from '../src/types/store';

let mockStore: StoreProfile | null = null;

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    stores: mockStore ? [mockStore] : [],
    items: [],
    activeStore: mockStore,
    currentStoreItems: [],
    currentStoreLeads: [],
    currentUser: null,
    deleteItem: vi.fn(),
    toggleItemFeatured: vi.fn(),
    updateItemStatus: vi.fn(),
    updateLeadStatus: vi.fn(),
    updateLeadSchedule: vi.fn(),
    deleteLead: vi.fn(),
    updateStore: vi.fn(),
    exportDataJSON: vi.fn(() => '{}'),
    importDataJSON: vi.fn(() => true),
    resetToDefaults: vi.fn(),
    theme: 'light',
  }),
}));

function makeStore(overrides: Partial<StoreProfile> = {}): StoreProfile {
  return {
    id: 'store-ui-trial',
    slug: 'loja-ui-trial',
    type: 'produto',
    name: 'Loja UI Trial',
    slogan: '',
    description: 'Loja para teste de UI',
    themeColor: '#2563eb',
    phone: '91999990000',
    whatsapp: '91999990000',
    email: 'ui@teste.com',
    city: 'Belém',
    state: 'PA',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Dono UI',
    ownerEmail: 'ui@teste.com',
    ownerPhone: '91999990000',
    plan: 'starter',
    monthlyFee: 30,
    subscriptionStatus: 'trial',
    nextDueDate: '2027-03-26',
    isPublished: true,
    createdAt: '2026-12-26T15:00:00.000Z',
    ...overrides,
  };
}

describe('UI da degustação de 3 meses', () => {
  afterEach(() => {
    cleanup();
  });

  it('destaca 3 meses grátis, sem cartão de crédito, logotipo e 3facil.com na página principal', () => {
    mockStore = makeStore();
    render(
      <LandingPageView
        onOpenRegister={vi.fn()}
        onOpenLogin={vi.fn()}
        onSelectStoreAndGoToPublic={vi.fn()}
        onSelectStoreAndGoToAdmin={vi.fn()}
        onGoToMasterAdmin={vi.fn()}
      />
    );

    expect(screen.getAllByText(/3 meses grátis/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/sem cartão de crédito/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/3facil\.com/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByAltText('3facil.com')).toBeTruthy();
  });

  it('exibe aviso de degustação e data final no painel do lojista quando em degustação', () => {
    mockStore = makeStore({
      trialStatus: 'em_degustacao',
      trialStartedAt: '2026-12-26T15:00:00.000Z',
      trialEndsAt: '2027-03-26',
    });

    render(
      <AdminDashboard
        onOpenNewItemModal={vi.fn()}
        onEditItem={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
      />
    );

    const banner = screen.getByTestId('trial-active-banner');
    expect(banner.textContent).toContain('26/03/2027');
    expect(banner.textContent?.toLowerCase()).toContain('sem cartão de crédito');
    expect(banner.textContent?.toLowerCase()).toContain('sem cobrança automática');
  });

  it('exibe aviso de término sem cobrança automática quando aguardando decisão', () => {
    mockStore = makeStore({
      trialStatus: 'aguardando_decisao',
      subscriptionStatus: 'pendente',
      trialStartedAt: '2026-09-26T15:00:00.000Z',
      trialEndsAt: '2026-12-26',
    });

    render(
      <AdminDashboard
        onOpenNewItemModal={vi.fn()}
        onEditItem={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
      />
    );

    const banner = screen.getByTestId('trial-ended-banner');
    expect(banner.textContent).toContain('26/12/2026');
    expect(banner.textContent?.toLowerCase()).toContain('nenhuma cobrança automática');
    expect(banner.textContent).toContain('R$ 30,00/mês');
  });

  it('não exibe aviso de degustação para clientes antigos (trialStatus nulo)', () => {
    mockStore = makeStore({
      trialStatus: null,
      trialStartedAt: null,
      trialEndsAt: null,
      subscriptionStatus: 'ativo',
    });

    render(
      <AdminDashboard
        onOpenNewItemModal={vi.fn()}
        onEditItem={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
      />
    );

    expect(screen.queryByTestId('trial-active-banner')).toBeNull();
    expect(screen.queryByTestId('trial-ended-banner')).toBeNull();
  });
});
