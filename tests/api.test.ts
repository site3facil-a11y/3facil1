import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import os from 'os';
import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import { createApp } from '../src/server/app.js';
import { generateToken, hashPassword, comparePassword, initAuthAccounts } from '../server/authService.js';
import { diskStorage } from '../server/diskStorage.js';
import crypto from 'crypto';

const testUploadsDir = path.join(os.tmpdir(), `3facil-test-uploads-${Date.now()}`);
process.env.UPLOADS_DIR = testUploadsDir;
if (!fs.existsSync(testUploadsDir)) {
  fs.mkdirSync(testUploadsDir, { recursive: true });
}

const app = createApp();

let superAdminToken: string;
let lojistaAToken: string;
let lojistaBToken: string;

afterAll(() => {
  if (fs.existsSync(testUploadsDir)) {
    fs.rmSync(testUploadsDir, { recursive: true, force: true });
  }
});

beforeAll(async () => {
  // Configurar contas de teste
  const hashedPw = await hashPassword('password123');

  diskStorage.saveAccount({
    id: 'user-admin',
    email: 'admin-test@3facil.com',
    password_hash: hashedPw,
    role: 'superadmin',
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString()
  });

  diskStorage.saveAccount({
    id: 'user-lojista-a',
    email: 'lojista-a@teste.com',
    password_hash: hashedPw,
    role: 'lojista',
    loja_id: 'store-a',
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString()
  });

  diskStorage.saveAccount({
    id: 'user-lojista-b',
    email: 'lojista-b@teste.com',
    password_hash: hashedPw,
    role: 'lojista',
    loja_id: 'store-b',
    failed_attempts: 0,
    locked_until: null,
    created_at: new Date().toISOString()
  });

  // Criar lojas A e B
  diskStorage.saveStore({
    id: 'store-a',
    name: 'Loja A Veículos',
    slug: 'loja-a',
    type: 'veiculo',
    isPublished: true,
    whatsapp: '11999990001',
    monthlyFee: 30,
    subscriptionStatus: 'ativo'
  } as any);

  diskStorage.saveStore({
    id: 'store-b',
    name: 'Loja B Imóveis',
    slug: 'loja-b',
    type: 'imovel',
    isPublished: true,
    whatsapp: '11999990002',
    monthlyFee: 50,
    subscriptionStatus: 'ativo'
  } as any);

  // Itens de teste
  diskStorage.saveItem({
    id: 'item-store-b',
    storeId: 'store-b',
    title: 'Apartamento de Luxo',
    itemType: 'imovel',
    price: 500000,
    status: 'disponivel',
    propertyType: 'apartamento',
    transactionType: 'venda',
    areaUtil: 100,
    bedrooms: 2,
    suites: 1,
    bathrooms: 2,
    garageSpots: 1,
    neighborhood: 'Centro',
    city: 'São Paulo',
    state: 'SP',
    amenities: [],
    images: []
  } as any);

  // Leads de teste
  diskStorage.saveLead({
    id: 'lead-store-b',
    storeId: 'store-b',
    itemId: 'item-store-b',
    itemTitle: 'Apartamento de Luxo',
    itemType: 'imovel',
    itemPrice: 500000,
    paymentMethod: 'outro',
    clientName: 'Comprador B',
    clientPhone: '11988887777',
    clientEmail: 'comprador@teste.com',
    clientMessage: 'Tenho interesse.',
    status: 'novo',
    createdAt: new Date().toISOString()
  });

  // Gerar tokens
  superAdminToken = generateToken({ sub: 'user-admin', role: 'superadmin' });
  lojistaAToken = generateToken({ sub: 'user-lojista-a', role: 'lojista', storeId: 'store-a' });
  lojistaBToken = generateToken({ sub: 'user-lojista-b', role: 'lojista', storeId: 'store-b' });
});

describe('1. Autenticação e Login', () => {
  it('Login com sucesso retorna token e perfil do usuário', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'lojista-a@teste.com', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('lojista');
    expect(res.body.user.storeId).toBe('store-a');
  });

  it('Login com senha incorreta retorna Credenciais inválidas', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'lojista-a@teste.com', password: 'wrongpassword' });

    expect(res.status).toBe(401);
    expect(res.body.error).toContain('Credenciais inválidas');
  });

  it('Login com usuário inexistente retorna exatamente a mesma resposta genérica', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'inexistente@teste.com', password: 'wrongpassword' });

    expect(res.status).toBe(401);
    expect(res.body.error).toContain('Credenciais inválidas');
  });

  it('Rejeita requisição com token adulterado', async () => {
    const res = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${lojistaAToken}fakeSignature`);

    expect(res.status).toBe(401);
  });
});

describe('2. Autorização e Controle de Acesso (RBAC)', () => {
  it('Bloqueia rota protegida sem token (401)', async () => {
    const res = await request(app).get('/api/leads');
    expect(res.status).toBe(401);
  });

  it('Lojista A é impedido de atualizar dados da Loja B (403)', async () => {
    const res = await request(app)
      .put('/api/stores/store-b')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({ name: 'Loja B Hackeada' });

    expect(res.status).toBe(403);
  });

  it('Lojista A é impedido de deletar item da Loja B (403)', async () => {
    const res = await request(app)
      .delete('/api/items/item-store-b')
      .set('Authorization', `Bearer ${lojistaAToken}`);

    expect(res.status).toBe(403);
  });

  it('Lojista A é impedido de deletar lead da Loja B (403)', async () => {
    const res = await request(app)
      .delete('/api/leads/lead-store-b')
      .set('Authorization', `Bearer ${lojistaAToken}`);

    expect(res.status).toBe(403);
  });

  it('Lojista A não pode alterar configurações gerais do sistema ou chave Pix (403)', async () => {
    const res = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({ pixKey: 'hacked-pix' });

    expect(res.status).toBe(403);
  });

  it('Superadmin consegue atualizar configurações da plataforma (200)', async () => {
    const res = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ platformName: '3Fácil Plataforma Teste' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

describe('3. Rotas Perigosas Removidas do Servidor HTTP', () => {
  it('/api/reset-defaults deve retornar 404 (removido do servidor HTTP)', async () => {
    const res = await request(app)
      .post('/api/reset-defaults')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(404);
  });

  it('/api/migrate-to-postgres deve retornar 404 (removido do servidor HTTP)', async () => {
    const res = await request(app)
      .post('/api/migrate-to-postgres')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(404);
  });

  it('/api/admin/upload-update-zip deve retornar 404 (removido do servidor HTTP)', async () => {
    const res = await request(app)
      .post('/api/admin/upload-update-zip')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(404);
  });
});

describe('4. Bootstrap Público e Proteção de Dados', () => {
  it('GET /api/public/bootstrap nunca devolve leads nem dados sensíveis de pagamento', async () => {
    const res = await request(app).get('/api/public/bootstrap');
    expect(res.status).toBe(200);

    // ZERO leads
    expect(res.body.leads).toEqual([]);

    // Verifica que não vaza dados financeiros ou contatos privados
    if (res.body.stores.length > 0) {
      for (const s of res.body.stores) {
        expect(s.ownerEmail).toBeUndefined();
        expect(s.ownerPhone).toBeUndefined();
        expect(s.monthlyFee).toBeUndefined();
        expect(s.subscriptionStatus).toBeUndefined();
        expect(s.password_hash).toBeUndefined();
      }
    }

    // Settings públicas não têm chaves Pix privadas
    expect(res.body.settings.pixKey).toBeUndefined();
    expect(res.body.settings.superAdminEmail).toBeUndefined();
  });

  it('GET /api/health público devolve estritamente { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('Bloqueia acesso a arquivos de banco de dados e arquivos .env (404)', async () => {
    const res = await request(app).get('/database_storage/contas.json');
    expect(res.status).toBe(404);
  });
});

describe('5. Validação com Zod e Tratamento de Erros', () => {
  it('Rejeita criação de item com campos inválidos (preço negativo) com HTTP 400', async () => {
    const res = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({
        storeId: 'store-a',
        title: 'Carro Inválido',
        itemType: 'veiculo',
        price: -100 // Preço negativo inválido
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('Rejeita criação de lead com telefone menor que 8 dígitos com HTTP 400', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-a',
        clientName: 'Fulano',
        clientPhone: '123' // Muito curto
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('6. Fluxo de Redefinição de Senha (SHA-256 e Uso Único)', () => {
  it('Forgot-password retorna mensagem genérica para e-mail existente ou inexistente', async () => {
    const resExistente = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'lojista-a@teste.com' });

    const resInexistente = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'naoexiste@teste.com' });

    expect(resExistente.status).toBe(200);
    expect(resInexistente.status).toBe(200);
    expect(resExistente.body.message).toBe(resInexistente.body.message);
  });

  it('Rejeita token de recuperação de senha inexistente ou inválido', async () => {
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'fake-invalid-token-12345', newPassword: 'NewPassword123!' });

    expect(res.status).toBe(400);
  });

  it('Token de recuperação de senha possui uso único', async () => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    diskStorage.saveResetToken({
      tokenHash,
      email: 'lojista-a@teste.com',
      role: 'lojista',
      storeId: 'store-a',
      expiresAt: Date.now() + 30 * 60 * 1000
    });

    // 1º Uso: deve ser bem sucedido
    const res1 = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, newPassword: 'NewSecurePassword123!' });
    expect(res1.status).toBe(200);
    expect(res1.body.success).toBe(true);

    // 2º Uso: deve falhar (já consumido)
    const res2 = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, newPassword: 'AnotherPassword123!' });
    expect(res2.status).toBe(400);
  });
});

describe('7. Blindagem do Registro Público (Falha 1)', () => {
  it('Register com role superadmin no payload resulta SEMPRE em role lojista', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Tentativa Hacker Admin',
        email: `hacker-admin-${Date.now()}@teste.com`,
        password: 'ValidPassword123!',
        type: 'produtos',
        whatsapp: '11999998888',
        role: 'superadmin' // Tentativa de escalar privilégio
      });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('lojista');
    expect(res.body.user.role).not.toBe('superadmin');
  });

  it('Register com storeId de outra loja cria uma loja NOVA após confirmação e não vincula à existente', async () => {
    const email = `hacker-loja-${Date.now()}@teste.com`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Tentativa Roubo de Loja',
        email,
        password: 'ValidPassword123!',
        type: 'produtos',
        whatsapp: '11999998888',
        storeId: 'store-b' // Tentativa de vincular à Loja B
      });

    expect(res.status).toBe(201);
    expect(res.body.pendingConfirmation).toBe(true);
    expect(res.body.token).toBeUndefined();

    const pending = diskStorage.findPendingRegistrationByEmail(email);
    expect(pending).not.toBeNull();
    const verifyRes = await request(app).get(`/api/auth/verify-email?token=${pending!.tokenHash}`);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.user.storeId).toBeDefined();
    expect(verifyRes.body.user.storeId).not.toBe('store-b');
  });

  it('Token de conta recém-confirmada recebe 403 em PUT /api/settings', async () => {
    const email = `novo-lojista-${Date.now()}@teste.com`;
    const regRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Nova Loja Varejo',
        email,
        password: 'ValidPassword123!',
        type: 'produtos',
        whatsapp: '11999998888'
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.token).toBeUndefined();

    const pending = diskStorage.findPendingRegistrationByEmail(email);
    const verifyRes = await request(app).get(`/api/auth/verify-email?token=${pending!.tokenHash}`);
    expect(verifyRes.status).toBe(200);
    const newToken = verifyRes.body.token;

    const settingsRes = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${newToken}`)
      .send({ platformName: 'Nome Alterado' });

    expect(settingsRes.status).toBe(403);
  });

  it('Rejeita registro com senha menor que 10 caracteres', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Loja Senha Curta',
        email: `curta-${Date.now()}@teste.com`,
        password: 'curta', // < 10 caracteres
        type: 'produtos',
        whatsapp: '11999998888'
      });

    expect(res.status).toBe(400);
  });
});

