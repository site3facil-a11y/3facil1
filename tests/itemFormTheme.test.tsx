// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ItemFormModal } from '../src/components/admin/ItemFormModal';
import { StoreProfile } from '../src/types/store';

let mockTheme: 'light' | 'dark' = 'light';

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    theme: mockTheme,
    currentStoreItems: [],
    addItem: vi.fn(async (item) => ({
      success: true,
      item: { ...item, id: 'new-1', storeId: 'store-1', createdAt: new Date().toISOString() },
    })),
    updateItem: vi.fn(async (item) => ({ success: true, item })),
  }),
}));

function makeStore(overrides: Partial<StoreProfile> = {}): StoreProfile {
  return {
    id: 'store-1',
    slug: 'loja-teste',
    type: 'imovel',
    name: 'Imobiliária Teste',
    slogan: '',
    description: 'Catálogo',
    themeColor: '#2563eb',
    phone: '91999990000',
    whatsapp: '91999990000',
    email: 'imob@teste.com',
    city: '',
    state: '',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Dono',
    ownerEmail: 'imob@teste.com',
    ownerPhone: '91999990000',
    plan: 'starter',
    monthlyFee: 30,
    subscriptionStatus: 'trial',
    nextDueDate: '2027-03-26',
    isPublished: true,
    createdAt: '2026-12-26T15:00:00.000Z',
    ...overrides,
  };
}

describe('ItemFormModal - Tema claro/escuro e cidade padrão Belém', () => {
  afterEach(() => {
    cleanup();
  });

  it('usa tema claro quando theme="light" e preenche cidade padrão Belém', () => {
    mockTheme = 'light';
    render(
      <ItemFormModal
        isOpen={true}
        onClose={vi.fn()}
        itemToEdit={null}
        store={makeStore()}
      />
    );

    const overlay = screen.getByTestId('item-form-modal-overlay');
    const panel = screen.getByTestId('item-form-modal-panel');
    expect(overlay.getAttribute('data-theme')).toBe('light');
    expect(panel.className).toContain('bg-white');
    expect(panel.className).not.toContain('bg-slate-900');

    const cityInput = screen.getByDisplayValue('Belém') as HTMLInputElement;
    expect(cityInput).toBeTruthy();
    expect(cityInput.className).toContain('bg-white');
  });

  it('usa tema escuro quando theme="dark"', () => {
    mockTheme = 'dark';
    render(
      <ItemFormModal
        isOpen={true}
        onClose={vi.fn()}
        itemToEdit={null}
        store={makeStore({ type: 'produto' })}
      />
    );

    const overlay = screen.getByTestId('item-form-modal-overlay');
    const panel = screen.getByTestId('item-form-modal-panel');
    expect(overlay.getAttribute('data-theme')).toBe('dark');
    expect(panel.className).toContain('bg-slate-900');
  });
});
