import { StoreItem, StoreProfile, ProposalLead } from '../types/store';

export const formatCurrency = (value: number | undefined | null): string => {
  if (value === undefined || value === null || isNaN(value)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  }).format(value);
};

export const formatNumber = (value: number | undefined | null): string => {
  if (value === undefined || value === null || isNaN(value)) return '0';
  return new Intl.NumberFormat('pt-BR').format(value);
};

export const getRawOrderCode = (leadId?: string | null): string => {
  if (!leadId || typeof leadId !== 'string') return '';
  return leadId.trim().replace(/^#/, '').replace(/^lead-/i, '').slice(0, 6).toUpperCase();
};

export const formatOrderCode = (leadId?: string | null): string => {
  const raw = getRawOrderCode(leadId);
  return raw ? `#${raw}` : '';
};

export const formatPhoneBR = (rawPhone?: string | null): string => {
  if (!rawPhone || typeof rawPhone !== 'string') return '';
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return rawPhone.trim();
  const local =
    digits.startsWith('55') && (digits.length === 12 || digits.length === 13)
      ? digits.slice(2)
      : digits;

  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return rawPhone.trim();
};

export interface OrderStageStep {
  key: 'novo' | 'em_contato' | 'fechado';
  label: string;
  description: string;
}

export const getOrderStageTimeline = (storeType?: string): OrderStageStep[] => {
  if (storeType === 'produto') {
    return [
      { key: 'novo', label: 'Pedido Recebido', description: 'Recebemos seu pedido e estamos conferindo os itens.' },
      { key: 'em_contato', label: 'Em Preparo / Rota', description: 'Seu pedido está sendo separado ou saiu para entrega.' },
      { key: 'fechado', label: 'Concluído', description: 'Pedido entregue ou retirado com sucesso.' },
    ];
  }
  if (storeType === 'servico') {
    return [
      { key: 'novo', label: 'Solicitação Recebida', description: 'Recebemos seu pedido de atendimento.' },
      { key: 'em_contato', label: 'Agendamento / Em Análise', description: 'Estamos alinhando horário e detalhes com você.' },
      { key: 'fechado', label: 'Concluído', description: 'Serviço finalizado.' },
    ];
  }
  return [
    { key: 'novo', label: 'Recebido', description: 'Sua solicitação foi registrada na loja.' },
    { key: 'em_contato', label: 'Em Atendimento', description: 'A equipe está atendendo sua solicitação.' },
    { key: 'fechado', label: 'Concluído', description: 'Atendimento finalizado.' },
  ];
};

export const getOrderStageInfo = (status?: string, storeType?: string) => {
  const stages = getOrderStageTimeline(storeType);
  const s = (status || 'novo').toLowerCase();
  if (s === 'cancelado' || s === 'perdido') {
    return {
      stageIndex: -1,
      isCancelled: true,
      statusLabel: s === 'cancelado' ? 'Cancelado' : 'Encerrado',
      stages,
    };
  }
  if (s === 'fechado' || s === 'atendido' || s === 'aprovado') {
    return {
      stageIndex: 2,
      isCancelled: false,
      statusLabel: stages[2].label,
      stages,
    };
  }
  if (s === 'em_contato' || s === 'em_atendimento' || s === 'proposta_enviada') {
    return {
      stageIndex: 1,
      isCancelled: false,
      statusLabel: stages[1].label,
      stages,
    };
  }
  return {
    stageIndex: 0,
    isCancelled: false,
    statusLabel: stages[0].label,
    stages,
  };
};

// Faz o parsing de valores em reais digitados pelo usuário (ex: "2.500", "1.500,00", "50000")
export const parseCurrencyInput = (input: string | number): number => {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return 0;
    return Number(input.toFixed(2));
  }
  if (!input || typeof input !== 'string') return 0;

  let clean = input.replace(/[^\d.,]/g, '').trim();
  if (!clean) return 0;

  const hasDot = clean.includes('.');
  const hasComma = clean.includes(',');

  if (hasDot && hasComma) {
    if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else {
      clean = clean.replace(/,/g, '');
    }
  } else if (hasComma) {
    const lastComma = clean.lastIndexOf(',');
    clean = `${clean.slice(0, lastComma).replace(/,/g, '')}.${clean.slice(lastComma + 1)}`;
  } else if (hasDot) {
    const dotCount = (clean.match(/\./g) || []).length;
    if (dotCount > 1 || /^\d{1,3}(\.\d{3})+$/.test(clean)) {
      clean = clean.replace(/\./g, '');
    }
  }

  const num = parseFloat(clean);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Number(num.toFixed(2));
};