describe('8. Proteção contra Sequestro de Item (Falha 2)', () => {
  it('Lojista A envia POST com id de item da loja B -> 403 e item de B permanece intacto', async () => {
    const res = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({
        id: 'item-store-b', // ID do item pertencente à Loja B
        storeId: 'store-a', // Tentando transferir para loja A
        title: 'Apartamento Roubado',
        itemType: 'imovel',
        price: 1000,
        status: 'disponivel',
        propertyType: 'apartamento',
        transactionType: 'venda',
        areaUtil: 100,
        bedrooms: 2,
        suites: 1,
        bathrooms: 2,
        garageSpots: 1,
        neighborhood: 'Centro',
        city: 'São Paulo',
        state: 'SP',
        amenities: [],
        images: []
      });

    expect(res.status).toBe(403);

    // Confere que o item no banco/disco ainda pertence à Loja B com seus dados intactos
    const originalItem = diskStorage.getItems().find(i => i.id === 'item-store-b');
    expect(originalItem).toBeDefined();
    expect(originalItem?.storeId).toBe('store-b');
    expect(originalItem?.title).toBe('Apartamento de Luxo');
  });

  it('Lojista A tenta CRIAR item novo com storeId da Loja B no body -> 403 proibido', async () => {
    const res = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({
        storeId: 'store-b', // Tentando criar anúncio na loja alheia B
        title: 'Produto Infiltrado',
        itemType: 'produto',
        price: 99
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toBeDefined();
  });
});

describe('9. Proteção de Leads Públicos (Falha 3)', () => {
  it('POST /api/leads com id de lead existente gera ID novo e não altera o lead original', async () => {
    const leadOriginal = diskStorage.getLeads().find(l => l.id === 'lead-store-b');
    expect(leadOriginal).toBeDefined();
    const mensagemOriginal = leadOriginal?.clientMessage;

    const res = await request(app)
      .post('/api/leads')
      .send({
        id: 'lead-store-b', // ID do lead existente
        storeId: 'store-b',
        itemId: 'item-store-b',
        clientName: 'Atacante',
        clientPhone: '11999999999',
        clientMessage: 'Sobrescrevendo lead original!'
      });

    expect(res.status).toBe(201);
    expect(res.body.lead.id).not.toBe('lead-store-b');

    // Confere que o lead original permanece inalterado
    const leadDepois = diskStorage.getLeads().find(l => l.id === 'lead-store-b');
    expect(leadDepois?.clientMessage).toBe(mensagemOriginal);
    expect(leadDepois?.clientName).toBe('Comprador B');
  });

  it('POST /api/leads rejeita envio quando itemId não pertence à storeId indicada', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-a', // Loja A
        itemId: 'item-store-b', // Item que pertence à Loja B!
        clientName: 'Cliente Confuso',
        clientPhone: '11999999999',
        clientMessage: 'Quero este item.'
      });

    expect([400, 404]).toContain(res.status);
  });
});

describe('10. Prevenção de Imagens Fantasma e Uploads Seguros (Falha 6 & Refinamento 1)', () => {
  it('GET em imagem inexistente retorna 404 real (nunca 200 com foto de estoque)', async () => {
    const res = await request(app).get('/uploads/arquivo-que-nao-existe-9999.jpg');
    expect(res.status).toBe(404);
  });

  it('POST /api/uploads sem token de autenticação retorna 401', async () => {
    const res = await request(app)
      .post('/api/uploads')
      .field('storeId', 'store-a');

    expect(res.status).toBe(401);
  });

  it('POST /api/uploads por lojista com storeId alheio no corpo grava na própria loja sem erro', async () => {
    // Imagem PNG válida criada com sharp
    const validPng = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 0, g: 120, b: 255 }
      }
    }).png().toBuffer();

    const res = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .field('storeId', 'store-b') // Lojista A envia store-b no corpo
      .attach('image', validPng, 'foto.png');

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.storeId).toBe('store-a'); // Deve gravar vinculado a store-a
  });

  it('POST /api/uploads com cabeçalho JPEG mas payload PHP é rejeitado com 400 pelo sharp', async () => {
    // Cabeçalho JPEG seguido de script PHP (polyglot)
    const polyglotBuffer = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
      Buffer.from('<?php echo "evil shell"; system($_GET["cmd"]); ?>')
    ]);

    const res = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .attach('image', polyglotBuffer, 'shell.jpg');

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
    expect(res.body.error.code).toBe('INVALID_IMAGE');
  });

  it('POST /api/uploads com arquivo maior que 5MB (ex: 6MB) retorna 413 LIMIT_FILE_SIZE', async () => {
    // Buffer de 6MB
    const largeBuffer = Buffer.alloc(6 * 1024 * 1024);

    const res = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .attach('image', largeBuffer, 'pesada.jpg');

    expect(res.status).toBe(413);
    expect(res.body.error).toBeDefined();
    expect(res.body.error.code).toBe('LIMIT_FILE_SIZE');
    expect(res.body.stack).toBeUndefined();
  });

  it('POST /api/uploads com imagem real válida recodifica em .jpg, cria thumbnail 400px e remove EXIF', async () => {
    // Cria imagem JPEG com metadados EXIF
    const imgWithExif = await sharp({
      create: {
        width: 1800,
        height: 1200,
        channels: 3,
        background: { r: 255, g: 100, b: 50 }
      }
    })
      .withMetadata({
        exif: {
          IFD0: {
            Make: 'TestCameraMaker',
            Model: 'TestCameraModel'
          }
        }
      })
      .jpeg()
      .toBuffer();

    const res = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .attach('image', imgWithExif, 'camera.jpg');

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.format).toBe('jpg');
    expect(res.body.url).toMatch(/\.jpg$/);
    expect(res.body.thumbnailUrl).toMatch(/-thumb\.jpg$/);

    // Verificar se o arquivo foi gravado no disco
    const savedFilename = path.basename(res.body.url);
    const thumbFilename = path.basename(res.body.thumbnailUrl);
    const savedPath = path.join(testUploadsDir, savedFilename);
    const thumbPath = path.join(testUploadsDir, thumbFilename);

    expect(fs.existsSync(savedPath)).toBe(true);
    expect(fs.existsSync(thumbPath)).toBe(true);

    // Verificar que EXIF foi removido e imagem recodificada em JPEG
    const metadata = await sharp(savedPath).metadata();
    expect(metadata.format).toBe('jpeg');
    expect(metadata.width).toBeLessThanOrEqual(1600);
    expect(metadata.height).toBeLessThanOrEqual(1600);
    expect(metadata.exif).toBeUndefined();

    // Verificar que thumbnail tem no máximo 400px
    const thumbMeta = await sharp(thumbPath).metadata();
    expect(thumbMeta.format).toBe('jpeg');
    expect(thumbMeta.width).toBeLessThanOrEqual(400);
    expect(thumbMeta.height).toBeLessThanOrEqual(400);
  });

  it('POST /api/uploads converte PNG com transparência em JPEG com fundo branco (sem canal alfa)', async () => {
    // Cria PNG com canal alfa (transparente)
    const transparentPng = await sharp({
      create: {
        width: 500,
        height: 500,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 } // Totalmente transparente
      }
    }).png().toBuffer();

    const res = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .attach('image', transparentPng, 'transparente.png');

    expect(res.status).toBe(201);
    expect(res.body.format).toBe('jpg');
    expect(res.body.url).toMatch(/\.jpg$/);

    const savedPath = path.join(testUploadsDir, path.basename(res.body.url));
    const meta = await sharp(savedPath).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.hasAlpha).toBe(false);
  });

  it('POST /api/uploads aceita entrada em WebP e converte a saída para JPEG .jpg', async () => {
    // Cria imagem de entrada em formato WebP
    const inputWebp = await sharp({
      create: {
        width: 600,
        height: 400,
        channels: 3,
        background: { r: 50, g: 120, b: 220 }
      }
    }).webp().toBuffer();

    const res = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .attach('image', inputWebp, 'foto-entrada.webp');

    expect(res.status).toBe(201);
    expect(res.body.format).toBe('jpg');
    expect(res.body.url).toMatch(/\.jpg$/);
    expect(res.body.thumbnailUrl).toMatch(/-thumb\.jpg$/);

    const savedPath = path.join(testUploadsDir, path.basename(res.body.url));
    const meta = await sharp(savedPath).metadata();
    expect(meta.format).toBe('jpeg');
  });
});

