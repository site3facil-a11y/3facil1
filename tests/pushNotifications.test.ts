import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { createApp } from '../src/server/app.js';
import { generateToken, hashPassword } from '../server/authService.js';
import { diskStorage } from '../server/diskStorage.js';
import {
  buildNewLeadFcmMessage,
  isInvalidFcmTokenResponse,
  resetPushTokenCacheForTesting,
  sendNewLeadPushNotification,
} from '../src/server/services/pushNotificationService.js';

const app = createApp();
const suffix = Date.now().toString(36);
const storeAId = `push-store-a-${suffix}`;
const storeBId = `push-store-b-${suffix}`;
const userAId = `push-user-a-${suffix}`;
const userBId = `push-user-b-${suffix}`;
const adminId = `push-admin-${suffix}`;

let lojistaAToken = '';
let lojistaBToken = '';
let superAdminToken = '';
let testServiceAccountJson = '';

beforeAll(async () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  testServiceAccountJson = JSON.stringify({
    project_id: 'tresfacil-test-project',
    client_email: 'firebase-adminsdk@tresfacil-test-project.iam.gserviceaccount.com',
    private_key: privateKeyPem,
  });

  const hashedPw = await hashPassword('PushPass123!');

  diskStorage.saveAccount({
    id: adminId,
    email: `push-admin-${suffix}@3facil.com`,
    password_hash: hashedPw,
    role: 'superadmin',
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString(),
  });

  diskStorage.saveAccount({
    id: userAId,
    email: `push-lojista-a-${suffix}@teste.com`,
    password_hash: hashedPw,
    role: 'lojista',
    loja_id: storeAId,
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString(),
  });

  diskStorage.saveAccount({
    id: userBId,
    email: `push-lojista-b-${suffix}@teste.com`,
    password_hash: hashedPw,
    role: 'lojista',
    loja_id: storeBId,
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString(),
  });

  diskStorage.saveStore({
    id: storeAId,
    name: 'Loja Push A',
    slug: `loja-push-a-${suffix}`,
    type: 'veiculo',
    description: 'Loja A para testes de push',
    email: `push-lojista-a-${suffix}@teste.com`,
    ownerEmail: `push-lojista-a-${suffix}@teste.com`,
    whatsapp: '11988881111',
    phone: '11988881111',
    city: 'São Paulo',
    state: 'SP',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    isPublished: true,
    createdAt: new Date().toISOString(),
  } as any);

  diskStorage.saveStore({
    id: storeBId,
    name: 'Loja Push B',
    slug: `loja-push-b-${suffix}`,
    type: 'imovel',
    description: 'Loja B para testes de push',
    email: `push-lojista-b-${suffix}@teste.com`,
    ownerEmail: `push-lojista-b-${suffix}@teste.com`,
    whatsapp: '11988882222',
    phone: '11988882222',
    city: 'Campinas',
    state: 'SP',
    plan: 'pro',
    monthlyFee: 30,
    subscriptionStatus: 'ativo',
    isPublished: true,
    createdAt: new Date().toISOString(),
  } as any);

  diskStorage.saveItem({
    id: `push-item-a-${suffix}`,
    storeId: storeAId,
    title: 'Jeep Renegade Longitude 2024',
    itemType: 'veiculo',
    price: 129900,
    status: 'disponivel',
    images: [],
    createdAt: new Date().toISOString(),
  } as any);

  superAdminToken = generateToken({ sub: adminId, role: 'superadmin' });
  lojistaAToken = generateToken({ sub: userAId, role: 'lojista', storeId: storeAId });
  lojistaBToken = generateToken({ sub: userBId, role: 'lojista', storeId: storeBId });
});

beforeEach(() => {
  diskStorage.savePushTokens([]);
  resetPushTokenCacheForTesting();
  delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
});

