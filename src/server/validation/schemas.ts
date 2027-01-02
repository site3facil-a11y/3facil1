import { z } from 'zod';

// ==========================================
// HELPERS DE NORMALIZAÇÃO DE LOJAS
// ==========================================

export type NormalizedStoreType = 'veiculo' | 'imovel' | 'produto' | 'servico';

export function normalizeItemTypeStrict(rawType?: unknown): NormalizedStoreType | undefined {
  if (typeof rawType !== 'string') return undefined;
  const val = rawType
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  const map: Record<string, NormalizedStoreType> = {
    veiculo: 'veiculo',
    veiculos: 'veiculo',
    auto: 'veiculo',
    autos: 'veiculo',
    imovel: 'imovel',
    imoveis: 'imovel',
    produto: 'produto',
    produtos: 'produto',
    servico: 'servico',
    servicos: 'servico',
    service: 'servico',
    services: 'servico'
  };
  return map[val];
}

export function normalizeStoreType(rawType?: string | null): NormalizedStoreType {
  return normalizeItemTypeStrict(rawType) || 'produto';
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

function parseOptionalNumberInput(val: unknown): unknown {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
      return undefined;
    }
    // Aceita formato pt-BR (ex: "1.500,50") e formato decimal padrão (ex: "1500.50")
    const cleaned = trimmed
      .replace(/^R\$\s*/i, '')
      .replace(/\s+/g, '');
    const normalized = cleaned.includes(',')
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : val;
  }
  return val;
}

const OPTIONAL_STRING_ITEM_FIELDS = [
  'id',
  'brand',
  'model',
  'version',
  'fuel',
  'transmission',
  'color',
  'plateEnd',
  'propertyType',
  'neighborhood',
  'city',
  'state',
  'address',
  'sku',
  'category',
  'estimatedDuration'
] as const;

const OPTIONAL_NUMBER_ITEM_FIELDS = [
  'promotionalPrice',
  'fipePrice',
  'condoFee',
  'iptu',
  'yearFab',
  'yearModel',
  'mileage',
  'areaUtil',
  'areaTotal',
  'bedrooms',
  'suites',
  'bathrooms',
  'garageSpots',
  'stockQuantity'
] as const;

const OPTIONAL_ARRAY_ITEM_FIELDS = ['accessories', 'amenities', 'includedItems', 'colors'] as const;

const OPTIONAL_BOOLEAN_ITEM_FIELDS = ['inStock', 'uniqueOwner', 'inspectionsDone'] as const;

export function cleanItemPayloadInput(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return raw;
  }

  const data: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  const normalizedType = normalizeItemTypeStrict(data.itemType);

  if (normalizedType) {
    data.itemType = normalizedType;
  }

  for (const field of OPTIONAL_STRING_ITEM_FIELDS) {
    if (data[field] === null) {
      delete data[field];
    }
  }

  if (data.description === null || data.description === undefined) {
    data.description = '';
  }

  if (data.images === null || data.images === undefined) {
    data.images = [];
  } else if (Array.isArray(data.images)) {
    data.images = data.images.filter((img): img is string => typeof img === 'string' && img.trim().length > 0);
  }

  if (data.featured === null || data.featured === undefined) {
    data.featured = false;
  }

  if (data.status === null || data.status === undefined || data.status === '') {
    data.status =
      normalizedType === 'servico' || normalizedType === 'produto' ? 'ativo' : 'disponivel';
  }

  if (
    data.priceType === null ||
    data.priceType === undefined ||
    data.priceType === '' ||
    (typeof data.priceType === 'string' && data.priceType.trim().toLowerCase() === 'null')
  ) {
    delete data.priceType;
  }

  if (
    data.transactionType === null ||
    data.transactionType === '' ||
    (typeof data.transactionType === 'string' && data.transactionType.trim().toLowerCase() === 'null')
  ) {
    delete data.transactionType;
  }

  if (
    data.condition === null ||
    data.condition === '' ||
    (typeof data.condition === 'string' && data.condition.trim().toLowerCase() === 'null')
  ) {
    delete data.condition;
  }

  for (const field of OPTIONAL_BOOLEAN_ITEM_FIELDS) {
    if (data[field] === null || data[field] === '') {
      delete data[field];
    }
  }

  for (const field of OPTIONAL_ARRAY_ITEM_FIELDS) {
    if (data[field] === null) {
      delete data[field];
    } else if (Array.isArray(data[field])) {
      data[field] = (data[field] as unknown[]).filter(
        (entry): entry is string => typeof entry === 'string' && entry.trim().length > 0
      );
    }
  }

  for (const field of OPTIONAL_NUMBER_ITEM_FIELDS) {
    const parsed = parseOptionalNumberInput(data[field]);
    if (parsed === undefined) {
      delete data[field];
    } else {
      data[field] = parsed;
    }
  }

  // Serviços aceitam preço opcional/nulo (ex.: "Sob Consulta") -> normaliza para 0
  if (normalizedType === 'servico' && (data.price === null || data.price === undefined || data.price === '')) {
    data.price = 0;
  } else {
    const parsedPrice = parseOptionalNumberInput(data.price);
    if (parsedPrice !== undefined) {
      data.price = parsedPrice;
    }
  }

  return data;
}