describe('11. Integridade do Repositório e .gitignore (Falha 5)', () => {
  it('Garante que nenhum arquivo dentro de src/ (incluindo src/data) é ignorado pelo .gitignore', async () => {
    const { execSync } = await import('child_process');
    if (!fs.existsSync(path.join(process.cwd(), '.git'))) {
      execSync('git init', { cwd: process.cwd() });
    }
    try {
      execSync('git config --global --add safe.directory "*"', { stdio: 'ignore' });
    } catch {}
    try {
      const output = execSync('git check-ignore src/data/demoStores.ts src/data/initialData.ts src/data/real3facilData.ts', {
        encoding: 'utf-8',
        cwd: process.cwd()
      }).trim();
      // Se git check-ignore encontrar correspondência, ela vem na saída
      expect(output).toBe('');
    } catch (e: any) {
      // Código de saída 1 do git check-ignore significa que nenhum arquivo é ignorado (sucesso!)
      expect(e.status).toBe(1);
    }
  });
});

describe('12. Erros do Banco Não Podem Virar Sucesso (Falha 4)', () => {
  it('Simulação de falha do pool em operação de escrita retorna 503 com código DB_UNAVAILABLE (nunca 200)', async () => {
    const postgresModule = await import('../server/postgres.js');
    const { vi } = await import('vitest');

    // Simula que a aplicação detectou o banco online, mas a tentativa de conectar ao pool falha
    const spyAvail = vi.spyOn(postgresModule, 'isPostgresAvailable').mockReturnValue(true);
    const spyConnect = vi.spyOn(postgresModule.pool, 'connect').mockImplementationOnce(async () => {
      const err: any = new Error('Connection terminated unexpectedly');
      err.code = 'ECONNREFUSED';
      throw err;
    });

    const res = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .send({
        storeId: 'store-a',
        title: 'Item com Banco Fora',
        itemType: 'produto',
        price: 50
      });

    spyAvail.mockRestore();
    spyConnect.mockRestore();

    // Deve retornar 503 e nunca 2xx com success: true
    expect(res.status).toBe(503);
    expect(res.body.error).toBeDefined();
    expect(res.body.error.code).toBe('DB_UNAVAILABLE');
    expect(res.body.success).toBeUndefined();
  });
});

describe('13. CORS, Rate Limiting & Account Lockout (Falha 6 / Refinamentos)', () => {
  it('CORS: Origem não listada em ALLOWED_ORIGINS não recebe Access-Control-Allow-Origin em produção', async () => {
    const originalEnv = process.env.NODE_ENV;
    const originalOrigins = process.env.ALLOWED_ORIGINS;
    process.env.NODE_ENV = 'production';
    process.env.ALLOWED_ORIGINS = 'https://3facil.com,https://app.3facil.com';

    // Cria instância com o middleware CORS em modo produção
    const { configureCors } = await import('../src/server/middlewares/security.js');
    const express = (await import('express')).default;
    const testApp = express();
    testApp.use(configureCors());
    testApp.get('/test-cors', (req, res) => res.json({ ok: true }));

    // Requisição com origem hacker não autorizada
    const resBlocked = await request(testApp)
      .get('/test-cors')
      .set('Origin', 'https://site-malicioso.com');

    expect(resBlocked.headers['access-control-allow-origin']).toBeUndefined();

    // Requisição com origem autorizada
    const resAllowed = await request(testApp)
      .get('/test-cors')
      .set('Origin', 'https://3facil.com');

    expect(resAllowed.headers['access-control-allow-origin']).toBe('https://3facil.com');

    process.env.NODE_ENV = originalEnv;
    process.env.ALLOWED_ORIGINS = originalOrigins;
  });

  it('Bloqueio de conta após 5 senhas erradas e desbloqueio posterior', async () => {
    const testEmail = `lockout-test-${Date.now()}@teste.com`;
    const hashed = await hashPassword('CorrectPassword123!');

    diskStorage.saveAccount({
      id: `user-lockout-${Date.now()}`,
      email: testEmail,
      password_hash: hashed,
      role: 'lojista',
      loja_id: 'store-lockout',
      failed_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString()
    });

    // 1ª a 4ª tentativas com senha errada
    for (let i = 1; i <= 4; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: 'WrongPassword!' });
      expect(res.status).toBe(401);
    }

    // 5ª tentativa com senha errada: bloqueia a conta
    const res5 = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: 'WrongPassword!' });
    expect(res5.status).toBe(401);

    const accountBloqueada = diskStorage.getAccounts().find(a => a.email === testEmail);
    expect(accountBloqueada?.failed_attempts).toBe(5);
    expect(accountBloqueada?.locked_until).not.toBeNull();

    // 6ª tentativa mesmo com senha CORRETA: deve falhar por estar bloqueada
    const res6 = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: 'CorrectPassword123!' });
    expect(res6.status).toBe(429);
    expect(res6.headers['retry-after']).toBeDefined();
    expect(res6.body.error?.code).toBe('ACCOUNT_LOCKED');
    expect(res6.body.error?.message).toContain('bloqueada');
    expect(res6.body.error?.retryAfterSeconds).toBeGreaterThan(0);

    // Simula expiração do prazo de bloqueio
    accountBloqueada!.locked_until = new Date(Date.now() - 1000).toISOString();
    diskStorage.saveAccount(accountBloqueada!);

    // Agora tenta com a senha correta: deve logar com sucesso
    const resDesbloqueada = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: 'CorrectPassword123!' });
    expect(resDesbloqueada.status).toBe(200);
    expect(resDesbloqueada.body.token).toBeDefined();
  });

  it('Rate limit: 11ª tentativa de login e 11º envio de lead recebem 429 quando ativados', async () => {
    const express = (await import('express')).default;
    const { loginLimiter, leadLimiter } = await import('../src/server/middlewares/rateLimiters.js');
    const rateApp = express();
    rateApp.use(express.json());

    // Cria rotas de teste com o bypass de teste desabilitado via RATE_LIMIT_ENABLED=true
    rateApp.post('/test-login', loginLimiter, (_req, res) => res.status(401).json({ ok: false }));
    rateApp.post('/test-lead', leadLimiter, (_req, res) => res.json({ ok: true }));

    const prevEnabled = process.env.RATE_LIMIT_ENABLED;
    process.env.RATE_LIMIT_ENABLED = 'true';

    try {
      for (let i = 0; i < 10; i++) {
        const res = await request(rateApp).post('/test-login').set('CF-Connecting-IP', '198.51.100.201').send({});
        expect(res.status).toBe(401);
      }
      const blockedLogin = await request(rateApp).post('/test-login').set('CF-Connecting-IP', '198.51.100.201').send({});
      expect(blockedLogin.status).toBe(429);
      expect(blockedLogin.headers['retry-after']).toBeDefined();

      for (let i = 0; i < 10; i++) {
        const res = await request(rateApp).post('/test-lead').set('CF-Connecting-IP', '198.51.100.202').send({});
        expect(res.status).toBe(200);
      }
      const blockedLead = await request(rateApp).post('/test-lead').set('CF-Connecting-IP', '198.51.100.202').send({});
      expect(blockedLead.status).toBe(429);
      expect(blockedLead.headers['retry-after']).toBeDefined();
    } finally {
      if (prevEnabled === undefined) delete process.env.RATE_LIMIT_ENABLED;
      else process.env.RATE_LIMIT_ENABLED = prevEnabled;
    }
  });
});

