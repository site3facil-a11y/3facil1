// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { useStoreCart, getCartStorageKey } from '../src/hooks/useStoreCart';
import { CartDrawer } from '../src/components/public/CartDrawer';
import { ItemCard } from '../src/components/public/ItemCard';
import {
  formatCartOrderWhatsAppMessage,
  generateCartWhatsAppLink,
} from '../src/utils/formatters';
import { ProductItem, StoreProfile, StoreType, VehicleItem } from '../src/types/store';

vi.mock('../src/context/StoreContext', () => ({
  useStoreContext: () => ({
    theme: 'light',
  }),
}));

function makeStore(id: string, type: StoreType = 'produto'): StoreProfile {
  return {
    id,
    slug: `loja_${id}`,
    type,
    name: `Loja ${id}`,
    slogan: '',
    description: '',
    themeColor: '#10b981',
    phone: '11999998888',
    whatsapp: '11999998888',
    email: 'loja@teste.com',
    city: 'São Paulo',
    state: 'SP',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Lojista Teste',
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

function makeProduct(overrides: Partial<ProductItem> = {}): ProductItem {
  return {
    id: 'prod-1',
    storeId: 'loja-a',
    itemType: 'produto',
    title: 'Fone Bluetooth Studio',
    price: 200,
    promotionalPrice: 149.9,
    description: 'Cancelamento de ruído ativo',
    images: [],
    status: 'ativo',
    featured: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    category: 'Áudio',
    condition: 'novo',
    inStock: true,
    ...overrides,
  };
}

function CartHookHarness({
  storeId,
  storeType,
  catalog,
}: {
  storeId: string;
  storeType: StoreType;
  catalog: ProductItem[];
}) {
  const cart = useStoreCart(storeId, storeType, catalog);
  return (
    <div>
      <span data-testid="enabled">{String(cart.isEnabled)}</span>
      <span data-testid="count">{cart.totalItemsCount}</span>
      <span data-testid="subtotal">{cart.subtotal}</span>
      <button type="button" onClick={() => cart.addToCart(catalog[0], 1)}>
        add-first
      </button>
      <button type="button" onClick={() => cart.updateQuantity(catalog[0].id, 3)}>
        set-three
      </button>
      <button type="button" onClick={() => cart.removeFromCart(catalog[0].id)}>
        remove-first
      </button>
      <button type="button" onClick={() => cart.clearCart()}>
        clear-cart
      </button>
    </div>
  );
}

describe('Carrinho de Compras para Lojas de Produtos', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('Hook useStoreCart e isolamento no localStorage', () => {
    it('isola itens por storeId e usa promotionalPrice no cálculo de subtotal', () => {
      const prodA = makeProduct({ id: 'p-a', storeId: 'loja-a', price: 200, promotionalPrice: 150 });
      const prodB = makeProduct({ id: 'p-b', storeId: 'loja-b', price: 80, promotionalPrice: undefined });

      const { rerender } = render(
        <CartHookHarness storeId="loja-a" storeType="produto" catalog={[prodA]} />
      );

      expect(screen.getByTestId('enabled').textContent).toBe('true');

      fireEvent.click(screen.getByText('add-first'));
      expect(screen.getByTestId('count').textContent).toBe('1');
      expect(screen.getByTestId('subtotal').textContent).toBe('150');

      fireEvent.click(screen.getByText('set-three'));
      expect(screen.getByTestId('count').textContent).toBe('3');
      expect(screen.getByTestId('subtotal').textContent).toBe('450');

      const storedA = JSON.parse(localStorage.getItem(getCartStorageKey('loja-a')) || '[]');
      expect(storedA).toHaveLength(1);
      expect(storedA[0].quantity).toBe(3);

      // Troca para loja B e garante carrinho isolado
      rerender(<CartHookHarness storeId="loja-b" storeType="produto" catalog={[prodB]} />);
      expect(screen.getByTestId('count').textContent).toBe('0');
      fireEvent.click(screen.getByText('add-first'));
      expect(screen.getByTestId('subtotal').textContent).toBe('80');

      // Volta para loja A e confirma persistência intacta
      rerender(<CartHookHarness storeId="loja-a" storeType="produto" catalog={[prodA]} />);
      expect(screen.getByTestId('count').textContent).toBe('3');
      expect(screen.getByTestId('subtotal').textContent).toBe('450');

      fireEvent.click(screen.getByText('clear-cart'));
      expect(localStorage.getItem(getCartStorageKey('loja-a'))).toBeNull();
    });

    it('mantém carrinho desativado quando o perfil da loja não for produto', () => {
      const prodA = makeProduct({ id: 'p-a', storeId: 'loja-auto' });
      render(<CartHookHarness storeId="loja-auto" storeType="veiculo" catalog={[prodA]} />);

      expect(screen.getByTestId('enabled').textContent).toBe('false');
      fireEvent.click(screen.getByText('add-first'));
      expect(screen.getByTestId('count').textContent).toBe('0');
      expect(localStorage.getItem(getCartStorageKey('loja-auto'))).toBeNull();
    });
  });

  describe('Formatação da mensagem e link do WhatsApp', () => {
    it('formata mensagem completa multi-item e gera link wa.me codificado', () => {
      const store = makeStore('alpha', 'produto');
      const data = {
        orderId: 'lead-abc12345',
        items: [
          { title: 'Camiseta Preta M', quantity: 2, unitPrice: 59.9, notes: 'Sem estampa' },
          { title: 'Boné Aba Reta', quantity: 1, unitPrice: 40 },
        ],
        totalAmount: 159.8,
        clientName: 'Lucas Martins',
        clientPhone: '(11) 98765-4321',
        orderType: 'entrega' as const,
        deliveryAddress: 'Rua Verde, 120, Bairro Centro - São Paulo',
        paymentMethod: 'dinheiro_entrega' as const,
        changeFor: 'R$ 200,00',
        customerNotes: 'Interfonar no 12',
      };

      const msg = formatCartOrderWhatsAppMessage(store, data);
      expect(msg).toContain('NOVO PEDIDO #ABC123');
      expect(msg).toContain('2x *Camiseta Preta M*');
      expect(msg).toContain('_Obs:_ Sem estampa');
      expect(msg).toContain('1x *Boné Aba Reta*');
      expect(msg).toContain('159,80');
      expect(msg).toContain('Rua Verde, 120, Bairro Centro');
      expect(msg).toContain('Dinheiro na Entrega / Retirada');
      expect(msg).toContain('R$ 200,00');
      expect(msg).toContain('Interfonar no 12');

      const waUrl = generateCartWhatsAppLink(store, data);
      expect(waUrl.startsWith('https://wa.me/5511999998888?text=')).toBe(true);
      expect(decodeURIComponent(waUrl)).toContain('Camiseta Preta M');
    });
  });

  describe('CartDrawer - Fluxo completo de Carrinho, Checkout e Confirmação', () => {
    it('exibe itens, permite ajustar quantidade, envia pedido e mostra recibo com link WhatsApp', async () => {
      const store = makeStore('tech', 'produto');
      const onUpdateQuantity = vi.fn();
      const onClearCart = vi.fn();
      const onSubmitOrder = vi.fn().mockResolvedValue({
        success: true,
        lead: {
          id: 'lead-ped9988',
          storeId: store.id,
          itemId: 'prod-1',
          itemTitle: '2x Fone Bluetooth Studio',
          itemType: 'produto',
          itemPrice: 299.8,
          proposalValue: 299.8,
          clientName: 'Mariana Costa',
          clientPhone: '11988881111',
          clientEmail: '',
          paymentMethod: 'pix',
          status: 'novo',
          createdAt: new Date().toISOString(),
          cartItems: [
            { itemId: 'prod-1', title: 'Fone Bluetooth Studio', quantity: 2, unitPrice: 149.9 },
          ],
        },
      });

      render(
        <CartDrawer
          isOpen={true}
          onClose={vi.fn()}
          store={store}
          isDark={false}
          items={[
            {
              itemId: 'prod-1',
              title: 'Fone Bluetooth Studio',
              price: 200,
              promotionalPrice: 149.9,
              unitPrice: 149.9,
              quantity: 2,
            },
          ]}
          totalItemsCount={2}
          subtotal={299.8}
          onUpdateQuantity={onUpdateQuantity}
          onUpdateItemNotes={vi.fn()}
          onRemoveItem={vi.fn()}
          onClearCart={onClearCart}
          onSubmitOrder={onSubmitOrder}
        />
      );

      expect(screen.getByText('Fone Bluetooth Studio')).not.toBeNull();
      fireEvent.click(screen.getByLabelText(/Aumentar quantidade de Fone Bluetooth Studio/i));
      expect(onUpdateQuantity).toHaveBeenCalledWith('prod-1', 3);

      fireEvent.click(screen.getByRole('button', { name: /Finalizar Pedido/i }));

      expect(screen.queryByRole('option', { name: /Cartão de Crédito \(Link\)/i })).toBeNull();
      expect(screen.queryByRole('option', { name: /Combinar no WhatsApp/i })).toBeNull();
      expect(screen.getByRole('option', { name: /PIX/i })).not.toBeNull();
      expect(screen.getByRole('option', { name: /Cartão na Entrega/i })).not.toBeNull();
      expect(screen.getByRole('option', { name: /Dinheiro na Entrega/i })).not.toBeNull();

      fireEvent.change(screen.getByLabelText(/Seu Nome Completo/i), {
        target: { value: 'Mariana Costa' },
      });
      fireEvent.change(screen.getByLabelText(/WhatsApp com DDD/i), {
        target: { value: '11988881111' },
      });
      fireEvent.change(screen.getByLabelText(/Rua e Número/i), {
        target: { value: 'Rua das Acácias, 55' },
      });
      fireEvent.change(screen.getByLabelText(/Bairro/i), {
        target: { value: 'Jardins' },
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Confirmar pedido/i }));
      });

      await waitFor(() => {
        expect(onSubmitOrder).toHaveBeenCalledWith(
          expect.objectContaining({
            clientName: 'Mariana Costa',
            clientPhone: '11988881111',
            orderType: 'entrega',
            paymentMethod: 'pix',
            cartItems: [{ itemId: 'prod-1', quantity: 2 }],
          })
        );
        expect(onClearCart).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/Pedido Confirmado/i)).not.toBeNull();
        expect(screen.getByText(/já foi registrado no site/i)).not.toBeNull();
      });

      const waLink = screen.getByRole('link', { name: /Enviar via WhatsApp/i }) as HTMLAnchorElement;
      expect(waLink.getAttribute('href')).toContain('https://wa.me/5511999998888?text=');
      expect(waLink.getAttribute('target')).toBe('_blank');
      expect(screen.getByRole('button', { name: /Copiar Mensagem do Pedido/i })).not.toBeNull();
    });

    it('mantém o carrinho intacto e exibe erro quando o servidor rejeita o pedido', async () => {
      const store = makeStore('tech', 'produto');
      const onClearCart = vi.fn();
      const onSubmitOrder = vi.fn().mockResolvedValue({
        success: false,
        error: 'O produto "Fone" não está disponível no momento.',
      });

      render(
        <CartDrawer
          isOpen={true}
          onClose={vi.fn()}
          store={store}
          isDark={false}
          items={[
            {
              itemId: 'prod-1',
              title: 'Fone',
              price: 100,
              unitPrice: 100,
              quantity: 1,
            },
          ]}
          totalItemsCount={1}
          subtotal={100}
          onUpdateQuantity={vi.fn()}
          onUpdateItemNotes={vi.fn()}
          onRemoveItem={vi.fn()}
          onClearCart={onClearCart}
          onSubmitOrder={onSubmitOrder}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Finalizar Pedido/i }));
      fireEvent.change(screen.getByLabelText(/Seu Nome Completo/i), {
        target: { value: 'João Pedro' },
      });
      fireEvent.change(screen.getByLabelText(/WhatsApp com DDD/i), {
        target: { value: '11977778888' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Retirada/i }));

      // Na retirada no balcão, o pagamento assume "A combinar na retirada (Opcional)" automaticamente
      expect(screen.getByText(/Na retirada no balcão, você pode escolher o pagamento na hora de buscar ou já informar abaixo\./i)).not.toBeNull();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Confirmar pedido/i }));
      });

      await waitFor(() => {
        expect(onSubmitOrder).toHaveBeenCalledWith(
          expect.objectContaining({
            orderType: 'retirada',
            paymentMethod: 'outro',
          })
        );
        expect(screen.getByRole('alert').textContent).toContain('não está disponível');
      });
      expect(onClearCart).not.toHaveBeenCalled();
    });
  });

  describe('ItemCard - Exclusividade de carrinho e botão Detalhes para perfil produto', () => {
    it('exibe Adicionar + Detalhes (sem WhatsApp) para loja produto e mantém Ver Veículo + WhatsApp para loja veiculo', () => {
      const prodStore = makeStore('prod', 'produto');
      const prodItem = makeProduct({ storeId: 'prod' });
      const onClickDetails = vi.fn();

      const { rerender } = render(
        <ItemCard
          item={prodItem}
          store={prodStore}
          onClickDetails={onClickDetails}
          onOpenProposal={vi.fn()}
          onOpenWhatsAppLead={vi.fn()}
          onAddToCart={vi.fn()}
          onUpdateCartQuantity={vi.fn()}
          cartQuantity={0}
        />
      );

      expect(screen.getByRole('button', { name: /Adicionar/i })).not.toBeNull();
      const detailsBtn = screen.getByRole('button', { name: /Detalhes/i });
      expect(detailsBtn).not.toBeNull();
      expect(screen.queryByRole('button', { name: /WhatsApp/i })).toBeNull();

      fireEvent.click(detailsBtn);
      expect(onClickDetails).toHaveBeenCalledWith(prodItem);

      const autoStore = makeStore('auto', 'veiculo');
      const vehicleItem: VehicleItem = {
        id: 'veh-1',
        storeId: 'auto',
        itemType: 'veiculo',
        title: 'Honda Civic Touring',
        price: 145000,
        description: 'Único dono',
        images: [],
        status: 'disponivel',
        featured: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        brand: 'Honda',
        model: 'Civic',
        yearFab: 2023,
        yearModel: 2023,
        mileage: 15000,
        fuel: 'flex',
        transmission: 'automatico',
        color: 'Branco',
        accessories: [],
      };

      rerender(
        <ItemCard
          item={vehicleItem}
          store={autoStore}
          onClickDetails={vi.fn()}
          onOpenProposal={vi.fn()}
          onOpenWhatsAppLead={vi.fn()}
        />
      );

      expect(screen.queryByRole('button', { name: /Adicionar/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Detalhes/i })).toBeNull();
      expect(screen.getByRole('button', { name: /Ver Veículo/i })).not.toBeNull();
      expect(screen.getByRole('button', { name: /WhatsApp/i })).not.toBeNull();
    });
  });
});
