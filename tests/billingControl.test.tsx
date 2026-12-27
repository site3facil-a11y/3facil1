// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { StoreProfile } from '../src/types/store';
import {
  applyBillingAction,
  computeBillingSummary,
  deriveStoreBillingStatus,
} from '../src/utils/billing';
import {
  getAddressSuggestions,
  getNeighborhoodSuggestions,
  getMetroStreetPlaceholder,
} from '../src/data/belemAddresses';
import { BillingControlPanel } from '../src/components/admin/BillingControlPanel';

afterEach(() => cleanup());

function makeStore(overrides: Partial<StoreProfile> = {}): StoreProfile {
  return {
    id: 'store-test-1',
    slug: 'loja_teste',
    type: 'produto',
    name: 'Loja Teste Belém',
    slogan: '',
    description: '',
    themeColor: '#2563eb',
    phone: '91999990000',
    whatsapp: '91999990000',
    email: 'loja@teste.com',
    city: 'Belém',
    state: 'PA',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    createdAt: '2026-10-01T12:00:00.000Z',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    nextDueDate: '2026-12-20',
    isPublished: true,
    ...overrides,
  };
}

describe('Controle de Clientes e Mensalidades (billing utils)', () => {
  it('preserva clientes antigos sem estado de cobrança definido', () => {
    const legacy = makeStore({ billingStatus: null, trialStatus: null });
    expect(deriveStoreBillingStatus(legacy)).toBeNull();
  });

  it('reconhece degustação existente e mostra totais corretamente', () => {
    const now = new Date('2026-12-26T15:00:00.000Z');
    const trialStore = makeStore({
      id: 's-trial',
      trialStatus: 'em_degustacao',
      trialEndsAt: '2027-03-26',
    });
    const payingStore = makeStore({
      id: 's-pay',
      billingStatus: 'pagante',
      amountDue: 0,
      billingHistory: [
        {
          id: 'h1',
          action: 'pagamento',
          label: 'Pagamento do mês registrado',
          amount: 30,
          date: now.toISOString(),
          referenceMonth: '2026-12',
        },
      ],
    });
    const courtesyStore = makeStore({
      id: 's-gift',
      billingStatus: 'cortesia',
      amountDue: 0,
    });
    const overdueStore = makeStore({
      id: 's-late',
      billingStatus: 'inadimplente',
      amountDue: 30,
    });
    const pausedStore = makeStore({
      id: 's-pause',
      billingStatus: 'pausada',
      isPublished: false,
      subscriptionStatus: 'suspenso',
      amountDue: 30,
    });

    const summary = computeBillingSummary(
      [trialStore, payingStore, courtesyStore, overdueStore, pausedStore],
      '2026-12'
    );
    expect(summary.activeStores).toBe(4);
    expect(summary.trialStores).toBe(1);
    expect(summary.payingStores).toBe(1);
    expect(summary.courtesyStores).toBe(1);
    expect(summary.receivedThisMonth).toBe(30);
    expect(summary.openAmount).toBe(60);
  });

  it('registra todas as ações no histórico com data e valor quando houver', () => {
    const now = new Date('2026-12-26T15:00:00.000Z');
    const base = makeStore({ billingStatus: 'inadimplente', amountDue: 30, billingDueDate: '2026-12-20' });

    const paid = applyBillingAction(
      base,
      { action: 'pagamento', amount: 30, referenceMonth: '2026-12', note: 'Pix OK' },
      { performedBy: 'admin@3facil.com', now }
    ).updatedStore;
    expect(paid.billingStatus).toBe('pagante');
    expect(paid.amountDue).toBe(0);
    expect(paid.billingDueDate).toBe('2027-01-20');
    expect(paid.billingHistory?.at(-1)).toMatchObject({ action: 'pagamento', amount: 30, note: 'Pix OK' });

    const courtesy = applyBillingAction(paid, { action: 'marcar_cortesia' }, { now }).updatedStore;
    expect(courtesy.billingStatus).toBe('cortesia');
    expect(courtesy.amountDue).toBe(0);

    const chargedAgain = applyBillingAction(courtesy, { action: 'voltar_cobrar' }, { now }).updatedStore;
    expect(chargedAgain.billingStatus).toBe('inadimplente');
    expect(chargedAgain.amountDue).toBe(30);

    const zeroed = applyBillingAction(chargedAgain, { action: 'zerar_aberto' }, { now }).updatedStore;
    expect(zeroed.amountDue).toBe(0);
    expect(zeroed.billingHistory?.at(-1)).toMatchObject({ action: 'zerar_aberto', amount: 30 });

    const paused = applyBillingAction(zeroed, { action: 'pausar' }, { now }).updatedStore;
    expect(paused.billingStatus).toBe('pausada');
    expect(paused.isPublished).toBe(false);

    const reactivated = applyBillingAction(paused, { action: 'reativar' }, { now }).updatedStore;
    expect(reactivated.isPublished).toBe(true);
    expect(reactivated.billingStatus).toBe('inadimplente');
    expect(reactivated.billingHistory).toHaveLength(6);
  });
});