describe('14. Exclusão de Fotos, Convite para Lojas sem Conta e Migração Base64', () => {
  it('DELETE /api/uploads/:filename: lojista apaga sua foto e arquivo é removido do disco; lojista alheio recebe 403', async () => {
    // 1. Lojista A faz upload de uma foto
    const validPng = await sharp({
      create: {
        width: 80,
        height: 80,
        channels: 3,
        background: { r: 10, g: 200, b: 50 }
      }
    }).png().toBuffer();

    const uploadRes = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${lojistaAToken}`)
      .attach('image', validPng, 'foto-para-deletar.png');

    expect(uploadRes.status).toBe(201);
    const filename = uploadRes.body.filename;
    const thumbFilename = uploadRes.body.thumbnailFilename;
    const filePath = path.join(testUploadsDir, filename);
    const thumbPath = path.join(testUploadsDir, thumbFilename);

    expect(fs.existsSync(filePath)).toBe(true);

    // Associa o arquivo a um item da Loja A
    diskStorage.saveItem({
      id: 'item-foto-teste',
      storeId: 'store-a',
      title: 'Item com Foto para Deletar',
      itemType: 'produto',
      price: 100,
      images: [uploadRes.body.url]
    } as any);

    // 2. Lojista B tenta deletar o arquivo da Loja A -> 403 proibido
    const deleteResB = await request(app)
      .delete(`/api/uploads/${filename}`)
      .set('Authorization', `Bearer ${lojistaBToken}`);

    expect(deleteResB.status).toBe(403);
    expect(fs.existsSync(filePath)).toBe(true);

    // 3. Lojista A deleta o próprio arquivo -> 200
    const deleteResA = await request(app)
      .delete(`/api/uploads/${filename}`)
      .set('Authorization', `Bearer ${lojistaAToken}`);

    expect(deleteResA.status).toBe(200);
    expect(fs.existsSync(filePath)).toBe(false);
    expect(fs.existsSync(thumbPath)).toBe(false);
  });

  it('Lojista existente sem conta em usuarios.contas define senha via token de convite e cria conta com role lojista', async () => {
    const storeCId = `store-invite-${Date.now()}`;
    const storeCEmail = `lojista-convite-${Date.now()}@teste.com`;

    // Loja cadastrada sem usuário em usuarios.contas
    diskStorage.saveStore({
      id: storeCId,
      name: 'Loja Sem Conta Previa',
      slug: `loja-convite-${Date.now()}`,
      type: 'veiculo',
      email: storeCEmail,
      isPublished: true,
      whatsapp: '11999990099',
      monthlyFee: 30,
      subscriptionStatus: 'ativo'
    } as any);

    // Garante que não existe conta prévia
    const initialAccount = diskStorage.getAccounts().find(a => a.email === storeCEmail || a.loja_id === storeCId);
    expect(initialAccount).toBeUndefined();

    // Gera token de convite (válido por 24h, hash SHA-256)
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000;

    diskStorage.saveResetToken({
      tokenHash,
      email: storeCEmail,
      role: 'lojista',
      storeId: storeCId,
      expiresAt
    });

    // Lojista acessa o link e define a senha
    const resetRes = await request(app)
      .post('/api/auth/reset-password')
      .send({
        token: rawToken,
        newPassword: 'MyNewStrongPassword123!'
      });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.success).toBe(true);

    // Verifica que a conta foi criada no sistema vinculada à loja e com role 'lojista'
    const createdAccount = diskStorage.getAccounts().find(a => a.email === storeCEmail);
    expect(createdAccount).toBeDefined();
    expect(createdAccount?.role).toBe('lojista');
    expect(createdAccount?.loja_id).toBe(storeCId);

    // Lojista agora consegue logar normalmente com as credenciais criadas
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: storeCEmail,
        password: 'MyNewStrongPassword123!'
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeDefined();
    expect(loginRes.body.user.role).toBe('lojista');
    expect(loginRes.body.user.storeId).toBe(storeCId);
  });
});

describe('15. Sistema de E-mails Resiliente e Notificação de Leads', () => {
  it('POST /api/leads grava proposta com 201 e prepara notificação assíncrona ao lojista', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-b',
        itemId: 'item-store-b',
        itemTitle: 'Apartamento de Luxo',
        itemType: 'imovel',
        clientName: 'Cliente Importante',
        clientPhone: '11987654321',
        clientEmail: 'cliente.importante@gmail.com',
        clientMessage: 'Gostaria de fechar negócio imediatamente!',
        proposalValue: 500000
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.lead.id).toMatch(/^lead-/);
    expect(res.body.lead.clientName).toBe('Cliente Importante');

    // Confirma que foi persistido no armazenamento de disco
    const saved = diskStorage.getLeads().find(l => l.id === res.body.lead.id);
    expect(saved).toBeDefined();
    expect(saved?.clientEmail).toBe('cliente.importante@gmail.com');
  });

  it('saveSmtpConfig aceita configuração do Resend API com HTTPS sem exigir host/user/pass', async () => {
    const { saveSmtpConfig, getSmtpConfig, isSmtpConfigured } = await import('../server/emailService.js');
    
    saveSmtpConfig({
      provider: 'resend',
      apiKey: 're_test_mock_key_12345',
      from: '"3Fácil" <contato@3facil.com>'
    });

    const config = getSmtpConfig();
    expect(config.provider).toBe('resend');
    expect(config.apiKey).toBe('re_test_mock_key_12345');
    expect(isSmtpConfigured()).toBe(true);
  });

  it('visitante sem token em POST /api/stores -> 401', async () => {
    const res = await request(app)
      .post('/api/stores')
      .send({
        name: 'Tentativa Visitante',
        slug: `visitante-${Date.now().toString(36)}`,
        type: 'veiculo',
        email: 'hacker@teste.com',
        whatsapp: '11998877665'
      });

    expect(res.status).toBe(401);
  });

  it('/api/auth/register com id/plan/isVerified/nextDueDate/role no corpo: ignora todos, só cria loja após confirmação com id gerado e plano starter', async () => {
    const testEmail = `mass-assign-${Date.now()}@teste.com`;
    const storesCountBefore = diskStorage.getStores().length;
    const res = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '198.51.100.11')
      .send({
        id: 'hacked-store-id-999',
        plan: 'enterprise',
        isVerified: true,
        nextDueDate: '2099-01-01',
        role: 'superadmin',
        name: 'Loja Blindada Mass Assignment',
        email: testEmail,
        password: 'PasswordSuperSegura123!',
        whatsapp: '11999998888',
        type: 'produto'
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.pendingConfirmation).toBe(true);
    expect(res.body.user.role).toBe('lojista');
    expect(res.body.store.id).toBeUndefined();
    expect(res.body.store.isPublished).toBe(false);

    // Antes de confirmar e-mail, nenhuma loja ou conta foi gravada em stores/contas
    expect(diskStorage.getStores().length).toBe(storesCountBefore);
    expect(diskStorage.findAccountByEmail(testEmail)).toBeNull();

    const pending = diskStorage.findPendingRegistrationByEmail(testEmail);
    expect(pending).not.toBeNull();

    const verifyRes = await request(app).get(`/api/auth/verify-email?token=${pending!.tokenHash}`);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.store.id).not.toBe('hacked-store-id-999');
    expect(verifyRes.body.store.id).toMatch(/^store-/);
    expect(verifyRes.body.store.isPublished).toBe(true);

    const savedStore = diskStorage.findStoreById(verifyRes.body.store.id);
    expect(savedStore?.plan).toBe('starter');
    expect(savedStore?.isPublished).toBe(true);
  });

  it('register com id de loja existente nunca altera essa loja', async () => {
    const storeBefore = diskStorage.findStoreById('store-a');
    const originalName = storeBefore?.name;
    const hijackEmail = `sequestro-${Date.now()}@teste.com`;

    const res = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '198.51.100.12')
      .send({
        id: 'store-a',
        name: 'Tentativa De Sequestro',
        email: hijackEmail,
        password: 'PasswordSuperSegura123!',
        whatsapp: '11999998888',
        type: 'veiculo'
      });

    expect(res.status).toBe(201);
    const pending = diskStorage.findPendingRegistrationByEmail(hijackEmail);
    const verifyRes = await request(app).get(`/api/auth/verify-email?token=${pending!.tokenHash}`);
    expect(verifyRes.status).toBe(200);

    const storeAfter = diskStorage.findStoreById('store-a');
    expect(storeAfter?.name).toBe(originalName);
    expect(storeAfter?.name).not.toBe('Tentativa De Sequestro');
    expect(verifyRes.body.store.id).not.toBe('store-a');
  });

  it('senha de 6 caracteres -> 400; sem senha -> 400; nenhuma conta com senha 123456', async () => {
    // 1. Senha curta
    const res6 = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '198.51.100.13')
      .send({
        name: 'Loja Senha Curta',
        email: `curta-${Date.now()}@teste.com`,
        password: 'curta',
        whatsapp: '11999998888'
      });
    expect(res6.status).toBe(400);

    // 2. Sem senha
    const resEmpty = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '198.51.100.14')
      .send({
        name: 'Loja Sem Senha',
        email: `semsenha-${Date.now()}@teste.com`,
        whatsapp: '11999998888'
      });
    expect(resEmpty.status).toBe(400);

    // 3. Nenhuma conta no storage tem senha em texto
    const accounts = diskStorage.getAccounts();
    for (const acc of accounts) {
      expect((acc as any).password).toBeUndefined();
    }
    const stores = diskStorage.getStores();
    for (const st of stores) {
      expect((st as any).password).toBeUndefined();
    }
  });

  it('resposta, arquivos de database_storage e HTML/texto do e-mail NÃO contêm a senha', async () => {
    const testEmail = `noleak-${Date.now()}@teste.com`;
    const plainPassword = 'PasswordMuitoSegura999!';
    const res = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '198.51.100.15')
      .send({
        name: 'Loja Sem Vazamento',
        email: testEmail,
        password: plainPassword,
        whatsapp: '11999998888'
      });

    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toContain(plainPassword);
    expect((res.body.store as any).password).toBeUndefined();

    const pendingInDisk = diskStorage.findPendingRegistrationByEmail(testEmail);
    expect(pendingInDisk).not.toBeNull();
    expect(JSON.stringify(pendingInDisk)).not.toContain(plainPassword);
    expect((pendingInDisk as any).password).toBeUndefined();

    const verifyRes = await request(app).get(`/api/auth/verify-email?token=${pendingInDisk!.tokenHash}`);
    expect(verifyRes.status).toBe(200);
    const storeInDisk = diskStorage.findStoreById(verifyRes.body.storeId);
    expect((storeInDisk as any).password).toBeUndefined();

    const { buildWelcomeEmailContent } = await import('../server/emailService.js');
    const originUrl = 'https://3facil.com';
    const emailContent = buildWelcomeEmailContent(storeInDisk!, `${originUrl}/api/auth/verify-email?token=abc`, originUrl);
    expect(emailContent.html).not.toContain(plainPassword);
    expect(emailContent.text).not.toContain(plainPassword);
    expect(emailContent.html).not.toContain('Senha');
    expect(emailContent.text).not.toContain('Senha');
    expect(emailContent.html).toContain('Confirmar Cadastro');
  });

  it('6º cadastro do mesmo IP na hora -> 429', async () => {
    const uniqueIp = '198.51.100.77';
    const prevEnabled = process.env.RATE_LIMIT_ENABLED;
    process.env.RATE_LIMIT_ENABLED = 'true';

    try {
      for (let i = 1; i <= 5; i++) {
        const r = await request(app)
          .post('/api/auth/register')
          .set('CF-Connecting-IP', uniqueIp)
          .send({
            name: `Loja IP ${i}`,
            email: `ip-limiter-${i}-${Date.now()}@teste.com`,
            password: 'MinhaSenhaSegura123!',
            whatsapp: '11999998888'
          });
        expect(r.status).toBe(201);
      }

      const r6 = await request(app)
        .post('/api/auth/register')
        .set('CF-Connecting-IP', uniqueIp)
        .send({
          name: 'Loja IP 6 Bloqueada',
          email: `ip-limiter-6-${Date.now()}@teste.com`,
          password: 'MinhaSenhaSegura123!',
          whatsapp: '11999998888'
        });
      expect(r6.status).toBe(429);
      expect(r6.body?.error?.retryAfterSeconds).toBeGreaterThan(0);
      expect(r6.headers['retry-after']).toBeDefined();
    } finally {
      if (prevEnabled === undefined) delete process.env.RATE_LIMIT_ENABLED;
      else process.env.RATE_LIMIT_ENABLED = prevEnabled;
    }
  });

  it('loja e conta NÃO são criadas antes da confirmação; token válido cria e publica, reutilizado ou expirado -> 400', async () => {
    const { vi } = await import('vitest');
    const emailServiceModule = await import('../server/emailService.js');
    const spyWelcome = vi.spyOn(emailServiceModule, 'sendWelcomeEmail').mockResolvedValue({
      success: true,
      simulated: false,
      message: 'Enviado'
    });

    const emailVerify = `verify-flow-${Date.now()}@teste.com`;
    const slugDesired = `loja_confirmar_${Date.now().toString(36).slice(-5)}`;
    const storesBefore = diskStorage.getStores().length;

    try {
      const regRes = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.88')
        .send({
          name: 'Loja A Confirmar',
          slug: slugDesired,
          email: emailVerify,
          password: 'MinhaSenhaSegura123!',
          whatsapp: '11999998888'
        });

      expect(regRes.status).toBe(201);
      expect(regRes.body.pendingConfirmation).toBe(true);

      // Proteção antibot: zero lojas e zero contas criadas antes da confirmação
      expect(diskStorage.getStores().length).toBe(storesBefore);
      expect(diskStorage.findAccountByEmail(emailVerify)).toBeNull();

      // Login antes da confirmação deve falhar (401)
      const loginBefore = await request(app)
        .post('/api/auth/login')
        .send({ email: emailVerify, password: 'MinhaSenhaSegura123!' });
      expect(loginBefore.status).toBe(401);

      // Token inválido/inexistente -> 400
      const resInv = await request(app).get('/api/auth/verify-email?token=token_falso_123');
      expect(resInv.status).toBe(400);

      // Extrai token real do link enviado por e-mail
      const sentUrl = spyWelcome.mock.calls[0]?.[1] || '';
      const rawToken = new URL(sentUrl).searchParams.get('token')!;
      expect(rawToken).toBeTruthy();

      // Consumo com sucesso -> 200, cria loja publicada e conta verificada
      const resValid = await request(app).get(`/api/auth/verify-email?token=${rawToken}`);
      expect(resValid.status).toBe(200);
      expect(resValid.body.success).toBe(true);
      expect(resValid.body.created).toBe(true);
      expect(resValid.body.token).toBeTruthy();
      expect(diskStorage.findStoreById(resValid.body.storeId)?.isPublished).toBe(true);
      expect(diskStorage.findAccountByEmail(emailVerify)?.email_verified).toBe(true);

      // Reutilização do mesmo token -> 400
      const resReused = await request(app).get(`/api/auth/verify-email?token=${rawToken}`);
      expect(resReused.status).toBe(400);

      // Pré-cadastro expirado -> 400 e não cria loja
      const expiredRaw = crypto.randomBytes(32).toString('hex');
      const expiredEmail = `expired-${Date.now()}@teste.com`;
      diskStorage.savePendingRegistration({
        tokenHash: crypto.createHash('sha256').update(expiredRaw).digest('hex'),
        email: expiredEmail,
        passwordHash: await hashPassword('MinhaSenhaSegura123!'),
        name: 'Loja Expirada',
        slug: `expirada_${Date.now().toString(36).slice(-4)}`,
        type: 'produto',
        whatsapp: '11999998888',
        phone: '11999998888',
        city: 'São Paulo',
        state: 'SP',
        expiresAt: Date.now() - 1000,
        createdAt: new Date().toISOString()
      });
      const resExp = await request(app).get(`/api/auth/verify-email?token=${expiredRaw}`);
      expect(resExp.status).toBe(400);
      expect(diskStorage.findAccountByEmail(expiredEmail)).toBeNull();
    } finally {
      spyWelcome.mockRestore();
    }
  });

  it('falha simulada do PostgreSQL -> 503 e nenhuma conta criada', async () => {
    const postgresModule = await import('../server/postgres.js');
    const { vi } = await import('vitest');

    const spyAvail = vi.spyOn(postgresModule, 'isPostgresAvailable').mockReturnValue(true);
    const spyConnect = vi.spyOn(postgresModule.pool, 'connect').mockImplementationOnce(async () => {
      const err: any = new Error('Postgres connection failed');
      err.code = 'ECONNREFUSED';
      throw err;
    });

    const failedEmail = `dbfail-${Date.now()}@teste.com`;
    const res = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '198.51.100.99')
      .send({
        name: 'Loja Falha DB',
        email: failedEmail,
        password: 'MinhaSenhaSegura123!',
        whatsapp: '11999998888'
      });

    spyAvail.mockRestore();
    spyConnect.mockRestore();

    expect(res.status).toBe(503);
    expect(res.body.error?.code).toBe('DB_UNAVAILABLE');
    expect(diskStorage.findAccountByEmail(failedEmail)).toBeNull();
  });

  it('superadmin cria loja por /api/stores com convite (sem senha no corpo)', async () => {
    const masterStoreEmail = `master-created-${Date.now()}@teste.com`;
    const res = await request(app)
      .post('/api/stores')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Loja Criada Pelo Master',
        slug: `master-store-${Date.now().toString(36)}`,
        type: 'veiculo',
        email: masterStoreEmail,
        whatsapp: '11999887766',
        ownerName: 'Lojista Convidado',
        city: 'São Paulo',
        state: 'SP'
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.store).toBeDefined();
    expect(res.body.store.name).toBe('Loja Criada Pelo Master');
    expect((res.body.store as any).password).toBeUndefined();
    expect(res.body.emailQueued).toBe(true);

    const inviteTokens = diskStorage.getResetTokens();
    const tokenForLojista = inviteTokens.find(t => t.email.toLowerCase() === masterStoreEmail.toLowerCase());
    expect(tokenForLojista).toBeDefined();
    expect(tokenForLojista?.tokenHash).toBeDefined();
  });
});

describe('16. Segurança de APP_URL (HTTPS) e Logs Reais de Envio de E-mail', () => {
  it('env.ts exige protocolo HTTPS em APP_URL e getTrustedAppUrl ignora barra final', async () => {
    const { appUrlSchema, getTrustedAppUrl } = await import('../src/server/config/env.js');

    expect(() => appUrlSchema.parse('http://3facil.com')).toThrow();
    expect(() => appUrlSchema.parse('ftp://3facil.com')).toThrow();
    expect(() => appUrlSchema.parse('nao-e-url')).toThrow();
    expect(appUrlSchema.parse('https://app.3facil.com/')).toBe('https://app.3facil.com');

    const prevAppUrl = process.env.APP_URL;
    try {
      process.env.APP_URL = 'https://painel.3facil.com/';
      expect(getTrustedAppUrl()).toBe('https://painel.3facil.com');

      process.env.APP_URL = 'http://inseguro.3facil.com';
      expect(() => getTrustedAppUrl()).toThrow();
    } finally {
      if (prevAppUrl === undefined) {
        delete process.env.APP_URL;
      } else {
        process.env.APP_URL = prevAppUrl;
      }
    }
  });

  it('register, resend-verification, forgot-password, convite e boas-vindas ignoram Origin/Host forjados e usam APP_URL', async () => {
    const { vi } = await import('vitest');
    const emailServiceModule = await import('../server/emailService.js');
    const prevAppUrl = process.env.APP_URL;
    process.env.APP_URL = 'https://confiavel.3facil.com/';

    const spyWelcome = vi.spyOn(emailServiceModule, 'sendWelcomeEmail').mockResolvedValue({
      success: true,
      simulated: false,
      message: 'Enviado'
    });
    const spyReset = vi.spyOn(emailServiceModule, 'sendPasswordResetEmail').mockResolvedValue({
      success: true,
      simulated: false,
      message: 'Enviado'
    });
    const spyInvite = vi.spyOn(emailServiceModule, 'sendStoreInviteEmail').mockResolvedValue({
      success: true,
      simulated: false,
      message: 'Enviado'
    });

    const forgedOrigin = 'https://evil-phishing.example';
    const forgedHost = 'evil-phishing.example';
    const testEmail = `forged-origin-${Date.now()}@teste.com`;

    try {
      // 1. POST /api/auth/register com Origin e Host forjados
      const regRes = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.120')
        .set('Origin', forgedOrigin)
        .set('Host', forgedHost)
        .send({
          name: 'Loja Teste Origin Forjado',
          email: testEmail,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });

      expect(regRes.status).toBe(201);
      expect(spyWelcome).toHaveBeenCalledTimes(1);
      const [, regVerificationUrl, regAppUrl] = spyWelcome.mock.calls[0];
      expect(regAppUrl).toBe('https://confiavel.3facil.com');
      expect(regVerificationUrl).toMatch(/^https:\/\/confiavel\.3facil\.com\/api\/auth\/verify-email\?token=/);
      expect(regVerificationUrl).not.toContain('evil-phishing');

      // 2. POST /api/auth/resend-verification com Origin e Host forjados
      spyWelcome.mockClear();
      const resendRes = await request(app)
        .post('/api/auth/resend-verification')
        .set('Origin', forgedOrigin)
        .set('Host', forgedHost)
        .send({ email: testEmail });

      expect(resendRes.status).toBe(200);
      expect(spyWelcome).toHaveBeenCalledTimes(1);
      const [, resendVerificationUrl, resendAppUrl] = spyWelcome.mock.calls[0];
      expect(resendAppUrl).toBe('https://confiavel.3facil.com');
      expect(resendVerificationUrl).toMatch(/^https:\/\/confiavel\.3facil\.com\/api\/auth\/verify-email\?token=/);
      expect(resendVerificationUrl).not.toContain('evil-phishing');

      // Confirma o e-mail para efetivar a conta e a loja antes do forgot-password / send-welcome
      const rawTokenFromResend = new URL(resendVerificationUrl!).searchParams.get('token')!;
      const verifyConfirmRes = await request(app).get(`/api/auth/verify-email?token=${rawTokenFromResend}`);
      expect(verifyConfirmRes.status).toBe(200);

      // 3. POST /api/auth/forgot-password com Origin e Host forjados
      const forgotRes = await request(app)
        .post('/api/auth/forgot-password')
        .set('Origin', forgedOrigin)
        .set('Host', forgedHost)
        .send({ email: testEmail });

      expect(forgotRes.status).toBe(200);
      expect(spyReset).toHaveBeenCalledTimes(1);
      const [, resetLink] = spyReset.mock.calls[0];
      expect(resetLink).toMatch(/^https:\/\/confiavel\.3facil\.com\/\?reset-token=/);
      expect(resetLink).not.toContain('evil-phishing');

      // 4. POST /api/email/send-welcome com Origin e Host forjados
      spyWelcome.mockClear();
      const storeForWelcome = diskStorage.findStoreById(verifyConfirmRes.body.storeId);
      const welcomeRes = await request(app)
        .post('/api/email/send-welcome')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .set('Origin', forgedOrigin)
        .set('Host', forgedHost)
        .send({ store: storeForWelcome });

      expect(welcomeRes.status).toBe(200);
      expect(spyWelcome).toHaveBeenCalledTimes(1);
      expect(spyWelcome.mock.calls[0][1]).toBeUndefined();
      expect(spyWelcome.mock.calls[0][2]).toBe('https://confiavel.3facil.com');

      // 5. POST /api/stores (convite) com Origin e Host forjados
      const inviteRes = await request(app)
        .post('/api/stores')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .set('Origin', forgedOrigin)
        .set('Host', forgedHost)
        .send({
          name: 'Loja Convite APP_URL',
          slug: `convite-appurl-${Date.now().toString(36)}`,
          type: 'produto',
          email: `convite-appurl-${Date.now()}@teste.com`,
          whatsapp: '11999887766'
        });

      expect(inviteRes.status).toBe(201);
      await new Promise((resolve) => setImmediate(resolve));
      expect(spyInvite).toHaveBeenCalledTimes(1);
      const [, inviteUrl, inviteAppUrl] = spyInvite.mock.calls[0];
      expect(inviteAppUrl).toBe('https://confiavel.3facil.com');
      expect(inviteUrl).toMatch(/^https:\/\/confiavel\.3facil\.com\/\?token=.*&reset=true$/);
      expect(inviteUrl).not.toContain('evil-phishing');
    } finally {
      spyWelcome.mockRestore();
      spyReset.mockRestore();
      spyInvite.mockRestore();
      if (prevAppUrl === undefined) {
        delete process.env.APP_URL;
      } else {
        process.env.APP_URL = prevAppUrl;
      }
    }
  });

  it('register não escreve "despachado" quando sendWelcomeEmail retorna simulated:true ou falha, e retorna emailQueued:false', async () => {
    const { vi } = await import('vitest');
    const emailServiceModule = await import('../server/emailService.js');

    const spyWelcome = vi.spyOn(emailServiceModule, 'sendWelcomeEmail');
    const spyLog = vi.spyOn(console, 'log').mockImplementation(() => {});
    const spyWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      // Caso 1: simulated: true
      spyWelcome.mockResolvedValueOnce({
        success: true,
        simulated: true,
        message: '[Simulação] SMTP não configurado.'
      });

      const resSim = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.121')
        .send({
          name: 'Loja Simulada',
          email: `simulado-${Date.now()}@teste.com`,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });

      expect(resSim.status).toBe(201);
      expect(resSim.body.emailQueued).toBe(false);
      const simLogs = spyLog.mock.calls.map(c => c.join(' ')).join('\n');
      expect(simLogs.toLowerCase()).not.toContain('despachado');
      const simWarns = spyWarn.mock.calls.map(c => c.join(' ')).join('\n');
      expect(simWarns.toLowerCase()).toContain('simulado');

      // Caso 2: falha no envio (success: false)
      spyLog.mockClear();
      spyWarn.mockClear();
      spyWelcome.mockResolvedValueOnce({
        success: false,
        message: 'Falha SMTP 535 Authentication failed'
      });

      const resFail = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.122')
        .send({
          name: 'Loja Falha Email',
          email: `falha-email-${Date.now()}@teste.com`,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });

      expect(resFail.status).toBe(201);
      expect(resFail.body.emailQueued).toBe(false);
      const failLogs = spyLog.mock.calls.map(c => c.join(' ')).join('\n');
      expect(failLogs.toLowerCase()).not.toContain('despachado');
      const failWarns = spyWarn.mock.calls.map(c => c.join(' ')).join('\n');
      expect(failWarns).toContain('Falha SMTP 535 Authentication failed');

      // Caso 3: envio real bem-sucedido (success: true e não simulated)
      spyLog.mockClear();
      spyWarn.mockClear();
      spyWelcome.mockResolvedValueOnce({
        success: true,
        simulated: false,
        message: 'E-mail enviado com sucesso'
      });

      const resOk = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.123')
        .send({
          name: 'Loja Envio Real',
          email: `envio-real-${Date.now()}@teste.com`,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });

      expect(resOk.status).toBe(201);
      expect(resOk.body.emailQueued).toBe(true);
      const okLogs = spyLog.mock.calls.map(c => c.join(' ')).join('\n');
      expect(okLogs).toContain('despachado');
    } finally {
      spyWelcome.mockRestore();
      spyLog.mockRestore();
      spyWarn.mockRestore();
    }
  });
});

describe('17. Gestão e Exclusão de Contas (/api/system/accounts)', () => {
  it('exclui conta registrada sem deixá-la reaparecer como store-account-* e suporta deleteStore=true', async () => {
    const { vi } = await import('vitest');
    const emailServiceModule = await import('../server/emailService.js');
    const spyWelcome = vi.spyOn(emailServiceModule, 'sendWelcomeEmail').mockResolvedValue({
      success: true,
      simulated: false,
      message: 'Enviado'
    });

    try {
      const email1 = `del-acc-1-${Date.now()}@teste.com`;
      const reg1 = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.130')
        .send({
          name: 'Loja Para Manter Sem Conta',
          email: email1,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });
      expect(reg1.status).toBe(201);
      const token1 = new URL(spyWelcome.mock.calls[0][1]!).searchParams.get('token')!;
      const ver1 = await request(app).get(`/api/auth/verify-email?token=${token1}`);
      expect(ver1.status).toBe(200);

      const email2 = `del-acc-2-${Date.now()}@teste.com`;
      const reg2 = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.131')
        .send({
          name: 'Loja Para Excluir Junto',
          email: email2,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });
      expect(reg2.status).toBe(201);
      const token2 = new URL(spyWelcome.mock.calls[1][1]!).searchParams.get('token')!;
      const ver2 = await request(app).get(`/api/auth/verify-email?token=${token2}`);
      expect(ver2.status).toBe(200);

      // 1. Excluir conta 1 mantendo a loja (sem ?deleteStore=true)
      const delRes1 = await request(app)
        .delete(`/api/system/accounts/${encodeURIComponent(ver1.body.user.id)}`)
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(delRes1.status).toBe(200);
      expect(delRes1.body.success).toBe(true);
      expect(diskStorage.findAccountById(ver1.body.user.id)).toBeNull();
      expect(diskStorage.findStoreById(ver1.body.storeId)).not.toBeNull();

      // Não deve reaparecer na listagem como store-account-*
      const listAfter1 = await request(app)
        .get('/api/system/accounts')
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(listAfter1.status).toBe(200);
      expect(listAfter1.body.accounts.some((a: any) => a.email === email1)).toBe(false);

      // 2. Excluir conta 2 junto com a loja (?deleteStore=true)
      const delRes2 = await request(app)
        .delete(`/api/system/accounts/${encodeURIComponent(ver2.body.user.id)}?deleteStore=true`)
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(delRes2.status).toBe(200);
      expect(delRes2.body.success).toBe(true);
      expect(delRes2.body.deletedStore).toBe(true);
      expect(diskStorage.findAccountById(ver2.body.user.id)).toBeNull();
      expect(diskStorage.findStoreById(ver2.body.storeId)).toBeNull();
    } finally {
      spyWelcome.mockRestore();
    }
  });

  it('permite alternar verificação e excluir contas derivadas apenas da loja (store-account-*)', async () => {
    const storeOnlyId = `store-only-${Date.now()}`;
    const storeOnlyEmail = `store-only-${Date.now()}@teste.com`;
    diskStorage.saveStore({
      id: storeOnlyId,
      name: 'Loja Sem Conta Em Contas',
      slug: `loja-sem-conta-${Date.now().toString(36)}`,
      type: 'produto',
      description: '',
      slogan: '',
      themeColor: '#2563eb',
      email: storeOnlyEmail,
      ownerEmail: storeOnlyEmail,
      whatsapp: '11999997777',
      phone: '11999997777',
      city: 'São Paulo',
      state: 'SP',
      ownerName: 'Dono Legado',
      ownerPhone: '11999997777',
      plan: 'starter',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
      nextDueDate: '2026-12-01',
      isPublished: false,
      enableWhatsApp: true,
      enableEmailProposal: true,
      currency: 'BRL',
      createdAt: new Date().toISOString()
    });

    const syntheticId = `store-account-${storeOnlyId}`;

    // Alternar verificação funciona em store-account-*
    const toggleRes = await request(app)
      .post(`/api/system/accounts/${encodeURIComponent(syntheticId)}/toggle-verified`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.success).toBe(true);
    expect(diskStorage.findStoreById(storeOnlyId)?.isPublished).toBe(true);

    // Excluir store-account-* remove o vínculo de e-mail e sai da listagem
    const delSynthetic = await request(app)
      .delete(`/api/system/accounts/${encodeURIComponent(syntheticId)}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(delSynthetic.status).toBe(200);
    expect(delSynthetic.body.success).toBe(true);

    const listRes = await request(app)
      .get('/api/system/accounts')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.accounts.some((a: any) => a.id === syntheticId || a.email === storeOnlyEmail)).toBe(false);

    // Bloqueia auto-exclusão do superadmin logado
    const selfDel = await request(app)
      .delete('/api/system/accounts/user-admin')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(selfDel.status).toBe(400);
  });

  it('POST /api/system/accounts/bulk-delete exclui múltiplas contas com e sem deleteStore e protege superadmin logado', async () => {
    const { vi } = await import('vitest');
    const emailServiceModule = await import('../server/emailService.js');
    const spyWelcome = vi.spyOn(emailServiceModule, 'sendWelcomeEmail').mockResolvedValue({
      success: true,
      simulated: false,
      message: 'Enviado'
    });

    try {
      const regA = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.140')
        .send({
          name: 'Loja Lote A',
          email: `bulk-a-${Date.now()}@teste.com`,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });
      const regB = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.141')
        .send({
          name: 'Loja Lote B',
          email: `bulk-b-${Date.now()}@teste.com`,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });
      const regC = await request(app)
        .post('/api/auth/register')
        .set('X-Forwarded-For', '198.51.100.142')
        .send({
          name: 'Loja Lote C',
          email: `bulk-c-${Date.now()}@teste.com`,
          password: 'PasswordSuperSegura123!',
          whatsapp: '11999998888',
          type: 'produto'
        });

      expect(regA.status).toBe(201);
      expect(regB.status).toBe(201);
      expect(regC.status).toBe(201);

      const verA = await request(app).get(`/api/auth/verify-email?token=${new URL(spyWelcome.mock.calls[0][1]!).searchParams.get('token')}`);
      const verB = await request(app).get(`/api/auth/verify-email?token=${new URL(spyWelcome.mock.calls[1][1]!).searchParams.get('token')}`);
      const verC = await request(app).get(`/api/auth/verify-email?token=${new URL(spyWelcome.mock.calls[2][1]!).searchParams.get('token')}`);
      expect(verA.status).toBe(200);
      expect(verB.status).toBe(200);
      expect(verC.status).toBe(200);

      // 1. Bulk delete mantendo lojas (inclui user-admin para testar proteção parcial)
      const bulkKeepRes = await request(app)
        .post('/api/system/accounts/bulk-delete')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          ids: [verA.body.user.id, verB.body.user.id, 'user-admin'],
          deleteStore: false
        });

      expect(bulkKeepRes.status).toBe(200);
      expect(bulkKeepRes.body.success).toBe(true);
      expect(bulkKeepRes.body.deletedCount).toBe(2);
      expect(bulkKeepRes.body.deletedIds).toEqual([verA.body.user.id, verB.body.user.id]);
      expect(bulkKeepRes.body.failed.length).toBe(1);
      expect(bulkKeepRes.body.failed[0].id).toBe('user-admin');
      expect(diskStorage.findAccountById('user-admin')).not.toBeNull();
      expect(diskStorage.findAccountById(verA.body.user.id)).toBeNull();
      expect(diskStorage.findAccountById(verB.body.user.id)).toBeNull();
      expect(diskStorage.findStoreById(verA.body.storeId)).not.toBeNull();
      expect(diskStorage.findStoreById(verB.body.storeId)).not.toBeNull();

      // 2. Bulk delete com deleteStore: true
      const bulkDelStoreRes = await request(app)
        .post('/api/system/accounts/bulk-delete')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          ids: [verC.body.user.id],
          deleteStore: true
        });

      expect(bulkDelStoreRes.status).toBe(200);
      expect(bulkDelStoreRes.body.deletedCount).toBe(1);
      expect(bulkDelStoreRes.body.deletedStore).toBe(true);
      expect(diskStorage.findAccountById(verC.body.user.id)).toBeNull();
      expect(diskStorage.findStoreById(verC.body.storeId)).toBeNull();

      // 3. Enviar apenas user-admin -> 400
      const onlySelfRes = await request(app)
        .post('/api/system/accounts/bulk-delete')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ ids: ['user-admin'], deleteStore: false });
      expect(onlySelfRes.status).toBe(400);
    } finally {
      spyWelcome.mockRestore();
    }
  });

  it('POST /api/system/accounts/:id/resend-verification usa APP_URL ignorando Origin forjado e reporta envio/simulação corretamente', async () => {
    const { vi } = await import('vitest');
    const emailServiceModule = await import('../server/emailService.js');
    const prevAppUrl = process.env.APP_URL;
    process.env.APP_URL = 'https://admin-confiavel.3facil.com/';

    const spyWelcome = vi.spyOn(emailServiceModule, 'sendWelcomeEmail').mockResolvedValue({
      success: true,
      simulated: false,
      message: 'Enviado'
    });

    try {
      const targetEmail = `resend-admin-${Date.now()}@teste.com`;
      const storeResendId = `store-resend-${Date.now()}`;
      const accountResendId = `acc-resend-${Date.now()}`;

      diskStorage.saveStore({
        id: storeResendId,
        name: 'Loja Reenvio Admin',
        slug: `loja-reenvio-${Date.now().toString(36)}`,
        type: 'produto',
        description: '',
        slogan: '',
        themeColor: '#2563eb',
        email: targetEmail,
        ownerEmail: targetEmail,
        whatsapp: '11999998888',
        phone: '11999998888',
        city: 'São Paulo',
        state: 'SP',
        ownerName: 'Lojista Reenvio',
        ownerPhone: '11999998888',
        plan: 'starter',
        monthlyFee: 30,
        subscriptionStatus: 'trial',
        nextDueDate: '2026-12-01',
        isPublished: false,
        enableWhatsApp: true,
        enableEmailProposal: true,
        currency: 'BRL',
        createdAt: new Date().toISOString()
      });

      diskStorage.saveAccount({
        id: accountResendId,
        email: targetEmail,
        password_hash: await hashPassword('PasswordSuperSegura123!'),
        role: 'lojista',
        loja_id: storeResendId,
        failed_attempts: 0,
        locked_until: null,
        email_verified: false,
        created_at: new Date().toISOString()
      });

      spyWelcome.mockClear();
      spyWelcome.mockResolvedValueOnce({
        success: true,
        simulated: false,
        message: 'Enviado'
      });

      const resendOk = await request(app)
        .post(`/api/system/accounts/${encodeURIComponent(accountResendId)}/resend-verification`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .set('Origin', 'https://evil-phishing.example')
        .set('Host', 'evil-phishing.example');

      expect(resendOk.status).toBe(200);
      expect(resendOk.body.success).toBe(true);
      expect(resendOk.body.sent).toBe(true);
      expect(resendOk.body.simulated).toBe(false);
      expect(spyWelcome).toHaveBeenCalledTimes(1);
      const [, verificationUrl, appUrlArg] = spyWelcome.mock.calls[0];
      expect(appUrlArg).toBe('https://admin-confiavel.3facil.com');
      expect(verificationUrl).toMatch(/^https:\/\/admin-confiavel\.3facil\.com\/api\/auth\/verify-email\?token=/);
      expect(verificationUrl).not.toContain('evil-phishing');

      // Caso simulado: não reporta sent:true
      spyWelcome.mockResolvedValueOnce({
        success: true,
        simulated: true,
        message: 'SMTP não configurado'
      });

      const resendSim = await request(app)
        .post(`/api/system/accounts/${encodeURIComponent(accountResendId)}/resend-verification`)
        .set('Authorization', `Bearer ${superAdminToken}`);

      expect(resendSim.status).toBe(200);
      expect(resendSim.body.success).toBe(false);
      expect(resendSim.body.sent).toBe(false);
      expect(resendSim.body.simulated).toBe(true);
    } finally {
      spyWelcome.mockRestore();
      if (prevAppUrl === undefined) {
        delete process.env.APP_URL;
      } else {
        process.env.APP_URL = prevAppUrl;
      }
    }
  });

  it('findUserByEmail e findUserById respeitam PostgreSQL como fonte autoritativa (não ressuscitam conta excluída do PG a partir do disco)', async () => {
    const { vi } = await import('vitest');
    const postgresModule = await import('../server/postgres.js');
    const authServiceModule = await import('../server/authService.js');

    const ghostEmail = `ghost-pg-${Date.now()}@teste.com`;
    const ghostId = `ghost-id-${Date.now()}`;
    diskStorage.saveAccount({
      id: ghostId,
      email: ghostEmail,
      password_hash: await hashPassword('PasswordSuperSegura123!'),
      role: 'lojista',
      loja_id: null,
      failed_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString()
    });

    const spyAvail = vi.spyOn(postgresModule, 'isPostgresAvailable').mockReturnValue(true);
    const mockRelease = vi.fn();
    const mockQuery = vi.fn().mockResolvedValue({ rows: [] });
    const spyConnect = vi.spyOn(postgresModule.pool, 'connect').mockResolvedValue({
      query: mockQuery,
      release: mockRelease
    } as any);

    try {
      const byEmail = await authServiceModule.findUserByEmail(ghostEmail);
      const byId = await authServiceModule.findUserById(ghostId);
      expect(byEmail).toBeNull();
      expect(byId).toBeNull();
      expect(mockQuery).toHaveBeenCalledTimes(2);
      expect(mockRelease).toHaveBeenCalledTimes(2);
    } finally {
      spyAvail.mockRestore();
      spyConnect.mockRestore();
    }
  });
});

