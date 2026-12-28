// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ItemDetailModal } from '../src/components/public/ItemDetailModal';
import { StoreItem, StoreProfile } from '../src/types/store';

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    theme: 'light',
  }),
}));

vi.mock('../src/components/modals/StoryCardGeneratorModal', () => ({
  StoryCardGeneratorModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="story-card-modal">Gerador de Card</div> : null,
}));

const mockStore: StoreProfile = {
  id: 'store-veic-1',
  slug: 'auto-teste',
  type: 'veiculo',
  name: 'Auto Teste',
  slogan: '',
  description: '',
  themeColor: '#2563eb',
  phone: '91999990000',
  whatsapp: '91999990000',
  email: 'auto@teste.com',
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

const mockItem: StoreItem = {
  id: 'item-1',
  storeId: 'store-veic-1',
  itemType: 'veiculo',
  title: 'Honda Civic 2022',
  description: 'Veículo revisado e conservado.',
  price: 120000,
  status: 'disponivel',
  images: [],
  featured: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  brand: 'Honda',
  model: 'Civic',
  yearFab: 2022,
  yearModel: 2022,
  mileage: 30000,
  fuel: 'flex',
  transmission: 'automatico',
  color: 'Preto',
  doors: 4,
  accessories: [],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ItemDetailModal - ações do cabeçalho', () => {
  it('remove o botão verde de WhatsApp ao lado de Gerar Card Status e mantém Gerar Card Status, compartilhar, fechar e proposta funcionando', async () => {
    const onClose = vi.fn();
    const onOpenProposal = vi.fn();
    const onOpenWhatsAppLead = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <ItemDetailModal
        item={mockItem}
        store={mockStore}
        isOpen={true}
        onClose={onClose}
        onOpenProposal={onOpenProposal}
        onOpenWhatsAppLead={onOpenWhatsAppLead}
      />
    );

    // Botão direto de WhatsApp ao lado de Gerar Card Status NÃO existe mais
    expect(screen.queryByTitle('Compartilhar no WhatsApp')).toBeNull();

    // Gerar Card Status, compartilhar link e fechar continuam alinhados na fileira
    const cardButton = screen.getByTitle('Gerar Card para WhatsApp Status e Instagram Stories');
    const shareButton = screen.getByTitle('Compartilhar Link');
    expect(cardButton.parentElement).toBe(shareButton.parentElement);
    expect(cardButton.parentElement?.className).toContain('gap-2');
    expect(cardButton.parentElement?.querySelectorAll('button')).toHaveLength(3);

    // Compartilhar continua funcionando
    fireEvent.click(shareButton);
    expect(writeText).toHaveBeenCalledTimes(1);

    // Gerar Card Status continua abrindo o modal
    fireEvent.click(cardButton);
    expect(await screen.findByTestId('story-card-modal')).toBeTruthy();

    // Botão de proposta formal continua chamando o fluxo de proposta (CRM)
    fireEvent.click(screen.getByTestId('detail-proposal-button'));
    expect(onClose).toHaveBeenCalled();
    expect(onOpenProposal).toHaveBeenCalledWith(mockItem);
  });

  it('mantém o botão de WhatsApp do rodapé quando ligado ao fluxo de lead', () => {
    const onOpenWhatsAppLead = vi.fn();

    render(
      <ItemDetailModal
        item={mockItem}
        store={mockStore}
        isOpen={true}
        onClose={() => {}}
        onOpenProposal={() => {}}
        onOpenWhatsAppLead={onOpenWhatsAppLead}
      />
    );

    const footerWaButton = screen.getByRole('button', { name: /Chamar no WhatsApp/i });
    fireEvent.click(footerWaButton);
    expect(onOpenWhatsAppLead).toHaveBeenCalledWith(mockItem);
  });
});
