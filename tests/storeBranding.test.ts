import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app.js';
import { diskStorage } from '../server/diskStorage.js';
import { generateToken, hashPassword } from '../server/authService.js';
import { StoreType } from '../src/types/store.js';

const app = createApp();

const STORE_TYPES: StoreType[] = ['servico', 'produto', 'imovel', 'veiculo'];
const tokensByType: Record<string, string> = {};
let outsiderToken: string;

describe('API de Personalização Visual (Banner e Logo) por Loja (PUT /api/stores/:id)', () => {
  beforeAll(async () => {
    const hashedPw = await hashPassword('SenhaForte123');

    for (const type of STORE_TYPES) {
      const storeId = `store-brand-${type}`;
      const userId = `user-brand-${type}`;

      diskStorage.saveAccount({
        id: userId,
        email: `brand-${type}@teste.com`,
        password_hash: hashedPw,
        role: 'lojista',
        loja_id: storeId,
        failed_attempts: 0,
        locked_until: null,
        created_at: new Date().toISOString(),
      });

      diskStorage.saveStore({
        id: storeId,
        name: `Loja Brand ${type}`,
        slug: `loja_brand_${type}`,
        type,
        isPublished: true,
        whatsapp: '11988887777',
        email: `brand-${type}@teste.com`,
        city: 'São Paulo',
        state: 'SP',
        monthlyFee: 30,
        subscriptionStatus: 'ativo',
      } as any);

      tokensByType[type] = generateToken({
        sub: userId,
        role: 'lojista',
        storeId,
      });
    }

    diskStorage.saveAccount({
      id: 'user-brand-outsider',
      email: 'outsider-brand@teste.com',
      password_hash: hashedPw,
      role: 'lojista',
      loja_id: 'store-outra-nao-autorizada',
      failed_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString(),
    });

    outsiderToken = generateToken({
      sub: 'user-brand-outsider',
      role: 'lojista',
      storeId: 'store-outra-nao-autorizada',
    });
  });

  it.each(STORE_TYPES)(
    'permite ao dono da loja "%s" atualizar bannerUrl e logoUrl parcialmente e restaurar padrão',
    async (type) => {
      const storeId = `store-brand-${type}`;
      const token = tokensByType[type];

      const bannerRes = await request(app)
        .put(`/api/stores/${storeId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ bannerUrl: `/uploads/banner-${type}.jpg` });

      expect(bannerRes.status).toBe(200);
      expect(bannerRes.body.success).toBe(true);
      expect(bannerRes.body.store.bannerUrl).toBe(`/uploads/banner-${type}.jpg`);

      const logoRes = await request(app)
        .put(`/api/stores/${storeId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ logoUrl: `https://cdn.exemplo.com/logo-${type}.png` });

      expect(logoRes.status).toBe(200);
      expect(logoRes.body.success).toBe(true);
      expect(logoRes.body.store.logoUrl).toBe(`https://cdn.exemplo.com/logo-${type}.png`);
      expect(logoRes.body.store.bannerUrl).toBe(`/uploads/banner-${type}.jpg`);

      const resetRes = await request(app)
        .put(`/api/stores/${storeId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ logoUrl: '' });

      expect(resetRes.status).toBe(200);
      expect(resetRes.body.store.logoUrl).toBe('');
    }
  );

  it('bloqueia visitante sem token (401) e lojista de outra loja (403)', async () => {
    const unauthRes = await request(app)
      .put('/api/stores/store-brand-produto')
      .send({ bannerUrl: '/uploads/hacked.jpg' });
    expect(unauthRes.status).toBe(401);

    const forbiddenRes = await request(app)
      .put('/api/stores/store-brand-produto')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ logoUrl: '/uploads/hacked.jpg' });
    expect(forbiddenRes.status).toBe(403);
  });

  it('rejeita URLs com esquema javascript: em bannerUrl e logoUrl com status 400', async () => {
    const badBannerRes = await request(app)
      .put('/api/stores/store-brand-servico')
      .set('Authorization', `Bearer ${tokensByType['servico']}`)
      .send({ bannerUrl: 'javascript:alert(1)' });

    expect(badBannerRes.status).toBe(400);

    const badLogoRes = await request(app)
      .put('/api/stores/store-brand-imovel')
      .set('Authorization', `Bearer ${tokensByType['imovel']}`)
      .send({ logoUrl: 'vbscript:msgbox(1)' });

    expect(badLogoRes.status).toBe(400);
  });
});
