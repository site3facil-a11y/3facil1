// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CRMKanban } from '../src/components/admin/CRMKanban';
import { StoreProfile, StoreType } from '../src/types/store';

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

  it('renderiza colunas específicas de Serviços quando activeStore.type é servico', () => {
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
    expect(screen.getByText('Orçamento / Em Execução')).not.toBeNull();
  });
});
