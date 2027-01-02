// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import request from 'supertest';
import { createApp } from '../src/server/app.js';
import { generateToken, hashPassword } from '../server/authService.js';
import { diskStorage } from '../server/diskStorage.js';
import { createItemSchema } from '../src/server/validation/schemas.js';
import { sanitizeUserErrorMessage, translateZodIssueToPtBr } from '../src/utils/friendlyErrors';
import { apiService } from '../src/services/apiService';
import type { StoreItem, StoreProfile } from '../src/types/store';

const mockAddItem = vi.fn();
const mockUpdateItem = vi.fn();

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    addItem: mockAddItem,
    updateItem: mockUpdateItem,
    currentStoreItems: [],
    theme: 'light',
  }),
}));

import { ItemFormModal } from '../src/components/admin/ItemFormModal';

const TEST_STORE_ID = 'store-test-servico-fix';
const TEST_STORE_SLUG = 'loja-teste-servico-fix';
const TEST_ACCOUNT_ID = 'user-test-servico-fix';
const createdItemIds: string[] = [];

const app = createApp();
let serviceToken: string;

function makeServiceStore(typeOverride: string = 'servico'): StoreProfile {
  return {
    id: TEST_STORE_ID,
    name: 'Studio Teste Serviços',
    slug: TEST_STORE_SLUG,
    type: typeOverride as any,
    slogan: 'Serviços com qualidade',
    description: 'Teste automatizado',
    logoUrl: '',
    bannerUrl: '',
    themeColor: '#7c3aed',
    whatsapp: '91999990099',
    phone: '91999990099',
    email: 'servicos-test@3facil.com',
    address: 'Belém',
    city: 'Belém',
    state: 'PA',
    plan: 'pro',
    planName: 'Pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    isPublished: true,
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    createdAt: new Date().toISOString(),
  } as StoreProfile;
}

