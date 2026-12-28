// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, waitFor } from '@testing-library/react';
import { StoryCardGeneratorModal } from '../src/components/modals/StoryCardGeneratorModal';
import { BRAND_LOGO_SRC } from '../src/components/common/BrandLogo';
import { StoreItem, StoreProfile } from '../src/types/store';

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    theme: 'dark',
  }),
}));

const baseStore: StoreProfile = {
  id: 'store-story-1',
  slug: 'loja-story',
  type: 'veiculo',
  name: 'Auto Prime Belém',
  slogan: 'Seminovos de confiança',
  description: '',
  themeColor: '#dc2626',
  phone: '91988887777',
  whatsapp: '91988887777',
  email: 'auto@story.test',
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
};

const sampleItems: StoreItem[] = [
  {
    id: 'v-1',
    storeId: 'store-story-1',
    itemType: 'veiculo',
    title: 'Toyota Corolla XEi 2023',
    description: 'Único dono',
    price: 145000,
    status: 'disponivel',
    images: ['https://example.com/corolla.jpg'],
    featured: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    brand: 'Toyota',
    model: 'Corolla',
    yearFab: 2023,
    yearModel: 2023,
    mileage: 18000,
    fuel: 'flex',
    transmission: 'automatico',
    color: 'Prata',
    accessories: [],
  },
  {
    id: 'i-1',
    storeId: 'store-story-1',
    itemType: 'imovel',
    title: 'Apartamento 2 Quartos Centro',
    description: 'Ótima localização',
    price: 2500,
    transactionType: 'aluguel',
    propertyType: 'apartamento',
    areaUtil: 80,
    bedrooms: 2,
    suites: 1,
    bathrooms: 2,
    garageSpots: 1,
    neighborhood: 'Centro',
    city: 'Belém',
    state: 'PA',
    amenities: [],
    status: 'disponivel',
    images: ['https://example.com/apto.jpg'],
    featured: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'p-1',
    storeId: 'store-story-1',
    itemType: 'produto',
    title: 'Fone Bluetooth Pro',
    description: 'Som cristalino',
    price: 299.9,
    category: 'Áudio',
    inStock: true,
    condition: 'novo',
    status: 'ativo',
    images: ['https://example.com/fone.jpg'],
    featured: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 's-1',
    storeId: 'store-story-1',
    itemType: 'servico',
    title: 'Projeto de Interiores',
    description: 'Completo',
    price: 1800,
    priceType: 'fixo',
    category: 'Arquitetura',
    status: 'ativo',
    images: ['https://example.com/projeto.jpg'],
    featured: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('StoryCardGeneratorModal - assinatura oficial 3facil.com', () => {
  let fillTextCalls: Array<{ text: string; x: number; y: number }>;
  let drawImageCalls: Array<{ src: string; x: number; y: number; w: number; h: number }>;
  let fillStyleRects: Array<{ fillStyle: string; x: number; y: number; w: number; h: number }>;

  beforeEach(() => {
    fillTextCalls = [];
    drawImageCalls = [];
    fillStyleRects = [];

    const mockGrad = { addColorStop: vi.fn() };
    let currentFillStyle = '';

    const mockCtx = {
      createLinearGradient: () => mockGrad,
      createRadialGradient: () => mockGrad,
      get fillStyle() {
        return currentFillStyle;
      },
      set fillStyle(val: any) {
        currentFillStyle = typeof val === 'string' ? val : 'gradient';
      },
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      fillRect: (x: number, y: number, w: number, h: number) => {
        fillStyleRects.push({ fillStyle: currentFillStyle, x, y, w, h });
      },
      strokeRect: vi.fn(),
      fillText: (text: string, x: number, y: number) => {
        fillTextCalls.push({ text: String(text), x, y });
      },
      measureText: (text: string) => ({ width: String(text).length * 18 }),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      roundRect: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      drawImage: (image: any, x: number, y: number, w: number, h: number) => {
        drawImageCalls.push({ src: String(image?.src || ''), x, y, w, h });
      },
    };

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx as any);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,ok');

    class FakeImage {
      crossOrigin = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = '';
      get src() {
        return this._src;
      }
      set src(value: string) {
        this._src = value;
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }

    vi.stubGlobal('Image', FakeImage);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('desenha a logotipo oficial e 3facil.com no rodapé sem cobrir foto ou preço, mantendo dados da loja', async () => {
    const item = sampleItems[0];
    render(
      <StoryCardGeneratorModal
        isOpen={true}
        onClose={() => {}}
        item={item}
        store={baseStore}
      />
    );

    await waitFor(() => {
      expect(drawImageCalls.length).toBe(2);
    });

    // Foto do anúncio continua no lugar (240..1160)
    const itemPhotoCall = drawImageCalls.find((c) => c.src === item.images[0]);
    expect(itemPhotoCall).toEqual({ src: item.images[0], x: 80, y: 240, w: 920, h: 920 });

    // Logotipo oficial da plataforma no rodapé (abaixo do bloco de preço e CTA, sem cobrir nada)
    const logoCall = drawImageCalls.find((c) => c.src === BRAND_LOGO_SRC);
    expect(logoCall).toBeTruthy();
    expect(logoCall!.y).toBeGreaterThan(1760);
    expect(logoCall!.y + logoCall!.h).toBeLessThan(1900);

    // Texto 3facil.com e endereço da loja presentes e legíveis no rodapé
    const brandLabel = fillTextCalls.find((c) => c.text === '3facil.com');
    const storeSlugLabel = fillTextCalls.find((c) => c.text === `3facil.com/${baseStore.slug}`);
    expect(brandLabel).toBeTruthy();
    expect(brandLabel!.y).toBeGreaterThan(1760);
    expect(storeSlugLabel).toBeTruthy();
    expect(storeSlugLabel!.y).toBeGreaterThan(brandLabel!.y);

    // Dados da loja, título e preço continuam intactos
    expect(fillTextCalls.some((c) => c.text === baseStore.name.toUpperCase())).toBe(true);
    expect(fillTextCalls.some((c) => c.text === baseStore.slogan)).toBe(true);
    expect(fillTextCalls.some((c) => c.text.includes('Toyota Corolla'))).toBe(true);
    expect(fillTextCalls.some((c) => c.text.includes('145.000'))).toBe(true);
  });

  it('funciona para todos os 4 segmentos aplicando a cor correspondente no detalhe discreto do rodapé', async () => {
    const expectedColors: Record<StoreItem['itemType'], string> = {
      veiculo: '#ef4444',
      imovel: '#10b981',
      produto: '#3b82f6',
      servico: '#8b5cf6',
    };

    for (const item of sampleItems) {
      fillTextCalls = [];
      drawImageCalls = [];
      fillStyleRects = [];

      const { unmount } = render(
        <StoryCardGeneratorModal
          isOpen={true}
          onClose={() => {}}
          item={item}
          store={baseStore}
        />
      );

      await waitFor(() => {
        expect(drawImageCalls.some((c) => c.src === BRAND_LOGO_SRC)).toBe(true);
      });

      expect(fillTextCalls.some((c) => c.text === '3facil.com')).toBe(true);
      expect(
        fillStyleRects.some(
          (r) => r.y === 1765 && r.fillStyle === expectedColors[item.itemType]
        )
      ).toBe(true);

      unmount();
    }
  });
});
