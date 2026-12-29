import { z } from 'zod';

// ==========================================
// HELPERS DE NORMALIZAÇÃO DE LOJAS
// ==========================================

export type NormalizedStoreType = 'veiculo' | 'imovel' | 'produto' | 'servico';

export function normalizeStoreType(rawType?: string | null): NormalizedStoreType {
  const val = (rawType || '').toLowerCase().trim();
  const map: Record<string, NormalizedStoreType> = {
    veiculo: 'veiculo',
    veiculos: 'veiculo',
    imovel: 'imovel',
    imoveis: 'imovel',
    produto: 'produto',
    produtos: 'produto',
    servico: 'servico',
    servicos: 'servico'
  };
  return map[val] || 'produto';
}

const BR_STATE_MAP: Record<string, string> = {
  'acre': 'AC',
  'alagoas': 'AL',
  'amapa': 'AP',
  'amazonas': 'AM',
  'bahia': 'BA',
  'ceara': 'CE',
  'distrito federal': 'DF',
  'espirito santo': 'ES',
  'goias': 'GO',
  'maranhao': 'MA',
  'mato grosso': 'MT',
  'mato grosso do sul': 'MS',
  'minas gerais': 'MG',
  'para': 'PA',
  'paraiba': 'PB',
  'parana': 'PR',
  'pernambuco': 'PE',
  'piaui': 'PI',
  'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN',
  'rio grande do sul': 'RS',
  'rondonia': 'RO',
  'roraima': 'RR',
  'santa catarina': 'SC',
  'sao paulo': 'SP',
  'sergipe': 'SE',
  'tocantins': 'TO'
};

export function normalizeStateUF(rawState?: string | null): string {
  const trimmed = (rawState || '').trim();
  if (!trimmed) return '';
  const asciiLower = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (BR_STATE_MAP[asciiLower]) {
    return BR_STATE_MAP[asciiLower];
  }
  const letters = asciiLower.replace(/[^a-z]/g, '').toUpperCase();
  return letters.slice(0, 2);
}

// ==========================================
// 1. SCHEMAS DE AUTENTICAÇÃO
// ==========================================

export const loginSchema = z.object({
  email: z.string().trim().email({ message: 'E-mail inválido.' }).max(255),
  password: z.string().min(1, { message: 'Senha é obrigatória.' }).max(128)
}).strict();

export const registerSchema = z.object({
  name: z.string().trim().min(2, { message: 'Nome da loja deve ter no mínimo 2 caracteres.' }).max(120),
  slug: z
    .string()
    .trim()
    .min(3, { message: 'Endereço da loja deve ter no mínimo 3 caracteres.' })
    .max(30, { message: 'Endereço da loja deve ter no máximo 30 caracteres.' })
    .regex(/^[a-z0-9_-]+$/, {
      message: 'Endereço da loja deve conter apenas letras minúsculas, números, "_" ou "-", sem espaços.'
    })
    .optional(),
  email: z.string().trim().email({ message: 'E-mail inválido.' }).max(255),
  password: z.string().min(8, { message: 'Senha deve ter no mínimo 8 caracteres.' }).max(128),
  type: z.enum(['veiculos', 'imoveis', 'produtos', 'servicos', 'veiculo', 'imovel', 'produto', 'servico'], {
    message: 'Tipo de catálogo inválido.'
  }).optional().default('produto'),
  whatsapp: z.string().trim().min(8, { message: 'WhatsApp inválido.' }).max(30),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(255).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(50).optional(),
  // Campos ignorados pelo servidor mas aceitos no parser para descarte seguro
  id: z.any().optional(),
  role: z.any().optional(),
  storeId: z.any().optional(),
  storeName: z.any().optional(),
  plan: z.any().optional(),
  isVerified: z.any().optional(),
  nextDueDate: z.any().optional(),
  website_hp: z.string().optional(),
  hp_field: z.string().optional(),
  turnstileToken: z.string().optional(),
  form_started_at: z.union([z.number(), z.string()]).optional()
}).passthrough();