describe('18. Criação de Lojas por Tipo (Serviço, Imóvel, Veículo, Produto) e Persistência PostgreSQL', () => {
  it('POST /api/stores executa INSERT INTO usuarios.lojas (não UPDATE) com tipo servico, normaliza UF longa e resolve slug duplicado', async () => {
    const { vi } = await import('vitest');
    const postgresModule = await import('../server/postgres.js');

    const executedQueries: Array<{ sql: string; params: any[] }> = [];
    const mockRelease = vi.fn();
    const mockQuery = vi.fn().mockImplementation(async (sql: string, params: any[] = []) => {
      executedQueries.push({ sql, params });
      if (sql.includes('FROM usuarios.lojas WHERE LOWER(slug)')) {
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO usuarios.lojas')) {
        return { rows: [{ id: params[0] }], rowCount: 1 };
      }
      if (sql.includes('SELECT * FROM usuarios.lojas WHERE id = $1')) {
        return {
          rows: [{
            id: params[0],
            nome: 'Consultoria Tech Serviços',
            slug: 'consultoria-tech-servicos',
            tipo: 'servico',
            descricao: '',
            slogan: '',
            theme_color: '#7c3aed',
            whatsapp: '11988887777',
            email: 'servicos@teste.com',
            telefone: '11988887777',
            cidade: 'Curitiba',
            estado: 'PR',
            plano_tier: 'pro',
            mensalidade: '30.00',
            status_assinatura: 'ativo',
            owner_name: 'Ana Prestadora',
            owner_email: 'servicos@teste.com',
            owner_phone: '11988887777',
            is_published: true,
            configuracoes: {}
          }]
        };
      }
      return { rows: [] };
    });

    const spyAvail = vi.spyOn(postgresModule, 'isPostgresAvailable').mockReturnValue(true);
    const spyConnect = vi.spyOn(postgresModule.pool, 'connect').mockResolvedValue({
      query: mockQuery,
      release: mockRelease
    } as any);

    try {
      const slugBase = `servicos-master-${Date.now().toString(36)}`;
      const res = await request(app)
        .post('/api/stores')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          name: 'Consultoria Tech Serviços',
          slug: slugBase,
          type: 'servico',
          email: `serv-${Date.now()}@teste.com`,
          whatsapp: '11988887777',
          ownerName: 'Ana Prestadora',
          city: 'Curitiba',
          state: 'Paraná'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.store.type).toBe('servico');

      const insertCall = executedQueries.find(q => q.sql.includes('INSERT INTO usuarios.lojas'));
      expect(insertCall).toBeDefined();
      expect(insertCall!.params[3]).toBe('servico'); // tipo
      expect(insertCall!.params[14]).toBe('PR'); // estado VARCHAR(2)

      // Segundo POST com o mesmo slug não deve colidir: gera slug único automaticamente
      const res2 = await request(app)
        .post('/api/stores')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          name: 'Consultoria Tech Serviços 2',
          slug: slugBase,
          type: 'servicos',
          email: `serv2-${Date.now()}@teste.com`,
          whatsapp: '11988886666',
          city: 'São Paulo',
          state: 'São Paulo'
        });

      expect(res2.status).toBe(201);
      expect(res2.body.store.type).toBe('servico');
      expect(res2.body.store.slug).not.toBe(slugBase);
    } finally {
      spyAvail.mockRestore();
      spyConnect.mockRestore();
    }
  });

  it('PUT /api/stores/:id aceita tipo singular (servico, imovel, veiculo, produto) e não referencia coluna inexistente "plano"', async () => {
    const { vi } = await import('vitest');
    const postgresModule = await import('../server/postgres.js');

    const executedSql: string[] = [];
    const mockRelease = vi.fn();
    const mockQuery = vi.fn().mockImplementation(async (sql: string, params: any[] = []) => {
      executedSql.push(sql);
      if (sql.includes('UPDATE usuarios.lojas')) {
        expect(sql).not.toMatch(/\bplano\s*=/i);
        expect(sql).toMatch(/\bplano_tier\s*=/i);
        return { rows: [{ id: 'store-a' }], rowCount: 1 };
      }
      if (sql.includes('SELECT * FROM usuarios.lojas WHERE id = $1')) {
        return {
          rows: [{
            id: 'store-a',
            nome: 'Loja A Serviços',
            slug: 'loja-a',
            tipo: 'servico',
            whatsapp: '11999990001',
            plano_tier: 'pro',
            mensalidade: '30.00',
            status_assinatura: 'ativo',
            is_published: true,
            configuracoes: {}
          }]
        };
      }
      return { rows: [] };
    });

    const spyAvail = vi.spyOn(postgresModule, 'isPostgresAvailable').mockReturnValue(true);
    const spyConnect = vi.spyOn(postgresModule.pool, 'connect').mockResolvedValue({
      query: mockQuery,
      release: mockRelease
    } as any);

    try {
      const res = await request(app)
        .put('/api/stores/store-a')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          name: 'Loja A Serviços',
          type: 'servico',
          state: 'Rio de Janeiro'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.store.type).toBe('servico');
      expect(executedSql.some(s => s.includes('UPDATE usuarios.lojas'))).toBe(true);
    } finally {
      spyAvail.mockRestore();
      spyConnect.mockRestore();
    }
  });

  it('POST /api/auth/register normaliza "imoveis" -> "imovel", "servico" -> "servico", slug sem acentos e UF para 2 caracteres', async () => {
    const emailSvc = `reg-servico-${Date.now()}@teste.com`;
    const resSvc = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '203.0.113.201')
      .send({
        name: 'Prestação & Reformas Ágil',
        email: emailSvc,
        password: 'SenhaSeguraServico123!',
        type: 'servico',
        whatsapp: '41999887766',
        city: 'Curitiba',
        state: 'Paraná'
      });

    expect(resSvc.status).toBe(201);
    expect(resSvc.body.store.type).toBe('servico');
    expect(resSvc.body.store.slug).toMatch(/^prestacao_reformas_agil/);

    const emailImv = `reg-imovel-${Date.now()}@teste.com`;
    const resImv = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '203.0.113.202')
      .send({
        name: 'Imóveis Centrais',
        email: emailImv,
        password: 'SenhaSeguraImovel123!',
        type: 'imoveis',
        whatsapp: '41999887755',
        city: 'Curitiba',
        state: 'PR'
      });

    expect(resImv.status).toBe(201);
    expect(resImv.body.store.type).toBe('imovel');
  });

  it('POST /api/items aceita item do tipo servico com priceType a_partir_de', async () => {
    const res = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        storeId: 'store-a',
        title: 'Consultoria Completa de Arquitetura',
        itemType: 'servico',
        category: 'Arquitetura',
        price: 1500,
        priceType: 'a_partir_de',
        description: 'Projeto residencial completo',
        status: 'ativo'
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.item.itemType).toBe('servico');
    expect(res.body.item.priceType).toBe('a_partir_de');
  });

  it('initAuthAccounts preserva senha alterada do Super Admin entre reinicializações/deploys e PUT /api/settings atualiza hash sem salvar texto claro', async () => {
    const prevAdminEmail = process.env.ADMIN_EMAIL;
    const prevAdminPassword = process.env.ADMIN_PASSWORD;
    const prevForceSync = process.env.FORCE_ADMIN_SYNC;

    try {
      process.env.ADMIN_EMAIL = 'admin-test@3facil.com';
      process.env.ADMIN_PASSWORD = 'InitialEnvPassword123!';
      delete process.env.FORCE_ADMIN_SYNC;

      // 1. Atualiza senha do Super Admin via PUT /api/settings
      const newPass = 'MinhaNovaSenhaForte2026!';
      const putRes = await request(app)
        .put('/api/settings')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          platformName: '3Fácil Plataforma Segura',
          superAdminEmail: 'admin-test@3facil.com',
          superAdminPassword: newPass
        });

      expect(putRes.status).toBe(200);
      expect(putRes.body.success).toBe(true);
      expect(putRes.body.settings.superAdminPassword).toBeUndefined();

      // Garante que settings.json não guarda senha em texto claro
      const savedSettings = diskStorage.getSettings() as any;
      expect(savedSettings.superAdminPassword).toBeUndefined();

      // Garante que o hash da conta foi atualizado
      const updatedAcc = diskStorage.findAccountByEmail('admin-test@3facil.com');
      expect(updatedAcc).not.toBeNull();
      expect(await comparePassword(newPass, updatedAcc!.password_hash)).toBe(true);

      // 2. Simula reinicialização/atualização do servidor chamando initAuthAccounts()
      await initAuthAccounts();

      // A senha salva deve permanecer a nova (não voltar para InitialEnvPassword123!)
      const afterRestartAcc = diskStorage.findAccountByEmail('admin-test@3facil.com');
      expect(afterRestartAcc).not.toBeNull();
      expect(await comparePassword(newPass, afterRestartAcc!.password_hash)).toBe(true);
      expect(await comparePassword('InitialEnvPassword123!', afterRestartAcc!.password_hash)).toBe(false);
    } finally {
      if (prevAdminEmail !== undefined) process.env.ADMIN_EMAIL = prevAdminEmail;
      else delete process.env.ADMIN_EMAIL;
      if (prevAdminPassword !== undefined) process.env.ADMIN_PASSWORD = prevAdminPassword;
      else delete process.env.ADMIN_PASSWORD;
      if (prevForceSync !== undefined) process.env.FORCE_ADMIN_SYNC = prevForceSync;
      else delete process.env.FORCE_ADMIN_SYNC;
    }
  });

  it('GET /api/leads?q=#2F371D encontra pedido pelo código e GET /api/public/track-order retorna status sem expor PII', async () => {
    diskStorage.saveLead({
      id: 'lead-2f371d99',
      storeId: 'store-a',
      itemId: 'item-a',
      itemTitle: '2x Marmita Executiva',
      itemType: 'produto',
      itemPrice: 20,
      proposalValue: 40,
      quantity: 2,
      orderType: 'entrega',
      deliveryAddress: 'Rua Secreta do Cliente, 999',
      paymentMethod: 'pix',
      clientName: 'Alberto Costa',
      clientPhone: '91988232345',
      clientEmail: 'alberto@sigiloso.com',
      clientMessage: 'Sem cebola',
      status: 'em_contato',
      createdAt: new Date().toISOString(),
    });

    // 1. Busca autenticada no CRM pelo código #2F371D
    const searchRes = await request(app)
      .get('/api/leads?q=%232F371D')
      .set('Authorization', `Bearer ${lojistaAToken}`);

    expect(searchRes.status).toBe(200);
    const foundLeads = Array.isArray(searchRes.body) ? searchRes.body : searchRes.body.leads;
    expect(foundLeads.some((l: any) => l.id === 'lead-2f371d99')).toBe(true);

    // 2. Consulta pública sem login pelo código
    const trackRes = await request(app).get('/api/public/track-order?code=2F371D&slug=loja-a');
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.success).toBe(true);
    expect(trackRes.body.order.orderCode).toBe('#2F371D');
    expect(trackRes.body.order.firstName).toBe('Alberto');
    expect(trackRes.body.order.stageIndex).toBe(1);

    // Garante ausência de PII do comprador no retorno público
    expect(trackRes.body.order.clientPhone).toBeUndefined();
    expect(trackRes.body.order.clientEmail).toBeUndefined();
    expect(trackRes.body.order.deliveryAddress).toBeUndefined();

    // 3. Código inválido ou inexistente
    const badRes = await request(app).get('/api/public/track-order?code=12');
    expect(badRes.status).toBe(400);

    const notFoundRes = await request(app).get('/api/public/track-order?code=ZZZZZZ');
    expect(notFoundRes.status).toBe(404);
  });
});
