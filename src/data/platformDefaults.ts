import { SaaSPlanConfig, SaaSPlatformSettings } from '../types/store';

export const DEFAULT_PLATFORM_SETTINGS: SaaSPlatformSettings = {
  platformName: '3Fácil Imóveis & SaaS Master',
  superAdminName: 'Wilson Lima (Super Admin)',
  superAdminEmail: 'wilsonlimamn@gmail.com',
  superAdminPhone: '91982361394',
  pixKey: 'pix@3facil.com',
  pixKeyType: 'email',
  pixBeneficiary: '3Fácil Tecnologia & Imóveis Ltda',
  defaultTrialDays: 90,
};

export const DEFAULT_SAAS_PLANS: SaaSPlanConfig[] = [
  {
    id: 'starter',
    name: 'Plano Básico',
    badge: 'Iniciante',
    price: 30.0,
    description: 'Ideal para autônomos e pequenas lojas de até 30 itens ativos.',
    maxItems: 30,
    features: [
      'Até 30 itens no catálogo',
      'Fechamento direto no WhatsApp',
      'Formulário de Propostas por E-mail',
      'Link público e responsivo (Vitrine)',
      'Suporte via WhatsApp',
    ],
  },
  {
    id: 'pro',
    name: 'Plano Profissional',
    badge: 'Mais Recomendado',
    price: 30.0,
    description: 'Perfeito para lojas, imobiliárias, revendas de veículos e prestadores de serviços.',
    maxItems: 150,
    highlighted: true,
    features: [
      'Até 150 itens no catálogo',
      'Todos os 4 Nichos Especializados',
      'Disparo de Propostas em PDF / WhatsApp',
      'Filtros inteligentes avançados',
      'Destaque de anúncios especiais',
      'Backup e exportação de dados em 1 clique',
      'Suporte Prioritário',
    ],
  },
  {
    id: 'enterprise',
    name: 'Plano Ilimitado',
    badge: 'Sem Limites',
    price: 30.0,
    description: 'Para grandes redes, imobiliárias e catálogos completos com itens ilimitados.',
    maxItems: 9999,
    features: [
      'Itens e anúncios ILIMITADOS',
      'Todos os 4 Nichos Especializados',
      'Personalização visual e Cores da Marca',
      'Prioridade máxima no atendimento',
      '0% de comissão sobre suas vendas',
      'Relatórios e exportação completa de Leads',
    ],
  },
];