export const createStoreSchema = z.object({
  name: z.string().trim().min(2, { message: 'Nome da loja deve ter no mínimo 2 caracteres.' }).max(120),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9_-]+$/, {
    message: 'Endereço da loja deve conter apenas letras minúsculas, números, "_" ou "-", sem espaços.'
  }),
  type: z.enum(['veiculo', 'imovel', 'produto', 'servico', 'veiculos', 'imoveis', 'produtos', 'servicos']),
  slogan: z.string().trim().max(255).optional().default(''),
  description: z.string().trim().max(2000).optional().default(''),
  themeColor: z.string().trim().max(50).optional().default('#2563eb'),
  logoUrl: z.string().trim().max(1000).optional().nullable(),
  bannerUrl: z.string().trim().max(1000).optional().nullable(),
  whatsapp: z.string().trim().min(8, { message: 'WhatsApp inválido.' }).max(30),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email({ message: 'E-mail inválido.' }).max(255),
  ownerName: z.string().trim().max(150).optional(),
  ownerEmail: z.string().trim().email().max(255).optional(),
  ownerPhone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(255).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(50).optional().default(''),
  plan: z.enum(['starter', 'pro', 'enterprise', 'personalizado']).optional().default('pro'),
  planName: z.string().trim().max(100).optional(),
  monthlyFee: z.number().min(0).max(100000).optional().default(30),
  subscriptionStatus: z.enum(['ativo', 'pendente', 'trial', 'suspenso']).optional().default('ativo'),
  isPublished: z.boolean().optional().default(true),
  enableWhatsApp: z.boolean().optional().default(true),
  enableEmailProposal: z.boolean().optional().default(true),
  currency: z.string().trim().max(10).optional().default('BRL'),
  nextDueDate: z.string().trim().optional(),
  internalNotes: z.string().trim().max(2000).optional(),
}).strict();

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email({ message: 'E-mail inválido.' }).max(255)
}).strict();

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, { message: 'Token de recuperação inválido.' }).max(256),
  newPassword: z.string().min(6, { message: 'A nova senha deve ter no mínimo 6 caracteres.' }).max(128)
}).strict();

// ==========================================
// 2. SCHEMAS DE LOJAS
// ==========================================

export const updateStoreSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9_-]+$/, {
    message: 'Endereço da loja deve conter apenas letras minúsculas, números, "_" ou "-", sem espaços.'
  }).optional(),
  type: z.enum(['veiculo', 'imovel', 'produto', 'servico', 'veiculos', 'imoveis', 'produtos', 'servicos']).optional(),
  description: z.string().trim().max(2000).optional(),
  slogan: z.string().trim().max(255).optional(),
  themeColor: z.string().trim().max(50).optional(),
  themeColorCustomized: z.boolean().optional(),
  logoUrl: z.string().trim().max(1000).optional().nullable(),
  bannerUrl: z.string().trim().max(1000).optional().nullable(),
  whatsapp: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().max(255).optional(),
  instagram: z.string().trim().max(100).optional(),
  address: z.string().trim().max(255).optional(),
  neighborhood: z.string().trim().max(120).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(50).optional(),
  zipCode: z.string().trim().max(20).optional(),
  ownerName: z.string().trim().max(120).optional(),
  ownerDocument: z.string().trim().max(60).optional(),
  ownerEmail: z.string().trim().email().max(255).optional(),
  ownerPhone: z.string().trim().max(30).optional(),
  // Campos sensíveis (somente aceitos se superadmin, filtrados caso contrário)
  plan: z.string().trim().max(50).optional(),
  subscriptionStatus: z.string().trim().max(50).optional(),
  monthlyFee: z.number().nonnegative().finite().optional(),
  nextDueDate: z.string().trim().max(50).optional(),
  lastPaymentDate: z.string().trim().max(50).optional(),
  isPublished: z.boolean().optional(),
  customDomain: z.string().trim().max(255).optional(),
  features: z.array(z.string()).optional(),
  // Permitir objeto de configurações extras com chaves genéricas
  configuracoes: z.record(z.string(), z.any()).optional()
}).strict();

