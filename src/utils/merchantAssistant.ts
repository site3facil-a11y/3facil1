import type { LeadStatus, ProposalLead, StoreItem, StoreType } from '../types/store';
import { getBelemTodayYmd } from './billing';
import { normalizeYmdDate } from './trial';

export const STALLED_DAYS_THRESHOLD = 2;

export const ASSISTANT_WELCOME_STORAGE_PREFIX = '3facil_assistant_welcome_seen_';

export const ASSISTANT_WELCOME_MESSAGE =
  'Bem-vindo à 3facil. Eu sou seu assistente e vou te avisar quando chegar lead novo, o que está agendado e o que está esperando sua ação.';

export const ASSISTANT_WELCOME_FEATURES: readonly string[] = [
  'Vitrine digital com link para divulgar sua loja.',
  'Quadro de etapas qualificado para o segmento da loja.',
  'Aviso de nova proposta no celular e no computador.',
  'Baixe o aplicativo do lojista, disponível para Android e Windows, e receba aviso de nova proposta na hora.',
  'Arte pronta do anúncio para postar.',
  'Anúncios mais procurados e quais estão sem procura.',
  'Acesso pelos três canais: desktop, web e app.',
];

export function getAssistantWelcomeStorageKey(storeId: string): string {
  return `${ASSISTANT_WELCOME_STORAGE_PREFIX}${storeId}`;
}

export function hasSeenAssistantWelcome(storeId?: string | null): boolean {
  if (!storeId) return true;
  try {
    return window.localStorage.getItem(getAssistantWelcomeStorageKey(storeId)) === '1';
  } catch {
    return true;
  }
}

export function markAssistantWelcomeSeen(storeId?: string | null): void {
  if (!storeId) return;
  try {
    window.localStorage.setItem(getAssistantWelcomeStorageKey(storeId), '1');
  } catch {
    // Silencioso quando armazenamento local não está disponível
  }
}

const CLOSED_OR_INACTIVE_STATUSES = new Set<LeadStatus>([
  'fechado',
  'arquivado',
  'atendido',
  'perdido',
  'aprovado',
  'cancelado',
]);

const IN_PROGRESS_STATUSES = new Set<LeadStatus>([
  'em_contato',
  'em_atendimento',
  'proposta_enviada',
]);

export interface SegmentFunnelLabels {
  stages: Record<'novo' | 'em_contato' | 'proposta_enviada' | 'fechado', string>;
  hasProposalStage: boolean;
  proposalNounSingular: string;
  proposalNounPlural: string;
  newSingular: string;
  newPlural: string;
  todaySingular: string;
  todayPlural: string;
  stalledSingular: string;
  stalledPlural: string;
  stalledAgreement: 'a' | 'o';
}

export function getSegmentFunnelLabels(storeType: StoreType): SegmentFunnelLabels {
  switch (storeType) {
    case 'veiculo':
      return {
        stages: {
          novo: 'Novo Lead',
          em_contato: 'Test Drive / Visita',
          proposta_enviada: 'Negociação / Crédito',
          fechado: 'Venda Feita',
        },
        hasProposalStage: true,
        proposalNounSingular: 'proposta',
        proposalNounPlural: 'propostas',
        newSingular: 'lead novo esperando',
        newPlural: 'leads novos esperando',
        todaySingular: 'visita agendada para hoje',
        todayPlural: 'visitas agendadas para hoje',
        stalledSingular: 'negociação parada',
        stalledPlural: 'negociações paradas',
        stalledAgreement: 'a',
      };
    case 'imovel':
      return {
        stages: {
          novo: 'Novo Contato',
          em_contato: 'Visita Agendada',
          proposta_enviada: 'Proposta & Docs',
          fechado: 'Chave na Mão',
        },
        hasProposalStage: true,
        proposalNounSingular: 'proposta',
        proposalNounPlural: 'propostas',
        newSingular: 'contato novo esperando',
        newPlural: 'contatos novos esperando',
        todaySingular: 'visita agendada para hoje',
        todayPlural: 'visitas agendadas para hoje',
        stalledSingular: 'proposta parada',
        stalledPlural: 'propostas paradas',
        stalledAgreement: 'a',
      };
    case 'produto':
      return {
        stages: {
          novo: 'Novo Pedido',
          em_contato: 'Em Preparo / Rota',
          proposta_enviada: 'Em Preparo / Rota',
          fechado: 'Concluído',
        },
        hasProposalStage: false,
        proposalNounSingular: 'pedido',
        proposalNounPlural: 'pedidos',
        newSingular: 'pedido novo esperando',
        newPlural: 'pedidos novos esperando',
        todaySingular: 'pedido para hoje',
        todayPlural: 'pedidos para hoje',
        stalledSingular: 'pedido em preparo parado',
        stalledPlural: 'pedidos em preparo parados',
        stalledAgreement: 'o',
      };
    case 'servico':
    default:
      return {
        stages: {
          novo: 'Nova Solicitação',
          em_contato: 'Agendamento Confirmado',
          proposta_enviada: 'Orçamento / Em Execução',
          fechado: 'Concluído & Pago',
        },
        hasProposalStage: true,
        proposalNounSingular: 'agendamento',
        proposalNounPlural: 'agendamentos',
        newSingular: 'solicitação nova esperando',
        newPlural: 'solicitações novas esperando',
        todaySingular: 'agendamento confirmado para hoje',
        todayPlural: 'agendamentos confirmados para hoje',
        stalledSingular: 'orçamento parado',
        stalledPlural: 'orçamentos parados',
        stalledAgreement: 'o',
      };
  }
}