describe('BillingControlPanel UI', () => {
  it('exibe plano único R$ 30,00/mês, totais, estado em degustação e remove planos antigos', () => {
    const stores = [
      makeStore({
        id: 'store-1',
        name: 'Auto Norte Belém',
        type: 'veiculo',
        city: 'Belém',
        state: 'PA',
        trialStatus: 'em_degustacao',
        trialEndsAt: '2027-03-26',
        amountDue: 0,
      }),
      makeStore({
        id: 'store-2',
        name: 'Casa Icoaraci',
        type: 'imovel',
        city: 'Icoaraci',
        state: 'PA',
        billingStatus: 'inadimplente',
        amountDue: 30,
      }),
    ];

    render(
      <BillingControlPanel
        stores={stores}
        isDark={false}
        onStoreUpdated={vi.fn()}
        onOpenNewStoreModal={vi.fn()}
      />
    );

    expect(screen.getByText('Controle de Clientes e Mensalidades')).toBeTruthy();
    expect(screen.getByText('R$ 30,00/mês')).toBeTruthy();
    expect(screen.queryByText('Plano Básico')).toBeNull();
    expect(screen.queryByText('Plano Profissional')).toBeNull();
    expect(screen.queryByText('Plano Ilimitado')).toBeNull();

    expect(screen.getByText('Lojas ativas')).toBeTruthy();
    expect(screen.getAllByText('Em degustação').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Pagantes').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Cortesia').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Recebido no mês')).toBeTruthy();
    expect(screen.getAllByText('Valor em aberto').length).toBeGreaterThanOrEqual(2);

    expect(screen.getByText('Auto Norte Belém')).toBeTruthy();
    expect(screen.getByText(/26\/03\/2027/)).toBeTruthy();

    fireEvent.click(screen.getAllByText(/Histórico/)[0]);
    expect(screen.getByText('Nenhuma ação registrada até o momento.')).toBeTruthy();
  });
});

describe('Sugestões de endereço Belém e Região Metropolitana', () => {
  it('prioriza a cidade preenchida dentro da RMB e não sugere ruas de São Paulo', () => {
    const ananindeuaStreets = getAddressSuggestions('Ananindeua/PA');
    expect(ananindeuaStreets[0]).toContain('Ananindeua');
    expect(ananindeuaStreets.some((s) => /paulista|bela vista|pinheiros/i.test(s))).toBe(false);

    const icoaraciNeighborhoods = getNeighborhoodSuggestions('Icoaraci', 'PA');
    expect(icoaraciNeighborhoods[0]).toContain('Icoaraci');

    const maritubaStreets = getAddressSuggestions('Marituba', 'PA');
    expect(maritubaStreets[0]).toContain('Marituba');

    const benevidesStreets = getAddressSuggestions('Benevides', 'PA');
    expect(benevidesStreets[0]).toContain('Benevides');

    expect(getMetroStreetPlaceholder('Belém/PA')).toContain('Nazaré');
  });
});