export const billingActionSchema = z.object({
  action: z.enum([
    'pagamento',
    'zerar_aberto',
    'marcar_cortesia',
    'marcar_teste',
    'voltar_cobrar',
    'pausar',
    'reativar'
  ]),
  amount: z.number().nonnegative().finite().max(100000).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data de vencimento inválida (use AAAA-MM-DD).' }).optional(),
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/, { message: 'Mês de referência inválido (use AAAA-MM).' }).optional(),
  note: z.string().trim().max(500).optional()
}).strict();

// ==========================================
// 3. SCHEMAS DE ITENS DO CATÁLOGO
// ==========================================

export const createItemSchema = z.object({
  id: z.string().trim().max(100).optional(),
  storeId: z.string().trim().min(1, { message: 'storeId é obrigatório.' }).max(100),
  title: z.string().trim().min(2, { message: 'Título é obrigatório.' }).max(200),
  itemType: z.enum(['veiculo', 'imovel', 'produto', 'servico'], {
    message: 'Tipo de item inválido (deve ser veiculo, imovel, produto ou servico).'
  }),
  price: z.number().nonnegative().finite({ message: 'Preço deve ser um número não negativo.' }),
  promotionalPrice: z.number().nonnegative().finite().optional().nullable(),
  description: z.string().trim().max(5000).optional().default(''),
  images: z.array(z.string().trim()).max(50).optional().default([]),
  featured: z.boolean().optional().default(false),
  status: z.enum(['disponivel', 'vendido', 'reservado', 'alugado', 'ativo', 'esgotado', 'pausado', 'inativo']).optional().default('disponivel'),
  
  // Atributos de Veículos
  brand: z.string().trim().max(100).optional(),
  model: z.string().trim().max(100).optional(),
  version: z.string().trim().max(100).optional(),
  yearFab: z.number().int().min(1900).max(2100).optional(),
  yearModel: z.number().int().min(1900).max(2100).optional(),
  mileage: z.number().nonnegative().finite().optional(),
  fuel: z.string().trim().max(50).optional(),
  transmission: z.string().trim().max(50).optional(),
  color: z.string().trim().max(50).optional(),
  plateEnd: z.string().trim().max(10).optional(),
  fipePrice: z.number().nonnegative().finite().optional().nullable(),
  accessories: z.array(z.string().trim()).optional(),

  // Atributos de Imóveis
  propertyType: z.string().trim().max(50).optional(),
  transactionType: z.enum(['venda', 'aluguel', 'locacao', 'temporada']).optional(),
  areaUtil: z.number().nonnegative().finite().optional(),
  areaTotal: z.number().nonnegative().finite().optional(),
  bedrooms: z.number().int().nonnegative().optional(),
  suites: z.number().int().nonnegative().optional(),
  bathrooms: z.number().int().nonnegative().optional(),
  garageSpots: z.number().int().nonnegative().optional(),
  condoFee: z.number().nonnegative().finite().optional().nullable(),
  iptu: z.number().nonnegative().finite().optional().nullable(),
  neighborhood: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(50).optional(),
  address: z.string().trim().max(255).optional(),
  amenities: z.array(z.string().trim()).optional(),

  // Atributos de Produtos
  sku: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  stockQuantity: z.number().int().nonnegative().optional(),
  inStock: z.boolean().optional(),
  condition: z.enum(['novo', 'usado', 'recondicionado', 'reembalado']).optional(),

  // Atributos de Serviços
  priceType: z.enum(['fixo', 'a_partir', 'a_partir_de', 'sob_consulta', 'hora']).optional(),
  estimatedDuration: z.string().trim().max(100).optional(),
  includedItems: z.array(z.string().trim()).optional()
}).passthrough(); // passthrough permite dados extras de templates sem quebrar

// ==========================================
// 4. SCHEMAS DE LEADS / PROPOSTAS
// ==========================================

