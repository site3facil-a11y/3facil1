// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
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

describe('Seção do Aplicativo Em Dia na LandingPageView', () => {
  it('aparece logo após a faixa do aplicativo do lojista com título, selo, frase, três itens e layout responsivo', () => {
    render(
      <LandingPageView
        onOpenRegister={() => {}}
        onOpenLogin={() => {}}
        onSelectStoreAndGoToPublic={() => {}}
        onSelectStoreAndGoToAdmin={() => {}}
        onGoToMasterAdmin={() => {}}
      />
    );

    const merchantBand = screen.getByTestId('merchant-app-band');
    const emDiaBand = screen.getByTestId('em-dia-app-band');
    const featuresHeading = screen.getByText('Tudo o Que Seu Cliente Precisa Para Comprar Rápido');

    // Ordem no DOM: faixa do lojista -> Em Dia -> recursos
    expect(merchantBand.compareDocumentPosition(emDiaBand) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(emDiaBand.compareDocumentPosition(featuresHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Título, selo, frase e três itens
    expect(screen.getByRole('heading', { name: 'Em Dia' })).toBeTruthy();
    expect(screen.getByText('Aplicativo gratuito da 3facil')).toBeTruthy();
    expect(
      screen.getByText(
        'Controle suas contas e receitas no celular e faça o dinheiro durar até o fim do mês.'
      )
    ).toBeTruthy();
    expect(screen.getByText('Contas a pagar com aviso de vencimento')).toBeTruthy();
    expect(screen.getByText('Receitas e saldo do mês')).toBeTruthy();
    expect(screen.getByText('Cópia de segurança dos seus dados')).toBeTruthy();

    // Layout responsivo (empilhado no celular, lado a lado no computador) e sem posição flutuante
    expect(emDiaBand.className).not.toContain('fixed');
    expect(emDiaBand.className).not.toContain('sticky');

    const card = emDiaBand.firstElementChild!;
    expect(card.className).toContain('flex-col');
    expect(card.className).toContain('md:flex-row');
    expect(card.className).toContain('md:items-center');
    expect(card.className).toContain('md:justify-between');
  });

  it('botão leva para a página de download do Em Dia e ocupa toda a largura no celular', () => {
    render(
      <LandingPageView
        onOpenRegister={() => {}}
        onOpenLogin={() => {}}
        onSelectStoreAndGoToPublic={() => {}}
        onSelectStoreAndGoToAdmin={() => {}}
        onGoToMasterAdmin={() => {}}
      />
    );

    const downloadLink = screen.getByRole('link', { name: /Baixar o Em Dia grátis/i });
    expect(downloadLink.getAttribute('href')).toBe('https://site3facil-a11y.github.io/Em-dia-download/');
    expect(downloadLink.getAttribute('target')).toBe('_blank');
    expect(downloadLink.getAttribute('rel')).toContain('noopener');
    expect(downloadLink.className).toContain('w-full');
    expect(downloadLink.className).toContain('md:w-auto');
    expect(downloadLink.className).toContain('min-h-[48px]');
    expect(downloadLink.className).not.toContain('fixed');
    expect(downloadLink.className).not.toContain('sticky');
  });

  it('exibe o ícone oficial atual do Em Dia à esquerda do nome, no mesmo padrão do Aplicativo do lojista', () => {
    render(
      <LandingPageView
        onOpenRegister={() => {}}
        onOpenLogin={() => {}}
        onSelectStoreAndGoToPublic={() => {}}
        onSelectStoreAndGoToAdmin={() => {}}
        onGoToMasterAdmin={() => {}}
      />
    );

    const emDiaBand = screen.getByTestId('em-dia-app-band');
    const emDiaIcon = screen.getByRole('img', { name: 'Aplicativo Em Dia' });
    const emDiaHeading = screen.getByRole('heading', { name: 'Em Dia' });

    expect(emDiaBand.contains(emDiaIcon)).toBe(true);
    expect(emDiaIcon.getAttribute('src')).toBe('/icons/em-dia-icon.png');
    expect(emDiaIcon.className).toContain('h-10');
    expect(emDiaIcon.className).toContain('w-10');
    expect(emDiaIcon.className).toContain('rounded-xl');
    expect(emDiaIcon.className).toContain('object-cover');

    // Posicionado antes/à esquerda do título "Em Dia"
    expect(emDiaIcon.compareDocumentPosition(emDiaHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Mesmo padrão de moldura discreta da faixa do Aplicativo do lojista
    const iconBox = emDiaIcon.parentElement!;
    expect(iconBox.className).toContain('p-2.5');
    expect(iconBox.className).toContain('rounded-2xl');
    expect(iconBox.className).toContain('border');

    // Mantém ícone sempre à esquerda do nome (nunca empilhado acima no celular)
    const identityRow = iconBox.parentElement!;
    expect(identityRow.className).toContain('flex');
    expect(identityRow.className).not.toContain('flex-col');
    expect(identityRow.className).toContain('items-start');
    expect(identityRow.className).toContain('sm:items-center');
  });
});