describe('Notificações Push FCM para o App do Lojista', () => {
  it('exige autenticação e papel lojista em POST e DELETE /api/app/lojista/push-token', async () => {
    const token = `fcm-token-auth-check-${suffix}`;

    const unauthPost = await request(app)
      .post('/api/app/lojista/push-token')
      .send({ token, platform: 'android', appVersion: '1.0.0' });
    expect(unauthPost.status).toBe(401);

    const unauthDel = await request(app)
      .delete('/api/app/lojista/push-token')
      .send({ token });
    expect(unauthDel.status).toBe(401);

    const adminPost = await request(app)
      .post('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ token, platform: 'android', appVersion: '1.0.0' });
    expect(adminPost.status).toBe(403);
  });

  it('valida payload e impede duplicação do mesmo token; reatribui token quando registrado em outra conta', async () => {
    const sharedToken = `fcm-shared-device-token-${suffix}`;

    const badRes = await request(app)
      .post('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({ token: 'curto', platform: 'windows', appVersion: '' });
    expect(badRes.status).toBe(400);

    // 1º registro na conta A
    const regA1 = await request(app)
      .post('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({ token: sharedToken, platform: 'Android', appVersion: '1.0.0' });
    expect(regA1.status).toBe(200);
    expect(regA1.body.success).toBe(true);
    expect(regA1.body.platform).toBe('android');

    // Repetição na mesma conta A não duplica
    const regA2 = await request(app)
      .post('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({ token: sharedToken, platform: 'android', appVersion: '1.1.0' });
    expect(regA2.status).toBe(200);

    let tokens = diskStorage.getPushTokens();
    expect(tokens).toHaveLength(1);
    expect(tokens[0].userId).toBe(userAId);
    expect(tokens[0].storeId).toBe(storeAId);
    expect(tokens[0].appVersion).toBe('1.1.0');

    // Mesmo aparelho faz login na conta B -> reatribuído para a conta B sem duplicar
    const regB = await request(app)
      .post('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${lojistaBToken}`)
      .send({ token: sharedToken, platform: 'android', appVersion: '1.2.0' });
    expect(regB.status).toBe(200);

    tokens = diskStorage.getPushTokens();
    expect(tokens).toHaveLength(1);
    expect(tokens[0].userId).toBe(userBId);
    expect(tokens[0].storeId).toBe(storeBId);
    expect(tokens[0].appVersion).toBe('1.2.0');
  });

  it('DELETE /api/app/lojista/push-token desvincula somente o aparelho da própria conta', async () => {
    const tokenA1 = `fcm-device-a1-${suffix}`;
    const tokenA2 = `fcm-device-a2-${suffix}`;

    await request(app)
      .post('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({ token: tokenA1, platform: 'android', appVersion: '1.0.0' });
    await request(app)
      .post('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({ token: tokenA2, platform: 'ios', appVersion: '1.0.0' });

    // Conta B tenta remover token da Conta A -> não deve remover
    const crossRemove = await request(app)
      .delete('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${lojistaBToken}`)
      .send({ token: tokenA1 });
    expect(crossRemove.status).toBe(200);
    expect(crossRemove.body.removed).toBe(false);
    expect(diskStorage.getPushTokens()).toHaveLength(2);

    // Conta A remove apenas tokenA1 no logout -> tokenA2 permanece
    const ownRemove = await request(app)
      .delete('/api/app/lojista/push-token')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({ token: tokenA1 });
    expect(ownRemove.status).toBe(200);
    expect(ownRemove.body.removed).toBe(true);

    const remaining = diskStorage.getPushTokens();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].token).toBe(tokenA2);
  });

  it('pula o envio silenciosamente quando FIREBASE_SERVICE_ACCOUNT_JSON não está configurada', async () => {
    diskStorage.upsertPushToken({
      token: `fcm-skip-token-${suffix}`,
      userId: userAId,
      storeId: storeAId,
      platform: 'android',
      appVersion: '1.0.0',
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await sendNewLeadPushNotification(storeAId, {
      id: `lead-skip-${suffix}`,
      itemTitle: 'Jeep Renegade Longitude 2024',
    });

    expect(result.skipped).toBe(true);
    expect(result.reason).toBe('missing_config');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('envia push FCM HTTP v1 com payload mínimo (sem PII), leadId e canal Android leads_novos, removendo tokens inválidos', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = testServiceAccountJson;

    const validToken = `fcm-valid-device-${suffix}`;
    const staleToken = `fcm-stale-device-${suffix}`;

    diskStorage.upsertPushToken({
      token: validToken,
      userId: userAId,
      storeId: storeAId,
      platform: 'android',
      appVersion: '1.0.0',
    });
    diskStorage.upsertPushToken({
      token: staleToken,
      userId: userAId,
      storeId: storeAId,
      platform: 'android',
      appVersion: '1.0.0',
    });

    const capturedPayloads: any[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-oauth-token', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url === 'https://fcm.googleapis.com/v1/projects/tresfacil-test-project/messages:send') {
        const body = JSON.parse(String(init?.body || '{}'));
        capturedPayloads.push(body);
        if (body?.message?.token === staleToken) {
          return new Response(
            JSON.stringify({
              error: {
                code: 404,
                status: 'NOT_FOUND',
                message: 'Requested entity was not found.',
                details: [{ errorCode: 'UNREGISTERED' }],
              },
            }),
            { status: 404, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ name: 'projects/tresfacil-test-project/messages/123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const result = await sendNewLeadPushNotification(storeAId, {
      id: `lead-fcm-${suffix}`,
      itemTitle: 'Jeep Renegade Longitude 2024',
    });

    expect(result.skipped).toBe(false);
    expect(result.attempted).toBe(2);
    expect(result.sent).toBe(1);
    expect(result.removedInvalid).toBe(1);
    expect(result.failed).toBe(0);
    expect(fetchSpy).toHaveBeenCalledTimes(3); // 1 OAuth + 2 FCM sends

    for (const payload of capturedPayloads) {
      expect(payload.message.notification).toEqual({
        title: 'Nova proposta recebida',
        body: 'Jeep Renegade Longitude 2024',
      });
      expect(payload.message.data).toEqual({ leadId: `lead-fcm-${suffix}` });
      expect(payload.message.android?.notification?.channel_id).toBe('leads_novos');
    }

    // Apenas o token válido permanece salvo
    const remaining = diskStorage.getPushTokensByStore(storeAId);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].token).toBe(validToken);
  });

  it('POST /api/leads grava proposta e dispara e-mail mesmo quando o envio de push falha', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = Buffer.from(testServiceAccountJson).toString('base64');

    const emailServiceModule = await import('../server/emailService.js');
    const spyEmail = vi.spyOn(emailServiceModule, 'sendNewLeadEmail').mockResolvedValue({
      success: true,
      simulated: false,
      message: 'ok',
    });

    const deviceToken = `fcm-fail-safe-${suffix}`;
    diskStorage.upsertPushToken({
      token: deviceToken,
      userId: userAId,
      storeId: storeAId,
      platform: 'android',
      appVersion: '1.0.0',
    });

    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('FCM temporariamente indisponível'));

    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: storeAId,
        itemId: `push-item-a-${suffix}`,
        itemTitle: 'Jeep Renegade Longitude 2024',
        itemType: 'veiculo',
        itemPrice: 129900,
        clientName: 'Cliente Privado Sigiloso',
        clientPhone: '11999990000',
        clientEmail: 'sigiloso@cliente.com',
        clientMessage: 'Mensagem privada que não deve ir no push',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    const createdLeadId = res.body.lead.id;
    expect(diskStorage.getLeads().some((l) => l.id === createdLeadId)).toBe(true);

    // Aguarda execução do setImmediate em segundo plano
    await new Promise((resolve) => setTimeout(resolve, 120));

    expect(spyEmail).toHaveBeenCalledTimes(1);
    // Falha transitória de rede NÃO apaga o token válido
    expect(diskStorage.getPushTokensByStore(storeAId)).toHaveLength(1);

    // Confirma que helper de mensagem não inclui nenhum dado pessoal
    const built = buildNewLeadFcmMessage(deviceToken, {
      id: createdLeadId,
      itemTitle: 'Jeep Renegade Longitude 2024',
    });
    const serialized = JSON.stringify(built);
    expect(serialized).not.toContain('Cliente Privado');
    expect(serialized).not.toContain('11999990000');
    expect(serialized).not.toContain('sigiloso@cliente.com');
    expect(serialized).not.toContain('Mensagem privada');
  });

  it('lê secrets/firebase-service-account.json dinamicamente sem cachear ausência ou erro', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), '3facil-fcm-secret-'));
    const secretsDir = path.join(tempRoot, 'secrets');
    const secretFile = path.join(secretsDir, 'firebase-service-account.json');
    vi.spyOn(process, 'cwd').mockReturnValue(tempRoot);

    try {
      const deviceToken = `fcm-file-fallback-${suffix}`;
      diskStorage.upsertPushToken({
        token: deviceToken,
        userId: userAId,
        storeId: storeAId,
        platform: 'android',
        appVersion: '1.0.0',
      });

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
        const url = String(input);
        if (url === 'https://oauth2.googleapis.com/token') {
          return new Response(JSON.stringify({ access_token: 'mock-file-token', expires_in: 3600 }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ name: 'projects/tresfacil-test-project/messages/456' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      // 1. Arquivo ausente -> pula em silêncio
      const resMissing = await sendNewLeadPushNotification(storeAId, {
        id: `lead-file-1-${suffix}`,
        itemTitle: 'Item Teste',
      });
      expect(resMissing.skipped).toBe(true);
      expect(resMissing.reason).toBe('missing_config');
      expect(fetchSpy).not.toHaveBeenCalled();

      // 2. Arquivo inválido -> continua pulando em silêncio sem erro
      fs.mkdirSync(secretsDir, { recursive: true });
      fs.writeFileSync(secretFile, '{ invalid json', 'utf-8');
      const resInvalid = await sendNewLeadPushNotification(storeAId, {
        id: `lead-file-2-${suffix}`,
        itemTitle: 'Item Teste',
      });
      expect(resInvalid.skipped).toBe(true);
      expect(resInvalid.reason).toBe('missing_config');
      expect(fetchSpy).not.toHaveBeenCalled();

      // 3. Arquivo válido colocado depois -> passa a funcionar imediatamente sem reiniciar
      fs.writeFileSync(secretFile, testServiceAccountJson, 'utf-8');
      const resValid = await sendNewLeadPushNotification(storeAId, {
        id: `lead-file-3-${suffix}`,
        itemTitle: 'Item Teste',
      });
      expect(resValid.skipped).toBe(false);
      expect(resValid.sent).toBe(1);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('isInvalidFcmTokenResponse distingue erro definitivo de token vs erros transitórios', () => {
    expect(isInvalidFcmTokenResponse(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } })).toBe(true);
    expect(isInvalidFcmTokenResponse(400, { error: { status: 'INVALID_ARGUMENT', message: 'The registration token is not a valid FCM registration token' } })).toBe(true);
    expect(isInvalidFcmTokenResponse(500, { error: { status: 'INTERNAL', message: 'Internal error' } })).toBe(false);
    expect(isInvalidFcmTokenResponse(429, { error: { status: 'RESOURCE_EXHAUSTED', details: [{ errorCode: 'QUOTA_EXCEEDED' }] } })).toBe(false);
  });

  it('registra aviso claro toda vez que falta ou está malformada a configuração do Firebase, sem expor conteúdo', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // 1. Ausente -> registra na 1ª e na 2ª tentativa (não só uma vez)
    await sendNewLeadPushNotification(storeAId, { id: `lead-log-miss-1-${suffix}`, itemTitle: 'Item 1' });
    await sendNewLeadPushNotification(storeAId, { id: `lead-log-miss-2-${suffix}`, itemTitle: 'Item 2' });

    const missingWarnings = warnSpy.mock.calls.flat().map(String).filter((msg) => msg.includes('missing_config'));
    expect(missingWarnings).toHaveLength(2);
    expect(missingWarnings[0]).toContain(storeAId);

    // 2. Malformada -> avisa claramente sem expor o valor da variável
    const fakeSecret = 'CHAVE_SECRETA_NAO_EXPOR_987654321';
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = `"{${fakeSecret}"`;
    await sendNewLeadPushNotification(storeAId, { id: `lead-log-bad-${suffix}`, itemTitle: 'Item 3' });

    const allWarnings = warnSpy.mock.calls.flat().map(String).join(' ');
    expect(allWarnings).toContain('malformada');
    expect(allWarnings).not.toContain(fakeSecret);
  });

  it('registra motivo com identificador da loja quando não há aparelho registrado', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = testServiceAccountJson;
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const result = await sendNewLeadPushNotification(storeBId, {
      id: `lead-no-dev-${suffix}`,
      itemTitle: 'Apartamento Teste',
    });

    expect(result.skipped).toBe(true);
    expect(result.reason).toBe('no_tokens');

    const logs = infoSpy.mock.calls.flat().map(String).join(' ');
    expect(logs).toContain(storeBId);
    expect(logs).toContain('no_tokens');
    expect(logs.toLowerCase()).toContain('nenhum aparelho registrado');
  });

  it('registra código e motivo resumido em erro do Firebase sem expor o token, e registra remoção com restantes', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = testServiceAccountJson;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const errToken = `fcm-token-erro-secreto-xyz-${suffix}-0123456789`;
    const staleToken = `fcm-token-invalido-xyz-${suffix}-0123456789`;
    diskStorage.upsertPushToken({
      token: errToken,
      userId: userAId,
      storeId: storeAId,
      platform: 'android',
      appVersion: '1.0.0',
    });
    diskStorage.upsertPushToken({
      token: staleToken,
      userId: userAId,
      storeId: storeAId,
      platform: 'android',
      appVersion: '1.0.0',
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-oauth-log', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const body = JSON.parse(String(init?.body || '{}'));
      if (body?.message?.token === staleToken) {
        return new Response(
          JSON.stringify({
            error: {
              code: 404,
              status: 'NOT_FOUND',
              message: `Unregistered token ${staleToken}`,
              details: [{ errorCode: 'UNREGISTERED' }],
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          error: {
            code: 403,
            status: 'PERMISSION_DENIED',
            message: `SenderId mismatch for ${errToken}`,
            details: [{ errorCode: 'SENDER_ID_MISMATCH' }],
          },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const result = await sendNewLeadPushNotification(storeAId, {
      id: `lead-fcm-err-${suffix}`,
      itemTitle: 'Veículo Teste',
    });

    expect(result.attempted).toBe(2);
    expect(result.sent).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.removedInvalid).toBe(1);

    const warnLogs = warnSpy.mock.calls.flat().map(String).join(' | ');
    expect(warnLogs).toContain('status=403');
    expect(warnLogs).toContain('SENDER_ID_MISMATCH');
    expect(warnLogs).toContain('Aparelho removido por token inválido');
    expect(warnLogs).toContain('restaram=1');
    expect(warnLogs).toContain('tentados=2 enviados=0 falharam=1 removidos=1');
    expect(warnLogs).not.toContain(errToken);
    expect(warnLogs).not.toContain(staleToken);
  });

  it('registra resumo de sucesso com a contagem quando o envio funciona, sem expor token', async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = testServiceAccountJson;
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const okToken = `fcm-token-ok-nao-expor-${suffix}-abcdef123456`;
    diskStorage.upsertPushToken({
      token: okToken,
      userId: userAId,
      storeId: storeAId,
      platform: 'android',
      appVersion: '1.0.0',
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-oauth-ok', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ name: 'projects/tresfacil-test-project/messages/789' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await sendNewLeadPushNotification(storeAId, {
      id: `lead-fcm-ok-${suffix}`,
      itemTitle: 'Carro OK',
    });

    expect(result.sent).toBe(1);
    expect(result.failed).toBe(0);

    const infoLogs = infoSpy.mock.calls.flat().map(String).join(' | ');
    expect(infoLogs).toContain(storeAId);
    expect(infoLogs).toContain('tentados=1 enviados=1 falharam=0 removidos=0');
    expect(infoLogs).not.toContain(okToken);
  });
});
