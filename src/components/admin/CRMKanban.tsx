import React, { useState, useEffect, useRef } from 'react';
import {
  AppointmentStatus,
  LeadMessage,
  LeadStatus,
  MessageChannel,
  ProposalLead,
  ServiceScheduleUpdatePayload,
  StoreProfile,
} from '../../types/store';
import {
  formatCurrency,
  formatOrderCode,
  formatPaymentMethodLabel,
  formatPhoneBR,
  formatPreferredDatePtBr,
  formatPreferredPeriodLabel,
  formatServiceLocationLabel,
  generateServiceAppointmentWhatsAppLink,
  getOrderStageInfo,
  getRawOrderCode,
} from '../../utils/formatters';
import { apiService } from '../../services/apiService';
import { DEMO_DISABLED_BUTTON_CLASS, DEMO_READONLY_TITLE } from '../../utils/demoMode';
import { 
  MessageCircle, 
  Trash2, 
  ArrowRight, 
  ArrowLeft, 
  CheckCircle2, 
  Clock, 
  Calendar, 
  CalendarCheck2,
  CalendarClock,
  Car, 
  ShoppingBag, 
  MapPin, 
  Phone, 
  CreditCard, 
  Search, 
  Kanban, 
  List, 
  Sparkles,
  X,
  Eye,
  Mail,
  Send,
  FileText,
  AlertTriangle,
  Loader2,
  Hash,
  User
} from 'lucide-react';

interface CRMKanbanProps {
  leads: ProposalLead[];
  activeStore: StoreProfile;
  onUpdateLeadStatus: (leadId: string, status: ProposalLead['status']) => void;
  onUpdateLeadSchedule?: (
    leadId: string,
    payload: ServiceScheduleUpdatePayload
  ) => Promise<{ success: boolean; lead?: ProposalLead; emailSent?: boolean; error?: string }>;
  onDeleteLead: (leadId: string) => void;
  isDark: boolean;
  readOnly?: boolean;
  focusTarget?: { status: LeadStatus; nonce: number } | null;
  onClearFocus?: () => void;
}

interface ColumnConfig {
  id: ProposalLead['status'];
  title: string;
  subtitle: string;
  colorBadge: string;
  borderColor: string;
  bgLight: string;
  bgDark: string;
}

