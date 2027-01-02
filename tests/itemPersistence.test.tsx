// @vitest-environment jsdom
import React from 'react';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { createApp } from '../src/server/app.js';
import { diskStorage } from '../server/diskStorage.js';
import { generateToken } from '../server/authService.js';
import { reconcileItems } from '../src/server/utils/itemReconciliation.js';
import { createItemSchema } from '../src/server/validation/schemas.js';
import { ItemFormModal } from '../src/components/admin/ItemFormModal';
import { StoreItem, StoreProfile } from '../src/types/store';

const mockAddItem = vi.fn();
const mockUpdateItem = vi.fn();

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    theme: 'light',
    currentStoreItems: [],
    addItem: mockAddItem,
    updateItem: mockUpdateItem,
  }),
}));

const app = createApp();
const runId = Date.now().toString(36);
const silvaStoreId = `silva-persist-${runId}`;
const silvaSlug = `silva-imoveis-${runId}`;
const silvaItemId = `silva-apt-${runId}`;

function makeSilvaStore(): StoreProfile {
  return {
    id: silvaStoreId,
    slug: silvaSlug,
    type: 'imovel',
    name: 'Silva Imóveis',
    slogan: '',
    description: 'Imóveis em Belém',
    themeColor: '#10b981',
    phone: '91999990000',
    whatsapp: '91999990000',
    email: `silva-${runId}@teste.com`,
    city: 'Belém',
    state: 'PA',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Silva',
    ownerEmail: `silva-${runId}@teste.com`,
    ownerPhone: '91999990000',
    plan: 'starter',
    monthlyFee: 30,
    subscriptionStatus: 'trial',
    nextDueDate: '2027-03-26',
    isPublished: true,
    createdAt: new Date().toISOString(),
  };
}

