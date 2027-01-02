// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { parseCurrencyInput } from '../src/utils/formatters';
import { CurrencyInput } from '../src/components/common/CurrencyInput';
import { ItemFormModal } from '../src/components/admin/ItemFormModal';
import { createItemSchema } from '../src/server/validation/schemas';
import { StoreProfile } from '../src/types/store';

const mockAddItem = vi.fn(async (item) => ({
  success: true,
  item: {
    ...item,
    id: 'new-1',
    storeId: 'store-1',
    createdAt: new Date().toISOString(),
  },
}));
const mockUpdateItem = vi.fn(async (item) => ({
  success: true,
  item,
}));

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    theme: 'light',
    currentStoreItems: [],
    addItem: mockAddItem,
    updateItem: mockUpdateItem,
  }),
}));

const QUICK_BUTTON_LABELS = [
  '+100',
  '+500',
  '+1.000',
  '+10 mil',
  '+50 mil',
  '+100 mil',
  '+500 mil',
  '+1 Milhão',
  'Exato: 1M',
];

function expectNoQuickPresetButtons() {
  for (const label of QUICK_BUTTON_LABELS) {
    expect(screen.queryByRole('button', { name: label })).toBeNull();
  }
}

function makeStore(type: StoreProfile['type']): StoreProfile {
  return {
    id: 'store-1',
    slug: `loja-${type}`,
    type,
    name: `Loja ${type}`,
    slogan: '',
    description: 'Catálogo',
    themeColor: '#2563eb',
    phone: '91999990000',
    whatsapp: '91999990000',
    email: 'loja@teste.com',
    city: 'Belém',
    state: 'PA',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Dono',
    ownerEmail: 'loja@teste.com',
    ownerPhone: '91999990000',
    plan: 'starter',
    monthlyFee: 30,
    subscriptionStatus: 'trial',
    nextDueDate: '2027-03-26',
    isPublished: true,
    createdAt: '2026-12-26T15:00:00.000Z',
  };
}

function ControlledCurrency(props: {
  initialValue?: number;
  onValue?: (v: number) => void;
}) {
  const [val, setVal] = useState(props.initialValue ?? 0);
  return (
    <CurrencyInput
      label="Valor"
      value={val}
      onChange={(next) => {
        setVal(next);
        props.onValue?.(next);
      }}
      isDark={false}
    />
  );
}

describe('parseCurrencyInput', () => {
  it('interpreta separador de milhar em pt-BR sem vírgula corretamente', () => {
    expect(parseCurrencyInput('2500')).toBe(2500);
    expect(parseCurrencyInput('2.500')).toBe(2500);
    expect(parseCurrencyInput('10.000')).toBe(10000);
    expect(parseCurrencyInput('85.000')).toBe(85000);
    expect(parseCurrencyInput('1.200.000')).toBe(1200000);
    expect(parseCurrencyInput('R$ 2.500')).toBe(2500);
  });

  it('interpreta valores com centavos e formatos mistos com precisão', () => {
    expect(parseCurrencyInput('2.500,00')).toBe(2500);
    expect(parseCurrencyInput('2.500,5')).toBe(2500.5);
    expect(parseCurrencyInput('2.500,75')).toBe(2500.75);
    expect(parseCurrencyInput('1.200.000,50')).toBe(1200000.5);
    expect(parseCurrencyInput('299,90')).toBe(299.9);
    expect(parseCurrencyInput('2500.50')).toBe(2500.5);
    expect(parseCurrencyInput('19.99')).toBe(19.99);
    expect(parseCurrencyInput('R$ 2.500,00')).toBe(2500);
    expect(parseCurrencyInput('2,500.50')).toBe(2500.5);
  });

  it('retorna 0 para vazio, inválido ou negativo', () => {
    expect(parseCurrencyInput('')).toBe(0);
    expect(parseCurrencyInput('0')).toBe(0);
    expect(parseCurrencyInput('abc')).toBe(0);
    expect(parseCurrencyInput(-10)).toBe(0);
    expect(parseCurrencyInput(NaN)).toBe(0);
  });
});

describe('CurrencyInput - badge de confirmação sem botões rápidos', () => {
  afterEach(() => {
    cleanup();
  });

  it('exibe R$ 2.500,00 ao digitar 2500 ou 2.500, mantém após blur e não mostra botões rápidos', () => {
    const onValue = vi.fn();
    render(<ControlledCurrency onValue={onValue} />);
    const input = screen.getByRole('textbox');

    expectNoQuickPresetButtons();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '2500' } });
    expect(onValue).toHaveBeenLastCalledWith(2500);
    expect(screen.getByText(/R\$\s*2\.500,00/)).toBeTruthy();

    fireEvent.blur(input);
    expect((input as HTMLInputElement).value).toBe('2.500');
    expect(screen.getByText(/R\$\s*2\.500,00/)).toBeTruthy();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '2.500' } });
    expect(onValue).toHaveBeenLastCalledWith(2500);
    expect(screen.getByText(/R\$\s*2\.500,00/)).toBeTruthy();
    expectNoQuickPresetButtons();
  });
});

