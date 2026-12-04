// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { StoreHero } from '../src/components/public/StoreHero';
import { CurrentUser, StoreProfile, StoreType } from '../src/types/store';

const mockUpdateStoreBranding = vi.fn();
const mockUploadStoreImage = vi.fn();

let mockContextState: {
  activeStore: StoreProfile | null;
  theme: 'light' | 'dark';
  currentUser: CurrentUser | null;
  updateStoreBranding: typeof mockUpdateStoreBranding;
};

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => mockContextState,
}));

vi.mock('../src/services/apiService', () => ({
  apiService: {
    uploadStoreImage: (...args: any[]) => mockUploadStoreImage(...args),
  },
}));

function makeStore(type: StoreType, overrides: Partial<StoreProfile> = {}): StoreProfile {
  return {
    id: `store-${type}`,
    slug: `loja_${type}`,
    type,
    name: `Loja ${type.toUpperCase()}`,
    slogan: 'Qualidade garantida',
    description: 'Catálogo completo',
    themeColor: '#2563eb',
    phone: '11999998888',
    whatsapp: '11999998888',
    email: `contato@${type}.com`,
    city: 'São Paulo',
    state: 'SP',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Dono Teste',
    ownerEmail: `dono@${type}.com`,
    ownerPhone: '11999998888',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    nextDueDate: '2026-12-31',
    isPublished: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const ALL_TYPES: StoreType[] = ['servico', 'produto', 'imovel', 'veiculo'];

describe('StoreHero - Lápis de Edição de Banner e Logo em todas as lojas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateStoreBranding.mockResolvedValue({ success: true });
    mockUploadStoreImage.mockResolvedValue({
      success: true,
      url: '/uploads/upload-test.jpg',
    });
    mockContextState = {
      activeStore: makeStore('produto'),
      theme: 'light',
      currentUser: null,
      updateStoreBranding: mockUpdateStoreBranding,
    };
  });

  afterEach(() => {
    cleanup();
  });

  it.each(ALL_TYPES)(
    'exibe lápis no banner e na logo para lojista dono no perfil "%s"',
    (type) => {
      const store = makeStore(type);
      mockContextState = {
        activeStore: store,
        theme: 'light',
        currentUser: {
          id: 'user-owner',
          name: 'Lojista',
          email: 'dono@teste.com',
          role: 'lojista',
          storeId: store.id,
        },
        updateStoreBranding: mockUpdateStoreBranding,
      };

      render(<StoreHero searchTerm="" onSearchChange={vi.fn()} totalItemsCount={3} />);

      expect(screen.getByTestId('edit-banner-pencil')).not.toBeNull();
      expect(screen.getByTestId('edit-logo-pencil')).not.toBeNull();
    }
  );

  it.each(ALL_TYPES)(
    'exibe lápis no banner e na logo para superadmin no perfil "%s"',
    (type) => {
      const store = makeStore(type);
      mockContextState = {
        activeStore: store,
        theme: 'dark',
        currentUser: {
          id: 'superadmin',
          name: 'Admin Master',
          email: 'admin@3facil.com',
          role: 'superadmin',
        },
        updateStoreBranding: mockUpdateStoreBranding,
      };

      render(<StoreHero searchTerm="" onSearchChange={vi.fn()} totalItemsCount={5} />);

      expect(screen.getByTestId('edit-banner-pencil')).not.toBeNull();
      expect(screen.getByTestId('edit-logo-pencil')).not.toBeNull();
    }
  );

  it.each(ALL_TYPES)(
    'oculta os lápis quando visitante não está logado ou está logado em outra loja (%s)',
    (type) => {
      const store = makeStore(type);

      // 1. Visitante deslogado
      mockContextState = {
        activeStore: store,
        theme: 'light',
        currentUser: null,
        updateStoreBranding: mockUpdateStoreBranding,
      };
      const { rerender } = render(
        <StoreHero searchTerm="" onSearchChange={vi.fn()} totalItemsCount={2} />
      );
      expect(screen.queryByTestId('edit-banner-pencil')).toBeNull();
      expect(screen.queryByTestId('edit-logo-pencil')).toBeNull();

      // 2. Lojista de outra loja
      mockContextState = {
        activeStore: store,
        theme: 'light',
        currentUser: {
          id: 'other-owner',
          name: 'Outro Lojista',
          email: 'outro@teste.com',
          role: 'lojista',
          storeId: 'store-outra-qualquer',
        },
        updateStoreBranding: mockUpdateStoreBranding,
      };
      rerender(<StoreHero searchTerm="" onSearchChange={vi.fn()} totalItemsCount={2} />);
      expect(screen.queryByTestId('edit-banner-pencil')).toBeNull();
      expect(screen.queryByTestId('edit-logo-pencil')).toBeNull();
    }
  );

  it('envia arquivo de banner pelo modal ao clicar no lápis do banner', async () => {
    const store = makeStore('veiculo');
    mockContextState = {
      activeStore: store,
      theme: 'light',
      currentUser: {
        id: 'owner-auto',
        name: 'Auto Lojista',
        email: 'auto@teste.com',
        role: 'lojista',
        storeId: store.id,
      },
      updateStoreBranding: mockUpdateStoreBranding,
    };

    render(<StoreHero searchTerm="" onSearchChange={vi.fn()} totalItemsCount={4} />);

    fireEvent.click(screen.getByTestId('edit-banner-pencil'));
    expect(await screen.findByRole('dialog', { name: /Alterar Fundo do Banner/i })).not.toBeNull();

    const fileInput = screen.getByTestId('store-image-file-input') as HTMLInputElement;
    const validFile = new File(['binary-img'], 'novo-banner.png', { type: 'image/png' });

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [validFile] } });
    });

    await waitFor(() => {
      expect(mockUploadStoreImage).toHaveBeenCalledWith(validFile, store.id);
      expect(mockUpdateStoreBranding).toHaveBeenCalledWith(store.id, {
        bannerUrl: '/uploads/upload-test.jpg',
      });
    });

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('valida tipo e tamanho do arquivo e bloqueia esquemas inseguros na edição da logo', async () => {
    const store = makeStore('servico', { logoUrl: 'https://cdn.exemplo.com/logo-antiga.png' });
    mockContextState = {
      activeStore: store,
      theme: 'light',
      currentUser: {
        id: 'owner-serv',
        name: 'Serviço Lojista',
        email: 'serv@teste.com',
        role: 'lojista',
        storeId: store.id,
      },
      updateStoreBranding: mockUpdateStoreBranding,
    };

    render(<StoreHero searchTerm="" onSearchChange={vi.fn()} totalItemsCount={2} />);

    fireEvent.click(screen.getByTestId('edit-logo-pencil'));
    expect(await screen.findByRole('dialog', { name: /Alterar Imagem da Logo/i })).not.toBeNull();

    // 1. Bloqueia arquivo não-imagem
    const fileInput = screen.getByTestId('store-image-file-input') as HTMLInputElement;
    const badFile = new File(['pdf-bytes'], 'doc.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByRole('alert').textContent).toContain('arquivo de imagem válido');
    expect(mockUploadStoreImage).not.toHaveBeenCalled();

    // 2. Bloqueia URL javascript:
    const urlInput = screen.getByPlaceholderText('https://exemplo.com/imagem.jpg');
    fireEvent.change(urlInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar URL/i }));
    expect(screen.getByRole('alert').textContent).toContain('https://');
    expect(mockUpdateStoreBranding).not.toHaveBeenCalled();

    // 3. Salva URL válida
    fireEvent.change(urlInput, { target: { value: 'https://cdn.exemplo.com/logo-nova.png' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Salvar URL/i }));
    });
    await waitFor(() => {
      expect(mockUpdateStoreBranding).toHaveBeenCalledWith(store.id, {
        logoUrl: 'https://cdn.exemplo.com/logo-nova.png',
      });
    });
  });

  it('permite restaurar imagem padrão da logo quando há logo personalizada', async () => {
    const store = makeStore('imovel', { logoUrl: '/uploads/custom-logo.jpg' });
    mockContextState = {
      activeStore: store,
      theme: 'light',
      currentUser: {
        id: 'owner-imovel',
        name: 'Imóveis Lojista',
        email: 'imovel@teste.com',
        role: 'lojista',
        storeId: store.id,
      },
      updateStoreBranding: mockUpdateStoreBranding,
    };

    render(<StoreHero searchTerm="" onSearchChange={vi.fn()} totalItemsCount={6} />);

    fireEvent.click(screen.getByTestId('edit-logo-pencil'));

    const restoreBtn = await screen.findByRole('button', { name: /Restaurar imagem padrão/i });
    await act(async () => {
      fireEvent.click(restoreBtn);
    });

    await waitFor(() => {
      expect(mockUpdateStoreBranding).toHaveBeenCalledWith(store.id, {
        logoUrl: '',
      });
    });
  });
});
