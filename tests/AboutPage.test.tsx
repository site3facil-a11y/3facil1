// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { AboutPageView } from '../src/components/landing/AboutPageView';
import { parseAppUrl, isReservedStoreSlug } from '../src/utils/urlRouting';
import { App } from '../src/App';
import { StoreProvider } from '../src/context/StoreContext';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  globalThis.fetch = vi.fn().mockImplementation((url: string) => {
    if (String(url).includes('/api/auth/me')) {
      return Promise.resolve({
        ok: false,
        status: 401,
        json: async () => ({ error: 'unauthenticated' }),
      });
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      json: async () => ({ stores: [], items: [], leads: [], settings: {} }),
    });
  }) as any;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

vi.mock('../src/components/admin/StoreCreatorModal', () => ({
  StoreCreatorModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="store-creator-modal">Modal de Cadastro</div> : null,
}));

describe('Página Sobre a 3facil', () => {
  it('reserva a rota /sobre em urlRouting e não trata como slug de loja', () => {
    expect(isReservedStoreSlug('sobre')).toBe(true);
    const parsed = parseAppUrl('/sobre', '');
    expect(parsed.isAboutRoute).toBe(true);
    expect(parsed.requestedSlug).toBe('');
    expect(parsed.isAdminRoute).toBe(false);
    expect(parsed.isMasterRoute).toBe(false);
  });

  it('abre pelo link discreto Sobre no rodapé da página principal e exibe todo o conteúdo institucional', async () => {
    render(<App />);

    const footerAboutLink = await screen.findByRole('link', { name: 'Sobre' });
    expect(footerAboutLink.getAttribute('href')).toBe('/sobre');

    fireEvent.click(footerAboutLink);

    const aboutPage = await screen.findByTestId('about-page');
    expect(aboutPage).toBeTruthy();
    expect(window.location.pathname).toBe('/sobre');
    expect(document.title).toContain('Sobre a 3facil');

    // Apresentação e proposta
    expect(screen.getByRole('heading', { name: 'Sobre a 3facil' })).toBeTruthy();
    expect(aboutPage.textContent).toContain('R$ 30 por mês');
    expect(aboutPage.textContent).toContain('sem comissão sobre as vendas');
    expect(aboutPage.textContent).toContain('WhatsApp');
    expect(aboutPage.textContent).toContain('e-mail');

    // Soluções web
    expect(screen.getByText('Desenvolvimento de sites')).toBeTruthy();
    expect(screen.getByText('Hospedagem')).toBeTruthy();
    expect(screen.getByText('Administração e cuidado no dia a dia')).toBeTruthy();
    expect(screen.getByText('Aplicativos para celular e Windows')).toBeTruthy();

    // Aplicativos próprios
    expect(screen.getByText('Vitrine 3facil')).toBeTruthy();
    expect(aboutPage.textContent).toContain('aplicativo do lojista para celular e Windows');
    expect(screen.getByText('Em Dia')).toBeTruthy();
    expect(aboutPage.textContent).toContain('Aplicativo gratuito de contas e receitas');

    // Fundador
    expect(screen.getByText('Wilson Lima Mendes Neto')).toBeTruthy();
    expect(aboutPage.textContent).toContain('Belém do Pará');
    expect(screen.getByText('Graduação em Tecnólogo em Processamento de Dados pela Unama, 1997 a 2001.')).toBeTruthy();
    expect(screen.getByText('Pós-graduação em Redes de Computadores pela Unama, 2010 a 2012.')).toBeTruthy();
    expect(screen.getByText('Pós-graduação em Gestão em Ensino a Distância pelo Senac-SP, 2017 a 2018.')).toBeTruthy();
    expect(screen.getByText('Mestrado em Ciência da Computação na UFPA, cursando.')).toBeTruthy();
    expect(screen.getByText('Certificação ITIL Foundation em Gestão de Serviços de TI, PeopleCert e Axelos.')).toBeTruthy();
    expect(screen.getByText('Certificação ISO/IEC 20000 Foundation em Gestão de Serviços de TI.')).toBeTruthy();
    expect(aboutPage.textContent).toContain('pequeno negócio de todo o Brasil');
    expect(aboutPage.textContent).not.toMatch(/paraense/i);

    // Convite à degustação abre o cadastro existente
    const ctaButton = screen.getByRole('button', { name: /Testar 3 Meses Grátis/i });
    expect(ctaButton.className).toContain('w-full');
    expect(ctaButton.className).toContain('sm:w-auto');
    expect(ctaButton.className).toContain('min-h-[48px]');

    fireEvent.click(ctaButton);
    await waitFor(() => {
      expect(screen.getByTestId('store-creator-modal')).toBeTruthy();
    });
  });

  it('aciona cadastro e retorno ao início corretamente e mantém layout responsivo', () => {
    const onOpenRegister = vi.fn();
    const onBackToHome = vi.fn();

    render(
      <StoreProvider>
        <AboutPageView
          onOpenRegister={onOpenRegister}
          onBackToHome={onBackToHome}
        />
      </StoreProvider>
    );

    const aboutPage = screen.getByTestId('about-page');
    expect(aboutPage.className).toContain('max-w-4xl');
    expect(aboutPage.className).toContain('px-4');

    fireEvent.click(screen.getByRole('button', { name: /Testar 3 Meses Grátis/i }));
    expect(onOpenRegister).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Voltar ao início/i }));
    expect(onBackToHome).toHaveBeenCalledTimes(1);
  });
});