export const CRMKanban: React.FC<CRMKanbanProps> = ({
  leads,
  activeStore,
  onUpdateLeadStatus,
  onUpdateLeadSchedule,
  onDeleteLead,
  isDark,
  readOnly = false,
  focusTarget = null,
  onClearFocus,
}) => {
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('todos');
  const [focusedColumnStatus, setFocusedColumnStatus] = useState<LeadStatus | null>(null);
  const columnRefs = useRef<Partial<Record<string, HTMLDivElement | null>>>({});
  const [savingScheduleId, setSavingScheduleId] = useState<string | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState<{
    leadId: string;
    message: string;
    whatsappUrl: string;
    action: 'confirmado' | 'reagendado';
  } | null>(null);

  // Estado do Modal de Reagendamento
  const [rescheduleLead, setRescheduleLead] = useState<ProposalLead | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [reschedulePeriod, setReschedulePeriod] = useState<'manha' | 'tarde' | 'noite' | 'sabado'>('manha');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleLocation, setRescheduleLocation] = useState<'estabelecimento' | 'online' | 'domicilio'>('estabelecimento');
  const [rescheduleNote, setRescheduleNote] = useState('');
  const [rescheduleNotifyEmail, setRescheduleNotifyEmail] = useState(true);
  const [rescheduleError, setRescheduleError] = useState('');
  const [rescheduleSuccessLead, setRescheduleSuccessLead] = useState<ProposalLead | null>(null);

  // Estado do Modal de Detalhes Completos, Histórico e Anotação Interna
  const [detailLead, setDetailLead] = useState<ProposalLead | null>(null);
  const [detailMessages, setDetailMessages] = useState<LeadMessage[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [noteChannel, setNoteChannel] = useState<'nota_interna' | 'email'>('nota_interna');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Confirmação In-App antes de excluir lead/pedido
  const [deleteConfirmLead, setDeleteConfirmLead] = useState<ProposalLead | null>(null);

  const effectiveStoreType = activeStore.type || activeStore.storeType;

  // Definição das colunas enxutas (3 a 4 colunas) de acordo com o segmento da loja
  const getColumnsForSegment = (): ColumnConfig[] => {
    switch (effectiveStoreType) {
      case 'produto':
        // Loja & Varejo (3 Colunas Enxutas)
        return [
          {
            id: 'novo',
            title: 'Novo Pedido',
            subtitle: 'Aguardando confirmação',
            colorBadge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
            borderColor: 'border-blue-500',
            bgLight: 'bg-blue-50/50',
            bgDark: 'bg-blue-950/20',
          },
          {
            id: 'em_contato',
            title: 'Em Preparo / Rota',
            subtitle: 'Separando ou a caminho',
            colorBadge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
            borderColor: 'border-amber-500',
            bgLight: 'bg-amber-50/50',
            bgDark: 'bg-amber-950/20',
          },
          {
            id: 'fechado',
            title: 'Concluído',
            subtitle: 'Entregue e pago',
            colorBadge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
            borderColor: 'border-emerald-500',
            bgLight: 'bg-emerald-50/50',
            bgDark: 'bg-emerald-950/20',
          },
        ];

      case 'veiculo':
        // Veículos (4 Colunas Enxutas)
        return [
          {
            id: 'novo',
            title: 'Novo Lead',
            subtitle: 'Interesse recebido',
            colorBadge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
            borderColor: 'border-blue-500',
            bgLight: 'bg-blue-50/50',
            bgDark: 'bg-blue-950/20',
          },
          {
            id: 'em_contato',
            title: 'Test Drive / Visita',
            subtitle: 'Agendado ou em loja',
            colorBadge: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
            borderColor: 'border-purple-500',
            bgLight: 'bg-purple-50/50',
            bgDark: 'bg-purple-950/20',
          },
          {
            id: 'proposta_enviada',
            title: 'Negociação / Crédito',
            subtitle: 'Ficha ou troca em análise',
            colorBadge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
            borderColor: 'border-amber-500',
            bgLight: 'bg-amber-50/50',
            bgDark: 'bg-amber-950/20',
          },
          {
            id: 'fechado',
            title: 'Venda Feita',
            subtitle: 'Veículo entregue',
            colorBadge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
            borderColor: 'border-emerald-500',
            bgLight: 'bg-emerald-50/50',
            bgDark: 'bg-emerald-950/20',
          },
        ];

      case 'imovel':
        // Imóveis (4 Colunas Enxutas)
        return [
          {
            id: 'novo',
            title: 'Novo Contato',
            subtitle: 'Interesse inicial',
            colorBadge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
            borderColor: 'border-blue-500',
            bgLight: 'bg-blue-50/50',
            bgDark: 'bg-blue-950/20',
          },
          {
            id: 'em_contato',
            title: 'Visita Agendada',
            subtitle: 'Alinhando chaves/portaria',
            colorBadge: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30',
            borderColor: 'border-cyan-500',
            bgLight: 'bg-cyan-50/50',
            bgDark: 'bg-cyan-950/20',
          },
          {
            id: 'proposta_enviada',
            title: 'Proposta & Docs',
            subtitle: 'Crédito, FGTS ou contrato',
            colorBadge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
            borderColor: 'border-amber-500',
            bgLight: 'bg-amber-50/50',
            bgDark: 'bg-amber-950/20',
          },
          {
            id: 'fechado',
            title: 'Chave na Mão',
            subtitle: 'Fechado com sucesso',
            colorBadge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
            borderColor: 'border-emerald-500',
            bgLight: 'bg-emerald-50/50',
            bgDark: 'bg-emerald-950/20',
          },
        ];

      case 'servico':
      default:
        // Serviços (4 Colunas com Agendamento)
        return [
          {
            id: 'novo',
            title: 'Nova Solicitação',
            subtitle: 'Aguardando confirmação',
            colorBadge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
            borderColor: 'border-blue-500',
            bgLight: 'bg-blue-50/50',
            bgDark: 'bg-blue-950/20',
          },
          {
            id: 'em_contato',
            title: 'Agendamento Confirmado',
            subtitle: 'Data acertada com o cliente',
            colorBadge: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
            borderColor: 'border-purple-500',
            bgLight: 'bg-purple-50/50',
            bgDark: 'bg-purple-950/20',
          },
          {
            id: 'proposta_enviada',
            title: 'Orçamento / Em Execução',
            subtitle: 'Enviado ou em atendimento',
            colorBadge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
            borderColor: 'border-amber-500',
            bgLight: 'bg-amber-50/50',
            bgDark: 'bg-amber-950/20',
          },
          {
            id: 'fechado',
            title: 'Concluído & Pago',
            subtitle: 'Finalizado com sucesso',
            colorBadge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
            borderColor: 'border-emerald-500',
            bgLight: 'bg-emerald-50/50',
            bgDark: 'bg-emerald-950/20',
          },
        ];
    }
  };

  const columns = getColumnsForSegment();

  useEffect(() => {
    if (!focusTarget?.status) return;
    setSelectedStatusFilter(focusTarget.status);
    setFocusedColumnStatus(focusTarget.status);
    const el = columnRefs.current[focusTarget.status];
    if (el && typeof el.scrollIntoView === 'function') {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      } catch {
        // Ambiente sem suporte a scroll suave (ex.: jsdom)
      }
    }
  }, [focusTarget?.status, focusTarget?.nonce]);

  const clearFocusedStage = () => {
    setFocusedColumnStatus(null);
    setSelectedStatusFilter('todos');
    onClearFocus?.();
  };

  const focusedColumnTitle = focusedColumnStatus
    ? columns.find((c) => c.id === focusedColumnStatus)?.title || null
    : null;

  // Filtra por termo de busca (incluindo código #2F371D, telefone com/sem máscara, e-mail e item)
  const filteredLeads = leads.filter((lead) => {
    const rawSearch = searchTerm.trim();
    const q = rawSearch.toLowerCase();
    const qCode = q.replace(/^#/, '').replace(/^lead-/i, '');
    const qDigits = rawSearch.replace(/\D/g, '');
    const orderCode = formatOrderCode(lead.id).toLowerCase();
    const rawCode = getRawOrderCode(lead.id).toLowerCase();
    const phoneDigits = (lead.clientPhone || '').replace(/\D/g, '');

    const matchSearch =
      !q ||
      lead.clientName.toLowerCase().includes(q) ||
      lead.clientPhone.toLowerCase().includes(q) ||
      (qDigits.length >= 3 && phoneDigits.includes(qDigits)) ||
      (lead.clientEmail || '').toLowerCase().includes(q) ||
      lead.itemTitle.toLowerCase().includes(q) ||
      (lead.clientMessage || '').toLowerCase().includes(q) ||
      lead.id.toLowerCase().includes(q) ||
      orderCode.includes(q) ||
      (qCode.length >= 2 && (rawCode.includes(qCode) || lead.id.toLowerCase().includes(qCode)));

    if (!matchSearch) return false;
    if (viewMode === 'list' && selectedStatusFilter !== 'todos') {
      return lead.status === selectedStatusFilter;
    }
    return true;
  });

  // Métricas Gerais (sempre refletem o CRM inteiro da loja)
  const totalLeadsAll = leads.length;
  const closedCountAll = leads.filter((l) => l.status === 'fechado').length;
  const totalValueAll = leads.reduce((acc, l) => acc + (l.proposalValue || l.itemPrice || 0), 0);
  const conversionAll = totalLeadsAll > 0 ? Math.round((closedCountAll / totalLeadsAll) * 100) : 0;

  // Métricas Filtradas (exibidas separadamente quando há busca ou filtro ativo)
  const hasActiveFilter = Boolean(
    searchTerm.trim() || (viewMode === 'list' && selectedStatusFilter !== 'todos')
  );
  const filteredValue = filteredLeads.reduce(
    (acc, l) => acc + (l.proposalValue || l.itemPrice || 0),
    0
  );
  const filteredClosedCount = filteredLeads.filter((l) => l.status === 'fechado').length;

  // Gerador de mensagem no WhatsApp específica para a etapa
  const getWhatsAppFollowUpUrl = (lead: ProposalLead) => {
    const rawPhone = lead.clientPhone.replace(/\D/g, '');
    if (!rawPhone) return '#';
    const finalPhone = rawPhone.startsWith('55') ? rawPhone : `55${rawPhone}`;

    let msg = `Olá, *${lead.clientName}*! Tudo bem? Aqui é da equipe da *${activeStore.name}*.\n\n`;

    if (effectiveStoreType === 'produto') {
      if (lead.status === 'novo') {
        msg += `Recebemos seu pedido de *${lead.itemTitle}* e estamos prontos para confirmar os detalhes com você!`;
      } else if (lead.status === 'em_contato') {
        msg += `Passando para avisar que seu pedido de *${lead.itemTitle}* está sendo preparado com muito carinho!`;
      } else {
        msg += `Entrando em contato sobre seu pedido de *${lead.itemTitle}*. Esperamos que tenha gostado!`;
      }
    } else if (effectiveStoreType === 'veiculo') {
      if (lead.testDriveRequested) {
        msg += `Vimos seu interesse no *${lead.itemTitle}* e o agendamento de Test Drive. Podemos confirmar o melhor horário?`;
      } else {
        msg += `Vimos seu interesse no *${lead.itemTitle}*. Gostaria de saber se tem alguma dúvida ou se deseja simular condições especiais de financiamento?`;
      }
    } else if (effectiveStoreType === 'imovel') {
      if (lead.visitType === 'agendar_visita') {
        msg += `Recebemos seu pedido para agendar visita no imóvel *${lead.itemTitle}*. Gostaria de alinhar o acesso e confirmar a data com você!`;
      } else {
        msg += `Recebemos seu contato a respeito do imóvel *${lead.itemTitle}*. Como podemos te ajudar hoje?`;
      }
    } else if (effectiveStoreType === 'servico' || lead.itemType === 'servico') {
      const actionForMsg: AppointmentStatus =
        lead.appointmentStatus || (lead.status === 'em_contato' ? 'confirmado' : 'pendente');
      const serviceWa = generateServiceAppointmentWhatsAppLink(lead, activeStore, actionForMsg);
      if (serviceWa) return serviceWa;
      msg += `Recebemos sua solicitação referente a *${lead.itemTitle}*. Podemos confirmar os detalhes do atendimento?`;
    } else {
      msg += `Recebemos sua solicitação referente a *${lead.itemTitle}*. Como podemos te ajudar no orçamento?`;
    }

    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`;
  };

  const hasValidClientEmail = (lead: ProposalLead) =>
    Boolean(lead.clientEmail && !lead.clientEmail.endsWith('@cliente.3facil.com'));

  const handleConfirmAppointment = async (lead: ProposalLead) => {
    if (readOnly) return;
    setSavingScheduleId(lead.id);
    const payload: ServiceScheduleUpdatePayload = {
      status: 'em_contato',
      appointmentStatus: 'confirmado',
      preferredDate: lead.preferredDate,
      preferredPeriod: lead.preferredPeriod,
      preferredTime: lead.preferredTime,
      serviceLocationType: lead.serviceLocationType,
      appointmentNote: lead.appointmentNote,
      notifyEmail: hasValidClientEmail(lead),
    };

    if (onUpdateLeadSchedule) {
      const res = await onUpdateLeadSchedule(lead.id, payload);
      setSavingScheduleId(null);
      if (!res.success) return;
      const updatedLead = res.lead || { ...lead, ...payload, status: 'em_contato' as const };
      setScheduleNotice({
        leadId: lead.id,
        action: 'confirmado',
        message: `Agendamento de ${lead.clientName} confirmado!`,
        whatsappUrl: generateServiceAppointmentWhatsAppLink(updatedLead, activeStore, 'confirmado'),
      });
    } else {
      onUpdateLeadStatus(lead.id, 'em_contato');
      setSavingScheduleId(null);
      setScheduleNotice({
        leadId: lead.id,
        action: 'confirmado',
        message: `Agendamento de ${lead.clientName} confirmado!`,
        whatsappUrl: generateServiceAppointmentWhatsAppLink({ ...lead, appointmentStatus: 'confirmado' }, activeStore, 'confirmado'),
      });
    }
  };

  const openRescheduleModal = (lead: ProposalLead) => {
    setRescheduleLead(lead);
    setRescheduleDate(lead.preferredDate || new Date().toISOString().split('T')[0]);
    setReschedulePeriod(lead.preferredPeriod || 'manha');
    setRescheduleTime(lead.preferredTime || '');
    setRescheduleLocation(lead.serviceLocationType || 'estabelecimento');
    setRescheduleNote(lead.appointmentNote || '');
    setRescheduleNotifyEmail(hasValidClientEmail(lead));
    setRescheduleError('');
    setRescheduleSuccessLead(null);
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleLead) return;
    if (!rescheduleDate.trim()) {
      setRescheduleError('Informe a nova data para reagendar o atendimento.');
      return;
    }

    setRescheduleError('');
    setSavingScheduleId(rescheduleLead.id);

    const payload: ServiceScheduleUpdatePayload = {
      status: 'em_contato',
      appointmentStatus: 'reagendado',
      preferredDate: rescheduleDate,
      preferredPeriod: reschedulePeriod,
      preferredTime: rescheduleTime.trim() || undefined,
      serviceLocationType: rescheduleLocation,
      appointmentNote: rescheduleNote.trim() || undefined,
      notifyEmail: rescheduleNotifyEmail && hasValidClientEmail(rescheduleLead),
    };

    if (onUpdateLeadSchedule) {
      const res = await onUpdateLeadSchedule(rescheduleLead.id, payload);
      setSavingScheduleId(null);
      if (!res.success) {
        setRescheduleError(res.error || 'Não foi possível salvar o reagendamento.');
        return;
      }
      const updatedLead = res.lead || {
        ...rescheduleLead,
        ...payload,
        status: 'em_contato' as const,
      };
      setRescheduleSuccessLead(updatedLead);
      setScheduleNotice({
        leadId: rescheduleLead.id,
        action: 'reagendado',
        message: `Novo horário salvo para ${rescheduleLead.clientName}!`,
        whatsappUrl: generateServiceAppointmentWhatsAppLink(updatedLead, activeStore, 'reagendado'),
      });
    } else {
      onUpdateLeadStatus(rescheduleLead.id, 'em_contato');
      setSavingScheduleId(null);
      const updatedLead = {
        ...rescheduleLead,
        ...payload,
        status: 'em_contato' as const,
      };
      setRescheduleSuccessLead(updatedLead);
    }
  };

  // Helper para avançar ou recuar etapa
  const handleMoveStep = (lead: ProposalLead, direction: 'next' | 'prev') => {
    if (readOnly) return;
    const currentIdx = columns.findIndex((c) => c.id === lead.status);
    if (direction === 'next') {
      if (currentIdx !== -1 && currentIdx < columns.length - 1) {
        onUpdateLeadStatus(lead.id, columns[currentIdx + 1].id);
      } else if (lead.status !== 'fechado') {
        onUpdateLeadStatus(lead.id, 'fechado');
      }
    } else {
      if (currentIdx > 0) {
        onUpdateLeadStatus(lead.id, columns[currentIdx - 1].id);
      }
    }
  };

  // Abre modal de detalhe completo e carrega histórico/mensagens do backend
  const openDetailModal = async (lead: ProposalLead) => {
    setDetailLead(lead);
    setDetailMessages([]);
    setNoteContent('');
    setNoteChannel('nota_interna');
    setNoteFeedback(null);

    if (readOnly || typeof apiService?.getLeadDetails !== 'function') return;

    setLoadingDetail(true);
    try {
      const res = await apiService.getLeadDetails(lead.id);
      if (res.success) {
        if (res.lead) setDetailLead(res.lead);
        if (Array.isArray(res.messages)) setDetailMessages(res.messages);
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveDetailNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailLead || !noteContent.trim()) return;

    setSavingNote(true);
    setNoteFeedback(null);

    const payload: { content: string; channel: MessageChannel } = {
      content: noteContent.trim(),
      channel: noteChannel,
    };

    try {
      if (typeof apiService?.postLeadMessage === 'function') {
        const res = await apiService.postLeadMessage(detailLead.id, payload);
        if (!res.success) {
          setNoteFeedback({
            type: 'error',
            text: res.error || 'Não foi possível salvar o registro.',
          });
          return;
        }
        if (res.message) {
          setDetailMessages((prev) => [...prev, res.message!]);
        }
        setNoteContent('');
        setNoteFeedback({
          type: 'success',
          text:
            noteChannel === 'email'
              ? res.emailStatus?.sent
                ? 'Resposta enviada por e-mail e registrada no histórico!'
                : 'Registro salvo no histórico (confira configurações de e-mail para envio externo).'
              : 'Anotação interna salva no histórico do pedido!',
        });
      } else {
        const localMsg: LeadMessage = {
          id: `msg-${Date.now()}`,
          leadId: detailLead.id,
          storeId: detailLead.storeId,
          senderRole: 'lojista',
          senderName: activeStore.name || 'Lojista',
          channel: noteChannel,
          content: noteContent.trim(),
          isRead: true,
          createdAt: new Date().toISOString(),
        };
        setDetailMessages((prev) => [...prev, localMsg]);
        setNoteContent('');
        setNoteFeedback({ type: 'success', text: 'Anotação interna salva no histórico do pedido!' });
      }
    } finally {
      setSavingNote(false);
    }
  };

  const activeDetailLead = detailLead ? leads.find((l) => l.id === detailLead.id) || detailLead : null;

  return (
    <div className="space-y-5">
      {/* Barra de Controle do CRM */}
      <div className={`p-4 sm:p-5 rounded-3xl border transition shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-500 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              CRM & Funil de Vendas Especializado
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 capitalize">
              {effectiveStoreType === 'veiculo' ? 'Revenda de Veículos' :
               effectiveStoreType === 'imovel' ? 'Imobiliária & Corretores' :
               effectiveStoreType === 'produto' ? 'Loja & Delivery' : 'Prestador de Serviços'}
            </span>
          </div>
          <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {effectiveStoreType === 'produto' ? 'Gestão de Pedidos e Clientes' : 'Acompanhamento de Leads e Oportunidades'}
          </h3>
          <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Funil otimizado em {columns.length} etapas estratégicas para agilizar o atendimento no WhatsApp.
          </p>
        </div>

        {/* Indicadores Rápidos & Alternância Kanban / Lista */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Caixa de Busca */}
          <div className="relative flex-1 md:w-64">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por código (#2F371D), cliente, tel ou item..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`w-full pl-9 pr-8 py-1.5 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Toggle Modo de Visualização */}
          <div className={`flex items-center p-1 rounded-xl border ${
            isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                viewMode === 'kanban'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Visualização em Colunas Kanban"
            >
              <Kanban className="h-3.5 w-3.5" />
              <span>Funil</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                viewMode === 'list'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Visualização em Lista"
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
          </div>
        </div>
      </div>

      {/* Resumo de Métricas Gerais do Funil (sempre totais reais do CRM) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Total Geral no CRM</span>
          <p className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{totalLeadsAll}</p>
        </div>
        <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-500">Ganhos / Concluídos</span>
          <p className="text-lg font-bold text-emerald-500">{closedCountAll}</p>
        </div>
        <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-500">Valor Geral no Funil</span>
          <p className={`text-lg font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {formatCurrency(totalValueAll)}
          </p>
        </div>
        <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-purple-500">Conversão Geral</span>
          <p className="text-lg font-bold text-purple-500">{conversionAll}%</p>
        </div>
      </div>

      {/* Faixa Separada para Métricas Filtradas (evita confundir filtro ativo com total geral) */}
      {hasActiveFilter && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            isDark
              ? 'bg-blue-950/30 border-blue-800/50 text-blue-100'
              : 'bg-blue-50 border-blue-200 text-blue-950'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-bold">
              Total filtrado: {filteredLeads.length} de {totalLeadsAll}
            </span>
            <span>
              Concluídos no filtro: <strong>{filteredClosedCount}</strong>
            </span>
            <span>
              Valor filtrado: <strong>{formatCurrency(filteredValue)}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setSelectedStatusFilter('todos');
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
              isDark
                ? 'bg-slate-900 border-blue-700/50 text-blue-300 hover:bg-slate-800'
                : 'bg-white border-blue-300 text-blue-700 hover:bg-blue-100'
            }`}
          >
            Limpar filtro
          </button>
        </div>
      )}

      {/* Aviso Rápido Após Confirmar / Reagendar Agendamento */}
      {scheduleNotice && (
        <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isDark ? 'bg-emerald-950/30 border-emerald-700/40 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CalendarCheck2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>{scheduleNotice.message}</span>
          </div>
          <div className="flex items-center gap-2">
            {scheduleNotice.whatsappUrl && (
              <a
                href={scheduleNotice.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Avisar cliente no WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setScheduleNotice(null)}
              className="p-1.5 rounded-lg opacity-70 hover:opacity-100"
              aria-label="Fechar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Aviso discreto quando o lojista veio da faixa do assistente */}
      {focusedColumnStatus && focusedColumnTitle && (
        <div
          data-testid="crm-focus-bar"
          className={`px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            isDark
              ? 'bg-slate-900/60 border-slate-700 text-slate-200'
              : 'bg-white border-slate-200 text-slate-800 shadow-sm'
          }`}
        >
          <span>
            Etapa em destaque: <strong className="font-bold">{focusedColumnTitle}</strong>
          </span>
          <div className="flex items-center gap-2">
            {viewMode === 'kanban' && (
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                Filtrar em lista
              </button>
            )}
            <button
              type="button"
              onClick={clearFocusedStage}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              Limpar destaque
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODO 1: KANBAN COM 3 OU 4 COLUNAS ENXUTAS                     */}
      {/* ------------------------------------------------------------- */}
      {viewMode === 'kanban' ? (
        <div className={`grid gap-4 ${
          columns.length === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
        }`}>
          {columns.map((column, colIdx) => {
            const columnLeads = filteredLeads.filter((l) => l.status === column.id);
            const columnValue = columnLeads.reduce((acc, l) => acc + (l.proposalValue || l.itemPrice || 0), 0);
            const isFocusedColumn = focusedColumnStatus === column.id;

            return (
              <div
                key={column.id}
                ref={(el) => {
                  columnRefs.current[column.id] = el;
                }}
                data-testid={`crm-column-${column.id}`}
                data-focused={isFocusedColumn ? 'true' : undefined}
                className={`rounded-3xl border flex flex-col h-full min-h-[420px] transition shadow-sm ${
                  isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50/80 border-slate-200'
                } ${
                  isFocusedColumn
                    ? isDark
                      ? 'ring-2 ring-slate-400 border-slate-500'
                      : 'ring-2 ring-slate-400 border-slate-400'
                    : ''
                }`}
              >
                {/* Cabeçalho da Coluna */}
                <div className={`p-4 border-b rounded-t-3xl flex items-center justify-between ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}>
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className={`w-2 h-2 rounded-full ${column.borderColor.replace('border-', 'bg-')}`} />
                      <h4 className={`text-xs font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {column.title}
                      </h4>
                      <span className={`text-[11px] font-bold px-1.5 py-0.2 rounded-full border ${column.colorBadge}`}>
                        {columnLeads.length}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5">{column.subtitle}</p>
                  </div>
                  {columnValue > 0 && (
                    <span className="text-[11px] font-semibold text-slate-500">
                      {formatCurrency(columnValue)}
                    </span>
                  )}
                </div>

                {/* Lista de Cards da Coluna */}
                <div className="p-3 space-y-3 flex-1 overflow-y-auto">
                  {columnLeads.length === 0 ? (
                    <div className="h-36 flex flex-col items-center justify-center text-center p-4 border border-dashed rounded-2xl border-slate-300 dark:border-slate-800 text-slate-400">
                      <span className="text-xs">Nenhum cliente nesta etapa</span>
                    </div>
                  ) : (
                    columnLeads.map((lead) => {
                      const waUrl = getWhatsAppFollowUpUrl(lead);
                      const isWhatsAppOrigin = lead.leadOrigin === 'whatsapp';
                      const orderCode = formatOrderCode(lead.id);

                      return (
                        <div
                          key={lead.id}
                          onClick={() => openDetailModal(lead)}
                          className={`p-4 rounded-2xl border transition shadow-sm hover:shadow-md space-y-3 relative group cursor-pointer ${
                            isDark 
                              ? 'bg-slate-950 border-slate-800 hover:border-blue-500/50' 
                              : 'bg-white border-slate-200 hover:border-blue-400'
                          }`}
                        >
                          {/* Top: Código do Pedido, Origem e Data */}
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {orderCode && (
                                <span
                                  className={`font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${
                                    isDark
                                      ? 'bg-slate-900 border-slate-700 text-slate-200'
                                      : 'bg-slate-100 border-slate-300 text-slate-800'
                                  }`}
                                  title={`Código do registro: ${orderCode}`}
                                >
                                  {orderCode}
                                </span>
                              )}

                              {isWhatsAppOrigin ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                  <MessageCircle className="h-2.5 w-2.5 fill-current" />
                                  Botão WhatsApp
                                </span>
                              ) : lead.itemType === 'servico' ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
                                  <Calendar className="h-2.5 w-2.5" />
                                  Agendamento
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                                  {lead.itemType === 'produto' ? (
                                    <ShoppingBag className="h-2.5 w-2.5" />
                                  ) : (
                                    <CreditCard className="h-2.5 w-2.5" />
                                  )}
                                  {lead.itemType === 'produto' ? 'Pedido Loja' : 'Proposta Formal'}
                                </span>
                              )}
                            </div>

                            <span className="text-[10px] text-slate-400 flex items-center gap-1">
                              <Clock className="h-2.5 w-2.5" />
                              {new Date(lead.createdAt).toLocaleDateString('pt-BR', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          {/* Dados do Cliente */}
                          <div>
                            <h5 className={`text-xs font-bold leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {lead.clientName}
                            </h5>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="flex items-center gap-1">
                                <Phone className="h-3 w-3 text-emerald-500" />
                                {formatPhoneBR(lead.clientPhone)}
                              </span>
                            </div>
                          </div>

                          {/* Item e Valor */}
                          <div className={`p-2.5 rounded-xl text-xs border ${
                            isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                          }`}>
                            <div className="flex items-start justify-between gap-2">
                              <span className={`font-semibold text-slate-800 dark:text-slate-200 ${
                                lead.itemType === 'produto' ? 'line-clamp-3 leading-snug' : 'truncate'
                              }`}>
                                {lead.itemTitle}
                              </span>
                            </div>
                            {lead.itemType === 'produto' && lead.clientMessage && (
                              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-line line-clamp-4 leading-relaxed">
                                {lead.clientMessage}
                              </p>
                            )}
                            <div className="mt-1.5 flex items-center justify-between">
                              <span className="text-[10px] text-slate-400 uppercase font-medium">
                                {lead.paymentMethod && lead.paymentMethod !== 'outro'
                                  ? formatPaymentMethodLabel(lead.paymentMethod, lead.orderType)
                                  : lead.orderType === 'retirada'
                                  ? 'A Combinar na Retirada'
                                  : 'Valor:'}
                              </span>
                              <strong className="text-xs font-bold tabular-nums text-slate-900 dark:text-emerald-400">
                                {lead.proposalValue ? formatCurrency(lead.proposalValue) : formatCurrency(lead.itemPrice)}
                              </strong>
                            </div>
                          </div>

                          {/* Contextos Especiais do Nicho */}
                          {lead.testDriveRequested && (
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-purple-600 dark:text-purple-400 bg-purple-500/10 p-1.5 rounded-lg border border-purple-500/20">
                              <Car className="h-3 w-3" />
                              <span>Test Drive: {lead.preferredPeriod?.toUpperCase() || 'Confirmar horário'}</span>
                            </div>
                          )}

                          {lead.orderType && (
                            <div className="flex items-start gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 p-1.5 rounded-lg border border-emerald-500/20">
                              <MapPin className="h-3 w-3 shrink-0 mt-0.5" />
                              <span className="line-clamp-2">
                                {lead.orderType === 'entrega'
                                  ? `Entrega${lead.deliveryAddress ? `: ${lead.deliveryAddress}` : ' em domicílio'}`
                                  : 'Retirada no Balcão'}
                              </span>
                            </div>
                          )}

                          {lead.visitType === 'agendar_visita' && (
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 p-1.5 rounded-lg border border-cyan-500/20">
                              <Calendar className="h-3 w-3" />
                              <span>Visita no Imóvel ({lead.preferredPeriod || 'Flexível'})</span>
                            </div>
                          )}

                          {/* Contexto Especial de Agendamento de Serviço */}
                          {(lead.itemType === 'servico' || (effectiveStoreType === 'servico' && Boolean(lead.preferredDate || lead.appointmentStatus))) && (
                            <div className={`p-2.5 rounded-xl border space-y-2 ${
                              isDark ? 'bg-purple-950/20 border-purple-800/40' : 'bg-purple-50/70 border-purple-200'
                            }`}>
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wide text-purple-600 dark:text-purple-300 flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  <span>Agenda</span>
                                </span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  lead.appointmentStatus === 'confirmado'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                    : lead.appointmentStatus === 'reagendado'
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                    : 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                }`}>
                                  {lead.appointmentStatus === 'confirmado'
                                    ? 'Confirmado'
                                    : lead.appointmentStatus === 'reagendado'
                                    ? 'Reagendado'
                                    : 'Aguardando confirmação'}
                                </span>
                              </div>

                              <div className="text-[11px] space-y-0.5 text-slate-700 dark:text-slate-200">
                                <div className="font-semibold">
                                  {lead.preferredDate ? formatPreferredDatePtBr(lead.preferredDate) : 'Data a definir'}
                                  {lead.preferredTime ? ` às ${lead.preferredTime}` : ''}
                                  {lead.preferredPeriod ? ` • ${formatPreferredPeriodLabel(lead.preferredPeriod)}` : ''}
                                </div>
                                {lead.serviceLocationType && (
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                    Local: {formatServiceLocationLabel(lead.serviceLocationType)}
                                  </div>
                                )}
                                {lead.appointmentNote && (
                                  <div className="text-[10px] italic text-slate-500 dark:text-slate-400">
                                    Obs.: {lead.appointmentNote}
                                  </div>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                                <button
                                  type="button"
                                  disabled={readOnly || savingScheduleId === lead.id || lead.appointmentStatus === 'confirmado'}
                                  title={readOnly ? DEMO_READONLY_TITLE : undefined}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (readOnly) return;
                                    handleConfirmAppointment(lead);
                                  }}
                                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                    lead.appointmentStatus === 'confirmado'
                                      ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 cursor-default'
                                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                                  }`}
                                >
                                  <CalendarCheck2 className="h-3 w-3" />
                                  <span>{lead.appointmentStatus === 'confirmado' ? 'Confirmado' : 'Confirmar'}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={readOnly || savingScheduleId === lead.id}
                                  title={readOnly ? DEMO_READONLY_TITLE : undefined}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (readOnly) return;
                                    openRescheduleModal(lead);
                                  }}
                                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold border transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                    isDark
                                      ? 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-amber-500/40'
                                      : 'bg-white hover:bg-amber-50 text-amber-700 border-amber-300'
                                  }`}
                                >
                                  <CalendarClock className="h-3 w-3" />
                                  <span>Reagendar</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Ações Rápidas: Detalhes, Atendimento WhatsApp e Mudança de Etapa com Rótulos */}
                          <div className="pt-2 space-y-1.5 border-t border-slate-100 dark:border-slate-800/80">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDetailModal(lead);
                                }}
                                className={`flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl border text-[11px] font-semibold transition ${
                                  isDark
                                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                                title="Abrir pedido completo, observações e anotações internas"
                              >
                                <Eye className="h-3.5 w-3.5 text-blue-500" />
                                <span>Detalhes</span>
                              </button>

                              {lead.clientPhone ? (
                                readOnly ? (
                                  <button
                                    type="button"
                                    disabled
                                    title={DEMO_READONLY_TITLE}
                                    className={`flex-1 flex items-center justify-center space-x-1.5 py-1.5 px-2.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold shadow-sm transition ${DEMO_DISABLED_BUTTON_CLASS}`}
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    <span>Atender WhatsApp</span>
                                  </button>
                                ) : (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex-1 flex items-center justify-center space-x-1.5 py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shadow-sm transition active:scale-95"
                                    title="Abrir atendimento no WhatsApp com mensagem pronta para esta etapa"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    <span>Atender WhatsApp</span>
                                  </a>
                                )
                              ) : (
                                <span className="flex-1 text-center text-[10px] text-slate-400">Sem telefone</span>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-1.5 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                {colIdx > 0 && (
                                  <button
                                    type="button"
                                    disabled={readOnly}
                                    title={readOnly ? DEMO_READONLY_TITLE : 'Recuar etapa'}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (readOnly) return;
                                      handleMoveStep(lead, 'prev');
                                    }}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                      isDark ? 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                                    }`}
                                  >
                                    <ArrowLeft className="h-3 w-3" />
                                    <span>Voltar</span>
                                  </button>
                                )}

                                {colIdx < columns.length - 1 ? (
                                  <button
                                    type="button"
                                    disabled={readOnly}
                                    title={readOnly ? DEMO_READONLY_TITLE : `Avançar para: ${columns[colIdx + 1]?.title}`}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (readOnly) return;
                                      handleMoveStep(lead, 'next');
                                    }}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                      isDark ? 'bg-slate-900 hover:bg-blue-600 hover:text-white text-blue-300 border-slate-800' : 'bg-blue-50 hover:bg-blue-600 hover:text-white text-blue-700 border-blue-200'
                                    }`}
                                  >
                                    <span>Avançar</span>
                                    <ArrowRight className="h-3 w-3" />
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500 px-1" title="Finalizado com Sucesso">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>Finalizado</span>
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={readOnly}
                                title={readOnly ? DEMO_READONLY_TITLE : 'Excluir Lead'}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (readOnly) return;
                                  setDeleteConfirmLead(lead);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                                  isDark ? 'bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border-slate-800' : 'bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border-slate-200'
                                }`}
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Excluir</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ------------------------------------------------------------- */
        /* MODO 2: LISTA DE AUDITORIA COM FILTRO                         */
        /* ------------------------------------------------------------- */
        <div className={`border rounded-3xl overflow-hidden shadow-sm ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className={`p-4 border-b flex items-center justify-between gap-3 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}>
            <span className="text-xs font-semibold text-slate-500">Filtrar por Status:</span>
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className={`text-xs px-3 py-1.5 rounded-xl border focus:outline-none ${
                isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-800 border-slate-300'
              }`}
            >
              <option value="todos">Todos ({filteredLeads.length})</option>
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
              <option value="arquivado">Arquivados</option>
            </select>
          </div>

          <div className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
            {filteredLeads.map((lead) => {
              const waUrl = getWhatsAppFollowUpUrl(lead);
              const isWhatsAppOrigin = lead.leadOrigin === 'whatsapp';
              const orderCode = formatOrderCode(lead.id);

              return (
                <div key={lead.id} className={`p-4 sm:p-5 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'
                }`}>
                  <div
                    onClick={() => openDetailModal(lead)}
                    className="space-y-1 cursor-pointer flex-1"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      {orderCode && (
                        <span className={`font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md border ${
                          isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-800'
                        }`}>
                          {orderCode}
                        </span>
                      )}
                      <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {lead.clientName}
                      </h4>
                      {isWhatsAppOrigin ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                          Botão WhatsApp
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 border border-blue-500/30">
                          {lead.itemType === 'produto' ? 'Pedido Loja' : 'Proposta Formal'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {formatPhoneBR(lead.clientPhone)} • {lead.itemTitle} • <strong>{formatCurrency(lead.proposalValue || lead.itemPrice)}</strong>
                    </p>
                    {(lead.itemType === 'servico' || effectiveStoreType === 'servico') && (lead.preferredDate || lead.appointmentStatus) && (
                      <p className="text-[11px] font-medium text-purple-600 dark:text-purple-400">
                        Agendamento: {lead.preferredDate ? formatPreferredDatePtBr(lead.preferredDate) : 'A definir'}
                        {lead.preferredTime ? ` às ${lead.preferredTime}` : ''}
                        {lead.preferredPeriod ? ` (${formatPreferredPeriodLabel(lead.preferredPeriod)})` : ''}
                        {' • '}
                        {lead.appointmentStatus === 'confirmado'
                          ? 'Confirmado'
                          : lead.appointmentStatus === 'reagendado'
                          ? 'Reagendado'
                          : 'Aguardando confirmação'}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400">
                      Recebido em: {new Date(lead.createdAt).toLocaleString('pt-BR')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openDetailModal(lead)}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
                        isDark
                          ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5 text-blue-500" />
                      <span>Detalhes</span>
                    </button>

                    {(lead.itemType === 'servico' || effectiveStoreType === 'servico') && (
                      <>
                        <button
                          type="button"
                          disabled={readOnly || savingScheduleId === lead.id || lead.appointmentStatus === 'confirmado'}
                          title={readOnly ? DEMO_READONLY_TITLE : undefined}
                          onClick={() => {
                            if (readOnly) return;
                            handleConfirmAppointment(lead);
                          }}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold transition ${DEMO_DISABLED_BUTTON_CLASS}`}
                        >
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                          <span>{lead.appointmentStatus === 'confirmado' ? 'Confirmado' : 'Confirmar'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={readOnly}
                          title={readOnly ? DEMO_READONLY_TITLE : undefined}
                          onClick={() => {
                            if (readOnly) return;
                            openRescheduleModal(lead);
                          }}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                            isDark
                              ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-amber-500/40'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                          }`}
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          <span>Reagendar</span>
                        </button>
                      </>
                    )}

                    <select
                      disabled={readOnly}
                      title={readOnly ? DEMO_READONLY_TITLE : undefined}
                      value={lead.status}
                      onChange={(e) => {
                        if (readOnly) return;
                        onUpdateLeadStatus(lead.id, e.target.value as ProposalLead['status']);
                      }}
                      className={`text-xs px-2.5 py-1.5 rounded-xl border focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                        isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-800 border-slate-300'
                      }`}
                    >
                      {columns.map((c) => (
                        <option key={c.id} value={c.id}>{c.title}</option>
                      ))}
                      <option value="arquivado">Arquivado / Cancelado</option>
                    </select>

                    {readOnly ? (
                      <button
                        type="button"
                        disabled
                        title={DEMO_READONLY_TITLE}
                        className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-sm transition ${DEMO_DISABLED_BUTTON_CLASS}`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Atender WhatsApp</span>
                      </button>
                    ) : (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Atender WhatsApp</span>
                      </a>
                    )}

                    <button
                      type="button"
                      disabled={readOnly}
                      title={readOnly ? DEMO_READONLY_TITLE : 'Excluir Lead'}
                      onClick={() => {
                        if (readOnly) return;
                        setDeleteConfirmLead(lead);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${DEMO_DISABLED_BUTTON_CLASS} ${
                        isDark ? 'bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 border-slate-700' : 'bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border-slate-200'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal de Reagendamento de Serviço */}
      {rescheduleLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${
            isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className={`px-5 py-4 border-b flex items-center justify-between ${
              isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-slate-50'
            }`}>
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-500">
                  <CalendarClock className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold">Reagendar Atendimento</h4>
                  <p className="text-[11px] text-slate-400 truncate max-w-[240px]">
                    {rescheduleLead.clientName} • {rescheduleLead.itemTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRescheduleLead(null);
                  setRescheduleSuccessLead(null);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {rescheduleSuccessLead ? (
              <div className="p-5 space-y-4">
                <div className={`p-3.5 rounded-2xl border text-xs ${
                  isDark ? 'bg-emerald-950/30 border-emerald-700/40 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}>
                  <strong>Novo horário salvo no CRM!</strong>
                  <p className="mt-1">
                    Data: {formatPreferredDatePtBr(rescheduleSuccessLead.preferredDate)}
                    {rescheduleSuccessLead.preferredTime ? ` às ${rescheduleSuccessLead.preferredTime}` : ''} ({formatPreferredPeriodLabel(rescheduleSuccessLead.preferredPeriod)})
                  </p>
                </div>

                {rescheduleSuccessLead.clientPhone && (
                  <a
                    href={generateServiceAppointmentWhatsAppLink(rescheduleSuccessLead, activeStore, 'reagendado')}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md transition"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Avisar Cliente no WhatsApp</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRescheduleLead(null);
                    setRescheduleSuccessLead(null);
                  }}
                  className={`w-full py-2.5 rounded-xl text-xs font-semibold border transition ${
                    isDark ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                  }`}
                >
                  Fechar
                </button>
              </div>
            ) : (
              <form onSubmit={handleRescheduleSubmit} className="p-5 space-y-3.5">
                {rescheduleError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
                    {rescheduleError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nova Data *</label>
                    <input
                      type="date"
                      required
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className={`w-full text-xs px-3 py-2 rounded-xl border ${
                        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Período</label>
                    <select
                      value={reschedulePeriod}
                      onChange={(e) => setReschedulePeriod(e.target.value as any)}
                      className={`w-full text-xs px-3 py-2 rounded-xl border ${
                        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`}
                    >
                      <option value="manha">Manhã (08h às 12h)</option>
                      <option value="tarde">Tarde (13h às 18h)</option>
                      <option value="noite">Noite (18h às 21h)</option>
                      <option value="sabado">Sábado</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Horário Acertado</label>
                    <input
                      type="time"
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value)}
                      className={`w-full text-xs px-3 py-2 rounded-xl border ${
                        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Modalidade</label>
                    <select
                      value={rescheduleLocation}
                      onChange={(e) => setRescheduleLocation(e.target.value as any)}
                      className={`w-full text-xs px-3 py-2 rounded-xl border ${
                        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`}
                    >
                      <option value="estabelecimento">No Estabelecimento</option>
                      <option value="online">Atendimento Online</option>
                      <option value="domicilio">Domicílio do Cliente</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Motivo / Observação ao Cliente</label>
                  <textarea
                    rows={2}
                    placeholder="Ex: Horário das 14h disponível na sexta-feira..."
                    value={rescheduleNote}
                    onChange={(e) => setRescheduleNote(e.target.value)}
                    className={`w-full text-xs px-3 py-2 rounded-xl border resize-none ${
                      isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  />
                </div>

                {hasValidClientEmail(rescheduleLead) && (
                  <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rescheduleNotifyEmail}
                      onChange={(e) => setRescheduleNotifyEmail(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <span>Enviar e-mail automático de reagendamento para o cliente</span>
                  </label>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRescheduleLead(null)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                      isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingScheduleId === rescheduleLead.id}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-sm transition disabled:opacity-60"
                  >
                    {savingScheduleId === rescheduleLead.id ? 'Salvando...' : 'Salvar Reagendamento'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal de Detalhes Completos do Pedido / Lead, Histórico e Resposta Interna */}
      {activeDetailLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
          onClick={() => setDetailLead(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Detalhes do pedido ${formatOrderCode(activeDetailLead.id)}`}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl max-h-[92vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden my-auto ${
              isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {/* Header */}
            <div className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
              isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-100 bg-slate-50'
            }`}>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className={`inline-flex items-center gap-1 font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg border ${
                  isDark ? 'bg-slate-950 border-slate-700 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}>
                  <Hash className="h-3.5 w-3.5" />
                  {formatOrderCode(activeDetailLead.id).replace(/^#/, '')}
                </span>
                <div>
                  <h4 className="text-sm sm:text-base font-bold leading-tight">
                    Detalhes do {activeDetailLead.itemType === 'produto' ? 'Pedido' : 'Atendimento'}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Registrado em {new Date(activeDetailLead.createdAt).toLocaleString('pt-BR')}
                    {activeDetailLead.updatedAt && activeDetailLead.updatedAt !== activeDetailLead.createdAt
                      ? ` • Atualizado em ${new Date(activeDetailLead.updatedAt).toLocaleString('pt-BR')}`
                      : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailLead(null)}
                aria-label="Fechar detalhes do pedido"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body com Scroll */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Etapa Atual e Movimentação Rápida */}
              <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Etapa no CRM
                  </span>
                  <div className="text-xs font-bold text-blue-500">
                    {columns.find((c) => c.id === activeDetailLead.status)?.title ||
                      getOrderStageInfo(activeDetailLead.status, effectiveStoreType).statusLabel}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    disabled={readOnly}
                    aria-label="Alterar etapa do pedido"
                    title={readOnly ? DEMO_READONLY_TITLE : undefined}
                    value={activeDetailLead.status}
                    onChange={(e) => {
                      if (readOnly) return;
                      onUpdateLeadStatus(activeDetailLead.id, e.target.value as ProposalLead['status']);
                    }}
                    className={`text-xs px-3 py-1.5 rounded-xl border focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                      isDark ? 'bg-slate-900 text-slate-200 border-slate-700' : 'bg-white text-slate-800 border-slate-300'
                    }`}
                  >
                    {columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                    <option value="arquivado">Arquivado / Cancelado</option>
                  </select>

                  {activeDetailLead.clientPhone && (
                    readOnly ? (
                      <button
                        type="button"
                        disabled
                        title={DEMO_READONLY_TITLE}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-sm transition ${DEMO_DISABLED_BUTTON_CLASS}`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Atender no WhatsApp</span>
                      </button>
                    ) : (
                      <a
                        href={getWhatsAppFollowUpUrl(activeDetailLead)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Atender no WhatsApp</span>
                      </a>
                    )
                  )}
                </div>
              </div>

              {/* Dados do Cliente */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
                  isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'
                }`}>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <User className="h-3 w-3" /> Cliente
                  </span>
                  <p className="text-sm font-bold">{activeDetailLead.clientName}</p>
                  <p className="text-xs flex items-center gap-1.5 text-emerald-500 font-semibold">
                    <Phone className="h-3.5 w-3.5" />
                    <span>{formatPhoneBR(activeDetailLead.clientPhone) || 'Não informado'}</span>
                  </p>
                  <p className="text-xs flex items-center gap-1.5 text-slate-400">
                    <Mail className="h-3.5 w-3.5" />
                    <span>
                      {hasValidClientEmail(activeDetailLead)
                        ? activeDetailLead.clientEmail
                        : 'E-mail não informado'}
                    </span>
                  </p>
                </div>

                {/* Entrega / Retirada & Pagamento */}
                <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
                  isDark ? 'bg-slate-950/50 border-slate-800' : 'bg-white border-slate-200'
                }`}>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> Entrega & Pagamento
                  </span>
                  <p className="text-xs font-bold">
                    {activeDetailLead.orderType === 'entrega'
                      ? 'Entrega em Domicílio'
                      : activeDetailLead.orderType === 'retirada'
                      ? 'Retirada no Balcão'
                      : activeDetailLead.itemType === 'servico'
                      ? formatServiceLocationLabel(activeDetailLead.serviceLocationType)
                      : 'Atendimento Direto'}
                  </p>
                  {activeDetailLead.deliveryAddress && (
                    <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Endereço: {activeDetailLead.deliveryAddress}
                    </p>
                  )}
                  <p className="text-xs">
                    Pagamento:{' '}
                    <strong>
                      {formatPaymentMethodLabel(activeDetailLead.paymentMethod, activeDetailLead.orderType)}
                    </strong>
                    {activeDetailLead.changeFor ? ` (Troco para ${activeDetailLead.changeFor})` : ''}
                  </p>
                </div>
              </div>

              {/* Itens do Pedido & Valor Total */}
              <div className={`p-4 rounded-2xl border space-y-3 ${
                isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Itens e Detalhes Completos
                  </span>
                  <span className="text-sm font-extrabold text-emerald-500">
                    Total: {formatCurrency(activeDetailLead.proposalValue || activeDetailLead.itemPrice)}
                  </span>
                </div>

                {activeDetailLead.cartItems && activeDetailLead.cartItems.length > 0 ? (
                  <div className="space-y-1.5">
                    {activeDetailLead.cartItems.map((ci, idx) => (
                      <div
                        key={`${ci.itemId}-${idx}`}
                        className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div>
                          <span className="font-bold">
                            {ci.quantity}x {ci.title || activeDetailLead.itemTitle}
                          </span>
                          <span className="text-[11px] text-slate-400 ml-1.5">
                            ({formatCurrency(ci.unitPrice)}/un.)
                          </span>
                          {ci.notes && (
                            <p className="text-[11px] text-slate-400 mt-0.5">Obs. item: {ci.notes}</p>
                          )}
                        </div>
                        <span className="font-bold tabular-nums shrink-0">
                          {formatCurrency(ci.unitPrice * ci.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs font-semibold">
                    {activeDetailLead.quantity && activeDetailLead.quantity > 1
                      ? `${activeDetailLead.quantity}x `
                      : ''}
                    {activeDetailLead.itemTitle}
                  </div>
                )}

                {activeDetailLead.clientMessage && (
                  <div className={`p-3 rounded-xl border text-xs whitespace-pre-line leading-relaxed ${
                    isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
                  }`}>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Observação / Mensagem Completa
                    </span>
                    {activeDetailLead.clientMessage}
                  </div>
                )}
              </div>

              {/* Histórico de Status e Anotações Internas */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-blue-500" />
                    <span>Histórico de Status & Atendimento</span>
                  </span>
                  {loadingDetail && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Loader2 className="h-3 w-3 animate-spin" /> Carregando histórico...
                    </span>
                  )}
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  <div className={`p-2.5 rounded-xl border text-xs ${
                    isDark ? 'bg-slate-950/50 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                      <span className="font-bold uppercase">Pedido / Contato Registrado</span>
                      <span>{new Date(activeDetailLead.createdAt).toLocaleString('pt-BR')}</span>
                    </div>
                    <p>
                      Etapa atual:{' '}
                      <strong>
                        {columns.find((c) => c.id === activeDetailLead.status)?.title ||
                          getOrderStageInfo(activeDetailLead.status, effectiveStoreType).statusLabel}
                      </strong>
                    </p>
                  </div>

                  {detailMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-2.5 rounded-xl border text-xs ${
                        msg.channel === 'nota_interna'
                          ? isDark
                            ? 'bg-amber-950/20 border-amber-700/40 text-amber-100'
                            : 'bg-amber-50 border-amber-200 text-amber-950'
                          : isDark
                          ? 'bg-slate-950/70 border-slate-800 text-slate-200'
                          : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] opacity-75 mb-1">
                        <span className="font-bold uppercase">
                          {msg.channel === 'nota_interna'
                            ? 'Anotação interna'
                            : msg.channel === 'email'
                            ? 'E-mail'
                            : msg.channel === 'whatsapp_log'
                            ? 'WhatsApp'
                            : 'Sistema'}{' '}
                          • {msg.senderName}
                        </span>
                        <span>{new Date(msg.createdAt).toLocaleString('pt-BR')}</span>
                      </div>
                      <p className="whitespace-pre-line leading-relaxed">{msg.content}</p>
                    </div>
                  ))}
                </div>

                {/* Formulário de Resposta Interna / E-mail */}
                <form
                  onSubmit={(e) => {
                    if (readOnly) {
                      e.preventDefault();
                      return;
                    }
                    handleSaveDetailNote(e);
                  }}
                  className={`p-3.5 rounded-2xl border space-y-2.5 ${
                    isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                  } ${readOnly ? 'opacity-60' : ''}`}
                >
                  <fieldset disabled={readOnly} className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold">
                      Registrar anotação interna ou responder cliente
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNoteChannel('nota_interna')}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                          noteChannel === 'nota_interna'
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : isDark
                            ? 'bg-slate-900 border-slate-700 text-slate-300'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        Anotação interna
                      </button>
                      {hasValidClientEmail(activeDetailLead) && (
                        <button
                          type="button"
                          onClick={() => setNoteChannel('email')}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                            noteChannel === 'email'
                              ? 'bg-blue-600 text-white border-blue-500'
                              : isDark
                              ? 'bg-slate-900 border-slate-700 text-slate-300'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          Enviar por E-mail
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder={
                      noteChannel === 'email'
                        ? 'Escreva a resposta que será enviada para o e-mail do cliente...'
                        : 'Ex: Cliente confirmou retirada para 12h30 sem cebola...'
                    }
                    className={`w-full text-xs px-3 py-2 rounded-xl border resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                      isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  />

                  {noteFeedback && (
                    <div className={`text-[11px] font-semibold ${
                      noteFeedback.type === 'success' ? 'text-emerald-500' : 'text-rose-500'
                    }`}>
                      {noteFeedback.text}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400">
                      {noteChannel === 'nota_interna'
                        ? 'Visível apenas para a equipe no CRM.'
                        : `Será enviado para ${activeDetailLead.clientEmail}.`}
                    </span>
                    <button
                      type="submit"
                      disabled={savingNote || !noteContent.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold transition"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {savingNote
                          ? 'Salvando...'
                          : noteChannel === 'email'
                          ? 'Enviar E-mail'
                          : 'Salvar Anotação'}
                      </span>
                    </button>
                  </div>
                  </fieldset>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal In-App de Confirmação de Exclusão */}
      {deleteConfirmLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
          onClick={() => setDeleteConfirmLead(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar exclusão do registro"
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-3xl border p-5 shadow-2xl space-y-4 ${
              isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-500 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold">
                  Excluir pedido {formatOrderCode(deleteConfirmLead.id)}?
                </h4>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Tem certeza que deseja excluir o registro de <strong>{deleteConfirmLead.clientName}</strong>? Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmLead(null)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                  isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteLead(deleteConfirmLead.id);
                  if (detailLead?.id === deleteConfirmLead.id) {
                    setDetailLead(null);
                  }
                  setDeleteConfirmLead(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