export const createItemSchema = z.preprocess(
  cleanItemPayloadInput,
  z.object({
    id: z.string().trim().max(100).optional(),
    storeId: z.string().trim().min(1, {
      message: 'Não foi possível identificar a loja deste anúncio. Atualize a página e tente novamente.'
    }).max(100),
    title: z.string().trim().min(2, {
      message: 'Falta preencher o título do anúncio (mínimo de 2 letras).'
    }).max(200, {
      message: 'O título do anúncio está muito longo. Use até 200 caracteres.'
    }),
    itemType: z.enum(['veiculo', 'imovel', 'produto', 'servico'], {
      message: 'Não foi possível identificar o tipo do anúncio. Reabra o formulário e tente novamente.'
    }),
    price: z.number({
      message: 'Informe um preço válido para o anúncio (não pode ser negativo).'
    }).nonnegative({
      message: 'Informe um preço válido para o anúncio (não pode ser negativo).'
    }).finite({
      message: 'Informe um preço válido para o anúncio (não pode ser negativo).'
    }),
    promotionalPrice: z.number().nonnegative().finite().optional().nullable(),
    description: z.string().trim().max(5000).optional().default(''),
    images: z.array(z.string().trim()).max(50).optional().default([]),
    featured: z.boolean().optional().default(false),
    status: z.enum(['disponivel', 'vendido', 'reservado', 'alugado', 'ativo', 'esgotado', 'pausado', 'inativo']).optional().default('disponivel'),

    // Atributos de Veículos
    brand: z.string().trim().max(100).optional().nullable(),
    model: z.string().trim().max(100).optional().nullable(),
    version: z.string().trim().max(100).optional().nullable(),
    yearFab: z.number().int().min(1900).max(2100).optional().nullable(),
    yearModel: z.number().int().min(1900).max(2100).optional().nullable(),
    mileage: z.number().nonnegative().finite().optional().nullable(),
    fuel: z.string().trim().max(50).optional().nullable(),
    transmission: z.string().trim().max(50).optional().nullable(),
    color: z.string().trim().max(50).optional().nullable(),
    plateEnd: z.string().trim().max(10).optional().nullable(),
    fipePrice: z.number().nonnegative().finite().optional().nullable(),
    accessories: z.array(z.string().trim()).optional().nullable(),

    // Atributos de Imóveis
    propertyType: z.string().trim().max(50).optional().nullable(),
    transactionType: z.enum(['venda', 'aluguel', 'locacao', 'temporada']).optional().nullable(),
    areaUtil: z.number().nonnegative().finite().optional().nullable(),
    areaTotal: z.number().nonnegative().finite().optional().nullable(),
    bedrooms: z.number().int().nonnegative().optional().nullable(),
    suites: z.number().int().nonnegative().optional().nullable(),
    bathrooms: z.number().int().nonnegative().optional().nullable(),
    garageSpots: z.number().int().nonnegative().optional().nullable(),
    condoFee: z.number().nonnegative().finite().optional().nullable(),
    iptu: z.number().nonnegative().finite().optional().nullable(),
    neighborhood: z.string().trim().max(100).optional().nullable(),
    city: z.string().trim().max(100).optional().nullable(),
    state: z.string().trim().max(50).optional().nullable(),
    address: z.string().trim().max(255).optional().nullable(),
    amenities: z.array(z.string().trim()).optional().nullable(),

    // Atributos de Produtos
    sku: z.string().trim().max(100).optional().nullable(),
    category: z.string().trim().max(100).optional().nullable(),
    stockQuantity: z.number().int().nonnegative().optional().nullable(),
    inStock: z.boolean().optional().nullable(),
    condition: z.enum(['novo', 'usado', 'recondicionado', 'reembalado']).optional().nullable(),

    // Atributos de Serviços
    priceType: z.enum(['fixo', 'a_partir', 'a_partir_de', 'sob_consulta', 'hora']).optional().nullable(),
    estimatedDuration: z.string().trim().max(100).optional().nullable(),
    includedItems: z.array(z.string().trim()).optional().nullable()
  }).passthrough()
); // passthrough permite dados extras de templates sem quebrar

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
