import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'crypto';
import type { Request, Response } from 'express';
import { verifyAntiBotSubmission } from '../src/server/middlewares/antiBot.js';
import {
  fetchStoreVisitsFromGa4,
  resetAnalyticsCacheForTesting,
} from '../src/server/services/analyticsService.js';
import {
  buildBrandThemeTokens,
  getBrandCardGradientStyle,
  getBrandIconGradientStyle,
} from '../src/utils/brandTheme.js';
import { normalizeStateUF } from '../src/server/validation/schemas.js';

function createMockRes() {
  let statusCode = 200;
  let body: any = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: any) {
      body = payload;
      return res;
    },
  } as unknown as Response;
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe('Proteção contra robôs (antiBot)', () => {
  const originalSecret = process.env.TURNSTILE_SECRET_KEY;

  beforeEach(() => {
    delete process.env.TURNSTILE_SECRET_KEY;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.TURNSTILE_SECRET_KEY;
    } else {
      process.env.TURNSTILE_SECRET_KEY = originalSecret;
    }
  });

  it('bloqueia envio quando o campo armadilha (honeypot) é preenchido', async () => {
    const req = { body: { website_hp: 'http://spam.example' } } as Request;
    const { res, getStatus, getBody } = createMockRes();

    const result = await verifyAntiBotSubmission(req, res, { contextLabel: 'Proposta' });

    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('honeypot');
    expect(getStatus()).toBe(400);
    expect(getBody().error).toBe('Proposta inválido.');
  });

  it('bloqueia envio automático rápido demais (< 600ms) quando form_started_at é informado', async () => {
    const req = { body: { form_started_at: Date.now() - 100 } } as Request;
    const { res, getStatus } = createMockRes();

    const result = await verifyAntiBotSubmission(req, res, { contextLabel: 'Cadastro' });

    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('too_fast');
    expect(getStatus()).toBe(400);
  });

  it('permite envio humano normal sem honeypot e com tempo de preenchimento válido', async () => {
    const req = { body: { website_hp: '', form_started_at: Date.now() - 4000 } } as Request;
    const { res, getStatus } = createMockRes();

    const result = await verifyAntiBotSubmission(req, res, { contextLabel: 'Proposta' });

    expect(result.allowed).toBe(true);
    expect(getStatus()).toBe(200);
  });

  it('exige e valida Turnstile quando TURNSTILE_SECRET_KEY está configurada', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-test-key';

    // Sem token -> recusado
    const missingReq = { body: {} } as Request;
    const missingMock = createMockRes();
    const missingResult = await verifyAntiBotSubmission(missingReq, missingMock.res, { contextLabel: 'Cadastro' });
    expect(missingResult.allowed).toBe(false);
    expect(missingResult.reason).toBe('turnstile_missing');
    expect(missingMock.getStatus()).toBe(400);

    // Token válido -> aceito
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), { status: 200 })
    );
    const validReq = {
      body: { turnstileToken: 'valid-token-xyz' },
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
      headers: {},
    } as unknown as Request;
    const validMock = createMockRes();
    const validResult = await verifyAntiBotSubmission(validReq, validMock.res, { contextLabel: 'Cadastro' });
    expect(validResult.allowed).toBe(true);
  });
});

describe('Google Analytics 4 Data API - Visitas por loja', () => {
  const originalPropId = process.env.GA4_PROPERTY_ID;
  const originalGaJson = process.env.GA4_SERVICE_ACCOUNT_JSON;
  const originalFbJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  beforeEach(() => {
    resetAnalyticsCacheForTesting();
    delete process.env.GA4_PROPERTY_ID;
    delete process.env.GA4_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalPropId === undefined) delete process.env.GA4_PROPERTY_ID;
    else process.env.GA4_PROPERTY_ID = originalPropId;

    if (originalGaJson === undefined) delete process.env.GA4_SERVICE_ACCOUNT_JSON;
    else process.env.GA4_SERVICE_ACCOUNT_JSON = originalGaJson;

    if (originalFbJson === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = originalFbJson;
  });

  it('retorna estado não configurado honesto com período nomeado quando GA4_PROPERTY_ID está ausente', async () => {
    const result = await fetchStoreVisitsFromGa4('minha_loja', 30);

    expect(result.configured).toBe(false);
    expect(result.visits).toBeNull();
    expect(result.periodLabel).toBe('Últimos 30 dias');
    expect(result.storeSlug).toBe('minha_loja');
  });

  it('consulta somente os pagePaths da própria loja (EXACT /slug e BEGINS_WITH /slug/)', async () => {
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    process.env.GA4_PROPERTY_ID = '987654321';
    process.env.GA4_SERVICE_ACCOUNT_JSON = JSON.stringify({
      client_email: 'ga-reader@test.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    let capturedReportBody: any = null;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'mock-access-token', expires_in: 3600 }), { status: 200 });
      }
      if (url.includes('analyticsdata.googleapis.com/v1beta/properties/987654321:runReport')) {
        capturedReportBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            rows: [
              { dimensionValues: [{ value: '/loja_alpha' }], metricValues: [{ value: '42' }] },
              { dimensionValues: [{ value: '/loja_alpha/item/1' }], metricValues: [{ value: '18' }] },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    });

    const result = await fetchStoreVisitsFromGa4('loja_alpha', 30);

    expect(result.configured).toBe(true);
    expect(result.visits).toBe(60);
    expect(result.periodLabel).toBe('Últimos 30 dias');
    expect(result.source).toBe('ga4_pageview');
    expect(capturedReportBody.dimensionFilter.orGroup.expressions).toEqual([
      {
        filter: {
          fieldName: 'pagePath',
          stringFilter: { matchType: 'EXACT', value: '/loja_alpha', caseSensitive: false },
        },
      },
      {
        filter: {
          fieldName: 'pagePath',
          stringFilter: { matchType: 'BEGINS_WITH', value: '/loja_alpha/', caseSensitive: false },
        },
      },
    ]);

    // Segunda chamada deve usar cache em memória
    const cachedResult = await fetchStoreVisitsFromGa4('loja_alpha', 30);
    expect(cachedResult.visits).toBe(60);
    expect(fetchSpy).toHaveBeenCalledTimes(2); // 1 token + 1 report
  });
});

describe('Tema de degradê por cor da marca e cadastro nacional', () => {
  it('gera degradê direcional a partir da cor da marca escolhida pelo lojista', () => {
    const tokens = buildBrandThemeTokens('#e11d48');
    expect(tokens).not.toBeNull();

    const lightCard = getBrandCardGradientStyle(tokens, false);
    const darkCard = getBrandCardGradientStyle(tokens, true);
    const iconBadge = getBrandIconGradientStyle(tokens);

    expect(String(lightCard?.background)).toContain('linear-gradient');
    expect(String(lightCard?.background)).toContain('225, 29, 72');
    expect(String(darkCard?.background)).toContain('linear-gradient');
    expect(String(iconBadge?.background)).toContain('linear-gradient');
    expect(String(iconBadge?.background)).toContain('#e11d48');
  });

  it('normalizeStateUF não força PA quando estado está em branco', () => {
    expect(normalizeStateUF('')).toBe('');
    expect(normalizeStateUF('   ')).toBe('');
    expect(normalizeStateUF('São Paulo')).toBe('SP');
    expect(normalizeStateUF('RJ')).toBe('RJ');
  });
});
