// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { StoreHero } from '../src/components/public/StoreHero';
import { ItemCard } from '../src/components/public/ItemCard';
import { ItemDetailModal } from '../src/components/public/ItemDetailModal';
import { EmailProposalModal } from '../src/components/public/EmailProposalModal';
import { BrandLivePreview } from '../src/components/admin/BrandLivePreview';
import {
  StoreLogoUploadField,
  LOGO_UPLOAD_HELPER_TEXT,
  MAX_LOGO_SIZE_BYTES,
} from '../src/components/admin/StoreLogoUploadField';
import { AdminDashboard } from '../src/components/admin/AdminDashboard';
import { getContrastTextColor, getStoreBrandTheme } from '../src/utils/brandTheme';
import { RealEstateItem, StoreProfile } from '../src/types/store';

const mockUpdateStore = vi.fn().mockResolvedValue(true);
const mockUploadStoreImage = vi.fn();
let mockActiveStore: StoreProfile;

vi.mock('../src/services/apiService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/apiService')>();
  return {
    ...actual,
    apiService: {
      ...actual.apiService,
      uploadStoreImage: (...args: any[]) => mockUploadStoreImage(...args),
    },
  };
});

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    activeStore: mockActiveStore,
    currentStoreItems: [],
    currentStoreLeads: [],
    stores: [mockActiveStore],
    currentUser: null,
    theme: 'light',
    deleteItem: vi.fn(),
    toggleItemFeatured: vi.fn(),
    updateItemStatus: vi.fn(),
    updateLeadStatus: vi.fn(),
    updateLeadNotes: vi.fn(),
    deleteLead: vi.fn(),
    exportBackupJson: vi.fn(() => '{}'),
    importBackupJson: vi.fn(() => ({ success: true, message: 'ok' })),
    resetToDemoData: vi.fn(),
    updateStore: mockUpdateStore,
    updateStoreBranding: vi.fn(),
    submitProposal: vi.fn(),
    submitServiceAppointment: vi.fn(),
    updateServiceSchedule: vi.fn(),
  }),
}));

function makeStore(overrides: Partial<StoreProfile> = {}): StoreProfile {
  return {
    id: 'store-imob-teste',
    slug: 'imob-teste',
    type: 'imovel',
    name: 'Imobiliária Teste',
    slogan: 'Os melhores imóveis',
    description: 'Descrição',
    themeColor: '#1e6b3a',
    logoUrl: 'https://cdn.exemplo.com/logo-atual.png',
    phone: '91988887777',
    whatsapp: '91988887777',
    email: 'contato@imobteste.com',
    city: 'Belém',
    state: 'PA',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    createdAt: '2026-01-01T00:00:00.000Z',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    nextDueDate: '2026-12-31',
    isPublished: true,
    ...overrides,
  };
}

function makeImovelItem(storeId: string): RealEstateItem {
  return {
    id: 'imovel-1',
    storeId,
    itemType: 'imovel',
    title: 'Apartamento 2 Quartos no Centro',
    description: 'Excelente apartamento',
    images: ['https://cdn.exemplo.com/apto.jpg'],
    featured: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    propertyType: 'apartamento',
    transactionType: 'aluguel',
    price: 2500,
    areaUtil: 80,
    bedrooms: 2,
    suites: 0,
    bathrooms: 1,
    garageSpots: 1,
    amenities: [],
    neighborhood: 'Centro',
    city: 'Belém',
    state: 'PA',
    status: 'disponivel',
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockActiveStore = makeStore();
});

afterEach(() => {
  cleanup();
});

