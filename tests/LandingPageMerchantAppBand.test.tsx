// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { LandingPageView } from '../src/components/landing/LandingPageView';
import { StoreProfile } from '../src/types/store';

const mockStores: StoreProfile[] = [
  {
    id: 'store-veiculos',
    slug: 'autoprime-motors',
    type: 'veiculo',
    name: 'AutoPrime Veículos',
    slogan: '',
    description: '',
    themeColor: '#dc2626',
    phone: '91999990001',
    whatsapp: '91999990001',
    email: 'v@3facil.com',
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
  },
  {
    id: 'store-imoveis',
    slug: '3facil-imoveis',
    type: 'imovel',
    name: 'Imóveis Certo',
    slogan: '',
    description: '',
    themeColor: '#1e6b3a',
    phone: '91999990002',
    whatsapp: '91999990002',
    email: 'i@3facil.com',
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
  },
  {
    id: 'store-produtos',
    slug: 'techzone-eletronicos',
    type: 'produto',
    name: 'TechZone Eletrônicos & Áudio',
    slogan: '',
    description: '',
    themeColor: '#2563eb',
    phone: '91999990003',
    whatsapp: '91999990003',
    email: 'p@3facil.com',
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
  },
  {
    id: 'store-servicos',
    slug: 'studio-arch-design',
    type: 'servico',
    name: 'Studio Arch & Interiores',
    slogan: '',
    description: '',
    themeColor: '#7c3aed',
    phone: '91999990004',
    whatsapp: '91999990004',
    email: 's@3facil.com',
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
  },
];

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    stores: mockStores,
    items: [],
    theme: 'light',
    currentUser: null,
  }),
}));

afterEach(() => {
  cleanup();
});

describe('Faixa do Aplicativo Android do Lojista na LandingPageView', () => {
  it('exibe a faixa depois dos 4 segmentos e antes dos recursos, com link exato e sem botão flutuante', () => {
    render(
      <LandingPageView
        onOpenRegister={() => {}}
        onOpenLogin={() => {}}
        onSelectStoreAndGoToPublic={() => {}}
        onSelectStoreAndGoToAdmin={() => {}}
        onGoToMasterAdmin={() => {}}
      />
    );

    const segmentsHeading = screen.getByText('4 Modelos Especializados com Fichas Técnicas Sob Medida');
    const band = screen.getByTestId('merchant-app-band');
    const featuresHeading = screen.getByText('Tudo o Que Seu Cliente Precisa Para Comprar Rápido');

    // Ordem no DOM: 4 segmentos -> faixa do app -> recursos
    expect(segmentsHeading.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(band.compareDocumentPosition(featuresHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Textos exatos
    expect(screen.getByRole('heading', { name: 'Aplicativo do lojista' })).toBeTruthy();
    expect(
      screen.getByText(
        'A proposta nova chega no seu celular, mesmo com o aplicativo fechado. Gerencie sua loja, seus anúncios e seus clientes de onde estiver.'
      )
    ).toBeTruthy();

    // Botões de download e uso (Android, Windows e iPhone PWA)
    const androidLink = screen.getByRole('link', { name: /Baixar aplicativo Android/i });
    expect(androidLink.getAttribute('href')).toBe('https://site3facil-a11y.github.io/3facil-download/');
    expect(androidLink.getAttribute('target')).toBe('_blank');
    expect(androidLink.getAttribute('rel')).toContain('noopener');
    expect(androidLink.getAttribute('rel')).toContain('noreferrer');

    const windowsLink = screen.getByRole('link', { name: /Baixar aplicativo Windows/i });
    expect(windowsLink.getAttribute('href')).toBe('https://apps.microsoft.com/detail/9pg05hwjhngg');
    expect(windowsLink.getAttribute('target')).toBe('_blank');
    expect(windowsLink.getAttribute('rel')).toContain('noopener');
    expect(windowsLink.getAttribute('rel')).toContain('noreferrer');

    const iphoneLink = screen.getByRole('link', { name: /Usar no iPhone \(PWA\)/i });
    expect(iphoneLink.getAttribute('href')).toBe('/painel');
    expect(iphoneLink.getAttribute('target')).toBeNull();

    // Linha discreta de dica para iPhone, logo abaixo da fileira de botões, dentro da mesma faixa
    const tipText = screen.getByText(
      'iPhone: no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.'
    );
    expect(band.contains(tipText)).toBe(true);
    expect(androidLink.compareDocumentPosition(windowsLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(windowsLink.compareDocumentPosition(iphoneLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(iphoneLink.compareDocumentPosition(tipText) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Não é flutuante nem popup
    expect(band.className).not.toContain('fixed');
    expect(band.className).not.toContain('sticky');
    for (const link of [androidLink, windowsLink, iphoneLink]) {
      expect(link.className).not.toContain('fixed');
      expect(link.className).not.toContain('sticky');
      expect(link.className).toContain('w-full');
      expect(link.className).toContain('sm:w-auto');
      expect(link.className).toContain('min-h-[48px]');
    }
    expect(screen.queryByRole('dialog')).toBeNull();

    // Responsivo para celular e desktop (fileira com quebra limpa sem estourar largura)
    const card = band.firstElementChild!;
    expect(card.className).toContain('flex-col');
    const buttonRow = androidLink.parentElement!;
    expect(buttonRow.className).toContain('flex-col');
    expect(buttonRow.className).toContain('sm:flex-row');
    expect(buttonRow.className).toContain('sm:flex-wrap');
  });

  it('mantém degustação de 3 meses grátis, login e vitrines de demonstração funcionando', () => {
    const onOpenRegister = vi.fn();
    const onOpenLogin = vi.fn();
    const onSelectStoreAndGoToPublic = vi.fn();

    render(
      <LandingPageView
        onOpenRegister={onOpenRegister}
        onOpenLogin={onOpenLogin}
        onSelectStoreAndGoToPublic={onSelectStoreAndGoToPublic}
        onSelectStoreAndGoToAdmin={() => {}}
        onGoToMasterAdmin={() => {}}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Testar 3 Meses Grátis/i }));
    expect(onOpenRegister).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Já sou Cadastrado \(Login\)/i }));
    expect(onOpenLogin).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Ver Demo \(Imóveis Certo\)/i }));
    expect(onSelectStoreAndGoToPublic).toHaveBeenCalledWith('store-imoveis');
  });

  it('não exibe promessa de Tabela FIPE na página principal e mostra o novo item no cartão de veículos', () => {
    const { container } = render(
      <LandingPageView
        onOpenRegister={() => {}}
        onOpenLogin={() => {}}
        onSelectStoreAndGoToPublic={() => {}}
        onSelectStoreAndGoToAdmin={() => {}}
        onGoToMasterAdmin={() => {}}
      />
    );

    const pageText = container.textContent || '';
    expect(pageText).not.toMatch(/Comparativo com Tabela FIPE oficial/i);
    expect(pageText).not.toMatch(/Tabela FIPE/i);
    expect(pageText).not.toMatch(/\bFIPE\b/i);

    const vehicleCardTitle = screen.getByText('Concessionárias & Revendas');
    const newFeature = screen.getByText('Propostas organizadas no quadro de etapas');
    expect(vehicleCardTitle.compareDocumentPosition(newFeature) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
