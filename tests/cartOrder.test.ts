import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app.js';
import { diskStorage } from '../server/diskStorage.js';
import { generateToken, hashPassword } from '../server/authService.js';

const app = createApp();

let lojistaProdToken: string;

describe('API de Carrinho Multi-Item para Lojas de Produtos (/api/leads)', () => {
  beforeAll(async () => {
    const hashedPw = await hashPassword('password123');

    diskStorage.saveAccount({
      id: 'user-prod-cart',
      email: 'lojista-prod-cart@teste.com',
      password_hash: hashedPw,
      role: 'lojista',
      loja_id: 'store-prod-cart',
      failed_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString(),
    });

    diskStorage.saveStore({
      id: 'store-prod-cart',
      name: 'Empório Tech Cart',
      slug: 'emporio_tech_cart',
      type: 'produto',
      isPublished: true,
      whatsapp: '11988887777',
      email: 'vendas@emporiotech.com',
      city: 'São Paulo',
      state: 'SP',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
    } as any);

    diskStorage.saveStore({
      id: 'store-prod-other',
      name: 'Outra Loja Produtos',
      slug: 'outra_loja_produtos',
      type: 'produto',
      isPublished: true,
      whatsapp: '11977776666',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
    } as any);

    diskStorage.saveStore({
      id: 'store-auto-cart',
      name: 'Garagem Motors Cart',
      slug: 'garagem_motors_cart',
      type: 'veiculo',
      isPublished: true,
      whatsapp: '11966665555',
      monthlyFee: 50,
      subscriptionStatus: 'ativo',
    } as any);

    diskStorage.saveItem({
      id: 'prod-item-1',
      storeId: 'store-prod-cart',
      itemType: 'produto',
      title: 'Teclado Mecânico RGB',
      price: 100,
      description: 'Teclado switch blue',
      category: 'Periféricos',
      status: 'disponivel',
      inStock: true,
      images: [],
    } as any);

    diskStorage.saveItem({
      id: 'prod-item-2',
      storeId: 'store-prod-cart',
      itemType: 'produto',
      title: 'Mouse Sem Fio Pro',
      price: 120,
      promotionalPrice: 79.9,
      description: 'Mouse ergonômico',
      category: 'Periféricos',
      status: 'disponivel',
      inStock: true,
      images: [],
    } as any);

    diskStorage.saveItem({
      id: 'prod-item-esgotado',
      storeId: 'store-prod-cart',
      itemType: 'produto',
      title: 'Webcam 4K Limitada',
      price: 350,
      description: 'Edição limitada',
      category: 'Vídeo',
      status: 'esgotado',
      inStock: false,
      images: [],
    } as any);

    diskStorage.saveItem({
      id: 'prod-item-other-store',
      storeId: 'store-prod-other',
      itemType: 'produto',
      title: 'Cabo HDMI Outro Fornecedor',
      price: 45,
      description: 'Cabo 2m',
      category: 'Cabos',
      status: 'disponivel',
      inStock: true,
      images: [],
    } as any);

    diskStorage.saveItem({
      id: 'auto-item-1',
      storeId: 'store-auto-cart',
      itemType: 'veiculo',
      title: 'Sedan Executivo 2.0',
      price: 95000,
      brand: 'Toyota',
      model: 'Corolla',
      yearFab: 2022,
      yearModel: 2022,
      mileage: 30000,
      fuel: 'flex',
      transmission: 'automatico',
      color: 'Prata',
      status: 'disponivel',
      images: [],
    } as any);

    lojistaProdToken = generateToken({
      sub: 'user-prod-cart',
      role: 'lojista',
      storeId: 'store-prod-cart',
    });
  });

  it('recalcula o total autoritativo no servidor usando promotionalPrice e registra mensagem no inbox do CRM', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-prod-cart',
        itemId: 'geral',
        itemType: 'produto',
        // Valores manipulados propositalmente pelo cliente — devem ser ignorados pelo servidor
        itemPrice: 1,
        proposalValue: 1,
        quantity: 1,
        clientName: 'Ana Paula Souza',
        clientPhone: '11991234567',
        clientEmail: 'ana@cliente.com',
        clientMessage: 'Entregar na portaria',
        paymentMethod: 'pix',
        orderType: 'entrega',
        deliveryAddress: 'Av. Paulista, 1000, Bairro Bela Vista - São Paulo',
        cartItems: [
          { itemId: 'prod-item-1', quantity: 2, notes: 'Switch azul' },
          { itemId: 'prod-item-2', quantity: 3 },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const lead = res.body.lead;
    // 2 * 100 + 3 * 79.90 = 200 + 239.70 = 439.70
    expect(lead.itemPrice).toBe(439.7);
    expect(lead.proposalValue).toBe(439.7);
    expect(lead.quantity).toBe(5);
    expect(lead.orderType).toBe('entrega');
    expect(lead.deliveryAddress).toBe('Av. Paulista, 1000, Bairro Bela Vista - São Paulo');
    expect(lead.cartItems).toHaveLength(2);
    expect(lead.cartItems[0]).toMatchObject({
      itemId: 'prod-item-1',
      title: 'Teclado Mecânico RGB',
      quantity: 2,
      unitPrice: 100,
      notes: 'Switch azul',
    });
    expect(lead.cartItems[1]).toMatchObject({
      itemId: 'prod-item-2',
      title: 'Mouse Sem Fio Pro',
      quantity: 3,
      unitPrice: 79.9,
    });
    expect(lead.clientMessage).toContain('ITENS DO PEDIDO:');
    expect(lead.clientMessage).toContain('2x Teclado Mecânico RGB');
    expect(lead.clientMessage).toContain('3x Mouse Sem Fio Pro');
    expect(lead.clientMessage).toContain('Observações do cliente: Entregar na portaria');

    // Verifica que a mensagem inicial foi gravada no histórico do CRM
    const msgRes = await request(app)
      .get(`/api/leads/${lead.id}/messages`)
      .set('Authorization', `Bearer ${lojistaProdToken}`);

    expect(msgRes.status).toBe(200);
    expect(msgRes.body.messages.length).toBeGreaterThanOrEqual(1);
    expect(msgRes.body.messages[0].content).toContain('2x Teclado Mecânico RGB');
  });

  it('aceita pedido de retirada na loja e limpa eventual deliveryAddress enviado', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-prod-cart',
        itemType: 'produto',
        clientName: 'Carlos Eduardo',
        clientPhone: '11992223333',
        paymentMethod: 'cartao_entrega',
        orderType: 'retirada',
        deliveryAddress: 'Endereço ignorado',
        cartItems: [{ itemId: 'prod-item-1', quantity: 1 }],
      });

    expect(res.status).toBe(201);
    expect(res.body.lead.orderType).toBe('retirada');
    expect(res.body.lead.deliveryAddress).toBeUndefined();
    expect(res.body.lead.itemId).toBe('prod-item-1');
    expect(res.body.lead.proposalValue).toBe(100);
  });

  it('rejeita pedido de entrega sem endereço completo com status 400', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-prod-cart',
        itemType: 'produto',
        clientName: 'Marcos Lima',
        clientPhone: '11993334444',
        paymentMethod: 'pix',
        orderType: 'entrega',
        deliveryAddress: 'Rua',
        cartItems: [{ itemId: 'prod-item-1', quantity: 1 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.error?.message).toContain('endereço completo');
  });

  it('rejeita itens pertencentes a outra loja com status 400', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-prod-cart',
        itemType: 'produto',
        clientName: 'Joana Silva',
        clientPhone: '11994445555',
        paymentMethod: 'pix',
        orderType: 'retirada',
        cartItems: [{ itemId: 'prod-item-other-store', quantity: 1 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.error?.message).toContain('não pertencem à loja');
  });

  it('rejeita carrinho enviado para loja que não é do perfil produto', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-auto-cart',
        itemType: 'veiculo',
        clientName: 'Pedro Costa',
        clientPhone: '11995556666',
        paymentMethod: 'pix',
        orderType: 'retirada',
        cartItems: [{ itemId: 'auto-item-1', quantity: 1 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.error?.message).toContain('exclusivo para lojas do perfil de produtos');
  });

  it('rejeita produto esgotado / indisponível no carrinho com status 400', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-prod-cart',
        itemType: 'produto',
        clientName: 'Fernanda Alves',
        clientPhone: '11996667777',
        paymentMethod: 'pix',
        orderType: 'retirada',
        cartItems: [{ itemId: 'prod-item-esgotado', quantity: 1 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.error?.message).toContain('não está disponível');
  });
});
