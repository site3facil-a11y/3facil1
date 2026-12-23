import { describe, it, expect, beforeEach, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app.js';
import { getClientIp, isTrustedProxy, getClientIpDiagnostics } from '../src/server/utils/clientIp.js';
import { resetEmailRateLimits } from '../src/server/middlewares/rateLimiters.js';
import { diskStorage } from '../server/diskStorage.js';
import { hashPassword, generateToken } from '../server/authService.js';

describe('Rate limiting e resolução de IP real (RATE_LIMIT_ENABLED=true)', () => {
  const prevRateLimitEnabled = process.env.RATE_LIMIT_ENABLED;
  const prevTrustedCidrs = process.env.TRUSTED_PROXY_CIDRS;
  let app: ReturnType<typeof createApp>;

  const validEmail = `rl-valid-${Date.now()}@3facil.test`;
  const validPassword = 'StrongPassword123!';
  let validUserToken = '';
  let superadminToken = '';

  beforeAll(async () => {
    const pwHash = await hashPassword(validPassword);
    diskStorage.saveAccount({
      id: `rl-user-${Date.now()}`,
      email: validEmail,
      password_hash: pwHash,
      role: 'lojista',
      loja_id: 'rl-store-1',
      failed_attempts: 0,
      locked_until: null,
      email_verified: true,
      created_at: new Date().toISOString(),
    });
    validUserToken = generateToken({
      sub: `rl-user-${Date.now()}`,
      role: 'lojista',
      storeId: 'rl-store-1',
    });
    superadminToken = generateToken({
      sub: 'superadmin-rl-test',
      role: 'superadmin',
      storeId: null,
    });
  });

  beforeEach(() => {
    process.env.RATE_LIMIT_ENABLED = 'true';
    delete process.env.TRUSTED_PROXY_CIDRS;
    resetEmailRateLimits();
    app = createApp();
  });

  afterEach(() => {
    if (prevRateLimitEnabled === undefined) delete process.env.RATE_LIMIT_ENABLED;
    else process.env.RATE_LIMIT_ENABLED = prevRateLimitEnabled;

    if (prevTrustedCidrs === undefined) delete process.env.TRUSTED_PROXY_CIDRS;
    else process.env.TRUSTED_PROXY_CIDRS = prevTrustedCidrs;
  });

  it('clientIp: ignora CF-Connecting-IP e X-Forwarded-For vindos de fora das faixas confiáveis e confia apenas em loopback / Docker / TRUSTED_PROXY_CIDRS', () => {
    // Conexão externa não confiável tentando forjar CF-Connecting-IP e X-Forwarded-For
    const untrustedReq: any = {
      socket: { remoteAddress: '203.0.113.50' },
      headers: {
        'cf-connecting-ip': '198.51.100.9',
        'x-forwarded-for': '198.51.100.8',
      },
    };
    expect(isTrustedProxy('203.0.113.50')).toBe(false);
    expect(getClientIp(untrustedReq)).toBe('203.0.113.50');
    expect(getClientIpDiagnostics(untrustedReq).trustedProxy).toBe(false);

    // Conexão vinda da rede Docker (172.16.0.0/12) mapeada em IPv6
    const dockerReq: any = {
      socket: { remoteAddress: '::ffff:172.18.0.5' },
      headers: { 'cf-connecting-ip': '198.51.100.25' },
    };
    expect(isTrustedProxy('::ffff:172.18.0.5')).toBe(true);
    expect(getClientIp(dockerReq)).toBe('198.51.100.25');

    // Conexão loopback com CF-Connecting-IP ausente ignora X-Forwarded-For
    const loopbackNoCf: any = {
      socket: { remoteAddress: '127.0.0.1' },
      headers: { 'x-forwarded-for': '198.51.100.99' },
    };
    expect(getClientIp(loopbackNoCf)).toBe('127.0.0.1');

    // TRUSTED_PROXY_CIDRS opcional
    process.env.TRUSTED_PROXY_CIDRS = '10.20.0.0/16';
    const customTrustedReq: any = {
      socket: { remoteAddress: '10.20.30.40' },
      headers: { 'cf-connecting-ip': '198.51.100.42' },
    };
    expect(isTrustedProxy('10.20.30.40')).toBe(true);
    expect(getClientIp(customTrustedReq)).toBe('198.51.100.42');
  });

  it('IPs diferentes via CF-Connecting-IP vindo de proxy confiável têm contadores independentes', async () => {
    const ipA = '203.0.113.10';
    const ipB = '203.0.113.11';

    // Esgota as 10 falhas do IP A
    for (let i = 0; i < 10; i++) {
      const r = await request(app)
        .post('/api/auth/login')
        .set('CF-Connecting-IP', ipA)
        .send({ email: `naoexiste-a-${i}@3facil.test`, password: 'wrong' });
      expect(r.status).toBe(401);
    }

    const blockedA = await request(app)
      .post('/api/auth/login')
      .set('CF-Connecting-IP', ipA)
      .send({ email: 'naoexiste-a-11@3facil.test', password: 'wrong' });
    expect(blockedA.status).toBe(429);

    // IP B continua livre com contador próprio
    const allowedB = await request(app)
      .post('/api/auth/login')
      .set('CF-Connecting-IP', ipB)
      .send({ email: 'naoexiste-b@3facil.test', password: 'wrong' });
    expect(allowedB.status).toBe(401);
  });

  it('login com sucesso não consome o limite (skipSuccessfulRequests: true)', async () => {
    const ip = '203.0.113.20';

    for (let i = 0; i < 12; i++) {
      const r = await request(app)
        .post('/api/auth/login')
        .set('CF-Connecting-IP', ip)
        .send({ email: validEmail, password: validPassword });
      expect(r.status).toBe(200);
      expect(r.body.success).toBe(true);
    }
  });

  it('11 falhas de login -> 429 com Retry-After e retryAfterSeconds, e /api/auth/me não sofre o limite do login', async () => {
    const ip = '203.0.113.30';

    for (let i = 0; i < 10; i++) {
      const r = await request(app)
        .post('/api/auth/login')
        .set('CF-Connecting-IP', ip)
        .send({ email: `fail-${i}@3facil.test`, password: 'wrong' });
      expect(r.status).toBe(401);
    }

    const blocked = await request(app)
      .post('/api/auth/login')
      .set('CF-Connecting-IP', ip)
      .send({ email: 'fail-11@3facil.test', password: 'wrong' });

    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect(blocked.body?.error?.code).toBe('TOO_MANY_LOGIN_ATTEMPTS');
    expect(blocked.body?.error?.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.body?.error?.message).toMatch(/Tente de novo em \d+ minuto/i);

    // /api/auth/me do MESMO IP não é bloqueado pelo limite de login
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('CF-Connecting-IP', ip)
      .set('Authorization', `Bearer ${validUserToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.success).toBe(true);
  });

  it('6º cadastro do mesmo IP na hora -> 429 com retryAfterSeconds e Retry-After', async () => {
    const ip = '203.0.113.40';

    for (let i = 1; i <= 5; i++) {
      const r = await request(app)
        .post('/api/auth/register')
        .set('CF-Connecting-IP', ip)
        .send({
          name: `Loja RL ${i}`,
          email: `rl-ip-${i}-${Date.now()}@3facil.test`,
          password: 'StrongPassword123!',
          whatsapp: '11999998888',
        });
      expect(r.status).toBe(201);
    }

    const blocked = await request(app)
      .post('/api/auth/register')
      .set('CF-Connecting-IP', ip)
      .send({
        name: 'Loja RL 6',
        email: `rl-ip-6-${Date.now()}@3facil.test`,
        password: 'StrongPassword123!',
        whatsapp: '11999998888',
      });

    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.body?.error?.code).toBe('TOO_MANY_REGISTRATIONS');
    expect(blocked.body?.error?.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.body?.error?.message).toMatch(/Muitas tentativas de cadastro\. Tente de novo em \d+ minuto/i);
  });

  it('4º cadastro do mesmo e-mail no dia -> 429 com mensagem específica por e-mail', async () => {
    const sameEmail = `RL-Email-${Date.now()}@3Facil.Test`;

    // Usa IPs distintos para garantir que o bloqueio venha do limite por e-mail, não por IP
    for (let i = 1; i <= 3; i++) {
      const r = await request(app)
        .post('/api/auth/register')
        .set('CF-Connecting-IP', `203.0.113.${60 + i}`)
        .send({
          name: `Loja Email ${i}`,
          email: i % 2 === 0 ? sameEmail.toLowerCase() : `  ${sameEmail}  `,
          password: 'StrongPassword123!',
          whatsapp: '11999998888',
        });
      expect(r.status).toBe(201);
    }

    const blocked = await request(app)
      .post('/api/auth/register')
      .set('CF-Connecting-IP', '203.0.113.69')
      .send({
        name: 'Loja Email 4',
        email: sameEmail.toLowerCase(),
        password: 'StrongPassword123!',
        whatsapp: '11999998888',
      });

    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.body?.error?.code).toBe('TOO_MANY_REGISTRATIONS_EMAIL');
    expect(blocked.body?.error?.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.body?.error?.message).toContain('Este e-mail já tentou o cadastro várias vezes hoje.');
  });

  it('GET /api/system/client-ip exige superadmin e retorna IP resolvido e cabeçalhos', async () => {
    const unauth = await request(app).get('/api/system/client-ip');
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .get('/api/system/client-ip')
      .set('Authorization', `Bearer ${validUserToken}`);
    expect(forbidden.status).toBe(403);

    const ok = await request(app)
      .get('/api/system/client-ip')
      .set('Authorization', `Bearer ${superadminToken}`)
      .set('CF-Connecting-IP', '203.0.113.123')
      .set('X-Forwarded-For', '203.0.113.123, 172.18.0.1');

    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.resolvedIp).toBe('203.0.113.123');
    expect(ok.body.trustedProxy).toBe(true);
    expect(ok.body.headers['cf-connecting-ip']).toBe('203.0.113.123');
    expect(ok.body.headers['x-forwarded-for']).toBe('203.0.113.123, 172.18.0.1');
  });
});
