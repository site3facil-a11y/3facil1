// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import http from 'http';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type { ProposalLead, StoreItem, StoreProfile } from '../src/types/store';
import {
  ASSISTANT_WELCOME_MESSAGE,
  buildAssistantSummary,
  buildPopularItemsRanking,
  getAssistantWelcomeStorageKey,
  getSegmentFunnelLabels,
  markAssistantWelcomeSeen,
} from '../src/utils/merchantAssistant';
import { VIRTUAL_ATTENDANT_SRC } from '../src/components/common/VirtualAttendantAvatar';
import {
  isLikelyBotUserAgent,
  recordPublicAnalyticsEvent,
  getStoreItemAnalytics,
  resetItemAnalyticsDedupForTests,
} from '../src/server/services/itemAnalyticsService';
import { trackItemOpen, resetAnalyticsSessionForTests } from '../src/utils/analytics';

const getStorePopularItemsMock = vi.fn();
const getStoreAnalyticsVisitsMock = vi.fn();

vi.mock('../src/services/apiService', () => ({
  apiService: {
    getStorePopularItems: (...args: any[]) => getStorePopularItemsMock(...args),
    getStoreAnalyticsVisits: (...args: any[]) => getStoreAnalyticsVisitsMock(...args),
    uploadStoreImage: vi.fn(),
    getLeadDetails: vi.fn().mockResolvedValue({ success: false, messages: [] }),
    postLeadMessage: vi.fn().mockResolvedValue({ success: false }),
  },
}));

let mockStore: StoreProfile;
let mockItems: StoreItem[];
let mockLeads: ProposalLead[];

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    stores: [mockStore],
    activeStore: mockStore,
    currentStoreItems: mockItems,
    currentStoreLeads: mockLeads,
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

import { AdminDashboard } from '../src/components/admin/AdminDashboard';
import { diskStorage } from '../server/diskStorage';
import publicRoutes from '../src/server/routes/publicRoutes';

const ANALYTICS_FILE = path.join(process.cwd(), 'database_storage', 'store_analytics_events.json');

