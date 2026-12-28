import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import nodemailer from 'nodemailer';
import { createApp } from '../src/server/app.js';
import { resetEmailRateLimits } from '../src/server/middlewares/rateLimiters.js';

describe('POST /api/em-dia/recuperacao-senha', () => {
  const prevEnv = {
    RATE_LIMIT_ENABLED: process.env.RATE_LIMIT_ENABLED,
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    SMTP_FROM: process.env.SMTP_FROM,
  };

  let sendMailMock: ReturnType<typeof vi.fn>;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    process.env.RATE_LIMIT_ENABLED = 'true';
    process.env.EMAIL_PROVIDER = 'smtp';
    delete process.env.RESEND_API_KEY;
    process.env.SMTP_HOST = 'smtp.interno.teste';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'mailer@3facil.test';
    process.env.SMTP_PASS = 'segredo-super-sensivel-123';
    process.env.SMTP_FROM = '3facil <noreply@3facil.test>';

    resetEmailRateLimits();

    sendMailMock = vi.fn().mockResolvedValue({
      messageId: '<msg-em-dia@3facil.test>',
      response: '250 2.0.0 Ok: queued as EMDIA123',
    });

    vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail: sendMailMock,
    } as any);

    app = createApp();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const [key, value] of Object.entries(prevEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('envia o e-mail com o código de 6 números, assunto correto e aviso de 10 minutos, sem registrar o código em log', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const secretCode = '482913';
    const res = await request(app)
      .post('/api/em-dia/recuperacao-senha')
      .set('CF-Connecting-IP', '198.51.100.10')
      .send({ email: '  Usuario.Teste@Exemplo.COM  ', codigo: secretCode });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Código de recuperação enviado por e-mail.',
    });

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mailArgs = sendMailMock.mock.calls[0][0];
    expect(mailArgs.to).toBe('usuario.teste@exemplo.com');
    expect(mailArgs.subject).toBe('Código de recuperação do Em Dia');
    expect(mailArgs.text).toContain(secretCode);
    expect(mailArgs.text.toLowerCase()).toContain('10 minutos');
    expect(mailArgs.text.toLowerCase()).toContain('ignorar');
    expect(mailArgs.html).toContain(secretCode);
    expect(mailArgs.html.toLowerCase()).toContain('10 minutos');
    expect(mailArgs.html.toLowerCase()).toContain('ignorar');

    // Garante que o código nunca foi gravado em nenhum log
    const allLogs = [
      ...logSpy.mock.calls.flat(),
      ...warnSpy.mock.calls.flat(),
      ...errorSpy.mock.calls.flat(),
    ]
      .map((item) => String(item))
      .join(' ');
    expect(allLogs).not.toContain(secretCode);
  });

  it('também aceita o campo "code" e reutiliza o provedor Resend quando configurado', async () => {
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.RESEND_API_KEY = 're_test_key_123456789';

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 'resend-msg-01' }),
    } as any);

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const secretCode = '739104';
    const res = await request(app)
      .post('/api/em-dia/recuperacao-senha')
      .set('CF-Connecting-IP', '198.51.100.11')
      .send({ email: 'app@exemplo.com', code: secretCode });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const fetchBody = JSON.parse(fetchSpy.mock.calls[0][1]!.body as string);
    expect(fetchBody.to).toEqual(['app@exemplo.com']);
    expect(fetchBody.subject).toBe('Código de recuperação do Em Dia');
    expect(fetchBody.text).toContain(secretCode);

    const allLogs = logSpy.mock.calls.flat().map(String).join(' ');
    expect(allLogs).not.toContain(secretCode);
  });

  it('rejeita e-mail ou código em formato inválido sem enviar e-mail', async () => {
    const invalidPayloads = [
      { email: 'nao-e-email', codigo: '123456' },
      { email: 'ataque@exemplo.com\r\nBcc:vitima@exemplo.com', codigo: '123456' },
      { email: '', codigo: '123456' },
      { email: 'valido@exemplo.com', codigo: '12345' },
      { email: 'valido@exemplo.com', codigo: '1234567' },
      { email: 'valido@exemplo.com', codigo: '12ab56' },
      { email: 'valido@exemplo.com', codigo: 123456 },
      { email: 'valido@exemplo.com' },
      { email: 'valido@exemplo.com', codigo: '123456', code: '654321' },
    ];

    for (const [idx, payload] of invalidPayloads.entries()) {
      const res = await request(app)
        .post('/api/em-dia/recuperacao-senha')
        .set('CF-Connecting-IP', `198.51.100.${50 + idx}`)
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(typeof res.body.error).toBe('string');
      expect(res.body.error.length).toBeGreaterThan(5);
    }

    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('recusa excesso de pedidos por e-mail em janela curta sem enviar e-mails extras', async () => {
    const targetEmail = 'limite-email@exemplo.com';

    for (let i = 0; i < 3; i++) {
      const okRes = await request(app)
        .post('/api/em-dia/recuperacao-senha')
        .set('CF-Connecting-IP', `203.0.113.${20 + i}`)
        .send({ email: targetEmail, codigo: `10000${i}` });
      expect(okRes.status).toBe(200);
    }

    const blocked = await request(app)
      .post('/api/em-dia/recuperacao-senha')
      .set('CF-Connecting-IP', '203.0.113.99')
      .send({ email: 'LIMITE-EMAIL@EXEMPLO.COM', codigo: '100009' });

    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.body.success).toBe(false);
    expect(blocked.body.error).toMatch(/muitas solicitações/i);
    expect(sendMailMock).toHaveBeenCalledTimes(3);
  });

  it('recusa excesso de pedidos por endereço de rede (IP) em janela curta sem enviar e-mails extras', async () => {
    const sameIp = '203.0.113.77';

    for (let i = 0; i < 10; i++) {
      const okRes = await request(app)
        .post('/api/em-dia/recuperacao-senha')
        .set('CF-Connecting-IP', sameIp)
        .send({ email: `pessoa${i}@exemplo.com`, codigo: `20000${i}` });
      expect(okRes.status).toBe(200);
    }

    const blocked = await request(app)
      .post('/api/em-dia/recuperacao-senha')
      .set('CF-Connecting-IP', sameIp)
      .send({ email: 'pessoa-extra@exemplo.com', codigo: '299999' });

    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.body.success).toBe(false);
    expect(blocked.body.error).toMatch(/muitas solicitações/i);
    expect(sendMailMock).toHaveBeenCalledTimes(10);

    // Outro IP continua funcionando normalmente
    const otherIp = await request(app)
      .post('/api/em-dia/recuperacao-senha')
      .set('CF-Connecting-IP', '203.0.113.78')
      .send({ email: 'outra-pessoa@exemplo.com', codigo: '300001' });
    expect(otherIp.status).toBe(200);
    expect(sendMailMock).toHaveBeenCalledTimes(11);
  });

  it('não expõe detalhes internos em erro do provedor nem quando o e-mail não está configurado', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const secretCode = '908172';

    sendMailMock.mockRejectedValueOnce(
      Object.assign(new Error('535 Authentication failed for smtp.interno.teste segredo-super-sensivel-123'), {
        code: 'EAUTH',
        response: '535 5.7.8 Error',
      })
    );

    const failRes = await request(app)
      .post('/api/em-dia/recuperacao-senha')
      .set('CF-Connecting-IP', '198.51.100.200')
      .send({ email: 'erro@exemplo.com', codigo: secretCode });

    expect(failRes.status).toBe(502);
    expect(failRes.body.success).toBe(false);
    const bodyText = JSON.stringify(failRes.body);
    expect(bodyText).not.toContain('smtp.interno.teste');
    expect(bodyText).not.toContain('segredo-super-sensivel-123');
    expect(bodyText).not.toContain('535');
    expect(bodyText).not.toContain(secretCode);

    const warnLogs = warnSpy.mock.calls.flat().map(String).join(' ');
    expect(warnLogs).not.toContain(secretCode);

    // Sem configuração de e-mail
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.RESEND_API_KEY;

    const unconfRes = await request(app)
      .post('/api/em-dia/recuperacao-senha')
      .set('CF-Connecting-IP', '198.51.100.201')
      .send({ email: 'sem-smtp@exemplo.com', codigo: '445566' });

    expect(unconfRes.status).toBe(503);
    expect(unconfRes.body).toEqual({
      success: false,
      error: 'Serviço de e-mail indisponível no momento. Tente novamente em instantes.',
    });
  });
});
