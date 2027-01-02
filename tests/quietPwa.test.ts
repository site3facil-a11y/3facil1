import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { parseAppUrl } from '../src/utils/urlRouting';
import { ASSISTANT_WELCOME_FEATURES } from '../src/utils/merchantAssistant';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');

function walkSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, acc);
    } else if (/\.(ts|tsx|js|jsx|html|css)$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

describe('PWA quieto da 3facil para iPhone', () => {
  it('manifest.webmanifest é válido, usa a marca 3facil e abre direto em /painel em standalone', () => {
    const manifestPath = path.join(PUBLIC_DIR, 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    expect(manifest.id).toBe('/painel');
    expect(manifest.name).toContain('3facil');
    expect(manifest.short_name).toBe('3facil');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.start_url).toBe('/painel');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(typeof manifest.orientation).toBe('string');
    expect(manifest.orientation.length).toBeGreaterThan(0);
    expect(manifest.background_color).toBe('#0f46ea');
    expect(manifest.theme_color).toBe('#0f46ea');

    expect(Array.isArray(manifest.icons)).toBe(true);
    const anyIcons = manifest.icons.filter((i: any) => i.purpose === 'any');
    const maskableIcons = manifest.icons.filter((i: any) => i.purpose === 'maskable');

    expect(anyIcons.map((i: any) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(maskableIcons.map((i: any) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    // Nunca mistura 'any maskable' no mesmo registro
    expect(manifest.icons.some((i: any) => String(i.purpose).includes('any maskable'))).toBe(false);
  });

  it('ícones oficiais existem nos tamanhos exigidos, sem transparência nem filete branco nos cantos', async () => {
    const expectedIcons = [
      { file: 'icons/apple-touch-icon.png', width: 180, height: 180 },
      { file: 'icons/icon-192.png', width: 192, height: 192 },
      { file: 'icons/icon-512.png', width: 512, height: 512 },
      { file: 'icons/icon-maskable-192.png', width: 192, height: 192 },
      { file: 'icons/icon-maskable-512.png', width: 512, height: 512 },
    ];

    for (const item of expectedIcons) {
      const fullPath = path.join(PUBLIC_DIR, item.file);
      expect(fs.existsSync(fullPath)).toBe(true);
      const img = sharp(fullPath);
      const meta = await img.metadata();
      expect(meta.format).toBe('png');
      expect(meta.width).toBe(item.width);
      expect(meta.height).toBe(item.height);
      expect(meta.hasAlpha).toBe(false);

      // Confere que o pixel do canto superior esquerdo é azul da marca (não branco nem transparente)
      const { data } = await img.raw().toBuffer({ resolveWithObject: true });
      const r = data[0];
      const g = data[1];
      const b = data[2];
      expect(b).toBeGreaterThan(180);
      expect(r).toBeLessThan(60);
      expect(g).toBeLessThan(120);
    }
  });

  it('index.html inclui manifest, metas iOS/Safari em tela cheia e apple-touch-icon opaco', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('<meta name="theme-color" content="#0f46ea" />');
    expect(html).toContain('<meta name="mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="default" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="3facil" />');
    expect(html).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />');
  });

  it('service worker é seguro: nunca faz cache de /api ou dados de negócio e atualiza sozinho', () => {
    const sw = fs.readFileSync(path.join(PUBLIC_DIR, 'sw.js'), 'utf-8');
    expect(sw).toContain('self.skipWaiting()');
    expect(sw).toContain('self.clients.claim()');
    expect(sw).toContain('caches.delete(key)');
    expect(sw).toContain("'/api/'");
    expect(sw).toContain("'/uploads/'");
    expect(sw).toContain("url.pathname === '/sw.js'");
    expect(sw).toContain("url.pathname === '/manifest.webmanifest'");
    expect(sw).toContain("request.mode === 'navigate'");
    expect(sw).toContain("cache: 'no-cache'");
    expect(sw).not.toMatch(/beforeinstallprompt|showNotification|PushManager/i);
  });

  it('rota /painel abre direto o Painel da Loja sem entrar em modo demo', () => {
    const parsed = parseAppUrl('/painel', '');
    expect(parsed.isAdminRoute).toBe(true);
    expect(parsed.isDemoAdminRoute).toBe(false);
    expect(parsed.requestedSlug).toBe('');
  });

  it('não existe nenhum aviso, popup, banner ou convite automático de instalação de PWA nem promessa de iPhone na loja da Apple (exceto a linha discreta aprovada na faixa do app)', () => {
    const forbiddenPatterns = [
      /beforeinstallprompt/i,
      /instalar o pwa/i,
      /instalar pwa/i,
      /instale o pwa/i,
      /PWAInstallButton/,
      /usePWAInstall/,
      /App Store/i,
      /loja da Apple/i,
    ];
    const approvedTipLine =
      'iPhone: no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.';
    const landingPagePath = path.join(ROOT, 'src', 'components', 'landing', 'LandingPageView.tsx');

    const filesToScan = [
      path.join(ROOT, 'index.html'),
      ...walkSourceFiles(path.join(ROOT, 'src')),
    ];

    for (const filePath of filesToScan) {
      const content = fs.readFileSync(filePath, 'utf-8');
      for (const pattern of forbiddenPatterns) {
        expect(pattern.test(content), `Padrão proibido ${pattern} encontrado em ${filePath}`).toBe(false);
      }

      if (path.resolve(filePath) === path.resolve(landingPagePath)) {
        const matches = content.match(/adicionar à tela de início/gi) || [];
        expect(matches).toHaveLength(1);
        expect(content).toContain(approvedTipLine);
      } else {
        expect(
          /adicionar à tela de início/i.test(content),
          `Texto "adicionar à tela de início" encontrado fora da faixa aprovada em ${filePath}`
        ).toBe(false);
      }
    }

    const joinedWelcome = ASSISTANT_WELCOME_FEATURES.join(' ');
    expect(joinedWelcome).not.toMatch(/\b(iPhone|iOS|App Store|Play Store|tela de início|PWA)\b/i);
  });
});
