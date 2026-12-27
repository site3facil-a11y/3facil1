export type StoreType = 'veiculo' | 'imovel' | 'produto' | 'servico';
export type SaaSPlanTier = 'starter' | 'pro' | 'enterprise' | 'personalizado';
export type SubscriptionStatus = 'ativo' | 'pendente' | 'trial' | 'suspenso';
export type TrialStatus = 'em_degustacao' | 'aguardando_decisao' | 'ativo_pago' | 'encerrado';
export type BillingStatus = 'degustacao' | 'pagante' | 'cortesia' | 'pausada' | 'inadimplente' | 'teste';
export type BillingHistoryAction =
  | 'pagamento'
  | 'zerar_aberto'
  | 'marcar_cortesia'
  | 'marcar_teste'
  | 'voltar_cobrar'
  | 'pausar'
  | 'reativar';

export interface BillingHistoryEntry {
  id: string;
  action: BillingHistoryAction;
  label: string;
  amount?: number;
  date: string; // ISO timestamp
  dueDate?: string; // YYYY-MM-DD
  referenceMonth?: string; // YYYY-MM
  performedBy?: string;
  note?: string;
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: 'superadmin' | 'lojista';
  storeId?: string;
  storeName?: string;
}

export interface StoreProfile {
  id: string;
  slug: string;
  type: StoreType;
  storeType?: StoreType; // Alias retrocompatível
  name: string;
  slogan: string;
  description: string;
  logoUrl?: string;
  bannerUrl?: string;
  themeColor: string; // Hex color code e.g. '#2563eb'
  themeColorCustomized?: boolean; // True somente após o lojista alterar a cor da marca
  phone: string;
  whatsapp: string; // Apenas números com DDD, ex: 11999998888
  email: string;
  address?: string;
  neighborhood?: string;
  city: string;
  state: string;
  instagram?: string;
  enableWhatsApp: boolean;
  enableEmailProposal: boolean;
  currency: string; // Ex: 'BRL'
  createdAt: string;

  // Gestão do Cliente & Assinatura SaaS (Painel Master)
  ownerName?: string; // Nome do Cliente / Lojista
  ownerEmail?: string; // E-mail do Cliente
  ownerPhone?: string; // WhatsApp / Telefone direto do Cliente
  ownerDocument?: string; // CPF ou CNPJ
  plan: SaaSPlanTier; // Plano contratado
  planName?: string; // Nome exibido do plano, ex: 'Plano Profissional'
  monthlyFee: number; // Valor da Mensalidade em R$, ex: 30.00
  subscriptionStatus: SubscriptionStatus; // Status da assinatura
  nextDueDate: string; // Próximo Vencimento (YYYY-MM-DD ou formato amigável)
  lastPaymentDate?: string; // Data do último pagamento confirmado
  isPublished: boolean; // Se a vitrine está ativa online ou suspensa pelo Super Admin
  internalNotes?: string; // Anotações internas do Administrador da Plataforma

  // Controle de cobrança (Painel Master — null/undefined para clientes antigos até classificação manual)
  billingStatus?: BillingStatus | null;
  billingDueDate?: string | null; // Vencimento do mês (YYYY-MM-DD)
  amountDue?: number | null; // Valor em aberto (R$)
  billingHistory?: BillingHistoryEntry[]; // Histórico de ações e pagamentos

  // Degustação gratuita de 3 meses (null/undefined para clientes antigos)
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  trialStatus?: TrialStatus | null;
  trialContractEmailSentAt?: string | null;
  trialContractEmailAttempts?: number;
  trialContractEmailLastError?: string | null;
  trialContractEmailLastAttemptAt?: string | null;
  trialContractEmailNextRetryAt?: string | null;
  trialContractAcceptedAt?: string | null;
}

export interface SaaSPlatformSettings {
  platformName: string;
  superAdminName: string;
  superAdminEmail: string;
  superAdminPhone: string; // WhatsApp para suporte e envio de cobranças
  superAdminPassword?: string; // Senha de acesso Master
  pixKey: string; // Chave Pix para recebimento das mensalidades
  pixKeyType: 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';
  pixBeneficiary: string;
  defaultTrialDays: number;
}

export interface SaaSPlanConfig {
  id: SaaSPlanTier;
  name: string;
  badge?: string;
  price: number;
  description: string;
  features: string[];
  maxItems: number;
  highlighted?: boolean;
}

export interface BaseItem {
  id: string;
  storeId: string;
  title: string;
  description: string;
  images: string[];
  featured: boolean;
  createdAt: string;
  updatedAt?: string;
  price?: number;
  promotionalPrice?: number;
  transactionType?: 'venda' | 'aluguel';
}

// 1. Modelo Loja de Produtos Físicos
export interface ProductItem extends BaseItem {
  itemType: 'produto';
  category: string;
  price: number;
  promotionalPrice?: number;
  sku?: string;
  brand?: string;
  inStock: boolean;
  stockQuantity?: number;
  condition: 'novo' | 'usado' | 'reembalado';
  sizes?: string[]; // Ex: ['P', 'M', 'G', 'GG']
  colors?: string[]; // Ex: ['Preto', 'Branco', 'Azul']
  status: 'ativo' | 'esgotado' | 'pausado';
}

// 2. Modelo Prestador de Serviços
export interface ServiceItem extends BaseItem {
  itemType: 'servico';
  category: string;
  price: number;
  priceType: 'fixo' | 'a_partir_de' | 'sob_consulta';
  estimatedDuration?: string; // Ex: '2 a 4 horas'
  includedItems?: string[]; // O que está incluso no pacote
  prerequisites?: string;
  status: 'ativo' | 'pausado';
}

