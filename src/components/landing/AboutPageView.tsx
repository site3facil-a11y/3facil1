import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  Server,
  Wrench,
  Smartphone,
  Monitor,
  Store,
  Wallet,
  MapPin,
  Award,
  FileCheck2,
  Sparkles,
} from 'lucide-react';
import { useStoreContext } from '../../context/StoreContext';
import { BrandLogo } from '../common/BrandLogo';

interface AboutPageViewProps {
  onOpenRegister: () => void;
  onBackToHome: () => void;
}

export const AboutPageView: React.FC<AboutPageViewProps> = ({
  onOpenRegister,
  onBackToHome,
}) => {
  const { theme } = useStoreContext();
  const isDark = theme === 'dark';

  const cardClass = isDark
    ? 'bg-slate-900/90 border-slate-800'
    : 'bg-white border-slate-200 shadow-sm';

  const subTextClass = isDark ? 'text-slate-300' : 'text-slate-600';
  const headingClass = isDark ? 'text-white' : 'text-slate-900';

  const solutions = [
    {
      title: 'Desenvolvimento de sites',
      description:
        'Criação de sites claros, rápidos e pensados para funcionar bem no celular e no computador.',
      icon: Globe,
      iconClass: 'text-red-500',
      iconBg: isDark ? 'bg-red-500/10 border-red-500/20' : 'bg-red-50 border-red-100',
    },
    {
      title: 'Hospedagem',
      description:
        'Publicação e estrutura para manter o seu site ou vitrine no ar com estabilidade.',
      icon: Server,
      iconClass: 'text-emerald-500',
      iconBg: isDark ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-emerald-50 border-emerald-100',
    },
    {
      title: 'Administração e cuidado no dia a dia',
      description:
        'Acompanhamento, ajustes e cuidado contínuo do site para você focar no atendimento e nas vendas.',
      icon: Wrench,
      iconClass: 'text-blue-500',
      iconBg: isDark ? 'bg-blue-500/10 border-blue-500/20' : 'bg-blue-50 border-blue-100',
    },
    {
      title: 'Aplicativos para celular e Windows',
      description:
        'Desenvolvimento de aplicativos para celular e aplicativos para Windows, feitos para resolver necessidades reais.',
      icon: Smartphone,
      iconClass: 'text-purple-500',
      iconBg: isDark ? 'bg-purple-500/10 border-purple-500/20' : 'bg-purple-50 border-purple-100',
    },
  ];

  return (
    <div
      data-testid="about-page"
      className="max-w-4xl mx-auto px-4 sm:px-6 pt-2 pb-12 space-y-10 animate-in fade-in duration-300"
    >
      {/* Voltar */}
      <div>
        <button
          type="button"
          onClick={onBackToHome}
          className={`inline-flex items-center gap-2 text-xs sm:text-sm font-semibold py-2 px-3 rounded-xl border transition ${
            isDark
              ? 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
              : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 shadow-sm'
          }`}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar ao início</span>
        </button>
      </div>

      {/* 1. Apresentação */}
      <section className={`rounded-3xl border p-6 sm:p-9 ${cardClass}`}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-5">
          <div
            className={`w-fit p-2.5 rounded-2xl border shrink-0 ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <BrandLogo className="h-12 w-12" alt="3facil.com" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className={`text-2xl sm:text-4xl font-extrabold tracking-tight ${headingClass}`}>
                Sobre a 3facil
              </h1>
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                <span className="h-2 w-2 rounded-full bg-purple-500" />
              </div>
            </div>
            <p className={`text-xs sm:text-sm mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Tecnologia simples e direta para o pequeno negócio
            </p>
          </div>
        </div>

        <p className={`text-sm sm:text-base leading-relaxed ${subTextClass}`}>
          A 3facil nasceu para ajudar o pequeno negócio a vender pela internet sem complicação:
          vitrine digital completa num link só, com propostas chegando no WhatsApp e no e-mail do
          lojista, por <strong className={headingClass}>R$ 30 por mês</strong>,{' '}
          <strong className={headingClass}>sem comissão sobre as vendas</strong>.
        </p>
      </section>

      {/* 2. Soluções web */}
      <section aria-labelledby="about-solutions-title" className="space-y-4">
        <div className="px-1">
          <h2
            id="about-solutions-title"
            className={`text-xl sm:text-2xl font-bold tracking-tight ${headingClass}`}
          >
            Soluções web que a 3facil oferece
          </h2>
          <p className={`text-xs sm:text-sm mt-1 ${subTextClass}`}>
            Do primeiro site até o cuidado diário e aplicativos sob medida.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {solutions.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className={`rounded-3xl border p-5 sm:p-6 ${cardClass}`}>
                <div className={`p-2.5 rounded-2xl border w-fit mb-3 ${item.iconBg}`}>
                  <Icon className={`h-5 w-5 ${item.iconClass}`} />
                </div>
                <h3 className={`text-sm sm:text-base font-bold mb-1.5 ${headingClass}`}>
                  {item.title}
                </h3>
                <p className={`text-xs sm:text-sm leading-relaxed ${subTextClass}`}>
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Aplicativos próprios como prova do trabalho */}
      <section aria-labelledby="about-apps-title" className="space-y-4">
        <div className="px-1">
          <h2
            id="about-apps-title"
            className={`text-xl sm:text-2xl font-bold tracking-tight ${headingClass}`}
          >
            Aplicativos próprios
          </h2>
          <p className={`text-xs sm:text-sm mt-1 ${subTextClass}`}>
            Produtos criados e mantidos pela própria 3facil no dia a dia.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className={`rounded-3xl border p-6 flex flex-col gap-3 ${cardClass}`}>
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-2xl border shrink-0 ${
                  isDark ? 'bg-blue-500/10 border-blue-500/20' : 'bg-blue-50 border-blue-100'
                }`}
              >
                <Store className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <h3 className={`text-base font-bold ${headingClass}`}>Vitrine 3facil</h3>
                <span className={`text-[11px] font-medium flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  <Smartphone className="h-3 w-3" />
                  <span>Celular</span>
                  <span>•</span>
                  <Monitor className="h-3 w-3" />
                  <span>Windows</span>
                </span>
              </div>
            </div>
            <p className={`text-xs sm:text-sm leading-relaxed ${subTextClass}`}>
              A vitrine 3facil com aplicativo do lojista para celular e Windows, reunindo anúncios,
              propostas e gestão da loja de forma prática.
            </p>
          </div>

          <div className={`rounded-3xl border p-6 flex flex-col gap-3 ${cardClass}`}>
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-2xl border shrink-0 ${
                  isDark ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-emerald-50 border-emerald-100'
                }`}
              >
                <Wallet className="h-5 w-5 text-emerald-500" />
              </div>
              <div>
                <h3 className={`text-base font-bold ${headingClass}`}>Em Dia</h3>
                <span
                  className={`text-[11px] font-semibold ${
                    isDark ? 'text-emerald-400' : 'text-emerald-700'
                  }`}
                >
                  Aplicativo gratuito
                </span>
              </div>
            </div>
            <p className={`text-xs sm:text-sm leading-relaxed ${subTextClass}`}>
              Aplicativo gratuito de contas e receitas para organizar o orçamento no celular, com
              aviso de vencimento e cópia de segurança dos seus dados.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Sobre o fundador */}
      <section aria-labelledby="about-founder-title" className={`rounded-3xl border p-6 sm:p-8 ${cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2
            id="about-founder-title"
            className={`text-xl sm:text-2xl font-bold tracking-tight ${headingClass}`}
          >
            Sobre o fundador
          </h2>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-300'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <MapPin className="h-3.5 w-3.5 text-emerald-500" />
            Belém do Pará
          </span>
        </div>

        <h3 className={`text-base sm:text-lg font-bold mb-2 ${headingClass}`}>
          Wilson Lima Mendes Neto
        </h3>

        <p className={`text-sm leading-relaxed ${subTextClass}`}>
          Profissional de tecnologia de Belém do Pará. Trabalha com tecnologia no dia a dia e criou
          a 3facil para colocar essa experiência a serviço do pequeno negócio de todo o Brasil.
        </p>

        <ul className={`mt-4 space-y-2 text-sm leading-relaxed ${subTextClass}`}>
          <li className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" aria-hidden="true" />
            <span>Graduação em Tecnólogo em Processamento de Dados pela Unama, 1997 a 2001.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            <span>Pós-graduação em Redes de Computadores pela Unama, 2010 a 2012.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-purple-500 shrink-0" aria-hidden="true" />
            <span>Pós-graduação em Gestão em Ensino a Distância pelo Senac-SP, 2017 a 2018.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
            <span>Mestrado em Ciência da Computação na UFPA, cursando.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-purple-500 shrink-0" aria-hidden="true" />
            <span>Certificação ITIL Foundation em Gestão de Serviços de TI, PeopleCert e Axelos.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-teal-500 shrink-0" aria-hidden="true" />
            <span>Certificação ISO/IEC 20000 Foundation em Gestão de Serviços de TI.</span>
          </li>
        </ul>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-300'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <Award className="h-3.5 w-3.5 text-purple-400" />
            ITIL
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-300'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <FileCheck2 className="h-3.5 w-3.5 text-teal-400" />
            ISO/IEC 20000
          </span>
        </div>
      </section>

      {/* 5. Fechamento com convite à degustação */}
      <section
        className={`rounded-3xl border p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 ${
          isDark
            ? 'bg-gradient-to-r from-emerald-950/40 via-slate-900 to-blue-950/40 border-emerald-500/30'
            : 'bg-gradient-to-r from-emerald-50 via-white to-blue-50 border-emerald-200 shadow-sm'
        }`}
      >
        <div className="min-w-0">
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-bold mb-1.5 ${
              isDark ? 'text-emerald-400' : 'text-emerald-700'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Sem cartão de crédito</span>
          </div>
          <h2 className={`text-lg sm:text-xl font-bold tracking-tight ${headingClass}`}>
            Teste a vitrine por 3 meses grátis
          </h2>
          <p className={`text-xs sm:text-sm mt-1 leading-relaxed ${subTextClass}`}>
            Crie sua conta sem cartão de crédito e conheça a 3facil na prática. Depois, se quiser
            continuar, é R$ 30 por mês, sem comissão sobre as vendas.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenRegister}
          className="w-full sm:w-auto shrink-0 min-h-[48px] py-3.5 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2"
        >
          <span>Testar 3 Meses Grátis</span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </button>
      </section>
    </div>
  );
};
