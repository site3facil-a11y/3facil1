import React from 'react';
import { 
  Sparkles, 
  ArrowRight, 
  CheckCircle2, 
  Car, 
  Home, 
  ShoppingBag, 
  Briefcase, 
  MessageCircle, 
  Mail, 
  Smartphone, 
  Monitor,
  ShieldCheck, 
  QrCode, 
  ExternalLink,
  ChevronRight,
  Palette
} from 'lucide-react';
import { useStoreContext } from '../../context/StoreContext';
import { StoreType } from '../../types/store';
import { TechStackAndGovernance } from './TechStackAndGovernance';
import { BrandLogo } from '../common/BrandLogo';

interface LandingPageViewProps {
  onOpenRegister: () => void;
  onOpenRegisterWithType?: (type: StoreType) => void;
  onOpenLogin: () => void;
  onSelectStoreAndGoToPublic: (storeId: string) => void;
  onSelectStoreAndGoToAdmin: (storeId: string) => void;
  onGoToMasterAdmin: () => void;
  onOpenDemoAdmin?: (storeId?: string) => void;
}

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  onOpenRegister,
  onOpenRegisterWithType,
  onOpenLogin,
  onSelectStoreAndGoToPublic,
  onSelectStoreAndGoToAdmin,
  onGoToMasterAdmin,
  onOpenDemoAdmin,
}) => {
  const { stores, items, theme, currentUser } = useStoreContext();
  const isDark = theme === 'dark';

  // Lojas de demonstração oficiais de cada um dos 4 segmentos (carregadas via /api/public/bootstrap)
  const demoVeiculo = stores.find((s) => s.id === 'store-veiculos')
    || stores.find((s) => s.type === 'veiculo');

  const demoImovel = stores.find((s) => s.id === 'store-imoveis')
    || stores.find((s) => s.id === 'c4d1fabe-9fd4-55ab-a98a-1919deaf773d')
    || stores.find((s) => s.type === 'imovel');

  const demoProduto = stores.find((s) => s.id === 'store-produtos')
    || stores.find((s) => s.type === 'produto');

  const demoServico = stores.find((s) => s.id === 'store-servicos')
    || stores.find((s) => s.type === 'servico');

  const getStoreItemsCount = (storeId: string) => {
    return items.filter((i) => i.storeId === storeId).length;
  };

  const nicheCards = [
    {
      type: 'veiculo' as StoreType,
      title: 'Concessionárias & Revendas',
      tag: 'Automotivo',
      headline: 'Venda carros, motos e seminovos com ficha técnica completa',
      features: [
        'Propostas organizadas no quadro de etapas',
        'Ficha com KM, Ano, Câmbio e Combustível',
        'Filtros por marcas, valores e carroceria',
        'Simulação e proposta rápida no WhatsApp'
      ],
      icon: Car,
      accentColor: 'text-red-500',
      badgeBg: 'bg-red-500/10 text-red-400 border-red-500/20',
      borderHover: 'hover:border-red-500/50',
      store: demoVeiculo,
    },
    {
      type: 'imovel' as StoreType,
      title: 'Imobiliárias & Corretores',
      tag: 'Imóveis',
      headline: 'Apresente casas, apartamentos e terrenos para venda e locação',
      features: [
        'Metragem útil (m²), quartos e suítes',
        'Localização detalhada por bairro e cidade',
        'Filtro por Venda vs. Aluguel Mensal',
        'Formulário formal de proposta de compra'
      ],
      icon: Home,
      accentColor: 'text-emerald-500',
      badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      borderHover: 'hover:border-emerald-500/50',
      store: demoImovel,
    },
    {
      type: 'produto' as StoreType,
      title: 'Lojas & Catálogo de Varejo',
      tag: 'Produtos',
      headline: 'Catálogo digital com preço promocional, variações e fotos',
      features: [
        'Preço de/por com desconto automático',
        'Controle de código SKU e estoque',
        'Galeria de fotos em alta definição',
        'Fechamento direto no WhatsApp do vendedor'
      ],
      icon: ShoppingBag,
      accentColor: 'text-blue-500',
      badgeBg: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      borderHover: 'hover:border-blue-500/50',
      store: demoProduto,
    },
    {
      type: 'servico' as StoreType,
      title: 'Prestadores de Serviços',
      tag: 'Serviços',
      headline: 'Apresente seus pacotes, escopos de trabalho e orçamentos',
      features: [
        'Opção de Preço Fixo ou Sob Consulta',
        'Lista de entregáveis e diferenciais inclusos',
        'Estimativa de prazo de execução',
        'Captação de leads qualificados por e-mail'
      ],
      icon: Briefcase,
      accentColor: 'text-purple-500',
      badgeBg: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
      borderHover: 'hover:border-purple-500/50',
      store: demoServico,
    },
  ];

  return (
    <div className="space-y-14 sm:space-y-16 pb-8 animate-in fade-in duration-300">
      
      {/* 1. HERO SECTION */}
      <section className="relative pt-6 sm:pt-12 text-center max-w-4xl mx-auto px-4">
        
        {/* Badge Flutuante */}
        <div className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border bg-gradient-to-r from-emerald-500/10 via-blue-500/10 to-purple-500/10 border-emerald-500/30 text-xs font-semibold mb-6 shadow-sm ${
          isDark ? 'text-emerald-400' : 'text-emerald-700'
        }`}>
          <Sparkles className="h-3.5 w-3.5" />
          <span>Degustação de 3 meses grátis • Sem cartão de crédito</span>
        </div>

        {/* Título Principal */}
        <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-tight sm:leading-none mb-6">
          A Vitrine Digital Perfeita para o <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">Seu Negócio</span>
        </h1>

        {/* Subtítulo */}
        <p className={`text-sm sm:text-lg max-w-2xl mx-auto mb-6 sm:mb-8 leading-relaxed ${
          isDark ? 'text-slate-300' : 'text-slate-600'
        }`}>
          Crie catálogos modernos e especializados para <strong>Veículos</strong>, <strong>Imóveis</strong>, <strong>Produtos</strong> e <strong>Serviços</strong>. Receba pedidos e propostas estruturadas direto no WhatsApp e no seu E-mail.
        </p>

        {/* Destaque da Degustação de 3 Meses */}
        <div className={`max-w-2xl mx-auto mb-8 sm:mb-10 p-4 sm:p-5 rounded-3xl border text-left flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm ${
          isDark
            ? 'bg-gradient-to-r from-emerald-950/50 via-slate-900 to-blue-950/40 border-emerald-500/30'
            : 'bg-gradient-to-r from-emerald-50 via-white to-blue-50 border-emerald-200'
        }`}>
          <div className="flex items-center gap-3.5">
            <div className={`p-2 rounded-2xl border shrink-0 ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-emerald-100 shadow-sm'
            }`}>
              <BrandLogo className="h-10 w-10" alt="3facil.com" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-sm sm:text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  3 meses grátis para testar
                </span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                  isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                }`}>
                  Sem cartão de crédito
                </span>
              </div>
              <p className={`text-xs sm:text-sm mt-1 leading-snug ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Após a degustação, você decide se quer continuar por <strong>R$ 30,00/mês</strong> — sem comissão e sem cobrança automática.
              </p>
            </div>
          </div>

          <div className={`shrink-0 text-left sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 w-full sm:w-auto ${
            isDark ? 'border-slate-800' : 'border-emerald-200/70'
          }`}>
            <span className={`text-xs font-extrabold tracking-tight block ${isDark ? 'text-blue-400' : 'text-blue-700'}`}>
              3facil.com
            </span>
            <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Sua vitrine online
            </span>
          </div>
        </div>

        {/* Botões de Ação Principal (Cadastro & Login) */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 max-w-md mx-auto">
          <button
            onClick={onOpenRegister}
            className="w-full sm:w-auto py-3.5 px-8 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-sm sm:text-base font-bold shadow-xl shadow-blue-600/30 transition flex items-center justify-center space-x-2.5"
          >
            <span>Testar 3 Meses Grátis</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenLogin}
            className={`w-full sm:w-auto py-3.5 px-6 rounded-2xl border text-sm sm:text-base font-semibold transition active:scale-95 flex items-center justify-center space-x-2 ${
              isDark 
                ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700' 
                : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-sm'
            }`}
          >
            <span>Já sou Cadastrado (Login)</span>
          </button>
        </div>

        {/* Mini Garantias */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span>3 meses grátis sem cartão</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span>Sem comissão sobre suas vendas</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span>Depois R$ 30,00/mês sem cobrança automática</span>
          </div>
        </div>
      </section>

      {/* 2. DEMONSTRAÇÕES DOS 4 NICHOS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">
            4 Modelos Especializados com Fichas Técnicas Sob Medida
          </h2>
          <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Cada segmento possui campos específicos, geradores de propostas inteligentes e layout otimizado para conversão no celular e computador.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {nicheCards.map((niche, idx) => {
            const Icon = niche.icon;
            return (
              <div
                key={idx}
                className={`p-6 sm:p-7 rounded-3xl border transition duration-200 flex flex-col justify-between ${
                  isDark 
                    ? `bg-slate-900/90 border-slate-800 ${niche.borderHover} hover:bg-slate-900` 
                    : `bg-white border-slate-200 ${niche.borderHover} shadow-sm hover:shadow-md`
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center space-x-3">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-100'
                      }`}>
                        <Icon className={`h-5 w-5 ${niche.accentColor}`} />
                      </div>
                      <div>
                        <h3 className="font-bold text-base sm:text-lg">{niche.title}</h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${niche.badgeBg}`}>
                            {niche.tag}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                              isDark
                                ? 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            Demonstração
                          </span>
                        </div>
                      </div>
                    </div>

                    {niche.store && (
                      <span className={`text-xs px-2.5 py-1 rounded-xl font-mono font-medium ${
                        isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {getStoreItemsCount(niche.store.id)} {getStoreItemsCount(niche.store.id) === 1 ? 'item' : 'itens'} no catálogo
                      </span>
                    )}
                  </div>

                  <p className={`text-xs sm:text-sm mb-5 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {niche.headline}
                  </p>

                  <div className="space-y-2 mb-6">
                    {niche.features.map((feat, fIdx) => (
                      <div key={fIdx} className="flex items-center space-x-2 text-xs">
                        <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${niche.accentColor}`} />
                        <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Botões de Ação da Vitrine */}
                <div className={`pt-4 border-t flex flex-col sm:flex-row items-center gap-2 ${
                  isDark ? 'border-slate-800' : 'border-slate-100'
                }`}>
                  {niche.store && (
                    <button
                      onClick={() => onSelectStoreAndGoToPublic(niche.store.id)}
                      className="w-full sm:flex-1 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition active:scale-95 flex items-center justify-center space-x-1.5"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Ver Demo ({niche.store.name})</span>
                    </button>
                  )}

                  <button
                    onClick={() => onOpenRegisterWithType ? onOpenRegisterWithType(niche.type) : onOpenRegister()}
                    className={`w-full sm:w-auto py-2.5 px-3 rounded-xl border text-xs font-semibold transition flex items-center justify-center space-x-1 ${
                      isDark ? 'bg-emerald-600/15 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-500/30' : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border-emerald-200'
                    }`}
                  >
                    <span>Criar {niche.tag}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  {niche.store &&
                    currentUser &&
                    (currentUser.role === 'superadmin' ||
                      (currentUser.role === 'lojista' && currentUser.storeId === niche.store.id)) ? (
                      <button
                        onClick={() => onSelectStoreAndGoToAdmin(niche.store!.id)}
                        className={`w-full sm:w-auto py-2.5 px-3 rounded-xl border text-xs font-medium transition ${
                          isDark
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                        }`}
                      >
                        Gerenciar
                      </button>
                    ) : (
                      niche.store &&
                      onOpenDemoAdmin && (
                        <button
                          type="button"
                          data-testid={`open-demo-admin-${niche.type}`}
                          onClick={() => onOpenDemoAdmin(niche.store!.id)}
                          className={`w-full sm:w-auto py-2.5 px-3 rounded-xl border text-xs font-medium transition ${
                            isDark
                              ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-amber-500/30'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                          }`}
                        >
                          Ver Painel Demo
                        </button>
                      )
                    )}
                </div>

              </div>
            );
          })}
        </div>
      </section>

      {/* 2.5. FAIXA DISCRETA: APLICATIVO DO LOJISTA (ANDROID, WINDOWS E IPHONE PWA) */}
      <section
        data-testid="merchant-app-band"
        aria-labelledby="merchant-app-band-title"
        className="max-w-7xl mx-auto px-4 sm:px-6"
      >
        <div
          className={`rounded-3xl border p-6 sm:p-7 flex flex-col gap-5 transition-colors ${
            isDark
              ? 'bg-slate-900/90 border-slate-800'
              : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
            <div
              className={`w-fit p-2.5 rounded-2xl border shrink-0 ${
                isDark
                  ? 'bg-slate-950 border-slate-800'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <BrandLogo className="h-10 w-10" alt="Aplicativo 3facil.com" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  id="merchant-app-band-title"
                  className={`text-lg sm:text-xl font-bold tracking-tight ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  Aplicativo do lojista
                </h2>
                <div className="flex items-center gap-1" aria-hidden="true">
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="h-2 w-2 rounded-full bg-blue-500" />
                  <span className="h-2 w-2 rounded-full bg-purple-500" />
                </div>
              </div>

              <p
                className={`text-sm mt-1.5 leading-relaxed max-w-2xl ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                A proposta nova chega no seu celular, mesmo com o aplicativo fechado. Gerencie sua loja, seus anúncios e seus clientes de onde estiver.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <a
                href="https://site3facil-a11y.github.io/3facil-download/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto shrink-0 min-h-[48px] py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 text-center"
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>Baixar aplicativo Android</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" />
              </a>

              <a
                href="https://apps.microsoft.com/detail/9pg05hwjhngg"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto shrink-0 min-h-[48px] py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 text-center"
              >
                <Monitor className="h-4 w-4 shrink-0" />
                <span>Baixar aplicativo Windows</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" />
              </a>

              <a
                href="/painel"
                className="w-full sm:w-auto shrink-0 min-h-[48px] py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 text-center"
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>Usar no iPhone (PWA)</span>
              </a>
            </div>

            <p
              className={`text-xs leading-snug ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              iPhone: no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.
            </p>
          </div>
        </div>
      </section>

      {/* 2.6. FAIXA DISCRETA: APLICATIVO GRATUITO EM DIA */}
      <section
        data-testid="em-dia-app-band"
        aria-labelledby="em-dia-app-band-title"
        className="max-w-7xl mx-auto px-4 sm:px-6"
      >
        <div
          className={`rounded-3xl border p-6 sm:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-5 transition-colors ${
            isDark
              ? 'bg-slate-900/90 border-slate-800'
              : 'bg-white border-slate-200 shadow-sm'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
            <div
              className={`w-fit p-2.5 rounded-2xl border shrink-0 ${
                isDark
                  ? 'bg-slate-950 border-slate-800'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <img
                src="/icons/em-dia-icon.png"
                alt="Aplicativo Em Dia"
                draggable={false}
                className="h-10 w-10 rounded-xl object-cover shrink-0 select-none"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  id="em-dia-app-band-title"
                  className={`text-lg sm:text-xl font-bold tracking-tight ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  Em Dia
                </h2>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                    isDark
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  Aplicativo gratuito da 3facil
                </span>
              </div>

              <p
                className={`text-sm mt-1.5 leading-relaxed max-w-2xl ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                Controle suas contas e receitas no celular e faça o dinheiro durar até o fim do mês.
              </p>

              <ul className="mt-3 flex flex-col sm:flex-row sm:flex-wrap gap-x-5 gap-y-1.5 text-xs sm:text-sm">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    Contas a pagar com aviso de vencimento
                  </span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    Receitas e saldo do mês
                  </span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                    Cópia de segurança dos seus dados
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <a
            href="https://site3facil-a11y.github.io/Em-dia-download/"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full md:w-auto shrink-0 min-h-[48px] py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 text-center"
          >
            <Smartphone className="h-4 w-4 shrink-0" />
            <span>Baixar o Em Dia grátis</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" />
          </a>
        </div>
      </section>

      {/* 3. RECURSOS QUE IMPULSIONAM VENDAS */}
      <section className={`py-12 sm:py-16 rounded-3xl border ${
        isDark ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-100/70 border-slate-200'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">
              Tudo o Que Seu Cliente Precisa Para Comprar Rápido
            </h2>
            <p className={`text-xs sm:text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Sem cadastros demorados e sem carrinhos abandonados: leve o cliente diretamente para a negociação.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            
            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 w-fit mb-3">
                <MessageCircle className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold mb-1">WhatsApp Integrado & Formatado</h3>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                O cliente clica e já envia uma mensagem completa com foto, preço, link e detalhes do item que deseja.
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 w-fit mb-3">
                <Mail className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold mb-1">Propostas Formais por E-mail</h3>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Geração automática de propostas detalhadas com dados do cliente, valor ofertado e condições de pagamento.
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 w-fit mb-3">
                <Smartphone className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold mb-1">Link na Bio Ultra Rápido</h3>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Perfeito para colocar no Instagram, TikTok, Facebook ou Google Meu Negócio. Carregamento instantâneo.
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 w-fit mb-3">
                <QrCode className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold mb-1">QR Code de Balcão e Loja Física</h3>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Gere o QR Code exclusivo da sua vitrine para imprimir em mesas, balcões, cartões de visita e vitrines.
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 w-fit mb-3">
                <Palette className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold mb-1">Modo Claro & Escuro (Dark/Light)</h3>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Visual sofisticado e adaptável com botão de troca de tema para atender a preferência de cada visitante.
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}>
              <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 w-fit mb-3">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold mb-1">Painel Master & Gestão SaaS</h3>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                Controle central de lojistas, mensalidades de R$ 30,00, status de cobrança e métricas de desempenho.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* 4. TECNOLOGIAS EMPREGADAS & GOVERNANÇA DE TI */}
      <TechStackAndGovernance isDark={isDark} />

      {/* 5. PLANOS E PREÇOS (R$ 30,00/MÊS) */}
      <section className="max-w-3xl mx-auto px-4 text-center">
        <div className={`p-8 sm:p-10 rounded-3xl border relative overflow-hidden ${
          isDark 
            ? 'bg-gradient-to-b from-slate-900 to-slate-950 border-blue-500/30 shadow-2xl shadow-blue-950/40' 
            : 'bg-gradient-to-b from-blue-50 to-white border-blue-200 shadow-xl'
        }`}>
          
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600/10 border border-emerald-500/25 text-xs font-bold mb-4 ${
            isDark ? 'text-emerald-400' : 'text-emerald-700'
          }`}>
            <Sparkles className="h-3.5 w-3.5" />
            <span>3 Meses Grátis Para Testar • Sem Cartão de Crédito</span>
          </div>

          <h2 className="text-2xl sm:text-4xl font-extrabold mb-2">
            Depois da Degustação, Apenas
          </h2>

          <div className="flex items-baseline justify-center gap-1 my-4">
            <span className="text-sm font-semibold text-slate-400">R$</span>
            <span className="text-5xl sm:text-6xl font-black text-blue-500">30,00</span>
            <span className="text-sm font-semibold text-slate-400">/mês</span>
          </div>

          <p className={`text-xs sm:text-sm max-w-lg mx-auto mb-8 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            Comece com 3 meses grátis em <strong>3facil.com</strong>, sem cartão de crédito e sem cobrança automática. Ao final, você recebe o contrato para decidir continuar por R$ 30,00/mês, sem comissão sobre suas vendas.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-md mx-auto mb-8 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Itens e produtos ilimitados</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Integração direta WhatsApp</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Gerador de propostas formais</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Suporte e painel exclusivo</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={onOpenRegister}
              className="w-full sm:w-auto py-3.5 px-8 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-sm font-bold shadow-lg shadow-blue-600/30 transition"
            >
              Criar Minha Loja Agora
            </button>

            <button
              onClick={onOpenLogin}
              className={`w-full sm:w-auto py-3.5 px-6 rounded-2xl border text-sm font-semibold transition ${
                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700' : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              Entrar no Meu Painel
            </button>
          </div>

        </div>
      </section>

      {/* 5. ACESSO RÁPIDO AO PAINEL DEMO E AO GESTOR MASTER */}
      <section className="text-center max-w-2xl mx-auto pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
        {onOpenDemoAdmin && (
          <button
            type="button"
            data-testid="open-demo-admin-home"
            onClick={() => onOpenDemoAdmin(demoImovel?.id || demoVeiculo?.id)}
            className={`inline-flex items-center gap-2 text-xs font-semibold py-2 px-4 rounded-xl border transition ${
              isDark
                ? 'bg-amber-950/30 hover:bg-amber-950/50 text-amber-300 border-amber-500/30'
                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 shadow-sm'
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-amber-500" />
            <span>Ver Painel Administrativo (Modo Demonstração)</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          onClick={onGoToMasterAdmin}
          className={`inline-flex items-center gap-2 text-xs font-semibold py-2 px-4 rounded-xl border transition ${
            isDark 
              ? 'bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-800' 
              : 'bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border-slate-200 shadow-sm'
          }`}
        >
          <ShieldCheck className="h-4 w-4 text-blue-400" />
          <span>Acessar Painel Master SaaS (Gestão de Todas as Lojas e Mensalidades)</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </section>

    </div>
  );
};