export function getStageLabelForSegment(storeType: StoreType, status: LeadStatus): string {
  const labels = getSegmentFunnelLabels(storeType);
  if (status === 'novo') return labels.stages.novo;
  if (status === 'em_contato' || status === 'em_atendimento') return labels.stages.em_contato;
  if (status === 'proposta_enviada') return labels.stages.proposta_enviada;
  if (status === 'fechado') return labels.stages.fechado;
  return status;
}

export interface PopularItemStat {
  itemId: string;
  title: string;
  status: string;
  opens: number;
  proposals: number;
  lastOpenedAt: string | null;
}

export interface PopularItemsRankingResult {
  items: PopularItemStat[];
  topItem: PopularItemStat | null;
  staleItems: PopularItemStat[];
  totalOpens: number;
  totalProposals: number;
}

export function isItemActiveForListing(status?: string | null): boolean {
  const clean = String(status || '').trim().toLowerCase();
  return clean === 'disponivel' || clean === 'ativo';
}

export function buildPopularItemsRanking(params: {
  items: StoreItem[];
  leads: ProposalLead[];
  opensByItemId?: Record<string, number>;
  lastOpenedAtByItemId?: Record<string, string | null>;
  periodDays?: number;
  now?: Date;
}): PopularItemsRankingResult {
  const { items, leads, opensByItemId = {}, lastOpenedAtByItemId = {} } = params;
  const validItemIds = new Set(items.map((item) => item.id));

  // Se periodDays for informado, filtra propostas reais pela mesma janela temporal
  let cutoffMs = 0;
  if (typeof params.periodDays === 'number' && params.periodDays > 0) {
    const nowMs = (params.now || new Date()).getTime();
    cutoffMs = nowMs - params.periodDays * 24 * 60 * 60 * 1000;
  }

  const proposalsByItemId = new Map<string, number>();
  for (const lead of leads) {
    const itemId = String(lead.itemId || '').trim();
    if (!itemId || itemId === 'geral' || !validItemIds.has(itemId)) continue;
    if (cutoffMs > 0 && lead.createdAt) {
      const ts = new Date(lead.createdAt).getTime();
      if (Number.isFinite(ts) && ts < cutoffMs) continue;
    }
    proposalsByItemId.set(itemId, (proposalsByItemId.get(itemId) || 0) + 1);
  }

  const stats: PopularItemStat[] = items.map((item) => {
    const rawOpens = Number(opensByItemId[item.id] ?? 0);
    const opens = Number.isFinite(rawOpens) && rawOpens > 0 ? Math.round(rawOpens) : 0;
    const proposals = proposalsByItemId.get(item.id) || 0;
    return {
      itemId: item.id,
      title: item.title,
      status: String(item.status || ''),
      opens,
      proposals,
      lastOpenedAt: lastOpenedAtByItemId[item.id] || null,
    };
  });

  stats.sort((a, b) => {
    const scoreA = a.opens + a.proposals;
    const scoreB = b.opens + b.proposals;
    if (scoreB !== scoreA) return scoreB - scoreA;
    if (b.proposals !== a.proposals) return b.proposals - a.proposals;
    if (b.opens !== a.opens) return b.opens - a.opens;
    return a.title.localeCompare(b.title, 'pt-BR');
  });

  const topCandidate = stats[0] || null;
  const topItem =
    topCandidate && (topCandidate.opens > 0 || topCandidate.proposals > 0) ? topCandidate : null;

  const staleItems = stats.filter(
    (item) => isItemActiveForListing(item.status) && item.opens === 0 && item.proposals === 0
  );

  const totalOpens = stats.reduce((acc, item) => acc + item.opens, 0);
  const totalProposals = stats.reduce((acc, item) => acc + item.proposals, 0);

  return {
    items: stats,
    topItem,
    staleItems,
    totalOpens,
    totalProposals,
  };
}

