export type FriendlyErrorContext = 'save_item' | 'delete_item' | 'upload' | 'generic';

export interface ValidationIssueLike {
  path?: Array<string | number | symbol>;
  field?: string;
  code?: string;
  message?: string;
  expected?: unknown;
  received?: unknown;
}

const FIELD_LABELS_PT: Record<string, string> = {
  storeId: 'loja',
  title: 'título do anúncio',
  itemType: 'tipo do anúncio',
  price: 'preço',
  promotionalPrice: 'preço promocional',
  description: 'descrição',
  images: 'fotos',
  featured: 'destaque',
  status: 'status do anúncio',
  brand: 'marca',
  model: 'modelo',
  version: 'versão',
  yearFab: 'ano de fabricação',
  yearModel: 'ano do modelo',
  mileage: 'quilometragem',
  fuel: 'combustível',
  transmission: 'câmbio',
  color: 'cor',
  plateEnd: 'final da placa',
  fipePrice: 'preço FIPE',
  accessories: 'opcionais e acessórios',
  propertyType: 'tipo do imóvel',
  transactionType: 'tipo de negócio',
  areaUtil: 'área útil',
  areaTotal: 'área total',
  bedrooms: 'quartos',
  suites: 'suítes',
  bathrooms: 'banheiros',
  garageSpots: 'vagas de garagem',
  condoFee: 'valor do condomínio',
  iptu: 'IPTU',
  neighborhood: 'bairro',
  city: 'cidade',
  state: 'estado',
  address: 'endereço',
  amenities: 'comodidades',
  sku: 'código (SKU)',
  category: 'categoria',
  stockQuantity: 'quantidade em estoque',
  inStock: 'disponibilidade em estoque',
  condition: 'condição do produto',
  priceType: 'tipo de preço',
  estimatedDuration: 'prazo estimado',
  includedItems: 'itens inclusos',
};

const CONTEXT_FALLBACK_PT: Record<FriendlyErrorContext, string> = {
  save_item:
    'Não foi possível salvar o anúncio agora. Confira os dados preenchidos e tente novamente. Suas informações foram mantidas.',
  delete_item: 'Não foi possível excluir o anúncio agora. Tente novamente em instantes.',
  upload: 'Não foi possível enviar a foto agora. Tente novamente em instantes.',
  generic: 'Não foi possível concluir a ação agora. Confira os dados e tente novamente.',
};

