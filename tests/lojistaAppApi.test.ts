import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app.js';
import { generateToken, hashPassword } from '../server/authService.js';
import { diskStorage } from '../server/diskStorage.js';

const app = createApp();

const suffix = Date.now().toString(36);
const storeAId = `app-store-a-${suffix}`;
const storeBId = `app-store-b-${suffix}`;
const userAId = `app-user-a-${suffix}`;
const userBId = `app-user-b-${suffix}`;
const adminId = `app-admin-${suffix}`;

let superAdminToken = '';
let lojistaAToken = '';
let lojistaBToken = '';

afterEach(() => {
  vi.restoreAllMocks();
});

beforeAll(async () => {
  const hashedPw = await hashPassword('PasswordApp123!');

  diskStorage.saveAccount({
    id: adminId,
    email: `app-admin-${suffix}@3facil.com`,
    password_hash: hashedPw,
    role: 'superadmin',
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString(),
  });

  diskStorage.saveAccount({
    id: userAId,
    email: `app-lojista-a-${suffix}@teste.com`,
    password_hash: hashedPw,
    role: 'lojista',
    loja_id: storeAId,
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString(),
  });

  diskStorage.saveAccount({
    id: userBId,
    email: `app-lojista-b-${suffix}@teste.com`,
    password_hash: hashedPw,
    role: 'lojista',
    loja_id: storeBId,
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString(),
  });

  diskStorage.saveStore({
    id: storeAId,
    name: 'App Motors Veículos',
    slug: `app-motors-${suffix}`,
    type: 'veiculo',
    description: 'Loja de veículos para testes do app lojista',
    slogan: 'Seminovos selecionados',
    themeColor: '#dc2626',
    email: `app-lojista-a-${suffix}@teste.com`,
    ownerEmail: `app-lojista-a-${suffix}@teste.com`,
    ownerName: 'Marcos Lojista',
    whatsapp: '11988881111',
    phone: '11988881111',
    city: 'São Paulo',
    state: 'SP',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    isPublished: true,
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    createdAt: new Date().toISOString(),
  } as any);

  diskStorage.saveStore({
    id: storeBId,
    name: 'App Casa Imóveis',
    slug: `app-casa-${suffix}`,
    type: 'imovel',
    description: 'Imobiliária para testes de isolamento',
    slogan: 'Imóveis selecionados',
    themeColor: '#0f766e',
    email: `app-lojista-b-${suffix}@teste.com`,
    ownerEmail: `app-lojista-b-${suffix}@teste.com`,
    ownerName: 'Clara Corretora',
    whatsapp: '11988882222',
    phone: '11988882222',
    city: 'Campinas',
    state: 'SP',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    isPublished: true,
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    createdAt: new Date().toISOString(),
  } as any);

  diskStorage.saveItem({
    id: `item-a1-${suffix}`,
    storeId: storeAId,
    title: 'Honda Civic Touring 2023',
    itemType: 'veiculo',
    price: 145000,
    status: 'disponivel',
    featured: true,
    brand: 'Honda',
    model: 'Civic',
    year: 2023,
    mileage: 18000,
    transmission: 'automatico',
    fuel: 'flex',
    color: 'Preto',
    description: 'Único dono, revisado',
    images: [],
    createdAt: '2026-01-03T10:00:00.000Z',
  } as any);

  diskStorage.saveItem({
    id: `item-a2-${suffix}`,
    storeId: storeAId,
    title: 'Toyota Corolla Altis 2022',
    itemType: 'veiculo',
    price: 132000,
    status: 'disponivel',
    featured: false,
    brand: 'Toyota',
    model: 'Corolla',
    year: 2022,
    mileage: 28000,
    transmission: 'automatico',
    fuel: 'hibrido',
    color: 'Branco',
    description: 'Híbrido completo',
    images: [],
    createdAt: '2026-01-02T10:00:00.000Z',
  } as any);

  diskStorage.saveItem({
    id: `item-a3-${suffix}`,
    storeId: storeAId,
    title: 'Jeep Compass Longitude 2021',
    itemType: 'veiculo',
    price: 118000,
    status: 'inativo',
    featured: false,
    brand: 'Jeep',
    model: 'Compass',
    year: 2021,
    mileage: 45000,
    transmission: 'automatico',
    fuel: 'flex',
    color: 'Cinza',
    description: 'Em preparação',
    images: [],
    createdAt: '2026-01-01T10:00:00.000Z',
  } as any);

  diskStorage.saveItem({
    id: `item-b1-${suffix}`,
    storeId: storeBId,
    title: 'Cobertura Jardim Paulista',
    itemType: 'imovel',
    price: 1850000,
    status: 'disponivel',
    featured: true,
    propertyType: 'apartamento',
    transactionType: 'venda',
    areaUtil: 210,
    bedrooms: 3,
    suites: 3,
    bathrooms: 4,
    garageSpots: 3,
    neighborhood: 'Jardins',
    city: 'São Paulo',
    state: 'SP',
    amenities: [],
    images: [],
    createdAt: '2026-01-04T10:00:00.000Z',
  } as any);

  superAdminToken = generateToken({ sub: adminId, role: 'superadmin' });
  lojistaAToken = generateToken({ sub: userAId, role: 'lojista', storeId: storeAId });
  lojistaBToken = generateToken({ sub: userBId, role: 'lojista', storeId: storeBId });
});