export interface AssistantAction {
  key: 'novo' | 'hoje' | 'parados';
  label: string;
  stageLabel: string;
  targetStatus: LeadStatus;
  count: number;
}

export interface AssistantSummary {
  hasPending: boolean;
  message: string;
  topItemNote: string | null;
  primaryTargetStatus: LeadStatus;
  counts: {
    newCount: number;
    todayCount: number;
    stalledCount: number;
    maxStalledDays: number;
  };
  actions: AssistantAction[];
}

function getLeadLastActivityMs(lead: ProposalLead): number | null {
  const candidates = [
    lead.updatedAt,
    lead.appointmentUpdatedAt,
    lead.lastMessageAt,
    lead.createdAt,
  ];
  let latest = 0;
  for (const raw of candidates) {
    if (!raw) continue;
    const ts = new Date(raw).getTime();
    if (Number.isFinite(ts) && ts > latest) {
      latest = ts;
    }
  }
  return latest > 0 ? latest : null;
}

function diffDaysWhole(fromMs: number, toMs: number): number {
  const diff = toMs - fromMs;
  if (diff <= 0) return 0;
  return Math.floor(diff / (24 * 60 * 60 * 1000));
}

function joinClausesPtBr(clauses: string[]): string {
  if (clauses.length === 0) return '';
  if (clauses.length === 1) return clauses[0];
  if (clauses.length === 2) return `${clauses[0]} e ${clauses[1]}`;
  return `${clauses.slice(0, -1).join(', ')} e ${clauses[clauses.length - 1]}`;
}

function formatTopItemNote(
  storeType: StoreType,
  topItem?: PopularItemStat | null
): string | null {
  if (!topItem || (topItem.opens === 0 && topItem.proposals === 0)) return null;
  const labels = getSegmentFunnelLabels(storeType);
  const parts: string[] = [];
  if (topItem.opens > 0) {
    parts.push(`${topItem.opens} ${topItem.opens === 1 ? 'abertura' : 'aberturas'}`);
  }
  if (topItem.proposals > 0) {
    parts.push(
      `${topItem.proposals} ${
        topItem.proposals === 1 ? labels.proposalNounSingular : labels.proposalNounPlural
      }`
    );
  }
  return `Anúncio mais procurado: ${topItem.title} (${parts.join(' e ')}).`;
}