const TECHNICAL_ERROR_PATTERNS: RegExp[] = [
  /invalid[\s_-]*(input|option|enum|type|value|string|number|literal)/i,
  /\bexpected\b.*\breceived\b/i,
  /\breceived\s+(null|undefined|nan|string|number|boolean|object|array)\b/i,
  /\btoo[\s_-]*(small|big)\b/i,
  /\b(zod|zoderror|validationerror|typeerror|referenceerror|syntaxerror)\b/i,
  /\b(null|undefined|nan)\b/i,
  /\b(failed to fetch|networkerror|load failed|fetch failed|aborterror)\b/i,
  /\b(econnrefused|econnreset|enotfound|etimedout|socket hang up)\b/i,
  /\b(postgres|postgresql|sqlite|sqlstate|syntax error at|violates .* constraint|not-null constraint)\b/i,
  /\b(internal server error|bad gateway|gateway timeout|service unavailable)\b/i,
  /\b(storeid|itemtype|pricetype|estimatedduration|includeditems|promotionalprice|stockquantity)\b/i,
  /\bhttp\s*[45]\d{2}\b/i,
  /\bstack\s*:/i,
  /at\s+[a-zA-Z0-9_$.]+\s+\(/,
  /\bunrecognized_keys\b/i,
  /\bcustom_error\b/i,
];

export function getFriendlyFieldLabel(field?: string | number | symbol): string {
  if (field === undefined || field === null) return '';
  const key = String(field).split('.')[0].trim();
  if (!key) return '';
  return FIELD_LABELS_PT[key] || '';
}

export function isTechnicalOrEnglishError(message?: string | null): boolean {
  if (!message) return false;
  const trimmed = message.trim();
  if (!trimmed) return false;
  return TECHNICAL_ERROR_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function translateZodIssueToPtBr(issue: ValidationIssueLike): string {
  const rawField =
    issue.field ||
    (Array.isArray(issue.path) && issue.path.length > 0 ? String(issue.path[0]) : '');
  const label = getFriendlyFieldLabel(rawField);
  const rawMsg = typeof issue.message === 'string' ? issue.message.trim() : '';

  // Se a mensagem já está em português limpo e sem termos técnicos, reutiliza
  if (rawMsg && !isTechnicalOrEnglishError(rawMsg)) {
    return rawMsg;
  }

  // Casos específicos por campo
  if (rawField === 'itemType') {
    return 'Não foi possível identificar o tipo do anúncio. Reabra o formulário e tente novamente.';
  }
  if (rawField === 'storeId') {
    return 'Não foi possível identificar a loja deste anúncio. Atualize a página e tente novamente.';
  }
  if (rawField === 'title') {
    if (issue.code === 'too_big') {
      return 'O título do anúncio está muito longo. Use até 200 caracteres.';
    }
    return 'Falta preencher o título do anúncio (mínimo de 2 letras).';
  }
  if (rawField === 'price') {
    return 'Informe um preço válido para o anúncio (não pode ser negativo).';
  }
  if (rawField === 'promotionalPrice') {
    return 'Informe um preço promocional válido.';
  }
  if (rawField === 'priceType') {
    return 'Escolha uma opção válida em tipo de preço.';
  }
  if (rawField === 'category') {
    return 'Verifique o campo categoria e tente novamente.';
  }
  if (rawField === 'estimatedDuration') {
    return 'Verifique o prazo estimado informado (máximo de 100 caracteres).';
  }
  if (rawField === 'description') {
    return 'A descrição está muito longa ou inválida. Revise o texto e tente novamente.';
  }
  if (rawField === 'images') {
    return 'Verifique as fotos adicionadas ao anúncio e tente novamente.';
  }
  if (rawField === 'status') {
    return 'O status selecionado para o anúncio é inválido. Tente novamente.';
  }
  if (rawField === 'yearFab' || rawField === 'yearModel') {
    return `Informe um ${label} válido (entre 1900 e 2100).`;
  }
  if (rawField === 'mileage' || rawField === 'areaUtil' || rawField === 'areaTotal') {
    return `Informe um valor válido para ${label}.`;
  }
  if (
    rawField === 'bedrooms' ||
    rawField === 'suites' ||
    rawField === 'bathrooms' ||
    rawField === 'garageSpots' ||
    rawField === 'stockQuantity'
  ) {
    return `Informe um número inteiro válido para ${label}.`;
  }

  if (label) {
    return `Revise o campo ${label} e tente novamente.`;
  }

  return 'Confira os dados preenchidos e tente novamente.';
}

export function sanitizeUserErrorMessage(
  rawMessage: unknown,
  options: {
    status?: number;
    context?: FriendlyErrorContext;
    details?: ValidationIssueLike[];
  } = {}
): string {
  const context = options.context || 'generic';
  const status = options.status;
  const fallback = CONTEXT_FALLBACK_PT[context];
  const rawStr = typeof rawMessage === 'string' ? rawMessage.trim() : '';

  // Erro de rede / offline / timeout
  if (
    status === 0 ||
    /\b(failed to fetch|networkerror|load failed|fetch failed|econnrefused|enotfound|etimedout|aborterror)\b/i.test(
      rawStr
    )
  ) {
    return 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente. Seus dados foram mantidos.';
  }

  if (status === 401) {
    return 'Sua sessão expirou. Entre novamente na sua conta e tente de novo.';
  }

  if (status === 403) {
    if (rawStr && !isTechnicalOrEnglishError(rawStr)) {
      return rawStr;
    }
    return 'Você não tem permissão para realizar esta ação nesta loja.';
  }

  if (status === 413) {
    return 'O arquivo enviado é muito grande. Tente reduzir o tamanho ou enviar menos fotos.';
  }

  if (status === 429) {
    if (rawStr && !isTechnicalOrEnglishError(rawStr)) {
      return rawStr;
    }
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }

  if (status && status >= 500) {
    return 'O servidor está temporariamente indisponível. Aguarde alguns instantes e tente novamente. Seus dados foram mantidos.';
  }

  // Se vieram detalhes estruturados de validação, traduz cada um para português simples
  if (Array.isArray(options.details) && options.details.length > 0) {
    const translated = Array.from(
      new Set(
        options.details
          .map((detail) => translateZodIssueToPtBr(detail))
          .filter((msg) => Boolean(msg && msg.trim()))
      )
    );
    if (translated.length > 0) {
      return translated.join(' ');
    }
  }

  if (!rawStr) {
    return fallback;
  }

  if (isTechnicalOrEnglishError(rawStr)) {
    return fallback;
  }

  return rawStr;
}
