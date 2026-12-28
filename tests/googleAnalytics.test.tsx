// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, cleanup } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import {
  GA_MEASUREMENT_ID,
  detectTrafficOrigin,
  captureInitialTrafficOrigin,
  resetAnalyticsSessionForTests,
  sendAnalyticsEvent,
  trackStoreVisit,
  trackItemOpen,
  trackProposalClick,
  trackProposalSent,
  trackSignupStart,
  trackSignupComplete,
  trackStatusCardGenerated,
} from '../src/utils/analytics';

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({ theme: 'light' }),
}));

import { StoryCardGeneratorModal } from '../src/components/modals/StoryCardGeneratorModal';
import type { StoreItem, StoreProfile } from '../src/types/store';

describe('Google Analytics 4 e Sitemap (3facil.com)', () => {
  const gtagSpy = vi.fn();

  beforeEach(() => {
    gtagSpy.mockClear();
    resetAnalyticsSessionForTests();
    window.history.replaceState(null, '', '/');
    window.gtag = gtagSpy;
  });

  afterEach(() => {
    cleanup();
    delete window.gtag;
    vi.restoreAllMocks();
  });

  it('instala a marca oficial do Google Analytics G-5DCJ7XL5K5 uma única vez no index.html logo após o início do cabeçalho', () => {
    const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');
    expect(GA_MEASUREMENT_ID).toBe('G-5DCJ7XL5K5');

    const loaderMatches = html.match(/googletagmanager\.com\/gtag\/js\?id=G-5DCJ7XL5K5/g) || [];
    const configMatches = html.match(/gtag\(['"]config['"],\s*['"]G-5DCJ7XL5K5['"]\)/g) || [];

    expect(loaderMatches.length).toBe(1);
    expect(configMatches.length).toBe(1);
    expect(html).toContain('window.dataLayer = window.dataLayer || [];');
    expect(html).toContain("gtag('js', new Date());");

    // Confirma que a marca está logo após o início do cabeçalho (<head>) no formato oficial do Google
    expect(html).toMatch(/<head>\s*<!-- Google tag \(gtag\.js\) -->\s*<script async src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-5DCJ7XL5K5"><\/script>/);
  });

  it('classifica corretamente a origem do acesso por UTM, click ID e referrer e preserva na sessão', () => {
    expect(detectTrafficOrigin('?utm_source=google', '')).toBe('google');
    expect(detectTrafficOrigin('?gclid=abc123', '')).toBe('google');
    expect(detectTrafficOrigin('', 'https://www.google.com.br/search?q=3facil')).toBe('google');

    expect(detectTrafficOrigin('?utm_source=facebook', '')).toBe('facebook');
    expect(detectTrafficOrigin('?fbclid=xyz789', '')).toBe('facebook');
    expect(detectTrafficOrigin('', 'https://m.facebook.com/')).toBe('facebook');

    expect(detectTrafficOrigin('?utm_source=instagram', '')).toBe('instagram');
    expect(detectTrafficOrigin('?utm_source=ig', '')).toBe('instagram');
    expect(detectTrafficOrigin('', 'https://l.instagram.com/')).toBe('instagram');

    expect(detectTrafficOrigin('?utm_source=whatsapp', '')).toBe('whatsapp');
    expect(detectTrafficOrigin('', 'https://wa.me/5591999990000')).toBe('whatsapp');

    expect(detectTrafficOrigin('', '')).toBe('direto');

    // Captura UTM antes da limpeza da URL e mantém para eventos seguintes
    window.history.replaceState(null, '', '/alpha-auto?utm_source=instagram');
    expect(captureInitialTrafficOrigin()).toBe('instagram');
    window.history.replaceState(null, '', '/alpha-auto');
    expect(captureInitialTrafficOrigin()).toBe('instagram');
  });

  it('dispara eventos de vitrine, funil da proposta, cadastro e arte de status sem nenhum dado pessoal', () => {
    trackStoreVisit({ loja: 'alpha-auto', segmento: 'veiculo', origem: 'google' });
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'visita_vitrine', {
      loja: 'alpha-auto',
      segmento: 'veiculo',
      origem: 'google',
      acao: 'visita_vitrine',
    });

    trackItemOpen({ loja: 'alpha-auto', segmento: 'veiculo', origem: 'instagram' });
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'abertura_anuncio', {
      loja: 'alpha-auto',
      segmento: 'veiculo',
      origem: 'instagram',
      acao: 'abertura_anuncio',
    });

    trackProposalClick({
      loja: 'alpha-auto',
      segmento: 'veiculo',
      tipo_proposta: 'proposta_formal',
      origem: 'instagram',
    });
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'clique_enviar_proposta', {
      loja: 'alpha-auto',
      segmento: 'veiculo',
      origem: 'instagram',
      tipo_proposta: 'proposta_formal',
      acao: 'clique_enviar_proposta',
    });

    trackProposalSent({
      loja: 'alpha-auto',
      segmento: 'veiculo',
      tipo_proposta: 'proposta_formal',
      origem: 'whatsapp',
    });
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'proposta_enviada', {
      loja: 'alpha-auto',
      segmento: 'veiculo',
      origem: 'whatsapp',
      tipo_proposta: 'proposta_formal',
      acao: 'proposta_enviada',
    });

    trackSignupStart({ segmento: 'imovel', origem: 'facebook' });
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'inicio_cadastro_degustacao', {
      segmento: 'imovel',
      origem: 'facebook',
      acao: 'inicio_cadastro_degustacao',
    });

    trackSignupComplete({ loja: 'imob-belem', segmento: 'imovel', origem: 'facebook' });
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'cadastro_concluido', {
      loja: 'imob-belem',
      segmento: 'imovel',
      origem: 'facebook',
      acao: 'cadastro_concluido',
    });

    trackStatusCardGenerated({ loja: 'imob-belem', segmento: 'imovel', formato_arte: 'status_stories' });
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'geracao_arte_status', {
      loja: 'imob-belem',
      segmento: 'imovel',
      formato_arte: 'status_stories',
      acao: 'geracao_arte_status',
    });

    // Garante que qualquer campo pessoal ou valor com e-mail/telefone seja bloqueado
    sendAnalyticsEvent('proposta_enviada', {
      loja: 'imob-belem',
      segmento: 'imovel',
      origem: 'direto',
      clientName: 'João da Silva',
      clientEmail: 'joao@email.com',
      clientPhone: '91999998888',
      clientMessage: 'Quero comprar',
      email: 'dono@loja.com',
      name: 'Dono',
      phone: '91988887777',
      acao: 'joao@email.com',
      tipo_proposta: '91999998888',
    });
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'proposta_enviada', {
      loja: 'imob-belem',
      segmento: 'imovel',
      origem: 'direto',
    });
  });

  it('dispara evento de geração de arte de status no StoryCardGeneratorModal sem dados pessoais', async () => {
    const mockCtx = {
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
      measureText: () => ({ width: 180 }),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
    };

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx as any);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,fake');

    const origImage = window.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      crossOrigin = '';
      set src(_val: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    (window as any).Image = MockImage;

    const store: StoreProfile = {
      id: 's1',
      slug: 'silva-autos',
      type: 'veiculo',
      name: 'Silva Autos',
      slogan: 'Seminovos selecionados',
      description: 'Loja',
      themeColor: '#ef4444',
      phone: '91999990000',
      whatsapp: '91999990000',
      email: 'contato@silvaautos.com',
      city: 'Belém',
      state: 'PA',
      enableWhatsApp: true,
      enableEmailProposal: true,
      currency: 'BRL',
      ownerName: 'Dono Secreto',
      ownerEmail: 'dono@silvaautos.com',
      ownerPhone: '91988887777',
      plan: 'pro',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
      nextDueDate: '2026-12-31',
      isPublished: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    };

    const item: StoreItem = {
      id: 'i1',
      storeId: 's1',
      itemType: 'veiculo',
      title: 'Civic Touring',
      description: 'Impecável',
      images: ['/uploads/demo/civic.jpg'],
      featured: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      brand: 'Honda',
      model: 'Civic',
      yearFab: 2022,
      yearModel: 2023,
      mileage: 15000,
      fuel: 'flex',
      transmission: 'automatico',
      color: 'Preto',
      price: 145000,
      status: 'disponivel',
      accessories: [],
    };

    try {
      render(
        <StoryCardGeneratorModal
          isOpen={true}
          onClose={vi.fn()}
          item={item}
          store={store}
        />
      );

      await waitFor(() => {
        expect(gtagSpy).toHaveBeenCalledWith('event', 'geracao_arte_status', {
          loja: 'silva-autos',
          segmento: 'veiculo',
          formato_arte: 'status_stories',
          acao: 'geracao_arte_status',
        });
      });

      const payload = JSON.stringify(gtagSpy.mock.calls);
      expect(payload).not.toContain('Dono Secreto');
      expect(payload).not.toContain('dono@silvaautos.com');
      expect(payload).not.toContain('91988887777');
    } finally {
      window.Image = origImage;
    }
  });

  it('inclui a página /sobre tanto no sitemap estático quanto no dinâmico do servidor', () => {
    const staticSitemap = fs.readFileSync(path.join(process.cwd(), 'public/sitemap.xml'), 'utf-8');
    expect(staticSitemap).toContain('https://www.3facil.com/sobre');

    const spaHandler = fs.readFileSync(path.join(process.cwd(), 'src/server/web/spaHandler.ts'), 'utf-8');
    expect(spaHandler).toContain("https://www.3facil.com/sobre");
  });
});