// 3. Modelo Imobiliária
export interface RealEstateItem extends BaseItem {
  itemType: 'imovel';
  propertyType: 'casa' | 'apartamento' | 'cobertura' | 'terreno' | 'comercial' | 'chacara' | 'loft';
  transactionType: 'venda' | 'aluguel';
  price: number;
  condoFee?: number; // Valor do condomínio
  iptu?: number;
  areaUtil: number; // m²
  areaTotal?: number; // m²
  bedrooms: number;
  suites: number;
  bathrooms: number;
  garageSpots: number;
  neighborhood: string;
  city: string;
  state: string;
  address?: string;
  amenities: string[]; // Ex: ['Piscina', 'Churrasqueira', 'Varanda Gourmet', 'Elevador', 'Portaria 24h', 'Academia', 'Ar Condicionado', 'Pet Friendly']
  status: 'disponivel' | 'reservado' | 'vendido' | 'alugado';
}

// 4. Modelo Venda de Veículos
export interface VehicleItem extends BaseItem {
  itemType: 'veiculo';
  brand: string; // Marca: Toyota, Honda, etc.
  model: string; // Corolla, Civic, etc.
  version?: string; // XEi 2.0 Flex
  yearFab: number; // 2022
  yearModel: number; // 2023
  mileage: number; // KM
  transmission: 'automatico' | 'manual' | 'automatizado' | 'cvt';
  fuel: 'flex' | 'gasolina' | 'etanol' | 'diesel' | 'hibrido' | 'eletrico';
  color: string;
  doors?: number;
  plateEnd?: string; // Ex: 'Final 8'
  price: number;
  fipePrice?: number;
  uniqueOwner?: boolean;
  inspectionsDone?: boolean;
  warranty?: boolean;
  accessories: string[];
  status: 'disponivel' | 'reservado' | 'vendido';
}

export type StoreItem = ProductItem | ServiceItem | RealEstateItem | VehicleItem;

export type LeadStatus =
  | 'novo'
  | 'em_contato'
  | 'em_atendimento'
  | 'proposta_enviada'
  | 'fechado'
  | 'arquivado'
  | 'atendido'
  | 'perdido'
  | 'aprovado'
  | 'cancelado';

export type MessageChannel = 'app' | 'email' | 'whatsapp_log' | 'nota_interna';

export interface LeadMessage {
  id: string;
  leadId: string;
  storeId: string;
  senderRole: 'cliente' | 'lojista' | 'sistema';
  senderName: string;
  channel: MessageChannel;
  content: string;
  isRead: boolean;
  createdAt: string;
}

export interface CartItem {
  itemId: string;
  title: string;
  price: number;
  promotionalPrice?: number;
  unitPrice: number;
  quantity: number;
  imageUrl?: string;
  category?: string;
  sku?: string;
  notes?: string;
}

export interface OrderCartLine {
  itemId: string;
  title?: string;
  quantity: number;
  unitPrice: number;
  notes?: string;
}

export interface ProposalLead {
  id: string;
  storeId: string;
  itemId: string;
  itemTitle: string;
  itemType: StoreType;
  itemPrice: number;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientMessage: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerCity?: string;
  customerState?: string;
  proposalValue?: number;
  paymentMethod: 'a_vista' | 'financiamento' | 'parcelado' | 'troca_veiculo' | 'troca_imovel' | 'cartao_credito' | 'faturamento_pj' | 'pix' | 'cartao_entrega' | 'dinheiro_entrega' | 'cartao' | 'dinheiro' | 'troca' | 'outro';
  tradeDetails?: string;
  // Campos específicos para Pedidos de Varejo / Delivery
  orderType?: 'entrega' | 'retirada';
  deliveryAddress?: string;
  quantity?: number;
  changeFor?: string | number;
  cartItems?: OrderCartLine[];
  // Campos específicos para Veículos
  testDriveRequested?: boolean;
  downPayment?: number;
  hasTradeIn?: boolean;
  // Campos específicos para Imóveis e Visitas
  visitType?: 'comprar' | 'alugar' | 'agendar_visita';
  useFgts?: boolean;
  preferredDate?: string;
  preferredPeriod?: 'manha' | 'tarde' | 'noite' | 'sabado';
  // Campos específicos para Serviços e Agendamentos
  preferredTime?: string;
  serviceLocationType?: 'domicilio' | 'estabelecimento' | 'online';
  appointmentStatus?: 'pendente' | 'confirmado' | 'reagendado';
  appointmentNote?: string;
  appointmentUpdatedAt?: string;
  urgency?: 'urgente' | 'esta_semana' | 'planejado';
  leadOrigin?: 'whatsapp' | 'proposta';
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  lastReadAt?: string;
  unreadCount?: number;
  lastMessagePreview?: string;
  lastMessageAt?: string;
  status: LeadStatus;
}

export type AppointmentStatus = 'pendente' | 'confirmado' | 'reagendado';

export interface ServiceScheduleUpdatePayload {
  status?: LeadStatus;
  appointmentStatus: AppointmentStatus;
  preferredDate?: string;
  preferredPeriod?: 'manha' | 'tarde' | 'noite' | 'sabado';
  preferredTime?: string;
  serviceLocationType?: 'domicilio' | 'estabelecimento' | 'online';
  appointmentNote?: string;
  notifyEmail?: boolean;
}

export interface LojistaDashboardSummary {
  store: {
    id: string;
    name: string;
    slug: string;
    type: StoreType;
    whatsapp: string;
    isPublished: boolean;
    subscriptionStatus: SubscriptionStatus;
  };
  itemsStats: {
    total: number;
    active: number;
    featured: number;
  };
  crmStats: {
    total: number;
    pipelineValue: number;
    unreadLeads: number;
    unreadMessages: number;
    byStatus: Record<string, number>;
  };
  recentLeads: ProposalLead[];
}
