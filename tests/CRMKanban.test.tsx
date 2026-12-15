// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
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

describe('CRMKanban - Código do Pedido, Detalhes Completos, Rótulos e Métricas Filtradas', () => {
  function makeProductLead(overrides: Partial<ProposalLead> = {}): ProposalLead {
    return {
      id: 'lead-2f371d99',
      storeId: 'store-produto',
      itemId: 'item-1',
      itemTitle: '2x Frango com Macarrão',
      itemType: 'produto',
      itemPrice: 40,
      proposalValue: 40,
      clientName: 'Alberto Silva',
      clientEmail: 'alberto@email.com',
      clientPhone: '91988232345',
      clientMessage: 'Observação completa: entregar sem cebola e com talheres descartáveis extras.',
      paymentMethod: 'pix',
      orderType: 'entrega',
      deliveryAddress: 'Av. Nazaré, 1200, Nazaré - Belém/PA',
      quantity: 2,
      cartItems: [
        { itemId: 'item-1', title: 'Frango com Macarrão', quantity: 2, unitPrice: 20, notes: 'Sem cebola' },
      ],
      status: 'novo',
      createdAt: '2026-12-04T10:30:00.000Z',
      ...overrides,
    };
  }

  it('exibe código #2F371D, busca por código e separa métrica geral de Total filtrado', () => {
    const lead1 = makeProductLead();
    const lead2 = makeProductLead({
      id: 'lead-aa112233',
      clientName: 'Carla Mendes',
      proposalValue: 80,
      status: 'fechado',
    });

    render(
      <CRMKanban
        leads={[lead1, lead2]}
        activeStore={makeStore('produto')}
        onUpdateLeadStatus={vi.fn()}
        onDeleteLead={vi.fn()}
        isDark={false}
      />
    );

    expect(screen.getByText('#2F371D')).not.toBeNull();
    expect(screen.getByText('#AA1122')).not.toBeNull();
    expect(screen.getAllByText('(91) 98823-2345').length).toBeGreaterThanOrEqual(1);

    // Busca pelo código do pedido
    const searchInput = screen.getByPlaceholderText(/Buscar por código/i);
    fireEvent.change(searchInput, { target: { value: '#2F371D' } });

    expect(screen.getByText('Alberto Silva')).not.toBeNull();
    expect(screen.queryByText('Carla Mendes')).toBeNull();

    // Métricas gerais continuam mostrando 2 pedidos; faixa separada mostra Total filtrado: 1 de 2
    expect(screen.getByText('Total Geral no CRM')).not.toBeNull();
    expect(screen.getByText(/Total filtrado: 1 de 2/i)).not.toBeNull();
  });

  it('abre modal de detalhes completo, exibe rótulos claros e usa confirmação in-app ao excluir', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    const onDeleteLead = vi.fn();
    const lead = makeProductLead();

    render(
      <CRMKanban
        leads={[lead]}
        activeStore={makeStore('produto')}
        onUpdateLeadStatus={vi.fn()}
        onDeleteLead={onDeleteLead}
        isDark={false}
      />
    );

    expect(screen.getByRole('link', { name: /Atender WhatsApp/i })).not.toBeNull();
    expect(screen.getByRole('button', { name: /Avançar/i })).not.toBeNull();
    expect(screen.getByRole('button', { name: /Excluir/i })).not.toBeNull();

    // Abre modal de detalhes completos
    fireEvent.click(screen.getByRole('button', { name: /Detalhes/i }));

    const detailDialog = await screen.findByRole('dialog', { name: /Detalhes do pedido #2F371D/i });
    expect(detailDialog).not.toBeNull();
    expect(within(detailDialog).getByText(/Av\. Nazaré, 1200/i)).not.toBeNull();
    expect(within(detailDialog).getByText(/Observação completa: entregar sem cebola/i)).not.toBeNull();
    expect(within(detailDialog).getByText(/alberto@email\.com/i)).not.toBeNull();

    // Fecha modal de detalhes
    fireEvent.click(screen.getByRole('button', { name: /Fechar detalhes do pedido/i }));

    // Clica em Excluir e confirma via modal in-app (sem window.confirm)
    fireEvent.click(screen.getByRole('button', { name: /Excluir/i }));
    expect(confirmSpy).not.toHaveBeenCalled();

    expect(screen.getByRole('dialog', { name: /Confirmar exclusão do registro/i })).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Exclusão/i }));

    expect(onDeleteLead).toHaveBeenCalledWith('lead-2f371d99');
    confirmSpy.mockRestore();
  });
});