describe('API do App do Lojista (Anúncios, CRM e Mensagens)', () => {
  describe('1. Remoção completa do modelo locadora', () => {
    it('rejeita cadastro público, criação master e criação de anúncio com tipo locadora (400)', async () => {
      const regRes = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '203.0.113.240')
        .send({
          name: 'Locadora Proibida',
          email: `locadora-${suffix}@teste.com`,
          password: 'SenhaSuperForte123!',
          type: 'locadora',
          whatsapp: '11988887777',
        });
      expect(regRes.status).toBe(400);

      const storeRes = await request(app)
        .post('/api/stores')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          name: 'Locadora Master Proibida',
          slug: `locadora-master-${suffix}`,
          type: 'locadora',
          email: `locadora-master-${suffix}@teste.com`,
          whatsapp: '11988887777',
        });
      expect(storeRes.status).toBe(400);

      const itemRes = await request(app)
        .post('/api/items')
        .set('Authorization', `Bearer ${lojistaAToken}`)
        .send({
          storeId: storeAId,
          title: 'Item Locadora Inválido',
          itemType: 'locadora',
          price: 200,
        });
      expect(itemRes.status).toBe(400);
    });
  });

  describe('2. Anúncios Paginados e Isolamento de Loja (GET /api/items)', () => {
    it('pagina anúncios da loja autenticada e aplica filtros q e featured', async () => {
      const page1 = await request(app)
        .get('/api/items?page=1&limit=2')
        .set('Authorization', `Bearer ${lojistaAToken}`);

      expect(page1.status).toBe(200);
      expect(page1.body.success).toBe(true);
      expect(page1.body.items).toHaveLength(2);
      expect(page1.body.total).toBe(3);
      expect(page1.body.totalPages).toBe(2);
      expect(page1.body.items.every((i: any) => i.storeId === storeAId)).toBe(true);

      const filtered = await request(app)
        .get('/api/items?q=Civic&featured=true')
        .set('Authorization', `Bearer ${lojistaAToken}`);

      expect(filtered.status).toBe(200);
      expect(filtered.body.items).toHaveLength(1);
      expect(filtered.body.items[0].id).toBe(`item-a1-${suffix}`);
    });

    it('bloqueia acesso a anúncios de outra loja com 403 e retorna detalhe do próprio item', async () => {
      const otherList = await request(app)
        .get(`/api/items?storeId=${encodeURIComponent(storeBId)}`)
        .set('Authorization', `Bearer ${lojistaAToken}`);
      expect(otherList.status).toBe(403);

      const otherItem = await request(app)
        .get(`/api/items/item-b1-${suffix}`)
        .set('Authorization', `Bearer ${lojistaAToken}`);
      expect(otherItem.status).toBe(403);

      const ownItem = await request(app)
        .get(`/api/items/item-a1-${suffix}`)
        .set('Authorization', `Bearer ${lojistaAToken}`);
      expect(ownItem.status).toBe(200);
      expect(ownItem.body.item.title).toBe('Honda Civic Touring 2023');
    });
  });

  describe('3. Fluxo Completo de Leads, Mensagens, Inbox e Dashboard do Lojista', () => {
    let createdLeadId = '';
    let secondLeadId = '';

    it('cria lead com paymentMethod troca_veiculo e semente de mensagem não lida, aparecendo no dashboard e inbox', async () => {
      const postLead = await request(app)
        .post('/api/leads')
        .send({
          storeId: storeAId,
          itemId: `item-a1-${suffix}`,
          itemTitle: 'Honda Civic Touring 2023',
          itemType: 'veiculo',
          itemPrice: 145000,
          proposalValue: 140000,
          paymentMethod: 'troca_veiculo',
          clientName: 'Rafael Interessado',
          clientPhone: '11977776666',
          clientEmail: 'rafael@cliente.com',
          clientMessage: 'Aceita meu Corolla 2020 na troca?',
          leadOrigin: 'proposta',
        });

      expect(postLead.status).toBe(201);
      expect(postLead.body.success).toBe(true);
      createdLeadId = postLead.body.lead.id;

      // Dashboard consolidado do lojista
      const dashRes = await request(app)
        .get('/api/app/lojista/dashboard')
        .set('Authorization', `Bearer ${lojistaAToken}`);

      expect(dashRes.status).toBe(200);
      expect(dashRes.body.success).toBe(true);
      expect(dashRes.body.store.id).toBe(storeAId);
      expect(dashRes.body.store.type).toBe('veiculo');
      expect(dashRes.body.itemsStats).toEqual({
        total: 3,
        active: 2,
        featured: 1,
      });
      expect(dashRes.body.crmStats.total).toBeGreaterThanOrEqual(1);
      expect(dashRes.body.crmStats.unreadLeads).toBeGreaterThanOrEqual(1);
      expect(dashRes.body.crmStats.unreadMessages).toBeGreaterThanOrEqual(1);

      // Inbox não lidos
      const inboxRes = await request(app)
        .get('/api/app/lojista/inbox?unreadOnly=true')
        .set('Authorization', `Bearer ${lojistaAToken}`);

      expect(inboxRes.status).toBe(200);
      expect(inboxRes.body.success).toBe(true);
      const itemInbox = inboxRes.body.items.find((c: any) => c.id === createdLeadId);
      expect(itemInbox).toBeDefined();
      expect(itemInbox.unreadCount).toBe(1);
      expect(itemInbox.lastMessagePreview).toContain('Corolla 2020');
    });

    it('mantém GET /api/leads em array sem paginação e retorna envelope paginado com ?paginated=true', async () => {
      const legacyRes = await request(app)
        .get('/api/leads')
        .set('Authorization', `Bearer ${lojistaAToken}`);
      expect(legacyRes.status).toBe(200);
      expect(Array.isArray(legacyRes.body)).toBe(true);
      expect(legacyRes.body.some((l: any) => l.id === createdLeadId)).toBe(true);

      const pagedRes = await request(app)
        .get('/api/leads?paginated=true&page=1&limit=10')
        .set('Authorization', `Bearer ${lojistaAToken}`);
      expect(pagedRes.status).toBe(200);
      expect(pagedRes.body.success).toBe(true);
      expect(Array.isArray(pagedRes.body.items)).toBe(true);
      expect(typeof pagedRes.body.total).toBe('number');
      expect(typeof pagedRes.body.unreadTotal).toBe('number');
    });

    it('atualiza estágios válidos do CRM (em_contato, proposta_enviada, arquivado, fechado) e notas via PATCH', async () => {
      for (const status of ['em_contato', 'proposta_enviada', 'arquivado', 'fechado'] as const) {
        const patchRes = await request(app)
          .patch(`/api/leads/${createdLeadId}`)
          .set('Authorization', `Bearer ${lojistaAToken}`)
          .send({
            status,
            notes: `Etapa atualizada para ${status}`,
          });

        expect(patchRes.status).toBe(200);
        expect(patchRes.body.success).toBe(true);
        expect(patchRes.body.lead.status).toBe(status);
        expect(patchRes.body.lead.notes).toBe(`Etapa atualizada para ${status}`);
      }
    });

    it('lista mensagens, envia resposta via app e email e marca mensagens como lidas', async () => {
      const emailServiceModule = await import('../server/emailService.js');
      const spyReply = vi.spyOn(emailServiceModule, 'sendLeadReplyEmail').mockResolvedValue({
        success: true,
        simulated: false,
        message: 'Enviado com sucesso',
      });

      const msgsRes = await request(app)
        .get(`/api/leads/${createdLeadId}/messages`)
        .set('Authorization', `Bearer ${lojistaAToken}`);
      expect(msgsRes.status).toBe(200);
      expect(msgsRes.body.messages.length).toBeGreaterThanOrEqual(1);
      expect(msgsRes.body.messages[0].senderRole).toBe('cliente');

      // Resposta pelo app zera não lidas desse lead
      const replyApp = await request(app)
        .post(`/api/leads/${createdLeadId}/messages`)
        .set('Authorization', `Bearer ${lojistaAToken}`)
        .send({
          content: 'Sim, aceitamos seu Corolla na troca mediante avaliação!',
          channel: 'app',
        });
      expect(replyApp.status).toBe(201);
      expect(replyApp.body.message.senderRole).toBe('lojista');

      const inboxAfterReply = await request(app)
        .get('/api/app/lojista/inbox?unreadOnly=true')
        .set('Authorization', `Bearer ${lojistaAToken}`);
      expect(inboxAfterReply.body.items.some((c: any) => c.id === createdLeadId)).toBe(false);

      // Resposta por e-mail dispara sendLeadReplyEmail
      const replyEmail = await request(app)
        .post(`/api/leads/${createdLeadId}/messages`)
        .set('Authorization', `Bearer ${lojistaAToken}`)
        .send({
          content: 'Enviamos a simulação completa para seu e-mail.',
          channel: 'email',
          subject: 'Proposta Honda Civic',
        });
      expect(replyEmail.status).toBe(201);
      expect(replyEmail.body.emailStatus).toEqual({
        sent: true,
        message: 'Enviado com sucesso',
      });
      expect(spyReply).toHaveBeenCalledTimes(1);

      // Cria segundo lead não lido e marca explicitamente com PATCH /read
      const lead2 = await request(app)
        .post('/api/leads')
        .send({
          storeId: storeAId,
          itemId: `item-a2-${suffix}`,
          itemTitle: 'Toyota Corolla Altis 2022',
          itemType: 'veiculo',
          paymentMethod: 'cartao_credito',
          clientName: 'Juliana Cliente',
          clientPhone: '11966665555',
          clientMessage: 'Parcelam a entrada no cartão?',
        });
      expect(lead2.status).toBe(201);
      secondLeadId = lead2.body.lead.id;

      const markReadRes = await request(app)
        .patch(`/api/leads/${secondLeadId}/read`)
        .set('Authorization', `Bearer ${lojistaAToken}`);
      expect(markReadRes.status).toBe(200);
      expect(markReadRes.body.success).toBe(true);
      expect(markReadRes.body.markedRead).toBeGreaterThanOrEqual(1);
    });

    it('impede Lojista B de acessar dashboard, inbox, lead ou mensagens da Loja A (403)', async () => {
      const rDash = await request(app)
        .get(`/api/app/lojista/dashboard?storeId=${encodeURIComponent(storeAId)}`)
        .set('Authorization', `Bearer ${lojistaBToken}`);
      expect(rDash.status).toBe(403);

      const rInbox = await request(app)
        .get(`/api/app/lojista/inbox?storeId=${encodeURIComponent(storeAId)}`)
        .set('Authorization', `Bearer ${lojistaBToken}`);
      expect(rInbox.status).toBe(403);

      const rLeadDetail = await request(app)
        .get(`/api/leads/${createdLeadId}`)
        .set('Authorization', `Bearer ${lojistaBToken}`);
      expect(rLeadDetail.status).toBe(403);

      const rMsgs = await request(app)
        .get(`/api/leads/${createdLeadId}/messages`)
        .set('Authorization', `Bearer ${lojistaBToken}`);
      expect(rMsgs.status).toBe(403);

      const rReply = await request(app)
        .post(`/api/leads/${createdLeadId}/messages`)
        .set('Authorization', `Bearer ${lojistaBToken}`)
        .send({ content: 'Tentativa invasão', channel: 'app' });
      expect(rReply.status).toBe(403);

      const rPatch = await request(app)
        .patch(`/api/leads/${createdLeadId}`)
        .set('Authorization', `Bearer ${lojistaBToken}`)
        .send({ status: 'arquivado' });
      expect(rPatch.status).toBe(403);

      const rRead = await request(app)
        .patch(`/api/leads/${createdLeadId}/read`)
        .set('Authorization', `Bearer ${lojistaBToken}`);
      expect(rRead.status).toBe(403);
    });

    it('GET /api/leads consulta PostgreSQL quando disponível (não depende apenas do disco)', async () => {
      const postgresModule = await import('../server/postgres.js');
      const spyAvail = vi.spyOn(postgresModule, 'isPostgresAvailable').mockReturnValue(true);

      const pgLeadId = `lead-pg-only-${suffix}`;
      const mockRelease = vi.fn();
      const mockQuery = vi.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('COUNT(*)::int AS total FROM')) {
          return { rows: [{ total: 1 }] };
        }
        if (sql.includes('SELECT * FROM (')) {
          return {
            rows: [
              {
                id: pgLeadId,
                store_id: storeAId,
                item_id: `item-a1-${suffix}`,
                item_title: 'Lead Exclusivo PG',
                item_type: 'veiculo',
                item_price: 145000,
                proposal_value: 141000,
                payment_method: 'a_vista',
                client_name: 'Cliente PostgreSQL',
                client_phone: '11955554444',
                client_email: 'pg@cliente.com',
                client_message: 'Mensagem vinda direto do PostgreSQL',
                notes: 'Anotação PG',
                status: 'em_contato',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                last_read_at: null,
              },
            ],
          };
        }
        if (sql.includes('FROM usuarios.lead_messages')) {
          return { rows: [] };
        }
        return { rows: [] };
      });

      const spyConnect = vi.spyOn(postgresModule.pool, 'connect').mockResolvedValue({
        query: mockQuery,
        release: mockRelease,
      } as any);

      try {
        const res = await request(app)
          .get('/api/leads?paginated=true')
          .set('Authorization', `Bearer ${lojistaAToken}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.items).toHaveLength(1);
        expect(res.body.items[0].id).toBe(pgLeadId);
        expect(res.body.items[0].notes).toBe('Anotação PG');
        expect(res.body.items[0].status).toBe('em_contato');
      } finally {
        spyAvail.mockRestore();
        spyConnect.mockRestore();
      }
    });
  });
});