describe('ItemFormModal - sem botões rápidos e gravação exata nos 4 segmentos', () => {
  beforeEach(() => {
    mockAddItem.mockClear();
    mockUpdateItem.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('imóvel: sem botões rápidos em venda e aluguel, e salva valores exatos', async () => {
    render(
      <ItemFormModal isOpen={true} onClose={vi.fn()} itemToEdit={null} store={makeStore('imovel')} />
    );

    // Venda (padrão)
    expectNoQuickPresetButtons();

    // Alterna para Aluguel
    fireEvent.click(screen.getByRole('button', { name: /Aluguel/i }));
    expectNoQuickPresetButtons();

    const neighborhoodInput = document.querySelector(
      'input[list="item-form-neighborhood-suggestions"]'
    ) as HTMLInputElement;
    fireEvent.change(neighborhoodInput, { target: { value: 'Umarizal' } });

    const rentInput = screen.getByPlaceholderText('Ex: 2.500,00');
    fireEvent.change(rentInput, { target: { value: '2.500,75' } });
    expect(screen.getAllByText(/R\$\s*2\.500,75/).length).toBeGreaterThanOrEqual(1);

    const condoInput = screen.getByPlaceholderText('Ex: 650,00');
    fireEvent.change(condoInput, { target: { value: '650,50' } });

    const iptuInput = screen.getByPlaceholderText('Ex: 120,00');
    fireEvent.change(iptuInput, { target: { value: '120,25' } });

    fireEvent.submit(rentInput.closest('form')!);
    await waitFor(() => expect(mockAddItem).toHaveBeenCalledTimes(1));
    const saved = mockAddItem.mock.calls[0][0];
    expect(saved.transactionType).toBe('aluguel');
    expect(saved.price).toBe(2500.75);
    expect(saved.condoFee).toBe(650.5);
    expect(saved.iptu).toBe(120.25);

    const parsed = createItemSchema.safeParse({ ...saved, storeId: 'store-1' });
    expect(parsed.success).toBe(true);
  });

  it('veículo: sem botões rápidos e salva valor exato em reais e centavos', async () => {
    render(
      <ItemFormModal isOpen={true} onClose={vi.fn()} itemToEdit={null} store={makeStore('veiculo')} />
    );

    expectNoQuickPresetButtons();

    fireEvent.change(screen.getByPlaceholderText('Ex: Toyota, Honda, BMW'), {
      target: { value: 'Toyota' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ex: Corolla, Civic, 320i'), {
      target: { value: 'Corolla' },
    });
    const priceInput = screen.getByPlaceholderText('Ex: 85.000,00');
    fireEvent.change(priceInput, { target: { value: '85.000,50' } });
    fireEvent.submit(priceInput.closest('form')!);

    await waitFor(() => expect(mockAddItem).toHaveBeenCalledTimes(1));
    expect(mockAddItem.mock.calls[0][0].price).toBe(85000.5);
  });

  it('produto: sem botões rápidos e salva preços exatos', async () => {
    render(
      <ItemFormModal isOpen={true} onClose={vi.fn()} itemToEdit={null} store={makeStore('produto')} />
    );

    expectNoQuickPresetButtons();

    fireEvent.change(screen.getByPlaceholderText('Ex: Headphone Bluetooth Pro 850 ANC'), {
      target: { value: 'Headphone Bluetooth' },
    });
    const priceInput = screen.getByPlaceholderText('Ex: 299,90');
    const promoInput = screen.getByPlaceholderText('Ex: 249,90');
    fireEvent.change(priceInput, { target: { value: '299,90' } });
    fireEvent.change(promoInput, { target: { value: '249,50' } });
    fireEvent.submit(priceInput.closest('form')!);

    await waitFor(() => expect(mockAddItem).toHaveBeenCalledTimes(1));
    expect(mockAddItem.mock.calls[0][0].price).toBe(299.9);
    expect(mockAddItem.mock.calls[0][0].promotionalPrice).toBe(249.5);
  });

  it('serviço: sem botões rápidos e salva preço exato', async () => {
    render(
      <ItemFormModal isOpen={true} onClose={vi.fn()} itemToEdit={null} store={makeStore('servico')} />
    );

    expectNoQuickPresetButtons();

    fireEvent.change(screen.getByPlaceholderText('Ex: Projeto Completo de Arquitetura de Interiores'), {
      target: { value: 'Consultoria de Interiores' },
    });
    const priceInput = screen.getByPlaceholderText('Ex: 1.500,00');
    fireEvent.change(priceInput, { target: { value: '1.500,75' } });
    fireEvent.submit(priceInput.closest('form')!);

    await waitFor(() => expect(mockAddItem).toHaveBeenCalledTimes(1));
    expect(mockAddItem.mock.calls[0][0].price).toBe(1500.75);
  });
});
