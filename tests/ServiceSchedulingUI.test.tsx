// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { ItemCard } from '../src/components/public/ItemCard';
import { EmailProposalModal } from '../src/components/public/EmailProposalModal';
import { ServiceItem, StoreProfile } from '../src/types/store';

const mockSubmitProposal = vi.fn();
const mockSubmitServiceAppointment = vi.fn();

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    theme: 'light',
    submitProposal: mockSubmitProposal,
    submitServiceAppointment: mockSubmitServiceAppointment,
  }),
}));

function makeServiceStore(): StoreProfile {
  return {
    id: 'store-serv-1',
    slug: 'studio-arch-design',
    type: 'servico',
    name: 'Studio Arch & Design',
    slogan: 'Arquitetura e Interiores',
    description: 'Projetos sob medida',
    themeColor: '#7c3aed',
    phone: '11999998888',
    whatsapp: '11999998888',
    email: 'agenda@studioarch.com',
    city: 'São Paulo',
    state: 'SP',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Arquiteta Clara',
    ownerEmail: 'agenda@studioarch.com',
    ownerPhone: '11999998888',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    nextDueDate: '2026-12-31',
    isPublished: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeServiceItem(): ServiceItem {
  return {
    id: 'serv-1',
    storeId: 'store-serv-1',
    itemType: 'servico',
    title: 'Consultoria Express de Iluminação',
    description: 'Sessão de 1h30 online ou presencial',
    images: [],
    featured: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    category: 'Consultoria',
    price: 790,
    priceType: 'fixo',
    estimatedDuration: '1h30',
    includedItems: ['Planta luminotécnica', 'Lista de luminárias'],
    status: 'ativo',
  };
}

describe('Vitrine e Modal de Agendamento do Segmento Serviços', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renderiza Ver Serviço + Agendar (sem WhatsApp no card) e abre modal de agendamento', () => {
    const store = makeServiceStore();
    const serviceItem = makeServiceItem();
    const onOpenProposal = vi.fn();

    render(
      <ItemCard
        item={serviceItem}
        store={store}
        onClickDetails={vi.fn()}
        onOpenProposal={onOpenProposal}
        onOpenWhatsAppLead={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Ver Serviço/i })).not.toBeNull();
    const scheduleBtn = screen.getByRole('button', { name: /Agendar/i });
    expect(scheduleBtn).not.toBeNull();
    expect(screen.queryByRole('button', { name: /WhatsApp/i })).toBeNull();

    fireEvent.click(scheduleBtn);
    expect(onOpenProposal).toHaveBeenCalledWith(serviceItem);
  });

  it('envia solicitação de agendamento com data, período, horário e local e gera link de WhatsApp', async () => {
    const store = makeServiceStore();
    const serviceItem = makeServiceItem();

    mockSubmitServiceAppointment.mockResolvedValue({
      success: true,
      lead: {
        id: 'lead-serv-100',
        storeId: store.id,
        itemId: serviceItem.id,
        itemTitle: serviceItem.title,
        itemType: 'servico',
        itemPrice: 790,
        proposalValue: 790,
        clientName: 'Rafael Nogueira',
        clientPhone: '11988882222',
        clientEmail: 'rafael@cliente.com',
        clientMessage: 'Quero revisar a sala',
        paymentMethod: 'pix',
        preferredDate: '2026-12-20',
        preferredPeriod: 'tarde',
        preferredTime: '14:30',
        serviceLocationType: 'online',
        appointmentStatus: 'pendente',
        status: 'novo',
        createdAt: '2026-12-03T12:00:00.000Z',
      },
    });

    const { container } = render(
      <EmailProposalModal
        item={serviceItem}
        store={store}
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Agendar Serviço')).not.toBeNull();

    const dateInput = container.querySelector('input[type="date"]') as HTMLInputElement;
    const timeInput = container.querySelector('input[type="time"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2026-12-20' } });
    fireEvent.change(timeInput, { target: { value: '14:30' } });

    const selects = container.querySelectorAll('select');
    fireEvent.change(selects[0], { target: { value: 'tarde' } });
    fireEvent.change(selects[1], { target: { value: 'online' } });

    fireEvent.change(screen.getByPlaceholderText(/Carlos Eduardo Silveira/i), {
      target: { value: 'Rafael Nogueira' },
    });
    fireEvent.change(screen.getByPlaceholderText(/\(11\) 98765-4321/i), {
      target: { value: '11988882222' },
    });
    fireEvent.change(screen.getByPlaceholderText(/carlos@gmail\.com/i), {
      target: { value: 'rafael@cliente.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Solicitar Agendamento/i }));

    await waitFor(() => {
      expect(mockSubmitServiceAppointment).toHaveBeenCalledWith(
        expect.objectContaining({
          itemType: 'servico',
          preferredDate: '2026-12-20',
          preferredPeriod: 'tarde',
          preferredTime: '14:30',
          serviceLocationType: 'online',
          appointmentStatus: 'pendente',
          clientName: 'Rafael Nogueira',
        })
      );
      expect(screen.getByText(/Solicitação de Agendamento Enviada!/i)).not.toBeNull();
    });

    const waLink = screen.getByRole('link', { name: /Enviar Agendamento no WhatsApp/i }) as HTMLAnchorElement;
    expect(waLink.getAttribute('href')).toContain('https://wa.me/5511999998888?text=');
    expect(decodeURIComponent(waLink.getAttribute('href') || '')).toContain('20/12/2026');
  });
});