export function buildAssistantSummary(params: {
  storeType: StoreType;
  leads: ProposalLead[];
  topItem?: PopularItemStat | null;
  now?: Date;
  stalledDaysThreshold?: number;
}): AssistantSummary {
  const {
    storeType,
    leads,
    topItem = null,
    now = new Date(),
    stalledDaysThreshold = STALLED_DAYS_THRESHOLD,
  } = params;

  const labels = getSegmentFunnelLabels(storeType);
  const todayYmd = getBelemTodayYmd(now);
  const nowMs = now.getTime();

  const openLeads = leads.filter((lead) => !CLOSED_OR_INACTIVE_STATUSES.has(lead.status));

  const newLeads = openLeads.filter((lead) => lead.status === 'novo');
  const newLeadIds = new Set(newLeads.map((l) => l.id));

  const todayLeads = openLeads.filter((lead) => {
    const normalized = normalizeYmdDate(lead.preferredDate);
    return normalized === todayYmd;
  });
  const todayLeadIds = new Set(todayLeads.map((l) => l.id));

  // Leads em andamento (fora de 'novo' e fora dos agendados de hoje) sem ação há >= threshold dias
  const stalledWithDays: Array<{ lead: ProposalLead; days: number }> = [];
  for (const lead of openLeads) {
    if (newLeadIds.has(lead.id) || todayLeadIds.has(lead.id)) continue;
    if (!IN_PROGRESS_STATUSES.has(lead.status)) continue;
    const lastMs = getLeadLastActivityMs(lead);
    if (lastMs === null) continue;
    const days = diffDaysWhole(lastMs, nowMs);
    if (days >= stalledDaysThreshold) {
      stalledWithDays.push({ lead, days });
    }
  }
  stalledWithDays.sort((a, b) => b.days - a.days);

  // Calcula se algum lead novo já está esperando há >= threshold dias (sem duplicar contagem)
  let oldestNewDays = 0;
  for (const lead of newLeads) {
    const lastMs = getLeadLastActivityMs(lead);
    if (lastMs === null) continue;
    const days = diffDaysWhole(lastMs, nowMs);
    if (days > oldestNewDays) oldestNewDays = days;
  }

  const newCount = newLeads.length;
  const todayCount = todayLeads.length;
  const stalledCount = stalledWithDays.length;
  const maxStalledDays = stalledWithDays[0]?.days || 0;

  const topItemNote = formatTopItemNote(storeType, topItem);

  const normalizeKanbanStage = (status: LeadStatus): LeadStatus => {
    if (status === 'em_atendimento') return 'em_contato';
    if (status === 'proposta_enviada' && !labels.hasProposalStage) return 'em_contato';
    return status;
  };

  const todayTargetStatus: LeadStatus = todayLeads[0]
    ? normalizeKanbanStage(todayLeads[0].status)
    : 'em_contato';
  const stalledTargetStatus: LeadStatus = stalledWithDays[0]
    ? normalizeKanbanStage(stalledWithDays[0].lead.status)
    : labels.hasProposalStage
      ? 'proposta_enviada'
      : 'em_contato';

  const clauses: string[] = [];
  const actions: AssistantAction[] = [];

  if (newCount > 0) {
    const base = `${newCount} ${newCount === 1 ? labels.newSingular : labels.newPlural}`;
    const waitSuffix =
      stalledCount === 0 && oldestNewDays >= stalledDaysThreshold
        ? ` (há ${oldestNewDays} dias)`
        : '';
    clauses.push(`${base}${waitSuffix}`);
    actions.push({
      key: 'novo',
      label: `${newCount} ${labels.stages.novo}`,
      stageLabel: labels.stages.novo,
      targetStatus: 'novo',
      count: newCount,
    });
  }

  if (todayCount > 0) {
    clauses.push(`${todayCount} ${todayCount === 1 ? labels.todaySingular : labels.todayPlural}`);
    actions.push({
      key: 'hoje',
      label: `${todayCount} para hoje`,
      stageLabel: getStageLabelForSegment(storeType, todayTargetStatus),
      targetStatus: todayTargetStatus,
      count: todayCount,
    });
  }

  if (stalledCount > 0) {
    const noun = stalledCount === 1 ? labels.stalledSingular : labels.stalledPlural;
    const daysPhrase =
      stalledCount === 1
        ? `há ${maxStalledDays} dias`
        : `(${labels.stalledAgreement} mais antig${labels.stalledAgreement} há ${maxStalledDays} dias)`;
    clauses.push(`${stalledCount} ${noun} ${daysPhrase}`);
    actions.push({
      key: 'parados',
      label: `${stalledCount} ${stalledCount === 1 ? 'parado' : 'parados'}`,
      stageLabel: getStageLabelForSegment(storeType, stalledTargetStatus),
      targetStatus: stalledTargetStatus,
      count: stalledCount,
    });
  }

  if (clauses.length === 0) {
    return {
      hasPending: false,
      message: 'Tudo em dia no seu funil.',
      topItemNote,
      primaryTargetStatus: 'novo',
      counts: { newCount: 0, todayCount: 0, stalledCount: 0, maxStalledDays: 0 },
      actions: [],
    };
  }

  const primaryTargetStatus: LeadStatus =
    newCount > 0 ? 'novo' : todayCount > 0 ? todayTargetStatus : stalledTargetStatus;

  return {
    hasPending: true,
    message: `Você tem ${joinClausesPtBr(clauses)}. Toque para ver.`,
    topItemNote,
    primaryTargetStatus,
    counts: { newCount, todayCount, stalledCount, maxStalledDays },
    actions,
  };
}