export const cartOrderItemSchema = z.object({
  itemId: z.string().trim().min(1, { message: 'itemId é obrigatório.' }).max(100),
  quantity: z.number().int().positive({ message: 'Quantidade deve ser positiva.' }).max(999),
  notes: z.string().trim().max(300).optional()
}).strict();

export const createLeadSchema = z.object({
  id: z.string().trim().max(100).optional(),
  storeId: z.string().trim().min(1, { message: 'Identificação da loja é obrigatória.' }).max(100),
  itemId: z.string().trim().max(100).optional(),
  itemTitle: z.string().trim().min(1).max(200).optional().default('Interesse no Anúncio'),
  itemType: z.enum(['veiculo', 'imovel', 'produto', 'servico']).optional().default('produto'),
  itemPrice: z.number().nonnegative().finite().optional(),
  clientName: z.string().trim().min(2, { message: 'Nome deve ter no mínimo 2 caracteres.' }).max(100),
  clientPhone: z.string().trim().min(8, { message: 'Telefone/WhatsApp deve ter no mínimo 8 dígitos.' }).max(30),
  clientEmail: z.string().trim().email({ message: 'E-mail inválido.' }).max(255).optional().or(z.literal('')),
  clientMessage: z.string().trim().max(2000).optional().default(''),
  proposalValue: z.number().nonnegative().finite().optional().nullable(),
  paymentMethod: z.enum([
    'pix',
    'cartao',
    'cartao_credito',
    'cartao_entrega',
    'dinheiro',
    'dinheiro_entrega',
    'a_vista',
    'financiamento',
    'parcelado',
    'faturamento_pj',
    'troca',
    'troca_veiculo',
    'troca_imovel',
    'outro'
  ]).optional().default('outro'),
  tradeDetails: z.string().trim().max(2000).optional(),
  orderType: z.enum(['entrega', 'retirada']).optional(),
  deliveryAddress: z.string().trim().max(300).optional().nullable(),
  quantity: z.number().int().positive().max(999).optional().default(1),
  changeFor: z.union([z.number().nonnegative().finite(), z.string().trim().max(50)]).optional().nullable(),
  cartItems: z.array(cartOrderItemSchema).min(1).max(50).optional(),
  preferredDate: z.string().trim().max(20).optional(),
  preferredPeriod: z.enum(['manha', 'tarde', 'noite', 'sabado']).optional(),
  preferredTime: z.string().trim().max(20).optional(),
  serviceLocationType: z.enum(['domicilio', 'estabelecimento', 'online']).optional(),
  website_hp: z.string().optional(),
  hp_field: z.string().optional(),
  turnstileToken: z.string().optional(),
  form_started_at: z.union([z.number(), z.string()]).optional()
}).passthrough();

export const CRM_STATUS_VALUES = [
  'novo',
  'em_contato',
  'em_atendimento',
  'proposta_enviada',
  'fechado',
  'arquivado',
  'atendido',
  'perdido',
  'aprovado',
  'cancelado'
] as const;

export const APPOINTMENT_STATUS_VALUES = ['pendente', 'confirmado', 'reagendado'] as const;

export const updateLeadStatusSchema = z.object({
  status: z.enum(CRM_STATUS_VALUES, {
    message: 'Status de lead inválido.'
  }),
  notes: z.string().trim().max(4000).optional(),
  appointmentStatus: z.enum(APPOINTMENT_STATUS_VALUES).optional(),
  preferredDate: z.string().trim().max(20).optional(),
  preferredPeriod: z.enum(['manha', 'tarde', 'noite', 'sabado']).optional(),
  preferredTime: z.string().trim().max(20).optional(),
  serviceLocationType: z.enum(['domicilio', 'estabelecimento', 'online']).optional(),
  appointmentNote: z.string().trim().max(1000).optional(),
  notifyEmail: z.boolean().optional()
}).strict();