describe('Persistência de anúncios (regressão loja Silva)', () => {
  const createdItemIds: string[] = [];

  beforeEach(() => {
    mockAddItem.mockReset();
    mockUpdateItem.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('publica apartamento de aluguel (2q, 80m², R$ 2.500,00, Belém) e ele permanece após re-bootstrap e nova instância do servidor (deploy/sync)', async () => {
    const store = makeSilvaStore();
    diskStorage.saveStore(store);

    const token = generateToken({
      sub: `user-${silvaStoreId}`,
      role: 'lojista',
      storeId: store.id,
    });

    const payload = {
      id: silvaItemId,
      storeId: store.id,
      itemType: 'imovel',
      title: 'Apartamento 2 Quartos no Centro de Belém',
      description: 'Apartamento 80 m², próximo a serviços.',
      propertyType: 'apartamento',
      transactionType: 'aluguel',
      price: 2500,
      areaUtil: 80,
      bedrooms: 2,
      bathrooms: 1,
      garageSpots: 1,
      neighborhood: 'Centro',
      city: 'Belém',
      state: 'PA',
      images: ['/uploads/foto-apt-silva-1.webp'],
      featured: false,
      status: 'disponivel',
    };

    const createRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.item.transactionType).toBe('aluguel');
    expect(createRes.body.item.price).toBe(2500);
    expect(createRes.body.item.updatedAt).toBeTruthy();
    createdItemIds.push(silvaItemId);

    // Simula novo deploy / restart / sincronização criando uma nova instância Express do app
    const restartedApp = createApp();

    // 1) Painel do lojista (/api/bootstrap autenticado)
    const panelRes = await request(restartedApp)
      .get('/api/bootstrap')
      .set('Authorization', `Bearer ${token}`);

    expect(panelRes.status).toBe(200);
    const panelItem = panelRes.body.items.find((i: StoreItem) => i.id === silvaItemId);
    expect(panelItem).toBeTruthy();
    expect(panelItem.price).toBe(2500);
    expect(panelItem.transactionType).toBe('aluguel');
    expect(panelItem.areaUtil).toBe(80);
    expect(panelItem.bedrooms).toBe(2);

    // 2) Vitrine pública (/api/public/store-by-slug/:slug)
    const storefrontRes = await request(restartedApp).get(`/api/public/store-by-slug/${silvaSlug}`);
    expect(storefrontRes.status).toBe(200);
    const publicItem = storefrontRes.body.items.find((i: StoreItem) => i.id === silvaItemId);
    expect(publicItem).toBeTruthy();
    expect(publicItem.price).toBe(2500);
    expect(publicItem.images).toEqual(['/uploads/foto-apt-silva-1.webp']);

    // Limpeza apenas dos registros sintéticos deste teste
    diskStorage.deleteItem(silvaItemId);
    diskStorage.deleteStore(silvaStoreId);
  });

  it('valida todos os status e condições reais do site no createItemSchema', () => {
    const base = {
      storeId: 'store-1',
      title: 'Item Válido',
      itemType: 'imovel',
      price: 2500,
    };
    for (const status of ['disponivel', 'vendido', 'reservado', 'alugado', 'ativo', 'esgotado', 'pausado', 'inativo']) {
      expect(createItemSchema.safeParse({ ...base, status }).success).toBe(true);
    }
    expect(createItemSchema.safeParse({ ...base, itemType: 'imovel', transactionType: 'aluguel' }).success).toBe(true);
    expect(createItemSchema.safeParse({ ...base, itemType: 'produto', condition: 'reembalado' }).success).toBe(true);
  });

  it('reconcileItems resolve divergência disco x PostgreSQL a favor do registro mais recente e preserva item só em disco com log', () => {
    const warn = vi.fn();
    const pgItems = [
      {
        id: 'item-1',
        storeId: 's1',
        title: 'Versão Antiga PG',
        itemType: 'imovel',
        price: 2000,
        images: [],
        featured: false,
        description: '',
        status: 'disponivel',
        propertyType: 'apartamento',
        transactionType: 'aluguel',
        areaUtil: 80,
        bedrooms: 2,
        suites: 0,
        bathrooms: 1,
        garageSpots: 1,
        neighborhood: 'Centro',
        city: 'Belém',
        state: 'PA',
        amenities: [],
        createdAt: '2026-12-26T10:00:00.000Z',
        updatedAt: '2026-12-26T10:00:00.000Z',
      },
      {
        id: 'item-2',
        storeId: 's1',
        title: 'Versão Nova PG',
        itemType: 'imovel',
        price: 3000,
        images: [],
        featured: false,
        description: '',
        status: 'disponivel',
        propertyType: 'apartamento',
        transactionType: 'aluguel',
        areaUtil: 90,
        bedrooms: 3,
        suites: 1,
        bathrooms: 2,
        garageSpots: 1,
        neighborhood: 'Nazaré',
        city: 'Belém',
        state: 'PA',
        amenities: [],
        createdAt: '2026-12-26T10:00:00.000Z',
        updatedAt: '2026-12-26T15:00:00.000Z',
      },
    ] as StoreItem[];

    const diskItems = [
      {
        ...pgItems[0],
        title: 'Versão Mais Recente Disco',
        price: 2500,
        updatedAt: '2026-12-26T14:00:00.000Z',
      },
      {
        ...pgItems[1],
        title: 'Versão Antiga Disco',
        price: 2800,
        updatedAt: '2026-12-26T11:00:00.000Z',
      },
      {
        ...pgItems[0],
        id: 'item-only-disk',
        title: 'Apto Só em Disco',
        updatedAt: '2026-12-26T16:00:00.000Z',
      },
    ] as StoreItem[];

    const merged = reconcileItems(pgItems, diskItems, { context: 'TestSync', logger: { warn, info: vi.fn() } });
    expect(merged.find((i) => i.id === 'item-1')?.price).toBe(2500);
    expect(merged.find((i) => i.id === 'item-2')?.price).toBe(3000);
    expect(merged.find((i) => i.id === 'item-only-disk')?.title).toBe('Apto Só em Disco');
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('ItemFormModal NÃO fecha nem mostra sucesso se o servidor recusar a gravação', async () => {
    const onClose = vi.fn();
    const onItemSaved = vi.fn();
    mockAddItem.mockResolvedValueOnce({
      success: false,
      error: 'Erro de validação no servidor: campo inválido.',
    });

    render(
      <ItemFormModal
        isOpen={true}
        onClose={onClose}
        itemToEdit={null}
        store={makeSilvaStore()}
        onItemSaved={onItemSaved}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Aluguel/i }));
    const neighborhoodInput = document.querySelector(
      'input[list="item-form-neighborhood-suggestions"]'
    ) as HTMLInputElement;
    fireEvent.change(neighborhoodInput, { target: { value: 'Batista Campos' } });
    const rentInput = screen.getByPlaceholderText('Ex: 2.500,00');
    fireEvent.change(rentInput, { target: { value: '2.500,00' } });
    fireEvent.submit(rentInput.closest('form')!);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Erro de validação no servidor');
    });

    expect(onItemSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect((rentInput as HTMLInputElement).value).toBe('2.500');
  });

  it('mantém database_storage fora do Git e da imagem Docker para que deploys nunca sobrescrevam dados reais', () => {
    const gitignore = fs.readFileSync(path.join(process.cwd(), '.gitignore'), 'utf8');
    const dockerignore = fs.readFileSync(path.join(process.cwd(), '.dockerignore'), 'utf8');
    expect(gitignore).toMatch(/^database_storage\/$/m);
    expect(dockerignore).toMatch(/^database_storage$/m);
  });
});