// Formata valores por extenso / abreviados (ex: "1.5 milhão de reais", "250 mil reais")
export const formatCurrencyExtended = (value: number | undefined | null): string => {
  if (!value || isNaN(value) || value === 0) return '';
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${millions.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} milhão(ões) de reais`;
  }
  if (value >= 1_000) {
    const thousands = value / 1_000;
    return `${thousands.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil reais`;
  }
  return formatCurrency(value);
};

// Imagem padrão fallback para itens cadastrados sem imagem
export const getDefaultImageForItem = (type?: string): string => {
  switch (type) {
    case 'veiculo':
      return '/uploads/demo/photo-1549399542-7e3f8b79c341.jpg';
    case 'produto':
      return '/uploads/demo/photo-1526738549149-8e07eca6c147.jpg';
    case 'servico':
      return '/uploads/demo/photo-1507003211169-0a1dd7228f2d.jpg';
    case 'imovel':
    default:
      return '/uploads/demo/photo-1560518883-ce09059eeffa.jpg';
  }
};

// Normaliza URLs antigas ou absolutas da plataforma para caminhos relativos resilientes
export const normalizeImageUrl = (url?: string): string => {
  if (!url || typeof url !== 'string') return '';
  let clean = url.trim();
  // Se contiver https://www.3facil.com/uploads/ ou http://3facil.com/uploads/
  if (/^https?:\/\/(www\.)?3facil\.com\/uploads\//i.test(clean)) {
    clean = clean.replace(/^https?:\/\/(www\.)?3facil\.com\/uploads\//i, '/uploads/');
  }
  return clean;
};

// Higieniza e garante URLs válidas para imagens e banners
export const sanitizeImageUrl = (url?: string, type?: string): string => {
  if (!url || typeof url !== 'string' || !url.trim()) {
    return getDefaultImageForItem(type);
  }
  return normalizeImageUrl(url);
};

// Gera o link do WhatsApp para o cliente iniciar uma conversa direta
export const generateWhatsAppLink = (
  rawPhone: string,
  item: StoreItem,
  store: StoreProfile
): string => {
  const cleanPhone = rawPhone.replace(/\D/g, '');
  const finalPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.3facil.com';
  const itemUrl = `${origin}/${store.slug}?item=${item.id}`;
  const refCode = ('sku' in item && item.sku) ? item.sku : `#${item.id.slice(0, 8)}`;

  let itemDetails = '';
  if (item.itemType === 'veiculo') {
    itemDetails = `🚗 Veículo: *${item.title}*\n📅 Ano: ${item.yearFab}/${item.yearModel} | 🛣️ KM: ${formatNumber(item.mileage)} km\n💰 Valor: *${formatCurrency(item.price)}*\n🔖 Ref: ${refCode}`;
  } else if (item.itemType === 'imovel') {
    itemDetails = `🏡 Imóvel: *${item.title}*\n📍 Localização: ${item.neighborhood}, ${item.city}\n📐 Área: ${item.areaUtil} m² | 🛏️ ${item.bedrooms} quartos\n💰 Valor: *${formatCurrency(item.price)}* (${item.transactionType === 'venda' ? 'Venda' : 'Locação'})\n🔖 Ref: ${refCode}`;
  } else if (item.itemType === 'produto') {
    const promo = item.promotionalPrice ? ` (Promoção: ${formatCurrency(item.promotionalPrice)})` : '';
    itemDetails = `🛍️ Produto: *${item.title}*\n💰 Valor: *${formatCurrency(item.price)}*${promo}\n📦 Ref: ${refCode}`;
  } else if (item.itemType === 'servico') {
    const priceText = item.priceType === 'sob_consulta' ? 'Sob Consulta' : formatCurrency(item.price);
    itemDetails = `💼 Serviço: *${item.title}*\n⏱️ Prazo estimado: ${item.estimatedDuration || 'A combinar'}\n💰 Investimento: *${priceText}*\n🔖 Ref: ${refCode}`;
  }

  const message = `Olá, *${store.name}*!\n\nVi o anúncio no 3fácil e tenho grande interesse no seguinte item:\n\n${itemDetails}\n\n🔗 *Link do anúncio:* ${itemUrl}\n\nPodemos conversar sobre disponibilidade e condições?`;

  return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
};

// Gera o link do WhatsApp com o nome e telefone do cliente identificados (após captura do lead)
export const generateWhatsAppLeadLink = (
  rawPhone: string,
  clientName: string,
  clientPhone: string,
  item: StoreItem | null,
  store: StoreProfile
): string => {
  const cleanPhone = rawPhone.replace(/\D/g, '');
  const finalPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;

  let greeting = `Olá, *${store.name}*! Meu nome é *${clientName.trim()}*`;
  if (clientPhone.trim()) {
    greeting += ` (${clientPhone.trim()})`;
  }
  greeting += `.\n\n`;

  if (item) {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.3facil.com';
    const itemUrl = `${origin}/${store.slug}?item=${item.id}`;
    const refCode = ('sku' in item && item.sku) ? item.sku : `#${item.id.slice(0, 8)}`;

    let itemDetails = '';
    if (item.itemType === 'veiculo') {
      itemDetails = `🚗 Veículo: *${item.title}*\n📅 Ano: ${item.yearFab}/${item.yearModel} | 🛣️ KM: ${formatNumber(item.mileage)} km\n💰 Valor: *${formatCurrency(item.price)}*\n🔖 Ref: ${refCode}`;
    } else if (item.itemType === 'imovel') {
      itemDetails = `🏡 Imóvel: *${item.title}*\n📍 Localização: ${item.neighborhood}, ${item.city}\n📐 Área: ${item.areaUtil} m² | 🛏️ ${item.bedrooms} qtos\n💰 Valor: *${formatCurrency(item.price)}* (${item.transactionType === 'venda' ? 'Venda' : 'Locação'})\n🔖 Ref: ${refCode}`;
    } else if (item.itemType === 'produto') {
      const promo = item.promotionalPrice ? ` (Promoção: ${formatCurrency(item.promotionalPrice)})` : '';
      itemDetails = `🛍️ Produto: *${item.title}*\n💰 Valor: *${formatCurrency(item.price)}*${promo}\n📦 Ref: ${refCode}`;
    } else if (item.itemType === 'servico') {
      const priceText = item.priceType === 'sob_consulta' ? 'Sob Consulta' : formatCurrency(item.price);
      itemDetails = `💼 Serviço: *${item.title}*\n⏱️ Prazo estimado: ${item.estimatedDuration || 'A combinar'}\n💰 Investimento: *${priceText}*\n🔖 Ref: ${refCode}`;
    }
    const message = `${greeting}Tenho interesse no seguinte item:\n\n${itemDetails}\n\n🔗 *Link do anúncio:* ${itemUrl}\n\nPoderia me passar mais informações e condições?`;
    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
  }

  const message = `${greeting}Estava navegando na sua vitrine online e gostaria de falar com um atendente.`;
  return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
};

// Gera o texto formatado para a proposta formal de compra/orçamento/reserva/pedido
export const generateProposalPlainText = (
  store: StoreProfile,
  proposal: ProposalLead
): string => {
  const paymentLabels: Record<string, string> = {
    pix: 'PIX (Chave da Loja / QR Code)',
    cartao_entrega: 'Cartão na Entrega / Retirada (Maquininha)',
    dinheiro_entrega: 'Dinheiro na Entrega / Retirada',
    a_vista: 'À Vista (PIX / Transferência / TED)',
    financiamento: 'Financiamento Bancário / Carta de Crédito',
    parcelado: 'Parcelamento Direto / Cartão de Crédito',
    cartao_credito: 'Cartão de Crédito',
    faturamento_pj: 'Faturamento para Empresa (PJ)',
    troca_veiculo: 'Veículo Usado na Troca + Diferença',
    troca_imovel: 'Imóvel na Troca (Permuta)',
    outro: 'Outras Condições',
  };

  const formattedPayment = paymentLabels[proposal.paymentMethod] || proposal.paymentMethod;
  const proposalValText = proposal.proposalValue ? formatCurrency(proposal.proposalValue) : formatCurrency(proposal.itemPrice);

  const isProduct = proposal.itemType === 'produto';
  const isService = proposal.itemType === 'servico';
  const isVehicle = proposal.itemType === 'veiculo';
  const isRealEstate = proposal.itemType === 'imovel';

  const docTitle = isProduct
    ? 'PEDIDO DE COMPRA'
    : isService
    ? 'SOLICITAÇÃO DE AGENDAMENTO DE SERVIÇO'
    : isVehicle
    ? 'PROPOSTA DE COMPRA DE VEÍCULO'
    : isRealEstate
    ? 'PROPOSTA DE AQUISIÇÃO / AGENDAMENTO IMOBILIÁRIO'
    : 'PROPOSTA FORMAL DE COMPRA';

  let orderSpecificSection = '';
  if (isProduct) {
    const deliveryLabel = proposal.orderType === 'retirada' ? 'Retirada no Local / Balcão da Loja' : 'Entrega no Endereço (Delivery)';
    orderSpecificSection = `
MODALIDADE DE ENTREGA:
-----------------------------------------------------
Tipo de Atendimento: ${deliveryLabel}
${proposal.orderType === 'entrega' ? `Endereço para Entrega: ${proposal.deliveryAddress || 'A combinar'}\n` : ''}${proposal.changeFor ? `Necessidade de Troco: Troco para ${proposal.changeFor}\n` : ''}Quantidade Solicitada: ${proposal.quantity || 1} un.
Valor Unitário: ${formatCurrency(proposal.itemPrice)}
`;
  } else if (isVehicle) {
    orderSpecificSection = `
DADOS ESPECÍFICOS DO VEÍCULO:
-----------------------------------------------------
${proposal.downPayment ? `Valor de Entrada Pretendido: ${formatCurrency(proposal.downPayment)}\n` : ''}${proposal.testDriveRequested ? `Test Drive Agendado: Sim (${proposal.preferredDate ? `Data: ${proposal.preferredDate}` : 'A definir'} - Período: ${proposal.preferredPeriod ? proposal.preferredPeriod.toUpperCase() : 'A combinar'})\n` : ''}${proposal.tradeDetails ? `Veículo Usado na Troca: ${proposal.tradeDetails}\n` : ''}`;
  } else if (isRealEstate) {
    const objLabel = proposal.visitType === 'agendar_visita' ? 'Agendamento de Visita Presencial' : proposal.visitType === 'alugar' ? 'Proposta de Locação' : 'Proposta de Aquisição';
    orderSpecificSection = `
DADOS DO ATENDIMENTO IMOBILIÁRIO:
-----------------------------------------------------
Objetivo Principal: ${objLabel}
${proposal.preferredDate ? `Data Sugerida para Visita: ${proposal.preferredDate} (${proposal.preferredPeriod ? proposal.preferredPeriod.toUpperCase() : 'A combinar'})\n` : ''}${proposal.useFgts ? `Uso de Recursos do FGTS: Sim, pretendo utilizar FGTS\n` : ''}`;
  } else if (isService) {
    const locLabel = formatServiceLocationLabel(proposal.serviceLocationType);
    const dateLabel = formatPreferredDatePtBr(proposal.preferredDate) || 'A combinar';
    const timePart = proposal.preferredTime ? ` às ${proposal.preferredTime}` : '';
    const periodLabel = proposal.preferredPeriod ? ` (${formatPreferredPeriodLabel(proposal.preferredPeriod)})` : '';
    orderSpecificSection = `
DADOS DO AGENDAMENTO:
-----------------------------------------------------
Data Pretendida: ${dateLabel}${timePart}${periodLabel}
Local de Atendimento: ${locLabel}
`;
  }

  return `=====================================================
${docTitle}
=====================================================
Loja Destinatária: ${store.name}
Data: ${new Date(proposal.createdAt).toLocaleDateString('pt-BR')} às ${new Date(proposal.createdAt).toLocaleTimeString('pt-BR')}

DADOS DO CLIENTE / SOLICITANTE:
-----------------------------------------------------
Nome: ${proposal.clientName}
E-mail: ${proposal.clientEmail}
Telefone / WhatsApp: ${proposal.clientPhone}

ITEM SELECIONADO:
-----------------------------------------------------
Item: ${proposal.itemTitle}
Tipo de Negócio: ${proposal.itemType.toUpperCase()}
Valor Anunciado: ${formatCurrency(proposal.itemPrice)}
${orderSpecificSection}
CONDIÇÕES DE PAGAMENTO:
-----------------------------------------------------
Valor Total ${isProduct ? 'do Pedido' : 'Estimado / Ofertado'}: ${proposalValText}
Forma de Pagamento: ${formattedPayment}
${proposal.tradeDetails ? `Detalhes do bem na troca: ${proposal.tradeDetails}\n` : ''}
${isProduct ? 'Instruções / Observações do Pedido:' : 'Mensagem / Observações do Cliente:'}
"${proposal.clientMessage || (isProduct ? 'Pedido gerado via vitrine online.' : 'Interesse no item anunciado.')}"

=====================================================
Registro gerado via vitrine online ${store.name}.
=====================================================`;
};

// Gera link mailto para abrir direto no aplicativo de e-mail do cliente
export const generateMailtoLink = (
  store: StoreProfile,
  proposal: ProposalLead
): string => {
  const isProduct = proposal.itemType === 'produto';
  const isService = proposal.itemType === 'servico';
  const prefix = isProduct
    ? '[NOVO PEDIDO]'
    : isService
    ? '[AGENDAMENTO DE SERVIÇO]'
    : '[PROPOSTA DE COMPRA]';

  const subject = `${prefix} ${proposal.itemTitle} - ${proposal.clientName}`;
  const body = generateProposalPlainText(store, proposal);
  return `mailto:${store.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};

// Link do WhatsApp com a proposta ou pedido completo já formatado
export const generateProposalWhatsAppLink = (
  proposal: ProposalLead,
  store: StoreProfile
): string => {
  const cleanPhone = store.whatsapp.replace(/\D/g, '');
  const finalPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;

  const paymentLabels: Record<string, string> = {
    pix: 'PIX (Chave da Loja)',
    cartao_entrega: 'Cartão na Entrega / Retirada (Maquininha)',
    dinheiro_entrega: 'Dinheiro na Entrega / Retirada',
    a_vista: 'À Vista (PIX / Transferência)',
    financiamento: 'Financiamento Bancário',
    parcelado: 'Parcelado / Cartão',
    cartao_credito: 'Cartão de Crédito',
    faturamento_pj: 'Faturamento PJ',
    troca_veiculo: 'Veículo na Troca',
    troca_imovel: 'Imóvel na Troca',
    outro: 'Outro',
  };

  const formattedPayment = paymentLabels[proposal.paymentMethod] || proposal.paymentMethod;
  const isProduct = proposal.itemType === 'produto';
  const isService = proposal.itemType === 'servico';

  if (isProduct) {
    const deliveryLabel = proposal.orderType === 'retirada' ? '🏬 *Retirada no Local / Balcão*' : '🚚 *Entrega no Endereço (Delivery)*';
    const totalVal = proposal.proposalValue ? formatCurrency(proposal.proposalValue) : formatCurrency(proposal.itemPrice);

    let msg = `🛍️ *NOVO PEDIDO DE COMPRA* 🛍️\n\n` +
      `*Loja:* ${store.name}\n` +
      `*Cliente:* ${proposal.clientName}\n` +
      `*WhatsApp:* ${proposal.clientPhone}\n` +
      `*E-mail:* ${proposal.clientEmail}\n\n` +
      `*Produto:* ${proposal.itemTitle}\n` +
      `*Quantidade:* ${proposal.quantity || 1} un.\n` +
      `*Valor Total:* *${totalVal}*\n\n` +
      `*Modalidade:* ${deliveryLabel}\n`;

    if (proposal.orderType === 'entrega' && proposal.deliveryAddress) {
      msg += `*Endereço de Entrega:* ${proposal.deliveryAddress}\n`;
    }

    msg += `*Forma de Pagamento:* ${formattedPayment}\n`;

    if (proposal.changeFor) {
      msg += `*Troco para:* ${proposal.changeFor}\n`;
    }

    if (proposal.clientMessage) {
      msg += `\n*Observações:* ${proposal.clientMessage}`;
    }

    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`;
  }

  const isVehicle = proposal.itemType === 'veiculo';
  const isRealEstate = proposal.itemType === 'imovel';

  if (isVehicle) {
    let msg = `🚗 *PROPOSTA DE VEÍCULO* 🚗\n\n` +
      `*Concessionária:* ${store.name}\n` +
      `*Cliente:* ${proposal.clientName} (${proposal.clientPhone})\n` +
      `*E-mail:* ${proposal.clientEmail}\n\n` +
      `*Veículo de Interesse:* ${proposal.itemTitle}\n` +
      `*Valor Anunciado:* ${formatCurrency(proposal.itemPrice)}\n`;

    if (proposal.proposalValue && proposal.proposalValue !== proposal.itemPrice) {
      msg += `*Proposta / Valor Ofertado:* *${formatCurrency(proposal.proposalValue)}*\n`;
    }

    msg += `*Forma de Pagamento:* ${formattedPayment}\n`;

    if (proposal.downPayment && proposal.downPayment > 0) {
      msg += `*Entrada Pretendida:* ${formatCurrency(proposal.downPayment)}\n`;
    }

    if (proposal.tradeDetails) {
      msg += `*Veículo na Troca:* ${proposal.tradeDetails}\n`;
    }

    if (proposal.testDriveRequested) {
      msg += `*Desejo Agendar Test Drive:* Sim (${proposal.preferredDate || 'Data a combinar'} - ${proposal.preferredPeriod ? proposal.preferredPeriod.toUpperCase() : 'Manhã/Tarde'})\n`;
    }

    if (proposal.clientMessage) {
      msg += `\n*Mensagem / Dúvida:* ${proposal.clientMessage}`;
    }

    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`;
  }

  if (isRealEstate) {
    const isVisit = proposal.visitType === 'agendar_visita';
    const headerTitle = isVisit ? '🏡 *AGENDAMENTO DE VISITA IMOBILIÁRIA* 🏡' : '🏠 *PROPOSTA DE AQUISIÇÃO / LOCAÇÃO* 🏠';

    let msg = `${headerTitle}\n\n` +
      `*Imobiliária/Corretor:* ${store.name}\n` +
      `*Cliente:* ${proposal.clientName} (${proposal.clientPhone})\n` +
      `*E-mail:* ${proposal.clientEmail}\n\n` +
      `*Imóvel:* ${proposal.itemTitle}\n` +
      `*Valor de Referência:* ${formatCurrency(proposal.itemPrice)}\n`;

    if (isVisit) {
      msg += `*Agendamento de Visita Presencial:* Sim\n` +
        `*Data Desejada:* ${proposal.preferredDate || 'A combinar'} (${proposal.preferredPeriod ? proposal.preferredPeriod.toUpperCase() : 'Período flexível'})\n`;
    } else {
      if (proposal.proposalValue) {
        msg += `*Proposta Apresentada:* *${formatCurrency(proposal.proposalValue)}*\n`;
      }
      msg += `*Forma de Pagamento:* ${formattedPayment}\n`;
      if (proposal.useFgts) {
        msg += `*Utilização do FGTS:* Sim, pretendo usar FGTS na entrada\n`;
      }
    }

    if (proposal.tradeDetails) {
      msg += `*Imóvel na Permuta:* ${proposal.tradeDetails}\n`;
    }

    if (proposal.clientMessage) {
      msg += `\n*Observações do Cliente:* ${proposal.clientMessage}`;
    }

    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`;
  }

  if (isService) {
    const locLabel = formatServiceLocationLabel(proposal.serviceLocationType);
    const totalVal = proposal.proposalValue ? formatCurrency(proposal.proposalValue) : formatCurrency(proposal.itemPrice);
    const dateLabel = formatPreferredDatePtBr(proposal.preferredDate) || 'A combinar';
    const timePart = proposal.preferredTime ? ` às ${proposal.preferredTime}` : '';
    const periodPart = proposal.preferredPeriod ? ` (${formatPreferredPeriodLabel(proposal.preferredPeriod)})` : '';

    let msg = `📅 *SOLICITAÇÃO DE AGENDAMENTO* 📅\n\n` +
      `*Empresa / Profissional:* ${store.name}\n` +
      `*Cliente:* ${proposal.clientName} (${proposal.clientPhone})\n` +
      (proposal.clientEmail && !proposal.clientEmail.endsWith('@cliente.3facil.com') ? `*E-mail:* ${proposal.clientEmail}\n` : '') +
      `\n*Serviço:* ${proposal.itemTitle}\n` +
      `*Valor:* *${totalVal}*\n` +
      `*Data Desejada:* *${dateLabel}${timePart}*${periodPart}\n` +
      `*Modalidade / Local:* ${locLabel}\n` +
      `*Forma de Pagamento:* ${formattedPayment}\n`;

    if (proposal.clientMessage) {
      msg += `\n*Observações:* ${proposal.clientMessage}`;
    }

    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`;
  }

  const header = '*PROPOSTA FORMAL DE COMPRA*';

  const message = `${header}\n\n` +
    `*Loja:* ${store.name}\n` +
    `*Cliente:* ${proposal.clientName} (${proposal.clientPhone})\n` +
    `*E-mail:* ${proposal.clientEmail}\n\n` +
    `*Item:* ${proposal.itemTitle}\n` +
    `*Valor Anunciado:* ${formatCurrency(proposal.itemPrice)}\n` +
    (proposal.proposalValue ? `*Valor Ofertado/Total:* ${formatCurrency(proposal.proposalValue)}\n` : '') +
    `*Forma de Pagto:* ${formattedPayment}\n` +
    (proposal.tradeDetails ? `*Troca:* ${proposal.tradeDetails}\n` : '') +
    `\n*Mensagem:* ${proposal.clientMessage || 'Olá, tenho interesse neste item e gostaria de mais informações.'}`;

  return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
};

// Gera link do WhatsApp para dúvidas gerais na loja
export const generateGeneralWhatsAppLink = (
  store: StoreProfile
): string => {
  const cleanPhone = (store.whatsapp || store.phone || '').replace(/\D/g, '');
  const finalPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
  const message = `Olá, *${store.name}*!\n\nAcesse sua vitrine virtual e gostaria de tirar algumas dúvidas sobre seus produtos/serviços/locações. Poderia me atender?`;
  return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
};

export interface CartOrderWhatsAppData {
  orderId?: string;
  items: Array<{
    title: string;
    quantity: number;
    unitPrice: number;
    notes?: string;
  }>;
  totalAmount: number;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  orderType: 'entrega' | 'retirada';
  deliveryAddress?: string;
  paymentMethod: ProposalLead['paymentMethod'];
  changeFor?: string | number;
  customerNotes?: string;
}

const CART_PAYMENT_LABELS: Record<string, string> = {
  pix: 'PIX',
  cartao_entrega: 'Cartão na Entrega / Retirada',
  dinheiro_entrega: 'Dinheiro na Entrega / Retirada',
  cartao_credito: 'Cartão de Crédito Online',
  a_vista: 'Transferência Bancária / À Vista',
  outro: 'A Combinar',
};

export const formatPaymentMethodLabel = (method?: string, orderType?: 'entrega' | 'retirada'): string => {
  if (!method) return orderType === 'retirada' ? 'A Combinar na Retirada' : 'A Combinar';
  if (method === 'outro' && orderType === 'retirada') return 'A Combinar na Retirada';
  return CART_PAYMENT_LABELS[method] || method;
};

export const formatCartOrderCrmMessage = (order: CartOrderWhatsAppData): string => {
  const itemsLines = order.items.map((it) => {
    const lineTotal = formatCurrency(it.unitPrice * it.quantity);
    const notePart = it.notes?.trim() ? ` (Obs: ${it.notes.trim()})` : '';
    return `- ${it.quantity}x ${it.title} (${formatCurrency(it.unitPrice)}/un.) = ${lineTotal}${notePart}`;
  });

  const deliveryText =
    order.orderType === 'retirada'
      ? 'Retirada na loja'
      : `Entrega: ${order.deliveryAddress?.trim() || 'A combinar'}`;

  const paymentText = formatPaymentMethodLabel(order.paymentMethod, order.orderType);
  const changeText =
    order.paymentMethod === 'dinheiro_entrega' && order.changeFor
      ? ` (Troco para ${order.changeFor})`
      : '';

  const parts = [
    'ITENS DO PEDIDO:',
    ...itemsLines,
    `Total: ${formatCurrency(order.totalAmount)}`,
    `Recebimento: ${deliveryText}`,
    `Pagamento: ${paymentText}${changeText}`,
  ];

  if (order.customerNotes?.trim()) {
    parts.push(`Observações do cliente: ${order.customerNotes.trim()}`);
  }

  return parts.join('\n').slice(0, 2000);
};

export const formatCartOrderWhatsAppMessage = (
  store: StoreProfile,
  order: CartOrderWhatsAppData
): string => {
  const orderRef = order.orderId ? ` #${order.orderId.replace(/^lead-/i, '').slice(0, 6).toUpperCase()}` : '';
  const itemsText = order.items
    .map((it) => {
      const lineSubtotal = formatCurrency(it.unitPrice * it.quantity);
      const base = `• ${it.quantity}x *${it.title}* — ${lineSubtotal} (${formatCurrency(it.unitPrice)}/un.)`;
      return it.notes?.trim() ? `${base}\n  _Obs:_ ${it.notes.trim()}` : base;
    })
    .join('\n');

  const deliveryLabel =
    order.orderType === 'retirada'
      ? '🏬 Retirada no local / balcão'
      : '🚚 Entrega no endereço';

  const paymentLabel = formatPaymentMethodLabel(order.paymentMethod, order.orderType);

  let msg = `🛒 *NOVO PEDIDO${orderRef} — ${store.name}*\n\n`;
  msg += `*Cliente:* ${order.clientName.trim()}\n`;
  msg += `*WhatsApp:* ${formatPhoneBR(order.clientPhone.trim())}\n`;
  if (order.clientEmail?.trim() && !order.clientEmail.endsWith('@cliente.3facil.com')) {
    msg += `*E-mail:* ${order.clientEmail.trim()}\n`;
  }
  msg += `\n*Itens do Pedido:*\n${itemsText}\n\n`;
  msg += `*Total do Pedido:* *${formatCurrency(order.totalAmount)}*\n\n`;
  msg += `*Modalidade:* ${deliveryLabel}\n`;
  if (order.orderType === 'entrega' && order.deliveryAddress?.trim()) {
    msg += `*Endereço:* ${order.deliveryAddress.trim()}\n`;
  }
  msg += `*Forma de Pagamento:* ${paymentLabel}\n`;
  if (order.paymentMethod === 'dinheiro_entrega' && order.changeFor) {
    msg += `*Troco para:* ${order.changeFor}\n`;
  }
  if (order.customerNotes?.trim()) {
    msg += `\n*Observações:* ${order.customerNotes.trim()}`;
  }

  return msg;
};

export const generateCartWhatsAppLink = (
  store: StoreProfile,
  order: CartOrderWhatsAppData
): string => {
  const cleanPhone = (store.whatsapp || store.phone || '').replace(/\D/g, '');
  if (cleanPhone.length < 10) return '';
  const finalPhone = cleanPhone.startsWith('55') && cleanPhone.length >= 12 ? cleanPhone : `55${cleanPhone}`;
  const message = formatCartOrderWhatsAppMessage(store, order);
  return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
};

export const formatPreferredDatePtBr = (dateStr?: string): string => {
  if (!dateStr) return '';
  const clean = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return clean;
};

export const formatPreferredPeriodLabel = (period?: string): string => {
  switch (period) {
    case 'manha':
      return 'Manhã (08h às 12h)';
    case 'tarde':
      return 'Tarde (13h às 18h)';
    case 'noite':
      return 'Noite (18h às 21h)';
    case 'sabado':
      return 'Sábado';
    default:
      return period || 'A combinar';
  }
};

export const formatServiceLocationLabel = (loc?: string): string => {
  switch (loc) {
    case 'online':
      return 'Atendimento Online (Videochamada)';
    case 'domicilio':
      return 'No Endereço do Cliente (Domicílio)';
    case 'estabelecimento':
    default:
      return 'No Estabelecimento / Escritório';
  }
};

export const generateServiceAppointmentWhatsAppLink = (
  lead: ProposalLead,
  store: StoreProfile,
  action: 'confirmado' | 'reagendado' | 'pendente' = 'confirmado'
): string => {
  const cleanPhone = (lead.clientPhone || '').replace(/\D/g, '');
  if (cleanPhone.length < 10) return '';
  const finalPhone = cleanPhone.startsWith('55') && cleanPhone.length >= 12 ? cleanPhone : `55${cleanPhone}`;

  const dateText = formatPreferredDatePtBr(lead.preferredDate) || 'Data a combinar';
  const timeText = lead.preferredTime ? ` às *${lead.preferredTime}*` : '';
  const periodText = lead.preferredPeriod ? ` (${formatPreferredPeriodLabel(lead.preferredPeriod)})` : '';
  const locationText = formatServiceLocationLabel(lead.serviceLocationType);

  let msg = '';
  if (action === 'reagendado') {
    msg =
      `📅 *REAGENDAMENTO DE ATENDIMENTO — ${store.name}*\n\n` +
      `Olá, *${lead.clientName}*! Tudo bem?\n` +
      `Ajustamos o horário do seu atendimento de *${lead.itemTitle}*:\n\n` +
      `*Nova Data:* *${dateText}*${timeText}${periodText}\n` +
      `*Modalidade:* ${locationText}\n` +
      (lead.appointmentNote ? `\n*Observação:* ${lead.appointmentNote}\n` : '') +
      `\nEssa nova data e horário ficam bons para você?`;
  } else if (action === 'confirmado') {
    msg =
      `✅ *AGENDAMENTO CONFIRMADO — ${store.name}*\n\n` +
      `Olá, *${lead.clientName}*! Seu agendamento foi confirmado com sucesso:\n\n` +
      `*Serviço:* ${lead.itemTitle}\n` +
      `*Data e Horário:* *${dateText}*${timeText}${periodText}\n` +
      `*Modalidade:* ${locationText}\n` +
      (lead.appointmentNote ? `\n*Informações:* ${lead.appointmentNote}\n` : '') +
      `\nQualquer imprevisto ou necessidade de ajuste, é só responder por aqui!`;
  } else {
    msg =
      `Olá, *${lead.clientName}*! Recebemos sua solicitação de agendamento para *${lead.itemTitle}* (${dateText}${lead.preferredTime ? ` às ${lead.preferredTime}` : ''}) na *${store.name}*. Podemos confirmar esse horário com você?`;
  }

  return `https://wa.me/${finalPhone}?text=${encodeURIComponent(msg)}`;
};


