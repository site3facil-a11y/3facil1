import React, { useState } from 'react';
import { AppointmentStatus, ProposalLead, ServiceScheduleUpdatePayload, StoreProfile } from '../../types/store';
import {
  formatCurrency,
  formatPaymentMethodLabel,
  formatPreferredDatePtBr,
  formatPreferredPeriodLabel,
  formatServiceLocationLabel,
  generateServiceAppointmentWhatsAppLink,
} from '../../utils/formatters';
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
  Home, 
  ShoppingBag, 
  Wrench, 
  MapPin, 
  Phone, 
  CreditCard, 
  Search, 
  Kanban, 
  List, 
  Sparkles,
  Archive,
  ChevronRight,
  X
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
}) => {
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('todos');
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

  // Filtra por termo de busca
  const filteredLeads = leads.filter((lead) => {
    const q = searchTerm.toLowerCase();
    const matchSearch =
      lead.clientName.toLowerCase().includes(q) ||
      lead.clientPhone.toLowerCase().includes(q) ||
      lead.itemTitle.toLowerCase().includes(q) ||
      (lead.clientMessage || '').toLowerCase().includes(q);

    if (!matchSearch) return false;
    if (viewMode === 'list' && selectedStatusFilter !== 'todos') {
      return lead.status === selectedStatusFilter;
    }
    return true;
  });

  // Métricas do Funil
  const totalValueInFunnel = filteredLeads.reduce(
    (acc, l) => acc + (l.proposalValue || l.itemPrice || 0),
    0
  );
  const closedCount = filteredLeads.filter((l) => l.status === 'fechado').length;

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
          <div className="relative flex-1 md:w-56">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por cliente, tel ou item..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`w-full pl-9 pr-3 py-1.5 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            />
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

      {/* Mini Resumo de Métricas do Funil */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Total no CRM</span>
          <p className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{filteredLeads.length}</p>
        </div>
        <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-500">Ganhos / Concluídos</span>
          <p className="text-lg font-bold text-emerald-500">{closedCount}</p>
        </div>
        <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-500">Valor em Negociação</span>
          <p className={`text-lg font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {formatCurrency(totalValueInFunnel)}
          </p>
        </div>
        <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-purple-500">Conversão de Vendas</span>
          <p className="text-lg font-bold text-purple-500">
            {filteredLeads.length > 0 ? `${Math.round((closedCount / filteredLeads.length) * 100)}%` : '0%'}
          </p>
        </div>
      </div>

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

            return (
              <div
                key={column.id}
                className={`rounded-3xl border flex flex-col h-full min-h-[420px] transition shadow-sm ${
                  isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50/80 border-slate-200'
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

                      return (
                        <div
                          key={lead.id}
                          className={`p-4 rounded-2xl border transition shadow-sm hover:shadow-md space-y-3 relative group ${
                            isDark 
                              ? 'bg-slate-950 border-slate-800 hover:border-slate-700' 
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {/* Top: Origem e Data */}
                          <div className="flex items-center justify-between gap-1.5">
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
                                {lead.clientPhone}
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
                                  ? formatPaymentMethodLabel(lead.paymentMethod)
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
                                  disabled={savingScheduleId === lead.id || lead.appointmentStatus === 'confirmado'}
                                  onClick={() => handleConfirmAppointment(lead)}
                                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold transition ${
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
                                  disabled={savingScheduleId === lead.id}
                                  onClick={() => openRescheduleModal(lead)}
                                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold border transition ${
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

                          {/* Ações Rápidas: WhatsApp e Mudança de Etapa */}
                          <div className="pt-1 flex items-center justify-between gap-1.5 border-t border-slate-100 dark:border-slate-800/80">
                            {/* Chamar no WhatsApp */}
                            {lead.clientPhone ? (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex-1 flex items-center justify-center space-x-1.5 py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shadow-sm transition active:scale-95"
                                title="Conversar no WhatsApp com mensagem de status"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>Chamar</span>
                              </a>
                            ) : (
                              <span className="text-[10px] text-slate-400">Sem telefone</span>
                            )}

                            {/* Voltar Etapa */}
                            {colIdx > 0 && (
                              <button
                                type="button"
                                onClick={() => handleMoveStep(lead, 'prev')}
                                className={`p-1.5 rounded-xl border transition ${
                                  isDark ? 'bg-slate-900 hover:bg-slate-800 text-slate-400 border-slate-800' : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
                                }`}
                                title="Recuar etapa"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" />
                              </button>
                            )}

                            {/* Avançar Etapa */}
                            {colIdx < columns.length - 1 ? (
                              <button
                                type="button"
                                onClick={() => handleMoveStep(lead, 'next')}
                                className={`p-1.5 rounded-xl border transition ${
                                  isDark ? 'bg-slate-900 hover:bg-blue-600 hover:text-white text-slate-300 border-slate-800' : 'bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 border-slate-200'
                                }`}
                                title={`Avançar para: ${columns[colIdx + 1]?.title}`}
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <span className="p-1 text-emerald-500" title="Finalizado com Sucesso">
                                <CheckCircle2 className="h-4 w-4" />
                              </span>
                            )}

                            {/* Excluir Lead */}
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Excluir o lead de "${lead.clientName}"?`)) {
                                  onDeleteLead(lead.id);
                                }
                              }}
                              className={`p-1.5 rounded-xl border transition ${
                                isDark ? 'bg-slate-900 hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 border-slate-800' : 'bg-slate-100 hover:bg-rose-50 text-slate-400 hover:text-rose-600 border-slate-200'
                              }`}
                              title="Excluir Lead"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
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

              return (
                <div key={lead.id} className={`p-4 sm:p-5 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'
                }`}>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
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
                      {lead.clientPhone} • {lead.itemTitle} • <strong>{formatCurrency(lead.proposalValue || lead.itemPrice)}</strong>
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
                    {(lead.itemType === 'servico' || effectiveStoreType === 'servico') && (
                      <>
                        <button
                          type="button"
                          disabled={savingScheduleId === lead.id || lead.appointmentStatus === 'confirmado'}
                          onClick={() => handleConfirmAppointment(lead)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold transition"
                        >
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                          <span>{lead.appointmentStatus === 'confirmado' ? 'Confirmado' : 'Confirmar'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openRescheduleModal(lead)}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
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
                      value={lead.status}
                      onChange={(e) => onUpdateLeadStatus(lead.id, e.target.value as ProposalLead['status'])}
                      className={`text-xs px-2.5 py-1.5 rounded-xl border focus:outline-none ${
                        isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-800 border-slate-300'
                      }`}
                    >
                      {columns.map((c) => (
                        <option key={c.id} value={c.id}>{c.title}</option>
                      ))}
                      <option value="arquivado">Arquivado / Cancelado</option>
                    </select>

                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Excluir este lead?')) {
                          onDeleteLead(lead.id);
                        }
                      }}
                      className={`p-1.5 rounded-xl border transition ${
                        isDark ? 'bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border-slate-700' : 'bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border-slate-200'
                      }`}
                      title="Excluir"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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
    </div>
  );
};
