import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import {
  computeTrialWindow,
  formatTrialDateBr,
  isTrialExpired,
  getTodayInBelem,
  TRIAL_TIMEZONE,
} from '../src/utils/trial.js';
import {
  buildWelcomeEmailContent,
  buildTrialEndedContractEmailContent,
} from '../server/emailService.js';
import * as emailService from '../server/emailService.js';
import { createApp } from '../src/server/app.js';
import { diskStorage } from '../server/diskStorage.js';
import { processExpiredTrials } from '../src/server/services/trialService.js';
import { StoreProfile } from '../src/types/store.js';

function makeBaseStore(overrides: Partial<StoreProfile> = {}): StoreProfile {
  return {
    id: `trial-store-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    slug: `loja-trial-${Date.now()}`,
    type: 'produto',
    name: 'Loja Teste Trial',
    slogan: '',
    description: 'Loja de teste',
    themeColor: '#2563eb',
    phone: '91999990000',
    whatsapp: '91999990000',
    email: 'lojista@teste.com',
    city: 'Belém',
    state: 'PA',
    enableWhatsApp: true,
    enableEmailProposal: true,
    currency: 'BRL',
    ownerName: 'Maria Lojista',
    ownerEmail: 'lojista@teste.com',
    ownerPhone: '91999990000',
    plan: 'starter',
    monthlyFee: 30,
    subscriptionStatus: 'trial',
    nextDueDate: '2027-03-26',
    isPublished: true,
    createdAt: '2026-12-26T12:00:00.000Z',
    ...overrides,
  };
}

describe('Cálculo de degustação de 3 meses (America/Belem)', () => {
  it('usa o fuso America/Belem na virada de dia UTC', () => {
    // 2026-12-26T02:00:00Z ainda é 2026-12-25 23:00 em America/Belem (UTC-3)
    const utcMoment = new Date('2026-12-26T02:00:00.000Z');
    expect(TRIAL_TIMEZONE).toBe('America/Belem');
    expect(getTodayInBelem(utcMoment)).toBe('2026-12-25');

    const win = computeTrialWindow(utcMoment);
    expect(win.trialStartDate).toBe('2026-12-25');
    expect(win.trialEndsAt).toBe('2027-03-25');
  });

  it('ajusta fim de mês sem transbordo (30/11 + 3m -> 28/02, 31/12 + 3m -> 31/03)', () => {
    const nov30 = computeTrialWindow('2026-11-30T15:00:00.000Z');
    expect(nov30.trialStartDate).toBe('2026-11-30');
    expect(nov30.trialEndsAt).toBe('2027-02-28');

    const dec31 = computeTrialWindow('2026-12-31T15:00:00.000Z');
    expect(dec31.trialStartDate).toBe('2026-12-31');
    expect(dec31.trialEndsAt).toBe('2027-03-31');
  });

  it('formata datas DD/MM/YYYY e avalia vencimento no fuso America/Belem', () => {
    expect(formatTrialDateBr('2027-03-25')).toBe('25/03/2027');
    expect(isTrialExpired('2027-03-25', new Date('2027-03-25T02:59:59.000Z'))).toBe(false); // ainda 24/03 23:59 em Belém
    expect(isTrialExpired('2027-03-25', new Date('2027-03-25T03:00:00.000Z'))).toBe(true); // 25/03 00:00 em Belém
  });
});

describe('Conteúdo dos e-mails da degustação', () => {
  it('inclui anúncio da degustação no e-mail de confirmação de cadastro para novas contas', () => {
    const store = makeBaseStore({
      trialStartedAt: '2026-12-26T15:00:00.000Z',
      trialEndsAt: '2027-03-26',
      trialStatus: 'em_degustacao',
    });

    const content = buildWelcomeEmailContent(
      store,
      'https://3facil.com/api/auth/verify-email?token=abc',
      'https://3facil.com'
    );

    expect(content.html).toContain('26/12/2026');
    expect(content.html).toContain('26/03/2027');
    expect(content.html.toLowerCase()).toContain('sem cartão de crédito');
    expect(content.html).toContain('R$ 30,00/mês');
    expect(content.html.toLowerCase()).toContain('sem comissão');
    expect(content.html.toLowerCase()).toContain('sem cobrança automática');

    expect(content.text).toContain('26/12/2026');
    expect(content.text).toContain('26/03/2027');
    expect(content.text.toLowerCase()).toContain('sem cartão de crédito');
  });

  it('omite bloco de degustação para clientes antigos (trialStatus nulo)', () => {
    const legacyStore = makeBaseStore({
      trialStartedAt: null,
      trialEndsAt: null,
      trialStatus: null,
      subscriptionStatus: 'ativo',
    });

    const content = buildWelcomeEmailContent(
      legacyStore,
      'https://3facil.com/api/auth/verify-email?token=legacy',
      'https://3facil.com'
    );

    expect(content.html).not.toContain('Sua degustação gratuita de 3 meses começou!');
    expect(content.text).not.toContain('DEGUSTAÇÃO GRATUITA DE 3 MESES');
  });

  it('monta e-mail de fim de degustação com contrato, R$ 30/mês, sem comissão e sem cobrança automática', () => {
    const store = makeBaseStore({
      name: 'Loja <Script> Seguros',
      ownerName: 'João & <b>Cia</b>',
      trialStartedAt: '2026-09-26T15:00:00.000Z',
      trialEndsAt: '2026-12-26',
      trialStatus: 'aguardando_decisao',
    });

    const content = buildTrialEndedContractEmailContent(store, 'https://3facil.com');

    expect(content.html).toContain('R$ 30,00/mês');
    expect(content.html.toLowerCase()).toContain('sem comissão');
    expect(content.html.toLowerCase()).toContain('sem cobrança automática');
    expect(content.html).toContain('26/09/2026');
    expect(content.html).toContain('26/12/2026');
    expect(content.html).toContain('https://3facil.com/?termos=true');
    expect(content.html).toContain('https://3facil.com/?admin=true&store=');
    // Garante escape de HTML
    expect(content.html).not.toContain('<Script>');
    expect(content.html).not.toContain('<b>Cia</b>');
    expect(content.text.toLowerCase()).toContain('aceite explícito');
  });
});

describe('Fluxo de cadastro + confirmação com degustação automática', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('POST /api/auth/register e GET /api/auth/verify-email gravam degustação de 3 meses e enviam datas consistentes', async () => {
    const app = createApp();
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const email = `novo-trial-${suffix}@teste.com`;

    let capturedVerifyUrl = '';
    let capturedPreviewStore: StoreProfile | null = null;

    vi.spyOn(emailService, 'sendWelcomeEmail').mockImplementation(async (store, verificationUrl) => {
      capturedPreviewStore = store;
      capturedVerifyUrl = verificationUrl || '';
      return { success: true, message: 'OK', simulated: false };
    });

    const regRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: `Vitrine Trial ${suffix}`,
        email,
        password: 'Password123!',
        whatsapp: '91999998888',
        city: 'Belém',
        state: 'PA',
        type: 'produto',
      });

    expect(regRes.status).toBe(201);
    expect(capturedPreviewStore).not.toBeNull();
    expect(capturedPreviewStore!.trialStatus).toBe('em_degustacao');
    expect(capturedPreviewStore!.trialEndsAt).toBeTruthy();
    expect(capturedVerifyUrl).toContain('token=');

    const parsedVerify = new URL(capturedVerifyUrl);
    const verifyRes = await request(app).get(`${parsedVerify.pathname}${parsedVerify.search}`);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verified).toBe(true);
    expect(verifyRes.body.store.trialStatus).toBe('em_degustacao');
    expect(verifyRes.body.store.trialEndsAt).toBe(capturedPreviewStore!.trialEndsAt);

    const savedStore = diskStorage.getStores().find((s) => s.email === email);
    expect(savedStore).toBeDefined();
    expect(savedStore!.trialStatus).toBe('em_degustacao');
    expect(savedStore!.subscriptionStatus).toBe('trial');
    expect(savedStore!.trialEndsAt).toBe(capturedPreviewStore!.trialEndsAt);
    expect(savedStore!.nextDueDate).toBe(savedStore!.trialEndsAt);
    expect(savedStore!.trialStartedAt).toBeTruthy();
    expect(savedStore!.trialContractEmailSentAt).toBeNull();
  });
});

describe('Rotina idempotente de vencimento (processExpiredTrials)', () => {
  it('ignora clientes antigos e degustações não vencidas, dispara uma única vez e faz retry seguro em falha/simulado', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const legacyStore = makeBaseStore({
      id: `legacy-${suffix}`,
      slug: `legacy-${suffix}`,
      email: `legacy-${suffix}@teste.com`,
      ownerEmail: `legacy-${suffix}@teste.com`,
      trialStatus: null,
      trialStartedAt: null,
      trialEndsAt: null,
      subscriptionStatus: 'ativo',
    });

    const activeNotExpired = makeBaseStore({
      id: `active-trial-${suffix}`,
      slug: `active-trial-${suffix}`,
      email: `active-trial-${suffix}@teste.com`,
      ownerEmail: `active-trial-${suffix}@teste.com`,
      trialStatus: 'em_degustacao',
      trialStartedAt: '2026-12-01T15:00:00.000Z',
      trialEndsAt: '2027-03-01',
      subscriptionStatus: 'trial',
    });

    const expiredOk = makeBaseStore({
      id: `expired-ok-${suffix}`,
      slug: `expired-ok-${suffix}`,
      email: `expired-ok-${suffix}@teste.com`,
      ownerEmail: `expired-ok-${suffix}@teste.com`,
      trialStatus: 'em_degustacao',
      trialStartedAt: '2026-09-10T15:00:00.000Z',
      trialEndsAt: '2026-12-10',
      subscriptionStatus: 'trial',
      trialContractEmailAttempts: 0,
      trialContractEmailSentAt: null,
    });

    const expiredFailThenRetry = makeBaseStore({
      id: `expired-retry-${suffix}`,
      slug: `expired-retry-${suffix}`,
      email: `expired-retry-${suffix}@teste.com`,
      ownerEmail: `expired-retry-${suffix}@teste.com`,
      trialStatus: 'em_degustacao',
      trialStartedAt: '2026-09-05T15:00:00.000Z',
      trialEndsAt: '2026-12-05',
      subscriptionStatus: 'trial',
      trialContractEmailAttempts: 0,
      trialContractEmailSentAt: null,
    });

    const expiredSimulated = makeBaseStore({
      id: `expired-sim-${suffix}`,
      slug: `expired-sim-${suffix}`,
      email: `expired-sim-${suffix}@teste.com`,
      ownerEmail: `expired-sim-${suffix}@teste.com`,
      trialStatus: 'em_degustacao',
      trialStartedAt: '2026-09-01T15:00:00.000Z',
      trialEndsAt: '2026-12-01',
      subscriptionStatus: 'trial',
      trialContractEmailAttempts: 0,
      trialContractEmailSentAt: null,
    });

    diskStorage.saveStore(legacyStore);
    diskStorage.saveStore(activeNotExpired);
    diskStorage.saveStore(expiredOk);
    diskStorage.saveStore(expiredFailThenRetry);
    diskStorage.saveStore(expiredSimulated);

    const sentById: Record<string, number> = {};
    const sweepTime = new Date('2026-12-26T15:00:00.000Z');

    const firstRun = await processExpiredTrials({
      now: sweepTime,
      sendContractEmailFn: async (store) => {
        sentById[store.id] = (sentById[store.id] || 0) + 1;
        if (store.id === expiredFailThenRetry.id) {
          return { success: false, message: 'SMTP temporariamente indisponível' };
        }
        if (store.id === expiredSimulated.id) {
          return { success: true, message: 'E-mail simulado em log', simulated: true };
        }
        return { success: true, message: 'Enviado', simulated: false };
      },
    });

    expect(firstRun.checked).toBeGreaterThanOrEqual(3);
    expect(sentById[legacyStore.id]).toBeUndefined();
    expect(sentById[activeNotExpired.id]).toBeUndefined();
    expect(sentById[expiredOk.id]).toBe(1);
    expect(sentById[expiredFailThenRetry.id]).toBe(1);
    expect(sentById[expiredSimulated.id]).toBe(1);

    const getStore = (id: string) => diskStorage.getStores().find((s) => s.id === id)!;

    // Verifica estado persistido após a 1ª execução
    const afterLegacy = getStore(legacyStore.id);
    expect(afterLegacy.trialStatus).toBeNull();
    expect(afterLegacy.subscriptionStatus).toBe('ativo');

    const afterNotExpired = getStore(activeNotExpired.id);
    expect(afterNotExpired.trialStatus).toBe('em_degustacao');
    expect(afterNotExpired.subscriptionStatus).toBe('trial');

    const afterOk = getStore(expiredOk.id);
    expect(afterOk.trialStatus).toBe('aguardando_decisao');
    expect(afterOk.subscriptionStatus).toBe('pendente');
    expect(afterOk.trialContractEmailSentAt).toBe(sweepTime.toISOString());
    expect(afterOk.trialContractEmailLastError).toBeNull();

    // Falha e simulado NÃO perdem o vencimento e registram erro + próxima tentativa
    const afterFail = getStore(expiredFailThenRetry.id);
    expect(afterFail.trialStatus).toBe('aguardando_decisao');
    expect(afterFail.subscriptionStatus).toBe('pendente');
    expect(afterFail.trialContractEmailSentAt ?? null).toBeNull();
    expect(afterFail.trialContractEmailLastError).toContain('SMTP temporariamente indisponível');
    expect(afterFail.trialContractEmailNextRetryAt).toBeTruthy();

    const afterSim = getStore(expiredSimulated.id);
    expect(afterSim.trialStatus).toBe('aguardando_decisao');
    expect(afterSim.trialContractEmailSentAt ?? null).toBeNull();
    expect(afterSim.trialContractEmailLastError).toContain('Modo simulado');

    // 2ª execução imediata (antes do backoff): não reenvia nenhum
    const secondRun = await processExpiredTrials({
      now: new Date(sweepTime.getTime() + 60_000),
      sendContractEmailFn: async (store) => {
        sentById[store.id] = (sentById[store.id] || 0) + 1;
        return { success: true, message: 'Enviado', simulated: false };
      },
    });
    expect(secondRun.emailsSent).toBe(0);
    expect(sentById[expiredOk.id]).toBe(1);
    expect(sentById[expiredFailThenRetry.id]).toBe(1);
    expect(sentById[expiredSimulated.id]).toBe(1);

    // 3ª execução após o backoff (20 min > 15 min): reenvia apenas os que falharam/simularam
    const thirdRun = await processExpiredTrials({
      now: new Date(sweepTime.getTime() + 20 * 60_000),
      sendContractEmailFn: async (store) => {
        sentById[store.id] = (sentById[store.id] || 0) + 1;
        return { success: true, message: 'Enviado no retry', simulated: false };
      },
    });
    expect(thirdRun.emailsSent).toBeGreaterThanOrEqual(2);
    expect(sentById[expiredOk.id]).toBe(1); // NÃO duplicou
    expect(sentById[expiredFailThenRetry.id]).toBe(2);
    expect(sentById[expiredSimulated.id]).toBe(2);

    expect(getStore(expiredFailThenRetry.id).trialContractEmailSentAt).toBeTruthy();
    expect(getStore(expiredSimulated.id).trialContractEmailSentAt).toBeTruthy();
  });
});