export const patchLeadSchema = z.object({
  status: z.enum(CRM_STATUS_VALUES, {
    message: 'Status de lead inválido.'
  }).optional(),
  notes: z.string().trim().max(4000).optional(),
  appointmentStatus: z.enum(APPOINTMENT_STATUS_VALUES).optional(),
  preferredDate: z.string().trim().max(20).optional(),
  preferredPeriod: z.enum(['manha', 'tarde', 'noite', 'sabado']).optional(),
  preferredTime: z.string().trim().max(20).optional(),
  serviceLocationType: z.enum(['domicilio', 'estabelecimento', 'online']).optional(),
  appointmentNote: z.string().trim().max(1000).optional(),
  notifyEmail: z.boolean().optional()
}).strict().refine(
  (data) =>
    data.status !== undefined ||
    data.notes !== undefined ||
    data.appointmentStatus !== undefined ||
    data.preferredDate !== undefined ||
    data.preferredPeriod !== undefined ||
    data.preferredTime !== undefined ||
    data.serviceLocationType !== undefined ||
    data.appointmentNote !== undefined,
  {
    message: 'Informe ao menos um campo válido para atualizar o lead.'
  }
);

export const createLeadMessageSchema = z.object({
  content: z.string().trim().min(1, { message: 'Mensagem não pode ser vazia.' }).max(4000),
  channel: z.enum(['app', 'email', 'whatsapp_log', 'nota_interna']).optional().default('app'),
  subject: z.string().trim().max(200).optional()
}).strict();

// ==========================================
// 5. SCHEMAS DE CONFIGURAÇÃO (SETTINGS)
// ==========================================

export const updateSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(100).optional(),
  superAdminName: z.string().trim().min(2).max(100).optional(),
  superAdminEmail: z.string().trim().email().max(255).optional(),
  superAdminPhone: z.string().trim().max(30).optional(),
  pixKey: z.string().trim().max(100).optional(),
  pixKeyType: z.string().trim().max(30).optional(),
  pixBeneficiary: z.string().trim().max(100).optional(),
  defaultTrialDays: z.number().int().nonnegative().max(365).optional(),
  contactEmail: z.string().trim().email().max(255).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  whatsappSupport: z.string().trim().max(30).optional()
}).passthrough();

// ==========================================
// 6. SCHEMAS DE E-MAIL
// ==========================================

export const testEmailSchema = z.object({
  to: z.string().trim().email({ message: 'E-mail de destino inválido.' }).max(255)
}).strict();

export const smtpConfigSchema = z.object({
  provider: z.enum(['smtp', 'resend']).optional(),
  apiKey: z.string().trim().max(255).optional(),
  host: z.string().trim().max(255).optional(),
  port: z.number().int().positive().max(65535).optional(),
  user: z.string().trim().max(255).optional(),
  pass: z.string().max(255).optional(),
  secure: z.boolean().optional(),
  from: z.string().trim().max(255).optional(),
  replyTo: z.string().trim().max(255).optional()
}).passthrough();

// ==========================================
// 7. SCHEMAS DE NOTIFICAÇÃO PUSH (APP DO LOJISTA)
// ==========================================

export const registerPushTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(10, { message: 'Token de push inválido.' })
    .max(512, { message: 'Token de push excede o tamanho máximo permitido.' })
    .refine((val) => !/[\s\u0000-\u001f\u007f]/.test(val), {
      message: 'Token de push não pode conter espaços ou caracteres de controle.'
    }),
  platform: z.preprocess(
    (val) => (typeof val === 'string' ? val.trim().toLowerCase() : val),
    z.enum(['android', 'ios', 'web'], {
      message: 'Plataforma inválida (use android, ios ou web).'
    })
  ),
  appVersion: z
    .string()
    .trim()
    .min(1, { message: 'appVersion é obrigatório.' })
    .max(50, { message: 'appVersion excede o tamanho máximo permitido.' })
}).strict();

export const unregisterPushTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(10, { message: 'Token de push inválido.' })
    .max(512, { message: 'Token de push excede o tamanho máximo permitido.' })
    .refine((val) => !/[\s\u0000-\u001f\u007f]/.test(val), {
      message: 'Token de push não pode conter espaços ou caracteres de controle.'
    })
}).strict();
