import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { createApp } from '../src/server/app.js';
import { diskStorage } from '../server/diskStorage.js';
import { generateToken, hashPassword } from '../server/authService.js';
import { getUploadsDir } from '../src/server/routes/uploadRoutes.js';

const app = createApp();

const TEST_CUSTOM_STORE_ID = 'store-brand-settings-test';
const TEST_CUSTOM_SLUG = 'loja_brand_settings_test';
const TEST_OLD_STORE_ID = 'store-brand-old-untouched';
const TEST_OLD_SLUG = 'loja_brand_old_untouched';
const TEST_USER_ID = 'user-brand-settings-test';

let ownerToken = '';
const uploadedFilesToCleanup: string[] = [];

describe('Persistência de Cor Primária e Logotipo (API)', () => {
  beforeAll(async () => {
    const hashedPw = await hashPassword('SenhaForte123');

    diskStorage.saveAccount({
      id: TEST_USER_ID,
      email: 'brand-settings@teste.com',
      password_hash: hashedPw,
      role: 'lojista',
      loja_id: TEST_CUSTOM_STORE_ID,
      failed_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString(),
    });

    diskStorage.saveStore({
      id: TEST_CUSTOM_STORE_ID,
      name: 'Loja Teste Cor & Logo',
      slug: TEST_CUSTOM_SLUG,
      type: 'imovel',
      slogan: 'Vitrine de teste',
      description: 'Descrição teste',
      themeColor: '#2563eb',
      logoUrl: 'https://cdn.exemplo.com/logo-inicial.png',
      isPublished: true,
      whatsapp: '91988887777',
      phone: '91988887777',
      email: 'brand-settings@teste.com',
      city: 'Belém',
      state: 'PA',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
      enableWhatsApp: true,
      enableEmailProposal: true,
      currency: 'BRL',
      plan: 'pro',
      nextDueDate: '2026-12-31',
      createdAt: new Date().toISOString(),
    } as any);

    diskStorage.saveStore({
      id: TEST_OLD_STORE_ID,
      name: 'Loja Antiga Sem Cor',
      slug: TEST_OLD_SLUG,
      type: 'imovel',
      slogan: 'Sem alterar cor',
      description: 'Loja existente antes da funcionalidade',
      themeColor: '#1e6b3a',
      logoUrl: 'https://cdn.exemplo.com/logo-antiga.png',
      isPublished: true,
      whatsapp: '91977776666',
      phone: '91977776666',
      email: 'loja-antiga@teste.com',
      city: 'Belém',
      state: 'PA',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
      enableWhatsApp: true,
      enableEmailProposal: true,
      currency: 'BRL',
      plan: 'pro',
      nextDueDate: '2026-12-31',
      createdAt: new Date().toISOString(),
    } as any);

    ownerToken = generateToken({
      sub: TEST_USER_ID,
      role: 'lojista',
      storeId: TEST_CUSTOM_STORE_ID,
    });
  });

  afterAll(() => {
    // Limpa arquivos de teste gerados em uploads/
    const uploadsDir = getUploadsDir();
    for (const filename of uploadedFilesToCleanup) {
      try {
        const full = path.join(uploadsDir, path.basename(filename));
        if (fs.existsSync(full)) fs.unlinkSync(full);
      } catch {}
    }

    // Remove lojas e conta de teste do armazenamento em disco
    try {
      diskStorage.deleteStore(TEST_CUSTOM_STORE_ID);
      diskStorage.deleteStore(TEST_OLD_STORE_ID);
    } catch {}
  });

  it('salva cor primária personalizada, mantém após recarregar e exibe para visitante deslogado', async () => {
    const updateRes = await request(app)
      .put(`/api/stores/${TEST_CUSTOM_STORE_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Loja Teste Cor & Logo',
        themeColor: '#fde047',
        neighborhood: 'Nazaré',
        ownerDocument: 'CRECI 9999',
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.success).toBe(true);
    expect(updateRes.body.store.themeColor).toBe('#fde047');
    expect(updateRes.body.store.themeColorCustomized).toBe(true);

    // Visitante deslogado acessa vitrine pelo slug
    const publicRes = await request(app).get(`/api/public/store-by-slug/${TEST_CUSTOM_SLUG}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.store.themeColor).toBe('#fde047');
    expect(publicRes.body.store.themeColorCustomized).toBe(true);

    // Visitante deslogado carrega bootstrap
    const bootstrapRes = await request(app).get('/api/public/bootstrap');
    expect(bootstrapRes.status).toBe(200);
    const foundInBootstrap = bootstrapRes.body.stores.find((s: any) => s.id === TEST_CUSTOM_STORE_ID);
    expect(foundInBootstrap).toBeTruthy();
    expect(foundInBootstrap.themeColor).toBe('#fde047');
    expect(foundInBootstrap.themeColorCustomized).toBe(true);
  });

  it('faz upload de PNG válido em /api/uploads, salva na loja e exibe para visitante deslogado', async () => {
    const pngBuffer = await sharp({
      create: {
        width: 400,
        height: 400,
        channels: 4,
        background: { r: 220, g: 38, b: 38, alpha: 0.9 },
      },
    })
      .png()
      .toBuffer();

    const uploadRes = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('storeId', TEST_CUSTOM_STORE_ID)
      .attach('image', pngBuffer, { filename: 'logo-teste.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.success).toBe(true);
    expect(uploadRes.body.url).toMatch(/^\/uploads\/.+\.jpg$/);

    uploadedFilesToCleanup.push(uploadRes.body.filename);
    if (uploadRes.body.thumbnailFilename) {
      uploadedFilesToCleanup.push(uploadRes.body.thumbnailFilename);
    }

    const saveRes = await request(app)
      .put(`/api/stores/${TEST_CUSTOM_STORE_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ logoUrl: uploadRes.body.url });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.store.logoUrl).toBe(uploadRes.body.url);

    // Visitante deslogado enxerga o novo logo
    const publicRes = await request(app).get(`/api/public/store-by-slug/${TEST_CUSTOM_SLUG}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.store.logoUrl).toBe(uploadRes.body.url);
  });

  it('permite remover o logotipo e mantém vazio após recarregar', async () => {
    const removeRes = await request(app)
      .put(`/api/stores/${TEST_CUSTOM_STORE_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ logoUrl: '' });

    expect(removeRes.status).toBe(200);
    expect(removeRes.body.store.logoUrl).toBe('');

    const publicRes = await request(app).get(`/api/public/store-by-slug/${TEST_CUSTOM_SLUG}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.store.logoUrl).toBeNull();
  });

  it('loja antiga que nunca mexeu na cor continua com logotipo e themeColorCustomized = false', async () => {
    const publicRes = await request(app).get(`/api/public/store-by-slug/${TEST_OLD_SLUG}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.store.logoUrl).toBe('https://cdn.exemplo.com/logo-antiga.png');
    expect(publicRes.body.store.themeColorCustomized).toBe(false);
  });
});
