// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { ItemCard } from '../src/components/public/ItemCard';
import { ItemFormModal } from '../src/components/admin/ItemFormModal';
import { LandingPageView } from '../src/components/landing/LandingPageView';
import { AdminDashboard } from '../src/components/admin/AdminDashboard';
import { OrderTrackingModal } from '../src/components/public/OrderTrackingModal';
import { ProductItem, StoreItem, StoreProfile } from '../src/types/store';

const mockAddItem = vi.fn();
const mockUpdateItem = vi.fn();
const mockTrackPublicOrder = vi.fn();

const prodStore: StoreProfile = {
  id: 'store-resto',
  slug: 'resto',
  type: 'produto',
  name: 'Restaurante Bom Sabor',
  slogan: 'Pratos feitos na hora',
  description: 'Comida caseira',
  themeColor: '#2563eb',
  phone: '91988232345',
  whatsapp: '91988232345',
  email: 'contato@resto.com',
  city: 'Belém',
  state: 'PA',
  enableWhatsApp: true,
  enableEmailProposal: true,
  currency: 'BRL',
  ownerName: 'Dono',
  ownerEmail: 'contato@resto.com',
  ownerPhone: '91988232345',
  plan: 'pro',
  monthlyFee: 30,
  subscriptionStatus: 'ativo',
  nextDueDate: '2026-12-31',
  isPublished: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const demoStore: StoreProfile = {
  ...prodStore,
  id: 'store-produtos-demo',
  slug: 'techstore',
  name: 'TechStore Demo',
};

const prodItemNoPhoto: ProductItem = {
  id: 'item-1',
  storeId: 'store-resto',
  itemType: 'produto',
  title: 'Marmita Executiva Especial',
  price: 25,
  description: 'Arroz, feijão e bife acebolado',
  images: [],
  status: 'ativo',
  featured: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  category: 'Alimentação & Marmitas',
  condition: 'novo',
  inStock: true,
};

let mockCurrentUser: any = null;

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    theme: 'light',
    stores: [demoStore, prodStore],
    items: [prodItemNoPhoto],
    activeStore: prodStore,
    currentStoreItems: [prodItemNoPhoto],
    currentStoreLeads: [],
    currentUser: mockCurrentUser,
    addItem: mockAddItem,
    updateItem: mockUpdateItem,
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
  }),
}));

vi.mock('../src/services/apiService', () => ({
  apiService: {
    trackPublicOrder: (...args: any[]) => mockTrackPublicOrder(...args),
  },
}));