describe('Publicação de anúncio de serviço e mensagens amigáveis', () => {
  const originalStores = diskStorage.getStores();
  const originalAccounts = diskStorage.getAccounts();
  const originalItems = diskStorage.getItems();

  beforeAll(async () => {
    const passwordHash = await hashPassword('senha12345');
    diskStorage.saveAccount({
      id: TEST_ACCOUNT_ID,
      email: 'lojista-servico-fix@teste.com',
      password_hash: passwordHash,
      role: 'lojista',
      loja_id: TEST_STORE_ID,
      failed_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString(),
    });
    diskStorage.saveStore({
      id: TEST_STORE_ID,
      name: 'Studio Teste Serviços',
      slug: TEST_STORE_SLUG,
      type: 'servico',
      isPublished: true,
      whatsapp: '91999990099',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
    } as any);
    serviceToken = generateToken({
      sub: TEST_ACCOUNT_ID,
      role: 'lojista',
      storeId: TEST_STORE_ID,
    });
  });

  afterAll(() => {
    // Remove registros sintéticos criados por este teste sem alterar dados reais
    for (const id of createdItemIds) {
      if (!originalItems.some((i) => i.id === id)) {
        diskStorage.deleteItem(id);
      }
    }
    if (!originalStores.some((s) => s.id === TEST_STORE_ID)) {
      diskStorage.deleteStore(TEST_STORE_ID);
    }
    if (!originalAccounts.some((a) => a.id === TEST_ACCOUNT_ID)) {
      diskStorage.saveAccounts(diskStorage.getAccounts().filter((a) => a.id !== TEST_ACCOUNT_ID));
    }
  });

  beforeEach(() => {
    mockAddItem.mockReset();
    mockUpdateItem.mockReset();
    mockAddItem.mockImplementation(async (item: any) => ({
      success: true,
      item: {
        ...item,
        id: 'srv-ok-1',
        storeId: TEST_STORE_ID,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    }));
    mockUpdateItem.mockImplementation(async (item: any) => ({
      success: true,
      item,
    }));
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('1. Backend e validação (schemas, rotas e catálogo público)', () => {
    it.each(['servico', 'servicos', 'serviço', 'Serviços', 'service'])(
      'aceita anúncio de serviço válido com itemType="%s", preço nulo/sob consulta e campos extras nulos',
      async (variant) => {
        const res = await request(app)
          .post('/api/items')
          .set('Authorization', `Bearer ${serviceToken}`)
          .send({
            storeId: TEST_STORE_ID,
            title: `Consultoria (${variant})`,
            itemType: variant,
            price: null,
            priceType: 'sob_consulta',
            category: 'Consultoria',
            description: 'Atendimento personalizado.',
            estimatedDuration: null,
            includedItems: null,
            sku: null,
            brand: null,
            yearFab: null,
            promotionalPrice: null,
            fipePrice: null,
            condoFee: null,
            iptu: null,
            images: null,
          });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.item.itemType).toBe('servico');
        expect(res.body.item.price).toBe(0);
        expect(res.body.item.priceType).toBe('sob_consulta');
        expect(res.body.item.status).toBe('ativo');
        createdItemIds.push(res.body.item.id);

        // Confirma que aparece no catálogo público da loja
        const pubRes = await request(app).get(`/api/public/store-by-slug/${TEST_STORE_SLUG}`);
        expect(pubRes.status).toBe(200);
        const found = (pubRes.body.items || []).find((i: any) => i.id === res.body.item.id);
        expect(found).toBeTruthy();
        expect(found.title).toBe(`Consultoria (${variant})`);
      }
    );

    it('permite atualizar anúncio de serviço via PUT /api/items/:id mesmo com campos nulos residuais', async () => {
      const createRes = await request(app)
        .post('/api/items')
        .set('Authorization', `Bearer ${serviceToken}`)
        .send({
          storeId: TEST_STORE_ID,
          title: 'Manutenção Elétrica Inicial',
          itemType: 'servico',
          price: 180,
          priceType: 'a_partir_de',
          category: 'Manutenção & Reparos',
        });
      expect(createRes.status).toBe(201);
      const id = createRes.body.item.id;
      createdItemIds.push(id);

      const updateRes = await request(app)
        .put(`/api/items/${id}`)
        .set('Authorization', `Bearer ${serviceToken}`)
        .send({
          storeId: TEST_STORE_ID,
          title: 'Manutenção Elétrica Atualizada',
          itemType: 'serviço',
          price: '250,50',
          priceType: null,
          estimatedDuration: null,
          includedItems: ['Visita técnica', 'Garantia de 90 dias'],
          sku: null,
          brand: null,
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.success).toBe(true);
      expect(updateRes.body.item.itemType).toBe('servico');
      expect(updateRes.body.item.price).toBe(250.5);
      expect(updateRes.body.item.title).toBe('Manutenção Elétrica Atualizada');
    });

    it('rejeita tipo inválido e preço negativo em português simples, sem inglês nem termos técnicos', async () => {
      const badTypeRes = await request(app)
        .post('/api/items')
        .set('Authorization', `Bearer ${serviceToken}`)
        .send({
          storeId: TEST_STORE_ID,
          title: 'Anúncio Estranho',
          itemType: 'alienigena',
          price: 100,
        });

      expect(badTypeRes.status).toBe(400);
      expect(badTypeRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(badTypeRes.body.error.message).not.toMatch(/invalid|null|enum|itemType|storeId|expected|received/i);
      expect(badTypeRes.body.error.message).toMatch(/tipo do anúncio/i);

      const negPriceRes = await request(app)
        .post('/api/items')
        .set('Authorization', `Bearer ${serviceToken}`)
        .send({
          storeId: TEST_STORE_ID,
          title: 'Serviço Negativo',
          itemType: 'servico',
          price: -50,
        });

      expect(negPriceRes.status).toBe(400);
      expect(negPriceRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(negPriceRes.body.error.message).not.toMatch(/invalid|null|expected|received/i);
      expect(negPriceRes.body.error.message).toMatch(/preço válido|negativo/i);
    });

    it('mantém produto, veículo e imóvel funcionando normalmente no schema', () => {
      expect(
        createItemSchema.safeParse({
          storeId: TEST_STORE_ID,
          title: 'Camiseta Algodão',
          itemType: 'produto',
          price: 79.9,
        }).success
      ).toBe(true);
      expect(
        createItemSchema.safeParse({
          storeId: TEST_STORE_ID,
          title: 'Toyota Corolla 2.0',
          itemType: 'veiculo',
          price: 98000,
        }).success
      ).toBe(true);
      expect(
        createItemSchema.safeParse({
          storeId: TEST_STORE_ID,
          title: 'Apartamento 2 Quartos',
          itemType: 'imovel',
          price: 350000,
        }).success
      ).toBe(true);
    });
  });

  describe('2. Sanitização de erros técnicos', () => {
    it('traduz erros técnicos/em inglês para português simples', () => {
      expect(
        translateZodIssueToPtBr({
          path: ['estimatedDuration'],
          message: 'Invalid input: expected string, received null',
        })
      ).not.toMatch(/invalid|expected|received|null|estimatedDuration/i);

      expect(
        sanitizeUserErrorMessage('Invalid option: expected one of "fixo"|"a_partir"|"sob_consulta"', {
          context: 'save_item',
        })
      ).not.toMatch(/invalid|option|expected/i);

      expect(
        sanitizeUserErrorMessage('Failed to fetch', { status: 0, context: 'save_item' })
      ).toMatch(/conectar ao servidor|internet/i);

      expect(
        sanitizeUserErrorMessage('Internal Server Error', { status: 500, context: 'save_item' })
      ).not.toMatch(/HTTP 500|Internal Server Error/i);
    });

    it('apiService.saveItemChecked nunca expõe mensagem técnica ou HTTP cru ao componente', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Invalid input: expected string, received null',
                details: [
                  {
                    field: 'priceType',
                    message: 'Invalid option: expected one of "fixo"|"sob_consulta"',
                  },
                ],
              },
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          )
        )
      );

      const res = await apiService.saveItemChecked({
        id: 'tmp',
        storeId: TEST_STORE_ID,
        itemType: 'servico',
        title: 'Teste',
        price: 0,
        description: '',
        images: [],
        featured: false,
        status: 'ativo',
        category: 'Geral',
        priceType: 'sob_consulta',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as StoreItem);

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/tipo de preço/i);
      expect(res.error).not.toMatch(/invalid|expected|received|null|priceType|HTTP 400/i);
    });
  });

  describe('3. Formulário ItemFormModal (serviços, validação e confirmação do servidor)', () => {
    it('mostra aviso amigável e destaca título quando faltar título no serviço, sem chamar o servidor', async () => {
      render(
        <ItemFormModal isOpen={true} onClose={vi.fn()} itemToEdit={null} store={makeServiceStore()} />
      );

      const titleInput = screen.getByLabelText(/Título do Anúncio/i);
      fireEvent.submit(titleInput.closest('form')!);

      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toBe('Falta preencher o título do anúncio.');
      });
      expect(titleInput.getAttribute('aria-invalid')).toBe('true');
      expect(mockAddItem).not.toHaveBeenCalled();
    });

    it('exige valor ou Sob Consulta quando tipo de preço não é Sob Consulta', async () => {
      render(
        <ItemFormModal isOpen={true} onClose={vi.fn()} itemToEdit={null} store={makeServiceStore()} />
      );

      fireEvent.change(screen.getByLabelText(/Título do Anúncio/i), {
        target: { value: 'Reforma de Banheiro' },
      });
      fireEvent.submit(screen.getByLabelText(/Título do Anúncio/i).closest('form')!);

      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toContain(
          "Informe o valor do serviço ou mude o tipo de preço para 'Sob Consulta'."
        );
      });
      expect(mockAddItem).not.toHaveBeenCalled();
    });

    it('publica serviço Sob Consulta sem preço mesmo com store.type="serviços"', async () => {
      const onClose = vi.fn();
      const onItemSaved = vi.fn();
      render(
        <ItemFormModal
          isOpen={true}
          onClose={onClose}
          itemToEdit={null}
          store={makeServiceStore('serviços')}
          onItemSaved={onItemSaved}
        />
      );

      fireEvent.change(screen.getByLabelText(/Título do Anúncio/i), {
        target: { value: 'Consultoria Arquitetônica' },
      });
      fireEvent.change(screen.getByLabelText(/Tipo de Preço/i), {
        target: { value: 'sob_consulta' },
      });
      fireEvent.submit(screen.getByLabelText(/Título do Anúncio/i).closest('form')!);

      await waitFor(() => expect(mockAddItem).toHaveBeenCalledTimes(1));
      expect(mockAddItem.mock.calls[0][0]).toMatchObject({
        itemType: 'servico',
        title: 'Consultoria Arquitetônica',
        priceType: 'sob_consulta',
        price: 0,
      });
      await waitFor(() => expect(onItemSaved).toHaveBeenCalledTimes(1));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('ao editar serviço com campos nulos residuais, não reenvia lixo de outros segmentos', async () => {
      const itemWithNulls = {
        id: 'srv-edit-1',
        storeId: TEST_STORE_ID,
        itemType: 'servico',
        title: 'Instalação de Ar Condicionado',
        description: 'Split até 18.000 BTUs',
        images: [],
        featured: false,
        status: 'ativo',
        category: 'Manutenção & Reparos',
        price: 350,
        priceType: null,
        estimatedDuration: null,
        includedItems: null,
        sku: null,
        brand: null,
        yearFab: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as unknown as StoreItem;

      render(
        <ItemFormModal
          isOpen={true}
          onClose={vi.fn()}
          itemToEdit={itemWithNulls}
          store={makeServiceStore()}
        />
      );

      fireEvent.submit(screen.getByLabelText(/Título do Anúncio/i).closest('form')!);

      await waitFor(() => expect(mockUpdateItem).toHaveBeenCalledTimes(1));
      const payload = mockUpdateItem.mock.calls[0][0];
      expect(payload.itemType).toBe('servico');
      expect(payload.priceType).toBe('a_partir_de');
      expect('sku' in payload).toBe(false);
      expect('brand' in payload).toBe(false);
      expect('yearFab' in payload).toBe(false);
    });

    it('só confirma sucesso após resposta do servidor, bloqueia clique duplo e preserva dados se houver erro técnico', async () => {
      let resolveRequest!: (val: any) => void;
      mockAddItem.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRequest = resolve;
          })
      );

      const onClose = vi.fn();
      const onItemSaved = vi.fn();
      render(
        <ItemFormModal
          isOpen={true}
          onClose={onClose}
          itemToEdit={null}
          store={makeServiceStore()}
          onItemSaved={onItemSaved}
        />
      );

      const titleInput = screen.getByLabelText(/Título do Anúncio/i) as HTMLInputElement;
      fireEvent.change(titleInput, { target: { value: 'Limpeza Pós-Obra' } });
      fireEvent.change(screen.getByLabelText(/Tipo de Preço/i), {
        target: { value: 'sob_consulta' },
      });

      const submitBtn = screen.getByRole('button', { name: /Publicar Anúncio/i });
      fireEvent.click(submitBtn);
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Publicando/i }).hasAttribute('disabled')).toBe(
          true
        );
      });
      expect(mockAddItem).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(onItemSaved).not.toHaveBeenCalled();

      // Servidor responde com erro técnico em inglês — tela NÃO pode mostrar o texto cru e mantém dados
      resolveRequest({
        success: false,
        error: 'Invalid input: expected string, received null',
      });

      await waitFor(() => {
        const alertText = screen.getByRole('alert').textContent || '';
        expect(alertText).toMatch(/Não foi possível salvar o anúncio/i);
        expect(alertText).not.toMatch(/invalid|expected|received|null/i);
      });

      expect(onClose).not.toHaveBeenCalled();
      expect(onItemSaved).not.toHaveBeenCalled();
      expect(titleInput.value).toBe('Limpeza Pós-Obra');
    });
  });
});