describe('Cor Primária da Marca & Logotipo por Upload', () => {
  it('calcula contraste automático para cores claras e escuras', () => {
    expect(getContrastTextColor('#fde047')).toBe('#0f172a');
    expect(getContrastTextColor('#ffffff')).toBe('#0f172a');
    expect(getContrastTextColor('#7c2d12')).toBe('#ffffff');
    expect(getContrastTextColor('#0f172a')).toBe('#ffffff');
    expect(getStoreBrandTheme(makeStore({ themeColor: '#1e6b3a', themeColorCustomized: false }))).toBeNull();
    expect(getStoreBrandTheme(makeStore({ themeColor: '#dc2626', themeColorCustomized: true }))?.color).toBe('#dc2626');
  });

  it('Teste 1: aplica cor personalizada (inclusive clara com texto escuro) na vitrine e mantém WhatsApp verde', () => {
    const customStore = makeStore({ themeColor: '#fde047', themeColorCustomized: true });
    mockActiveStore = customStore;
    const item = makeImovelItem(customStore.id);

    const { rerender } = render(
      <div>
        <StoreHero searchTerm="" onSearchChange={() => {}} totalItemsCount={1} />
        <ItemCard item={item} store={customStore} onClickDetails={() => {}} onOpenProposal={() => {}} />
        <ItemDetailModal
          item={item}
          store={customStore}
          isOpen={true}
          onClose={() => {}}
          onOpenProposal={() => {}}
        />
        <EmailProposalModal
          item={item}
          store={customStore}
          isOpen={true}
          onClose={() => {}}
        />
      </div>
    );

    // Cartão principal da loja limpo: SEM faixa e SEM borda colorida
    expect(screen.queryByTestId('store-brand-strip')).toBeNull();
    expect(screen.getByTestId('store-hero-card').style.borderColor).toBe('');

    // Selo de destaque e botão principal com texto escuro automático sobre amarelo claro
    const featuredBadge = screen.getByTestId('item-featured-badge');
    expect(featuredBadge.style.backgroundColor).toBe('rgb(253, 224, 71)');
    expect(featuredBadge.style.color).toBe('rgb(15, 23, 42)');

    const primaryBtn = screen.getByTestId('item-primary-button');
    expect(primaryBtn.style.backgroundColor).toBe('rgb(253, 224, 71)');
    expect(primaryBtn.style.color).toBe('rgb(15, 23, 42)');

    // Botão de enviar proposta (modal de detalhes + modal de proposta)
    const detailProposalBtn = screen.getByTestId('detail-proposal-button');
    expect(detailProposalBtn.style.backgroundColor).toBe('rgb(253, 224, 71)');
    expect(detailProposalBtn.style.color).toBe('rgb(15, 23, 42)');

    const submitProposalBtn = screen.getByTestId('proposal-submit-button');
    expect(submitProposalBtn.style.backgroundColor).toBe('rgb(253, 224, 71)');
    expect(submitProposalBtn.style.color).toBe('rgb(15, 23, 42)');

    // Botão WhatsApp continua VERDE (bg-emerald-600)
    const waLinks = screen.getAllByText(/WhatsApp/i).map((el) => el.closest('a, button'));
    expect(waLinks.some((el) => el?.className.includes('bg-emerald-600'))).toBe(true);

    // Também valida cor escura: sem faixa e sem borda colorida no cartão principal, texto branco nos botões/selos
    const darkStore = makeStore({ themeColor: '#7c2d12', themeColorCustomized: true });
    mockActiveStore = darkStore;
    rerender(
      <div>
        <StoreHero searchTerm="" onSearchChange={() => {}} totalItemsCount={1} />
        <ItemCard item={item} store={darkStore} onClickDetails={() => {}} onOpenProposal={() => {}} />
      </div>
    );
    expect(screen.queryByTestId('store-brand-strip')).toBeNull();
    expect(screen.getByTestId('store-hero-card').style.borderColor).toBe('');
    expect(screen.getByTestId('item-featured-badge').style.backgroundColor).toBe('rgb(124, 45, 18)');
    expect(screen.getByTestId('item-featured-badge').style.color).toBe('rgb(255, 255, 255)');
    expect(screen.getByTestId('item-primary-button').style.backgroundColor).toBe('rgb(124, 45, 18)');
    expect(screen.getByTestId('item-primary-button').style.color).toBe('rgb(255, 255, 255)');
  });

  it('Teste 2: nas configurações não existe campo de URL do logotipo, prévia aparece antes de salvar e upload reutiliza apiService.uploadStoreImage', async () => {
    mockActiveStore = makeStore({ themeColor: '#2563eb', themeColorCustomized: false });
    mockUploadStoreImage.mockResolvedValue({
      success: true,
      url: '/uploads/logo-novo-123.jpg',
    });

    render(
      <AdminDashboard
        activeTab="settings"
        onOpenNewItemModal={() => {}}
        onEditItem={() => {}}
        onOpenSettingsModal={() => {}}
        onOpenNewStoreModal={() => {}}
        onViewPublicStore={() => {}}
      />
    );

    // Não existe mais o campo "URL do Logotipo"
    expect(screen.queryByText(/URL do Logotipo/i)).toBeNull();
    expect(screen.queryByPlaceholderText('https://...')).toBeNull();

    // Existe botão "Enviar logotipo" e texto explicativo exato
    expect(screen.getByRole('button', { name: /Enviar logotipo/i })).toBeTruthy();
    expect(screen.getByText(LOGO_UPLOAD_HELPER_TEXT)).toBeTruthy();

    // Troca a cor e verifica que a prévia ao vivo muda ANTES de salvar (sem faixa superior)
    const colorInput = screen.getByLabelText('Cor Primária da Marca') as HTMLInputElement;
    fireEvent.change(colorInput, { target: { value: '#dc2626' } });
    expect(screen.queryByTestId('brand-preview-strip')).toBeNull();
    expect(screen.getByTestId('brand-preview-badge').style.backgroundColor).toBe('rgb(220, 38, 38)');
    expect(screen.getByTestId('brand-preview-primary-btn').style.backgroundColor).toBe('rgb(220, 38, 38)');
    expect(screen.getByTestId('brand-preview-proposal-btn').style.backgroundColor).toBe('rgb(220, 38, 38)');
    expect(screen.getByTestId('brand-preview-whatsapp-btn').className).toContain('bg-emerald-600');

    // Seleciona um arquivo PNG válido e verifica prévia antes de salvar
    const fileInput = screen.getByTestId('logo-file-input') as HTMLInputElement;
    const validPng = new File([new Uint8Array([137, 80, 78, 71])], 'novo-logo.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [validPng] } });

    await waitFor(() => {
      expect(screen.getByTestId('new-logo-preview')).toBeTruthy();
    });

    // Salva as configurações -> reutiliza apiService.uploadStoreImage e grava URL + cor personalizada
    const saveBtn = screen.getByRole('button', { name: /Salvar Todas as Configurações/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockUploadStoreImage).toHaveBeenCalledWith(validPng, mockActiveStore.id);
      expect(mockUpdateStore).toHaveBeenCalledWith(
        expect.objectContaining({
          id: mockActiveStore.id,
          logoUrl: '/uploads/logo-novo-123.jpg',
          themeColor: '#dc2626',
          themeColorCustomized: true,
        })
      );
    });
  });

  it('Teste 3: rejeita arquivo que não é imagem e arquivo acima de 5 MB, preservando o logotipo atual', () => {
    const onSelectFile = vi.fn();
    const onRemoveLogo = vi.fn();

    render(
      <StoreLogoUploadField
        currentLogoUrl="https://cdn.exemplo.com/logo-atual.png"
        storeName="Loja Teste"
        isDark={false}
        onSelectFile={onSelectFile}
        onRemoveLogo={onRemoveLogo}
      />
    );

    const fileInput = screen.getByTestId('logo-file-input') as HTMLInputElement;

    // 1. Arquivo que não é imagem (.txt)
    const invalidFile = new File(['texto qualquer'], 'documento.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    expect(screen.getByRole('alert').textContent).toMatch(/Formato inválido/i);
    expect(onSelectFile).not.toHaveBeenCalled();
    expect(screen.getByAltText('Logotipo atual da loja').getAttribute('src')).toBe(
      'https://cdn.exemplo.com/logo-atual.png'
    );

    // 2. Arquivo PNG acima de 5 MB
    const oversizedBytes = new Uint8Array(MAX_LOGO_SIZE_BYTES + 1024);
    const oversizedFile = new File([oversizedBytes], 'enorme.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });

    expect(screen.getByRole('alert').textContent).toMatch(/5 MB/i);
    expect(onSelectFile).not.toHaveBeenCalled();
    expect(screen.getByAltText('Logotipo atual da loja').getAttribute('src')).toBe(
      'https://cdn.exemplo.com/logo-atual.png'
    );
  });

  it('Teste 4: loja antiga com logo por URL e sem alterar cor continua igual a hoje', () => {
    const oldStore = makeStore({
      themeColor: '#1e6b3a',
      themeColorCustomized: undefined,
      logoUrl: 'https://cdn.exemplo.com/logo-antiga.png',
    });
    mockActiveStore = oldStore;
    const item = makeImovelItem(oldStore.id);

    render(
      <div>
        <StoreHero searchTerm="" onSearchChange={() => {}} totalItemsCount={1} />
        <ItemCard item={item} store={oldStore} onClickDetails={() => {}} onOpenProposal={() => {}} />
      </div>
    );

    // Logo antiga continua aparecendo normalmente
    const imgs = screen.getAllByAltText(oldStore.name) as HTMLImageElement[];
    expect(imgs.some((img) => img.getAttribute('src') === 'https://cdn.exemplo.com/logo-antiga.png')).toBe(true);

    // Sem faixa da cor da marca, sem borda colorida e botões/selos com estilo padrão de hoje
    expect(screen.queryByTestId('store-brand-strip')).toBeNull();
    expect(screen.getByTestId('store-hero-card').style.borderColor).toBe('');
    expect(screen.getByTestId('item-featured-badge').style.backgroundColor).toBe('');
    expect(screen.getByTestId('item-primary-button').style.backgroundColor).toBe('');
  });

  it('prévia ao vivo exibe aviso de texto escuro automático para cor muito clara', () => {
    render(<BrandLivePreview storeName="Loja Clara" themeColor="#fef08a" isDark={false} />);
    expect(screen.getByText(/Texto escuro automático/i)).toBeTruthy();
    expect(screen.getByTestId('brand-preview-primary-btn').style.color).toBe('rgb(15, 23, 42)');
    expect(screen.getByTestId('brand-preview-whatsapp-btn').className).toContain('bg-emerald-600');
  });
});
