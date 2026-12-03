// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { CRMKanban } from '../src/components/admin/CRMKanban';
import { ProposalLead, StoreProfile, StoreType } from '../src/types/store';

afterEach(() => {
  cleanup();
});

function makeStore(type: StoreType): StoreProfile {
  return {
    id: `store-${type}`,
    slug: `loja-${type}`,
    type,
    name: `Loja ${type}`,
    slogan: '',
    description: '',
    themeColor: '#2563eb',
    phone: '11999998888',
    whatsapp: '11999998888',
    email: 'loja@teste.com',
    city: 'São Paulo',
    state: 'SP',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Dono',
    ownerEmail: 'loja@teste.com',
    ownerPhone: '11999998888',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    nextDueDate: '2026-12-31',
    isPublished: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeServiceLead(): ProposalLead {
  return {
    id: 'lead-serv-1',
    storeId: 'store-servico',
    itemId: 'serv-1',
    itemTitle: 'Consultoria de Iluminação',
    itemType: 'servico',
    itemPrice: 790,
    proposalValue: 790,
    clientName: 'Camila Ferreira',
    clientEmail: 'camila@cliente.com',
    clientPhone: '11977776666',
    clientMessage: 'Preciso para a sala de estar',
    paymentMethod: 'pix',
    preferredDate: '2026-12-16',
    preferredPeriod: 'manha',
    preferredTime: '10:00',
    serviceLocationType: 'online',
    appointmentStatus: 'pendente',
    status: 'novo',
    createdAt: '2026-12-03T10:00:00.000Z',
  };
}

describe('CRMKanban - Resolução do Segmento via activeStore.type', () => {
  it('renderiza colunas específicas de Veículos quando apenas activeStore.type está preenchido', () => {
    render(
      <CRMKanban
        leads={[]}
        activeStore={makeStore('veiculo')}
        onUpdateLeadStatus={vi.fn()}
        onDeleteLead={vi.fn()}
        isDark={false}
      />
    );

    expect(screen.getByText('Test Drive / Visita')).not.toBeNull();
    expect(screen.getByText('Venda Feita')).not.toBeNull();
  });

  it('renderiza colunas específicas de Imóveis quando activeStore.type é imovel', () => {
    render(
      <CRMKanban
        leads={[]}
        activeStore={makeStore('imovel')}
        onUpdateLeadStatus={vi.fn()}
        onDeleteLead={vi.fn()}
        isDark={false}
      />
    );

    expect(screen.getByText('Visita Agendada')).not.toBeNull();
    expect(screen.getByText('Chave na Mão')).not.toBeNull();
  });

  it('renderiza colunas específicas de Produtos Físicos quando activeStore.type é produto', () => {
    render(
      <CRMKanban
        leads={[]}
        activeStore={makeStore('produto')}
        onUpdateLeadStatus={vi.fn()}
        onDeleteLead={vi.fn()}
        isDark={false}
      />
    );

    expect(screen.getByText('Novo Pedido')).not.toBeNull();
    expect(screen.getByText('Em Preparo / Rota')).not.toBeNull();
  });

  it('renderiza colunas específicas de Serviços com Agendamento Confirmado quando activeStore.type é servico', () => {
    render(
      <CRMKanban
        leads={[]}
        activeStore={makeStore('servico')}
        onUpdateLeadStatus={vi.fn()}
        onDeleteLead={vi.fn()}
        isDark={false}
      />
    );

    expect(screen.getByText('Nova Solicitação')).not.toBeNull();
    expect(screen.getByText('Agendamento Confirmado')).not.toBeNull();
    expect(screen.getByText('Orçamento / Em Execução')).not.toBeNull();
  });

  it('permite confirmar horário e reagendar atendimento no CRM de Serviços', async () => {
    const lead = makeServiceLead();
    const onUpdateLeadSchedule = vi.fn().mockResolvedValue({
      success: true,
      lead: { ...lead, status: 'em_contato', appointmentStatus: 'confirmado' },
    });

    const { container } = render(
      <CRMKanban
        leads={[lead]}
        activeStore={makeStore('servico')}
        onUpdateLeadStatus={vi.fn()}
        onUpdateLeadSchedule={onUpdateLeadSchedule}
        onDeleteLead={vi.fn()}
        isDark={false}
      />
    );

    expect(screen.getAllByText('Aguardando confirmação').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/16\/12\/2026 às 10:00/i)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Confirmar$/i }));

    await waitFor(() => {
      expect(onUpdateLeadSchedule).toHaveBeenCalledWith(
        'lead-serv-1',
        expect.objectContaining({
          status: 'em_contato',
          appointmentStatus: 'confirmado',
        })
      );
      expect(screen.getByText(/Agendamento de Camila Ferreira confirmado!/i)).not.toBeNull();
    });

    onUpdateLeadSchedule.mockResolvedValueOnce({
      success: true,
      lead: {
        ...lead,
        status: 'em_contato',
        appointmentStatus: 'reagendado',
        preferredDate: '2026-12-22',
        preferredTime: '16:00',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Reagendar/i }));
    expect(screen.getByText('Reagendar Atendimento')).not.toBeNull();

    const dateInput = container.querySelector('input[type="date"]') as HTMLInputElement;
    const timeInput = container.querySelector('input[type="time"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2026-12-22' } });
    fireEvent.change(timeInput, { target: { value: '16:00' } });

    fireEvent.click(screen.getByRole('button', { name: /Salvar Reagendamento/i }));

    await waitFor(() => {
      expect(onUpdateLeadSchedule).toHaveBeenLastCalledWith(
        'lead-serv-1',
        expect.objectContaining({
          status: 'em_contato',
          appointmentStatus: 'reagendado',
          preferredDate: '2026-12-22',
          preferredTime: '16:00',
        })
      );
      expect(screen.getByText(/Novo horário salvo no CRM!/i)).not.toBeNull();
    });
  });
});