function makeStore(overrides: Partial<StoreProfile> = {}): StoreProfile {
  return {
    id: 'store-real-assist',
    slug: 'assist-real-autos',
    type: 'veiculo',
    name: 'Assist Real Autos',
    slogan: 'Seminovos',
    description: 'Loja real para teste',
    themeColor: '#1d4ed8',
    phone: '11999990000',
    whatsapp: '11999990000',
    email: 'assist@teste.com',
    city: 'São Paulo',
    state: 'SP',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'trial',
    trialStatus: 'em_degustacao',
    trialStartedAt: '2026-12-01T10:00:00.000Z',
    trialEndsAt: '2027-03-01',
    nextDueDate: '2027-03-01',
    isPublished: true,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeVehicle(id: string, title: string, status: 'disponivel' | 'vendido' = 'disponivel'): StoreItem {
  return {
    id,
    storeId: 'store-real-assist',
    itemType: 'veiculo',
    title,
    description: 'Completo',
    images: [],
    featured: false,
    createdAt: '2026-12-01T10:00:00.000Z',
    brand: 'Honda',
    model: title,
    yearFab: 2024,
    yearModel: 2024,
    mileage: 10000,
    transmission: 'automatico',
    fuel: 'flex',
    color: 'Prata',
    price: 120000,
    accessories: [],
    status,
  };
}

function makeLead(overrides: Partial<ProposalLead> = {}): ProposalLead {
  return {
    id: `lead-${Math.random().toString(36).slice(2, 8)}`,
    storeId: 'store-real-assist',
    itemId: 'veh-civic',
    itemTitle: 'Honda Civic',
    itemType: 'veiculo',
    itemPrice: 120000,
    proposalValue: 118000,
    clientName: 'Cliente Teste',
    clientEmail: 'cliente@exemplo.com',
    clientPhone: '11988887777',
    clientMessage: 'Interesse',
    paymentMethod: 'pix',
    status: 'novo',
    createdAt: '2026-12-29T10:00:00.000Z',
    updatedAt: '2026-12-29T10:00:00.000Z',
    ...overrides,
  };
}

describe('Assistente do Lojista e Anúncios Mais Procurados', () => {
  let analyticsBackup: string | null = null;

  beforeEach(() => {
    analyticsBackup = fs.existsSync(ANALYTICS_FILE) ? fs.readFileSync(ANALYTICS_FILE, 'utf-8') : null;
    if (fs.existsSync(ANALYTICS_FILE)) {
      fs.unlinkSync(ANALYTICS_FILE);
    }
    resetItemAnalyticsDedupForTests();
    resetAnalyticsSessionForTests();
    window.localStorage.clear();
    getStorePopularItemsMock.mockReset();
    getStoreAnalyticsVisitsMock.mockReset();
    getStoreAnalyticsVisitsMock.mockResolvedValue({
      success: true,
      configured: false,
      periodLabel: 'Últimos 30 dias',
      visits: null,
      source: 'none',
    });
    mockStore = makeStore();
    mockItems = [
      makeVehicle('veh-civic', 'Honda Civic Touring'),
      makeVehicle('veh-corolla', 'Toyota Corolla XEi'),
      makeVehicle('veh-onix', 'Chevrolet Onix Premier', 'vendido'),
    ];
    mockLeads = [];
  });

  afterEach(() => {
    cleanup();
    if (analyticsBackup !== null) {
      fs.writeFileSync(ANALYTICS_FILE, analyticsBackup, 'utf-8');
    } else if (fs.existsSync(ANALYTICS_FILE)) {
      fs.unlinkSync(ANALYTICS_FILE);
    }
    vi.restoreAllMocks();
  });

  it('usa os nomes exatos das etapas dos 4 segmentos no funil', () => {
    expect(getSegmentFunnelLabels('veiculo').stages).toEqual({
      novo: 'Novo Lead',
      em_contato: 'Test Drive / Visita',
      proposta_enviada: 'Negociação / Crédito',
      fechado: 'Venda Feita',
    });
    expect(getSegmentFunnelLabels('imovel').stages).toEqual({
      novo: 'Novo Contato',
      em_contato: 'Visita Agendada',
      proposta_enviada: 'Proposta & Docs',
      fechado: 'Chave na Mão',
    });
    expect(getSegmentFunnelLabels('produto').stages.novo).toBe('Novo Pedido');
    expect(getSegmentFunnelLabels('produto').stages.em_contato).toBe('Em Preparo / Rota');
    expect(getSegmentFunnelLabels('produto').stages.fechado).toBe('Concluído');
    expect(getSegmentFunnelLabels('servico').stages).toEqual({
      novo: 'Nova Solicitação',
      em_contato: 'Agendamento Confirmado',
      proposta_enviada: 'Orçamento / Em Execução',
      fechado: 'Concluído & Pago',
    });
  });

  it('gera frases reais e sem duplicação para novos, agendados de hoje e parados', () => {
    const now = new Date('2026-12-29T15:00:00.000Z'); // 12:00 em America/Belem
    const summary = buildAssistantSummary({
      storeType: 'imovel',
      now,
      leads: [
        makeLead({ id: 'l1', status: 'novo', createdAt: '2026-12-29T11:00:00.000Z', updatedAt: '2026-12-29T11:00:00.000Z' }),
        makeLead({ id: 'l2', status: 'em_contato', preferredDate: '2026-12-29', createdAt: '2026-12-25T10:00:00.000Z', updatedAt: '2026-12-25T10:00:00.000Z' }),
        makeLead({ id: 'l3', status: 'em_contato', preferredDate: '2026-12-29', createdAt: '2026-12-28T10:00:00.000Z', updatedAt: '2026-12-28T10:00:00.000Z' }),
        makeLead({ id: 'l4', status: 'proposta_enviada', createdAt: '2026-12-26T10:00:00.000Z', updatedAt: '2026-12-26T10:00:00.000Z' }),
        makeLead({ id: 'l5', status: 'fechado', createdAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-20T10:00:00.000Z' }),
      ],
      topItem: {
        itemId: 'imv-1',
        title: 'Apartamento Jardim Paulista',
        status: 'disponivel',
        opens: 14,
        proposals: 3,
        lastOpenedAt: '2026-12-29T14:00:00.000Z',
      },
    });

    expect(summary.hasPending).toBe(true);
    expect(summary.message).toBe(
      'Você tem 1 contato novo esperando, 2 visitas agendadas para hoje e 1 proposta parada há 3 dias. Toque para ver.'
    );
    expect(summary.counts).toEqual({
      newCount: 1,
      todayCount: 2,
      stalledCount: 1,
      maxStalledDays: 3,
    });
    expect(summary.topItemNote).toContain('Apartamento Jardim Paulista');
    expect(summary.topItemNote).toContain('14 aberturas');
    expect(summary.topItemNote).toContain('3 propostas');
  });

  it('quando não há pendências, mostra tudo em dia sem inventar número', () => {
    const summary = buildAssistantSummary({
      storeType: 'servico',
      leads: [makeLead({ status: 'fechado' })],
      now: new Date('2026-12-29T15:00:00.000Z'),
    });

    expect(summary.hasPending).toBe(false);
    expect(summary.message).toBe('Tudo em dia no seu funil.');
    expect(summary.topItemNote).toBeNull();
    expect(summary.actions).toHaveLength(0);
  });

  it('calcula ranking de anúncios mais procurados e identifica ativos parados sem procura', () => {
    const ranking = buildPopularItemsRanking({
      items: mockItems,
      leads: [
        makeLead({ itemId: 'veh-civic' }),
        makeLead({ itemId: 'veh-civic' }),
        makeLead({ itemId: 'geral' }),
      ],
      opensByItemId: {
        'veh-civic': 5,
      },
    });

    expect(ranking.topItem?.itemId).toBe('veh-civic');
    expect(ranking.topItem?.opens).toBe(5);
    expect(ranking.topItem?.proposals).toBe(2);
    // Apenas Corolla está disponivel sem procura; Onix está vendido e não entra em parados
    expect(ranking.staleItems.map((i) => i.itemId)).toEqual(['veh-corolla']);
    expect(ranking.totalOpens).toBe(5);
    expect(ranking.totalProposals).toBe(2);
  });

  it('filtra robôs, lojas demo e duplicatas em 30 min sem salvar IP ou dado pessoal', () => {
    expect(isLikelyBotUserAgent('')).toBe(true);
    expect(isLikelyBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
    expect(isLikelyBotUserAgent('WhatsApp/2.24.0')).toBe(true);
    expect(isLikelyBotUserAgent('curl/8.0.1')).toBe(true);
    expect(isLikelyBotUserAgent('HeadlessChrome/120.0')).toBe(true);

    const humanUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
    expect(isLikelyBotUserAgent(humanUa)).toBe(false);

    // Demo store nunca grava
    const demoRes = recordPublicAnalyticsEvent({
      store: { id: 'store-veiculos', slug: 'autoprime-motors' },
      event: 'abertura_anuncio',
      itemId: 'veh-demo-1',
      userAgent: humanUa,
      ip: '203.0.113.10',
    });
    expect(demoRes).toEqual({ recorded: false, reason: 'demo_store' });

    // Bot nunca grava
    const botRes = recordPublicAnalyticsEvent({
      store: { id: 'store-real-assist', slug: 'assist-real-autos' },
      event: 'abertura_anuncio',
      itemId: 'veh-civic',
      userAgent: 'Googlebot/2.1',
      ip: '203.0.113.10',
    });
    expect(botRes).toEqual({ recorded: false, reason: 'bot_ignored' });

    // Visitante humano grava uma vez e duplicata em 30 min é ignorada
    const firstOpen = recordPublicAnalyticsEvent({
      store: { id: 'store-real-assist', slug: 'assist-real-autos' },
      event: 'abertura_anuncio',
      itemId: 'veh-civic',
      userAgent: humanUa,
      ip: '203.0.113.20',
      now: new Date('2026-12-29T15:00:00.000Z'),
    });
    expect(firstOpen).toEqual({ recorded: true });

    const duplicateOpen = recordPublicAnalyticsEvent({
      store: { id: 'store-real-assist', slug: 'assist-real-autos' },
      event: 'abertura_anuncio',
      itemId: 'veh-civic',
      userAgent: humanUa,
      ip: '203.0.113.20',
      now: new Date('2026-12-29T15:10:00.000Z'),
    });
    expect(duplicateOpen).toEqual({ recorded: false, reason: 'duplicate_ignored' });

    // Outro visitante real conta +1
    const secondVisitor = recordPublicAnalyticsEvent({
      store: { id: 'store-real-assist', slug: 'assist-real-autos' },
      event: 'abertura_anuncio',
      itemId: 'veh-civic',
      userAgent: humanUa,
      ip: '203.0.113.99',
      now: new Date('2026-12-29T15:12:00.000Z'),
    });
    expect(secondVisitor).toEqual({ recorded: true });

    const summary = getStoreItemAnalytics('store-real-assist', 30, new Date('2026-12-29T15:20:00.000Z'));
    expect(summary.totalOpens).toBe(2);
    expect(summary.opensByItemId['veh-civic']).toBe(2);

    // Arquivo salvo não contém IP nem User-Agent
    const savedRaw = fs.readFileSync(ANALYTICS_FILE, 'utf-8');
    expect(savedRaw).not.toContain('203.0.113.20');
    expect(savedRaw).not.toContain('203.0.113.99');
    expect(savedRaw).not.toContain('iPhone');
  });

  it('POST /api/public/analytics-event valida loja real, anúncio real e bloqueia robô/demo', async () => {
    vi.spyOn(diskStorage, 'getStores').mockReturnValue([
      makeStore(),
      makeStore({ id: 'store-veiculos', slug: 'autoprime-motors' }),
    ]);
    vi.spyOn(diskStorage, 'getItems').mockReturnValue(mockItems);

    const app = express();
    app.use(express.json());
    app.use('/api/public', publicRoutes);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${address.port}/api/public/analytics-event`;
    const humanUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

    try {
      // Bot ignorado
      const botResp = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'curl/8.0.1' },
        body: JSON.stringify({ event: 'abertura_anuncio', storeSlug: 'assist-real-autos', itemId: 'veh-civic' }),
      });
      expect((await botResp.json()).reason).toBe('bot_ignored');

      // Loja demo ignorada
      const demoResp = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': humanUa },
        body: JSON.stringify({ event: 'visita_vitrine', storeSlug: 'autoprime-motors' }),
      });
      expect((await demoResp.json()).reason).toBe('demo_store');

      // Anúncio inexistente na loja retorna 404
      const fakeItemResp = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': humanUa },
        body: JSON.stringify({ event: 'abertura_anuncio', storeSlug: 'assist-real-autos', itemId: 'id-de-outra-loja' }),
      });
      expect(fakeItemResp.status).toBe(404);

      // Visitante real em anúncio real registra com sucesso
      const okResp = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': humanUa },
        body: JSON.stringify({ event: 'abertura_anuncio', storeSlug: 'assist-real-autos', itemId: 'veh-civic' }),
      });
      const okJson = await okResp.json();
      expect(okResp.status).toBe(200);
      expect(okJson.recorded).toBe(true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('trackItemOpen envia anuncio seguro com dígitos e bloqueia telefone/e-mail', () => {
    const gtagSpy = vi.fn();
    window.gtag = gtagSpy;
    try {
      trackItemOpen({ loja: 'assist-real-autos', segmento: 'veiculo', anuncio: 'veh-1735000000000' });
      expect(gtagSpy).toHaveBeenLastCalledWith('event', 'abertura_anuncio', expect.objectContaining({
        anuncio: 'veh-1735000000000',
      }));

      trackItemOpen({ loja: 'assist-real-autos', segmento: 'veiculo', anuncio: '11999998888' });
      expect(gtagSpy.mock.calls.at(-1)?.[2]).not.toHaveProperty('anuncio');

      trackItemOpen({ loja: 'assist-real-autos', segmento: 'veiculo', anuncio: 'pessoa@email.com' });
      expect(gtagSpy.mock.calls.at(-1)?.[2]).not.toHaveProperty('anuncio');
    } finally {
      delete window.gtag;
    }
  });

  it('AdminDashboard exibe faixa branca do assistente com atendente transparente acima da degustação, ranking real e navega para a etapa certa', async () => {
    markAssistantWelcomeSeen('store-real-assist');
    mockLeads = [
      makeLead({ id: 'lead-novo-1', status: 'novo', itemId: 'veh-civic' }),
    ];
    getStorePopularItemsMock.mockResolvedValue({
      success: true,
      periodLabel: 'Últimos 30 dias',
      days: 30,
      totalVisits: 12,
      totalOpens: 8,
      totalProposals: 1,
      topItem: {
        itemId: 'veh-civic',
        title: 'Honda Civic Touring',
        status: 'disponivel',
        opens: 8,
        proposals: 1,
        lastOpenedAt: '2026-12-29T12:00:00.000Z',
      },
      items: [
        {
          itemId: 'veh-civic',
          title: 'Honda Civic Touring',
          status: 'disponivel',
          opens: 8,
          proposals: 1,
          lastOpenedAt: '2026-12-29T12:00:00.000Z',
        },
        {
          itemId: 'veh-corolla',
          title: 'Toyota Corolla XEi',
          status: 'disponivel',
          opens: 0,
          proposals: 0,
          lastOpenedAt: null,
        },
      ],
      staleItems: [
        {
          itemId: 'veh-corolla',
          title: 'Toyota Corolla XEi',
          status: 'disponivel',
          opens: 0,
          proposals: 0,
          lastOpenedAt: null,
        },
      ],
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

    const assistantBanner = screen.getByTestId('merchant-assistant-banner');
    const trialBanner = screen.getByTestId('trial-active-banner');

    // Faixa do assistente deve vir ANTES do aviso de degustação no DOM
    const position = assistantBanner.compareDocumentPosition(trialBanner);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Fundo branco limpo, sem degradê, com atendente transparente sem esticar
    expect(assistantBanner.className).toContain('bg-white');
    expect(assistantBanner.className).not.toContain('bg-gradient');
    const avatarImg = assistantBanner.querySelector('img') as HTMLImageElement | null;
    expect(avatarImg).not.toBeNull();
    expect(avatarImg?.getAttribute('src')).toBe(VIRTUAL_ATTENDANT_SRC);
    expect(avatarImg?.className).toContain('object-contain');
    expect(avatarImg?.className).toContain('aspect-square');
    expect(avatarImg?.className).toContain('bg-transparent');
    expect(assistantBanner.textContent).toContain('Você tem 1 lead novo esperando. Toque para ver.');

    // Ranking exibido com dados reais e item parado sem procura
    await waitFor(() => {
      expect(assistantBanner.textContent).toContain('Anúncio mais procurado: Honda Civic Touring (8 aberturas e 1 proposta).');
    });
    const rankingSection = screen.getByTestId('popular-items-section');
    expect(rankingSection.className).toContain('bg-white');
    expect(rankingSection.className).not.toContain('bg-gradient');
    expect(rankingSection.textContent).toContain('8 aberturas');
    expect(screen.getByTestId('stale-items-summary').textContent).toContain('Toyota Corolla XEi');

    // Um toque leva direto ao CRM, destacando a etapa "Novo Lead"
    fireEvent.click(screen.getByRole('button', { name: /Você tem 1 lead novo esperando/i }));

    await waitFor(() => {
      const focusBar = screen.getByTestId('crm-focus-bar');
      expect(focusBar.textContent).toContain('Novo Lead');
    });
    expect(screen.getByTestId('crm-column-novo').getAttribute('data-focused')).toBe('true');
  });

  it('no primeiro acesso exibe boas-vindas com imagem do atendente e recursos reais da 3facil (nunca popup), e depois volta ao aviso normal', () => {
    mockLeads = [makeLead({ id: 'lead-novo-1', status: 'novo', itemId: 'veh-civic' })];
    getStorePopularItemsMock.mockResolvedValue({
      success: false,
      periodLabel: 'Últimos 30 dias',
      days: 30,
      totalVisits: 0,
      totalOpens: 0,
      totalProposals: 0,
      topItem: null,
      items: [],
      staleItems: [],
    });

    const firstRender = render(
      <AdminDashboard
        onOpenNewItemModal={vi.fn()}
        onEditItem={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
      />
    );

    const assistantBanner = screen.getByTestId('merchant-assistant-banner');
    const welcomeBox = screen.getByTestId('merchant-assistant-welcome');
    const trialBanner = screen.getByTestId('trial-active-banner');

    // Sem popup e posicionado acima do aviso de degustação
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(assistantBanner.compareDocumentPosition(trialBanner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Imagem transparente do atendente ao lado do texto
    const avatarImg = welcomeBox.querySelector('img') as HTMLImageElement | null;
    expect(avatarImg?.getAttribute('src')).toBe(VIRTUAL_ATTENDANT_SRC);
    expect(avatarImg?.className).toContain('object-contain');
    expect(avatarImg?.className).toContain('bg-transparent');

    // Frase de boas-vindas e apenas recursos reais que a 3facil oferece
    expect(welcomeBox.textContent).toContain(ASSISTANT_WELCOME_MESSAGE);
    expect(welcomeBox.textContent).toContain('Vitrine digital com link para divulgar');
    expect(welcomeBox.textContent).toContain('Quadro de etapas qualificado para o segmento da loja');
    expect(welcomeBox.textContent).toContain('Aviso de nova proposta no celular e no computador');
    expect(welcomeBox.textContent).toContain('Baixe o aplicativo do lojista, disponível para Android e Windows');
    expect(welcomeBox.textContent).toContain('Arte pronta do anúncio para postar');
    expect(welcomeBox.textContent).toContain('Anúncios mais procurados');
    expect(welcomeBox.textContent).toContain('desktop, web e app');
    expect(welcomeBox.textContent).not.toMatch(/iPhone|Play Store/i);

    // Mesmo atendente reutilizável em todos os segmentos; após clicar ou no próximo acesso volta ao aviso normal
    fireEvent.click(screen.getByRole('button', { name: /Ver avisos do painel/i }));
    expect(screen.queryByTestId('merchant-assistant-welcome')).toBeNull();
    expect(screen.getByTestId('merchant-assistant-banner').textContent).toContain(
      'Você tem 1 lead novo esperando. Toque para ver.'
    );

    firstRender.unmount();

    // Segundo acesso à loja: abre direto no aviso normal de leads
    render(
      <AdminDashboard
        onOpenNewItemModal={vi.fn()}
        onEditItem={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
      />
    );
    expect(screen.queryByTestId('merchant-assistant-welcome')).toBeNull();
    expect(screen.getByTestId('merchant-assistant-banner').textContent).toContain(
      'Você tem 1 lead novo esperando. Toque para ver.'
    );
  });

  it('AdminDashboard em modo readOnly não consulta getStorePopularItems nem grava boas-vindas no navegador', () => {
    render(
      <AdminDashboard
        readOnly={true}
        onOpenNewItemModal={vi.fn()}
        onEditItem={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
        onViewPublicStore={vi.fn()}
      />
    );
    expect(getStorePopularItemsMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('merchant-assistant-welcome')).toBeNull();
    const banner = screen.getByTestId('merchant-assistant-banner');
    expect(banner.querySelector('img')?.getAttribute('src')).toBe(VIRTUAL_ATTENDANT_SRC);
    expect(window.localStorage.getItem(getAssistantWelcomeStorageKey('store-real-assist'))).toBeNull();
  });
});