describe('Melhorias de UX (P0, P1 e P2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCurrentUser = null;
  });

  afterEach(() => {
    cleanup();
  });

  it('ItemCard sem foto exibe placeholder limpo "Sem foto cadastrada" sem sobrepor texto', () => {
    render(
      <ItemCard
        item={prodItemNoPhoto}
        store={prodStore}
        onClickDetails={vi.fn()}
        onOpenProposal={vi.fn()}
        onOpenWhatsAppLead={vi.fn()}
        onAddToCart={vi.fn()}
        onUpdateCartQuantity={vi.fn()}
        cartQuantity={0}
      />
    );

    expect(screen.getByText('Sem foto cadastrada')).not.toBeNull();
    expect(screen.getByText('Marmita Executiva Especial')).not.toBeNull();
    expect(screen.getByText('Alimentação & Marmitas')).not.toBeNull();
  });

  it('ItemFormModal oferece categorias sugeridas, nova categoria, guia de fotos com preview e explicação de Destaque', async () => {
    const onItemSaved = vi.fn();
    mockAddItem.mockImplementation(async (payload) => ({
      success: true,
      item: {
        id: 'new-item-1',
        storeId: prodStore.id,
        createdAt: new Date().toISOString(),
        ...payload,
      },
    }));

    render(
      <ItemFormModal
        isOpen={true}
        onClose={vi.fn()}
        itemToEdit={null}
        store={prodStore}
        onItemSaved={onItemSaved}
      />
    );

    expect(screen.getByText(/Como escolher boas fotos:/i)).not.toBeNull();
    expect(screen.getByText(/Pré-visualização na Vitrine/i)).not.toBeNull();
    expect(screen.getByText(/Itens marcados como Destaque recebem um selo dourado/i)).not.toBeNull();

    // Seleciona criar nova categoria
    const catSelect = screen.getByLabelText(/Categoria \*/i) as HTMLSelectElement;
    fireEvent.change(catSelect, { target: { value: '__custom__' } });
    const customCatInput = screen.getByPlaceholderText(/Digite a nova categoria/i);
    fireEvent.change(customCatInput, { target: { value: 'Sobremesas Artesanais' } });

    const titleInput = screen.getByPlaceholderText(/Ex: Headphone Bluetooth/i);
    fireEvent.change(titleInput, { target: { value: 'Pudim Caseiro' } });

    const priceInput = screen.getByPlaceholderText(/Ex: 299,90/i);
    fireEvent.change(priceInput, { target: { value: '18,50' } });

    fireEvent.click(screen.getByRole('button', { name: /Publicar Anúncio/i }));

    await waitFor(() => {
      expect(mockAddItem).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Pudim Caseiro',
          category: 'Sobremesas Artesanais',
        })
      );
      expect(onItemSaved).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'new-item-1', title: 'Pudim Caseiro' }),
        false
      );
    });
  });

  it('AdminDashboard exibe confirmação pós-publicação com botões Ver na vitrine e Editar anúncio', () => {
    const onViewSavedItemInStore = vi.fn();
    const onEditItem = vi.fn();
    const savedNotice = { item: prodItemNoPhoto as StoreItem, isEdit: false };

    render(
      <AdminDashboard
        onOpenNewItemModal={vi.fn()}
        onEditItem={onEditItem}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
        lastSavedItemNotice={savedNotice}
        onDismissSavedItemNotice={vi.fn()}
        onViewSavedItemInStore={onViewSavedItemInStore}
      />
    );

    const statusBanner = screen.getByRole('status');
    expect(statusBanner.textContent).toContain('Anúncio “Marmita Executiva Especial” publicado com sucesso!');
    fireEvent.click(within(statusBanner).getByRole('button', { name: /Ver na vitrine/i }));
    expect(onViewSavedItemInStore).toHaveBeenCalledWith(prodItemNoPhoto);

    fireEvent.click(within(statusBanner).getByRole('button', { name: /Editar anúncio/i }));
    expect(onEditItem).toHaveBeenCalledWith(prodItemNoPhoto);
  });

  it('LandingPageView exibe selo Demonstração nos cards demo e oculta botão Gerenciar para visitante', () => {
    render(
      <LandingPageView
        onOpenRegister={vi.fn()}
        onOpenRegisterWithType={vi.fn()}
        onOpenLogin={vi.fn()}
        onSelectStoreAndGoToPublic={vi.fn()}
        onSelectStoreAndGoToAdmin={vi.fn()}
        onGoToMasterAdmin={vi.fn()}
      />
    );

    expect(screen.getAllByText('Demonstração').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: /Gerenciar/i })).toBeNull();
  });

  it('OrderTrackingModal consulta código #2F371D sem login e exibe etapa atual do pedido', async () => {
    mockTrackPublicOrder.mockResolvedValueOnce({
      success: true,
      order: {
        orderCode: '#2F371D',
        firstName: 'Alberto',
        storeId: prodStore.id,
        storeName: prodStore.name,
        storeSlug: prodStore.slug,
        storeType: 'produto',
        storeWhatsapp: prodStore.whatsapp,
        storePhone: prodStore.phone,
        itemTitle: '2x Marmita Executiva Especial',
        quantity: 2,
        totalAmount: 50,
        orderType: 'retirada',
        paymentMethod: 'outro',
        paymentLabel: 'A Combinar na Retirada',
        status: 'em_contato',
        statusLabel: 'Em Preparo / Rota',
        stageIndex: 1,
        isCancelled: false,
        stages: [
          { key: 'novo', label: 'Pedido Recebido', description: 'Recebemos seu pedido.' },
          { key: 'em_contato', label: 'Em Preparo / Rota', description: 'Preparando seu pedido.' },
          { key: 'fechado', label: 'Concluído', description: 'Entregue.' },
        ],
        createdAt: '2026-12-04T10:00:00.000Z',
        updatedAt: '2026-12-04T10:15:00.000Z',
      },
    });

    render(
      <OrderTrackingModal
        isOpen={true}
        onClose={vi.fn()}
        storeSlug={prodStore.slug}
        storeName={prodStore.name}
        initialCode="2F371D"
        isDark={false}
      />
    );

    await waitFor(() => {
      expect(mockTrackPublicOrder).toHaveBeenCalledWith('2F371D', 'resto');
      expect(screen.getByText(/#2F371D/)).not.toBeNull();
      expect(screen.getByText(/Alberto/)).not.toBeNull();
      expect(screen.getByText(/2x Marmita Executiva Especial/)).not.toBeNull();
      expect(screen.getByText(/A Combinar na Retirada/)).not.toBeNull();
    });
  });
});
