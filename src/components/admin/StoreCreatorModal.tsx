import React, { useState, useRef, useEffect } from 'react';
import { 
  X, 
  Car, 
  Home, 
  ShoppingBag, 
  Briefcase, 
  Sparkles, 
  Check, 
  ArrowRight, 
  Store,
  ExternalLink,
  Copy,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  ShieldCheck,
  Globe
} from 'lucide-react';
import { StoreType, StoreProfile } from '../../types/store';
import { useStoreContext } from '../../context/StoreContext';
import { apiService } from '../../services/apiService';
import { sanitizeStoreSlug, isReservedStoreSlug } from '../../utils/urlRouting';
import { trackSignupComplete } from '../../utils/analytics';
import {
  getAddressSuggestions,
  getMetroStreetPlaceholder,
} from '../../data/belemAddresses';
import { InvisibleHumanCheck } from '../common/InvisibleHumanCheck';

export interface ApiErrorPayload {
  status?: number;
  code?: string;
  retryAfterSeconds?: number;
  error?: string;
  details?: Array<{ field?: string; message?: string }> | any;
}

const formatWaitMinutes = (seconds: number): string => {
  const mins = Math.max(1, Math.ceil(seconds / 60));
  return `${mins} ${mins === 1 ? 'minuto' : 'minutos'}`;
};

export const mapRegisterError = (result: ApiErrorPayload): string => {
  const status = result.status;

  if (status === 409) {
    return 'Este e-mail já está cadastrado. Use outro ou faça login.';
  }

  if (status === 429) {
    const rawMsg = typeof result.error === 'string' ? result.error : '';
    const isEmailLimit =
      result.code === 'TOO_MANY_REGISTRATIONS_EMAIL' ||
      /este e-mail.*(dia|hoje|várias vezes)|limite de cadastros para este e-mail/i.test(rawMsg);

    if (isEmailLimit) {
      if (result.retryAfterSeconds && result.retryAfterSeconds > 0) {
        return `Este e-mail já tentou o cadastro várias vezes hoje. Tente de novo em ${formatWaitMinutes(result.retryAfterSeconds)}.`;
      }
      return 'Este e-mail já tentou o cadastro várias vezes hoje.';
    }

    if (result.retryAfterSeconds && result.retryAfterSeconds > 0) {
      return `Muitas tentativas de cadastro. Tente de novo em ${formatWaitMinutes(result.retryAfterSeconds)}.`;
    }

    if (rawMsg && !/^(too many requests|rate limited)$/i.test(rawMsg.trim())) {
      return rawMsg;
    }

    return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
  }

  if (status === 503) {
    return 'Serviço temporariamente indisponível. Tente novamente em instantes.';
  }

  if (status === 400) {
    // 400 -> mostre o campo e a mensagem de validação do servidor
    if (result.details && Array.isArray(result.details) && result.details.length > 0) {
      const parts = result.details.map((d: any) => {
        if (d && typeof d === 'object') {
          if (d.field && d.message) {
            return `${d.field}: ${d.message}`;
          }
          if (d.message) {
            return d.message;
          }
        }
        return String(d);
      });
      return parts.join('; ');
    }
    return result.error || 'Dados de validação incorretos.';
  }

  if (result.error && (result.error.toLowerCase().includes('já cadastrado') || result.error.toLowerCase().includes('duplicad'))) {
    return 'Este e-mail já está cadastrado. Use outro ou faça login.';
  }

  return result.error || 'Ocorreu um erro ao processar seu cadastro.';
};

export const parseCityAndState = (rawValue: string): { city: string; state: string } => {
  const cleaned = String(rawValue || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { city: '', state: '' };
  }

  // Aceita formatos: "Cidade/UF", "Cidade / UF", "Cidade - UF", "Cidade, UF"
  const sepMatch = cleaned.match(/^(.*?)\s*[/,-]\s*([a-zA-Z]{2})\s*$/);
  if (sepMatch) {
    const cityPart = sepMatch[1].trim();
    const statePart = sepMatch[2].toUpperCase();
    return {
      city: cityPart,
      state: statePart,
    };
  }

  // Aceita formato "Cidade UF" com UF de 2 letras no final
  const spaceMatch = cleaned.match(/^(.+?)\s+([a-zA-Z]{2})$/);
  if (spaceMatch) {
    return {
      city: spaceMatch[1].trim(),
      state: spaceMatch[2].toUpperCase(),
    };
  }

  return {
    city: cleaned,
    state: '',
  };
};

const BR_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

interface StoreCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: StoreType;
}

const STORE_TYPE_LABELS: Record<StoreType, string> = {
  veiculo: 'Veículos & Autos',
  imovel: 'Imobiliária & Corretores',
  produto: 'Produtos Físicos',
  servico: 'Prestador de Serviços',
};

export const StoreCreatorModal: React.FC<StoreCreatorModalProps> = ({
  isOpen,
  onClose,
  initialType = 'veiculo',
}) => {
  const { theme, currentUser, refreshDatabaseStatus, selectStore, upsertStoreInState } = useStoreContext();
  const isDark = theme === 'dark';
  const isSuperAdmin = currentUser?.role === 'superadmin';

  const [selectedType, setSelectedType] = useState<StoreType>(initialType);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugStatus, setSlugStatus] = useState<{ checking: boolean; available?: boolean; reason?: string }>({
    checking: false
  });
  const [ownerName, setOwnerName] = useState('');
  const [slogan, setSlogan] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [password, setPassword] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const formStartedAtRef = useRef<number>(Date.now());

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    store: StoreProfile;
    isSuperAdminCreation?: boolean;
    pendingConfirmation?: boolean;
    emailQueued?: boolean;
  } | null>(null);

  const errorBannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      formStartedAtRef.current = Date.now();
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !createdResult) {
      setSelectedType(initialType || 'veiculo');
    }
  }, [isOpen, initialType]);

  useEffect(() => {
    if (errorMessage && errorBannerRef.current) {
      errorBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      errorBannerRef.current.focus();
    }
  }, [errorMessage]);

  useEffect(() => {
    const cleaned = sanitizeStoreSlug(slug, 30);
    if (!cleaned || cleaned.length < 3) {
      setSlugStatus({
        checking: false,
        available: undefined,
        reason: slug.length > 0 ? 'Mínimo de 3 caracteres (sem espaços).' : undefined
      });
      return;
    }

    if (isReservedStoreSlug(cleaned)) {
      setSlugStatus({
        checking: false,
        available: false,
        reason: 'Endereço reservado pela plataforma.'
      });
      return;
    }

    if (typeof apiService.checkSlugAvailability !== 'function') {
      setSlugStatus({ checking: false, available: true });
      return;
    }

    let cancelled = false;
    setSlugStatus({ checking: true });
    const timer = setTimeout(async () => {
      const res = await apiService.checkSlugAvailability(cleaned);
      if (!cancelled) {
        setSlugStatus({
          checking: false,
          available: res.available,
          reason: res.reason
        });
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug]);

  if (!isOpen) return null;

  const modelOptions = [
    {
      type: 'veiculo' as StoreType,
      title: 'Loja de Veículos & Autos',
      description: 'Carros, motos e seminovos com ano, km, câmbio e tabela FIPE',
      icon: Car,
      color: 'from-red-600 to-rose-700',
      badge: 'Automotivo',
      defaultBanner: '/uploads/demo/photo-1503376780353-7e6692767b70.jpg',
    },
    {
      type: 'imovel' as StoreType,
      title: 'Imobiliária & Corretores',
      description: 'Casas, apartamentos e terrenos com m², quartos, suítes e condomínio',
      icon: Home,
      color: 'from-emerald-600 to-teal-700',
      badge: 'Imóveis',
      defaultBanner: '/uploads/demo/photo-1600585154340-be6161a56a0c.jpg',
    },
    {
      type: 'produto' as StoreType,
      title: 'Loja de Produtos Físicos',
      description: 'E-commerce e catálogo com estoque, variações, promoções e SKU',
      icon: ShoppingBag,
      color: 'from-blue-600 to-indigo-700',
      badge: 'Varejo',
      defaultBanner: '/uploads/demo/photo-1550745165-9bc0b252726f.jpg',
    },
    {
      type: 'servico' as StoreType,
      title: 'Prestador de Serviços',
      description: 'Consultorias, design, reformas e projetos com portfólio e escopo',
      icon: Briefcase,
      color: 'from-purple-600 to-violet-700',
      badge: 'Serviços',
      defaultBanner: '/uploads/demo/photo-1618221195710-dd6b41faaea6.jpg',
    },
  ];

  const normalizeSlugWhileTyping = (rawText: string) =>
    String(rawText || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_-]+/g, '')
      .replace(/_{2,}/g, '_')
      .slice(0, 30);

  const buildSlug = (rawText: string) => {
    const cleaned = sanitizeStoreSlug(rawText, 30);
    return cleaned.length >= 3 ? cleaned : `loja_${Date.now().toString(36).slice(-4)}`;
  };

  const handleStoreNameChange = (nextName: string) => {
    setName(nextName);
    if (!slugTouched) {
      setSlug(sanitizeStoreSlug(nextName, 30));
    }
  };

  const handleSlugChange = (rawSlug: string) => {
    const normalized = normalizeSlugWhileTyping(rawSlug);
    setSlugTouched(normalized.length > 0);
    setSlug(normalized);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanName = name.trim();
    const cleanSlug = sanitizeStoreSlug(slug || cleanName, 30);
    const cleanEmail = email.toLowerCase().trim();
    const cleanWhatsapp = whatsapp.replace(/\D/g, '');
    const cleanAddress = address.trim();
    const cleanCity = city.trim();
    const cleanState = stateUf.trim().toUpperCase().slice(0, 2);

    if (!cleanName || !cleanWhatsapp || !cleanEmail) {
      setErrorMessage('Por favor, preencha todos os campos obrigatórios (*).');
      return;
    }

    if (cleanSlug.length < 3 || isReservedStoreSlug(cleanSlug)) {
      setErrorMessage(
        isReservedStoreSlug(cleanSlug)
          ? 'Este endereço é reservado pela plataforma. Escolha outro nome curto para a loja.'
          : 'O endereço da loja (3facil.com/nome_da_loja) deve ter entre 3 e 30 caracteres sem espaços.'
      );
      return;
    }

    if (slugStatus.available === false) {
      setErrorMessage(slugStatus.reason || `O endereço 3facil.com/${cleanSlug} já está em uso.`);
      return;
    }

    // Se NÃO for superadmin, valida senha mínima de 8 caracteres no frontend
    if (!isSuperAdmin) {
      if (!password || password.length < 8) {
        setErrorMessage('A senha de acesso deve conter no mínimo 8 caracteres.');
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (!isSuperAdmin) {
        // REGISTRO PÚBLICO: Chama EXCLUSIVAMENTE /api/auth/register
        const result = await apiService.register({
          name: cleanName,
          slug: cleanSlug,
          email: cleanEmail,
          password: password,
          type: selectedType,
          whatsapp: cleanWhatsapp,
          address: cleanAddress,
          city: cleanCity,
          state: cleanState,
          website_hp: honeypot,
          ...(turnstileToken ? { turnstileToken } : {}),
          form_started_at: formStartedAtRef.current
        });

        if (!result.success || result.error) {
          // Mostra o erro real do servidor (400, 409, 429, 503) e NÃO adiciona a loja localmente
          setErrorMessage(mapRegisterError(result));
          setIsSubmitting(false);
          return;
        }

        const pendingStore: StoreProfile = {
          id: result.store?.id || result.user?.storeId || 'pending',
          name: result.store?.name || cleanName,
          slug: result.store?.slug || cleanSlug || buildSlug(cleanName),
          type: result.store?.type || selectedType,
          description: result.store?.description || '',
          slogan: result.store?.slogan || slogan.trim(),
          themeColor: result.store?.themeColor || '#2563eb',
          email: result.store?.email || cleanEmail,
          whatsapp: result.store?.whatsapp || cleanWhatsapp,
          phone: result.store?.phone || cleanWhatsapp,
          address: result.store?.address || cleanAddress,
          city: result.store?.city || cleanCity,
          state: result.store?.state || cleanState,
          ownerName: result.store?.ownerName || ownerName.trim() || cleanName,
          ownerEmail: result.store?.ownerEmail || cleanEmail,
          ownerPhone: result.store?.ownerPhone || cleanWhatsapp,
          plan: result.store?.plan || 'starter',
          monthlyFee: result.store?.monthlyFee ?? 30,
          subscriptionStatus: result.store?.subscriptionStatus || 'trial',
          nextDueDate: result.store?.nextDueDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
          isPublished: false,
          enableWhatsApp: true,
          enableEmailProposal: true,
          currency: 'BRL',
          createdAt: result.store?.createdAt || new Date().toISOString()
        };

        if (!result.pendingConfirmation && pendingStore.id !== 'pending') {
          upsertStoreInState?.(pendingStore);
          selectStore?.(pendingStore.id);
          await refreshDatabaseStatus?.();
        }

        trackSignupComplete({
          loja: pendingStore.slug,
          segmento: pendingStore.type,
        });

        setCreatedResult({
          store: pendingStore,
          isSuperAdminCreation: false,
          pendingConfirmation: result.pendingConfirmation !== false,
          emailQueued: result.emailQueued
        });
      } else {
        // SUPERADMIN CRIANDO LOJA PELO PAINEL MASTER: Chama /api/stores (sem senha no corpo)
        const themeColors: Record<StoreType, string> = {
          veiculo: '#dc2626',
          imovel: '#0f766e',
          produto: '#2563eb',
          servico: '#7c3aed',
        };

        const res = await apiService.saveStore({
          slug: cleanSlug || buildSlug(cleanName),
          type: selectedType,
          name: cleanName,
          slogan: slogan.trim() || 'Qualidade, procedência e excelência no atendimento',
          description: `Bem-vindo à ${cleanName}. Entre em contato conosco pelo WhatsApp ou solicite uma proposta formal.`,
          bannerUrl: bannerUrl.trim() || '',
          themeColor: themeColors[selectedType],
          phone: cleanWhatsapp,
          whatsapp: cleanWhatsapp,
          email: cleanEmail,
          address: cleanAddress,
          city: cleanCity,
          state: cleanState,
          enableWhatsApp: true,
          enableEmailProposal: true,
          currency: 'BRL',
          ownerName: ownerName.trim() || cleanName,
          ownerEmail: cleanEmail,
          ownerPhone: cleanWhatsapp,
          plan: 'pro',
          planName: 'Profissional',
          monthlyFee: 30.00,
          subscriptionStatus: 'ativo',
          isPublished: true
        } as any);

        if (!res.success || !res.store) {
          setErrorMessage(
            mapRegisterError({
              status: res.status || 500,
              error: res.dbError || 'Erro ao criar loja pelo painel master.',
              details: res.details
            })
          );
          setIsSubmitting(false);
          return;
        }

        await refreshDatabaseStatus?.();
        upsertStoreInState?.(res.store);
        selectStore?.(res.store.id);

        setCreatedResult({
          store: res.store,
          isSuperAdminCreation: true
        });
      }
    } catch (err: any) {
      setErrorMessage(mapRegisterError({
        status: err.status || 500,
        error: err.message || 'Erro inesperado na comunicação com o servidor.'
      }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyLink = (slug: string) => {
    const url = `${window.location.origin}/${slug}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleResendConfirmation = async () => {
    const targetEmail = createdResult?.store?.email || email.trim();
    if (!targetEmail || isResendingEmail) return;
    setIsResendingEmail(true);
    setResendFeedback(null);
    try {
      const res = await apiService.resendVerificationEmail(targetEmail);
      setResendFeedback(res.message || 'Novo e-mail de confirmação enviado!');
    } finally {
      setIsResendingEmail(false);
    }
  };

  const handleClose = () => {
    setCreatedResult(null);
    setErrorMessage(null);
    setResendFeedback(null);
    setSelectedType('veiculo');
    setName('');
    setSlug('');
    setSlugTouched(false);
    setSlugStatus({ checking: false });
    setOwnerName('');
    setSlogan('');
    setWhatsapp('');
    setEmail('');
    setAddress('');
    setCity('');
    setStateUf('');
    setBannerUrl('');
    setPassword('');
    setHoneypot('');
    setTurnstileToken('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200">
      
      <div className={`rounded-3xl w-full max-w-2xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden my-auto border transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        
        {/* Header */}
        <div className={`px-6 py-4 border-b flex items-center justify-between transition-colors ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center space-x-2.5">
            <div className={`p-2 rounded-xl border ${
              isDark ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-blue-50 text-blue-600 border-blue-200'
            }`}>
              <Store className="h-4 w-4" />
            </div>
            <div>
              <h3 className={`text-sm sm:text-base font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {createdResult
                  ? (createdResult.pendingConfirmation ? 'Confirme seu E-mail!' : 'Cadastro Concluído!')
                  : 'Criar Nova Loja / Catálogo'}
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {createdResult
                  ? (createdResult.pendingConfirmation ? 'Ativação pendente de confirmação' : 'Instruções e dados de acesso')
                  : 'Selecione o modelo do negócio e preencha os dados cadastrais'}
              </p>
            </div>
          </div>

          <button
            onClick={handleClose}
            className={`p-2 rounded-xl transition ${
              isDark ? 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700' : 'bg-slate-100 text-slate-500 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* TELA DE SUCESSO PÓS-CRIAÇÃO (SEM EXPOSIÇÃO DE SENHAS) */}
        {createdResult ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            
            <div className="text-center py-2 space-y-1.5">
              <div className="inline-flex items-center justify-center p-3 rounded-full bg-emerald-500/20 text-emerald-400 mb-1 ring-8 ring-emerald-500/10">
                {createdResult.pendingConfirmation ? <Mail className="h-9 w-9" /> : <CheckCircle2 className="h-9 w-9" />}
              </div>
              <h2 className="text-lg sm:text-xl font-bold">
                {createdResult.isSuperAdminCreation
                  ? `Loja "${createdResult.store.name}" criada com sucesso!`
                  : createdResult.pendingConfirmation
                    ? 'Confirme seu e-mail para criar a loja!'
                    : 'Cadastro realizado com sucesso!'}
              </h2>
              <div className="flex items-center justify-center gap-2 pt-0.5">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                  Modelo: {STORE_TYPE_LABELS[createdResult.store.type] || createdResult.store.type}
                </span>
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {createdResult.isSuperAdminCreation
                  ? 'Um e-mail de convite com link seguro para definir a senha foi enviado ao lojista.'
                  : createdResult.pendingConfirmation
                    ? 'Sua loja só será criada e publicada após você clicar no link de confirmação enviado para a sua caixa de entrada.'
                    : 'Um e-mail de confirmação foi enviado. Verifique sua caixa de entrada para ativar a vitrine.'}
              </p>
            </div>

            {/* Links e Orientações */}
            <div className={`p-4 rounded-2xl border space-y-3.5 ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              {/* Vitrine */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-800/40">
                <div>
                  <span className="text-xs text-slate-400 block font-medium">
                    {createdResult.pendingConfirmation ? 'Endereço escolhido da sua loja:' : 'Link da Vitrine Pública:'}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-blue-400 break-all font-mono">
                    {window.location.origin}/{createdResult.store.slug}
                  </span>
                </div>
                <div className="flex items-center space-x-2 shrink-0">
                  <button
                    onClick={() => handleCopyLink(createdResult.store.slug)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition flex items-center space-x-1"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedLink ? 'Copiado!' : 'Copiar Link'}</span>
                  </button>
                  {!createdResult.pendingConfirmation && (
                    <a
                      href={`/${createdResult.store.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition flex items-center space-x-1 border border-slate-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Abrir Vitrine</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Status de Confirmação por E-mail */}
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 space-y-2">
                <div className="flex items-center space-x-2 text-blue-400 text-xs font-bold">
                  <Mail className="h-4 w-4" />
                  <span>
                    {createdResult.isSuperAdminCreation ? 'Convite Seguro Enviado' : 'Confirmação de E-mail Pendente'}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {createdResult.isSuperAdminCreation
                    ? `Enviamos um convite para ${createdResult.store.ownerEmail || createdResult.store.email} com um link exclusivo e seguro para o lojista definir sua própria senha de acesso.`
                    : `Enviamos um e-mail para ${createdResult.store.email || email}. Clique no botão "Confirmar Cadastro" para criar e publicar sua loja automaticamente (válido por 24h).`}
                </p>
                {resendFeedback && (
                  <p className="text-xs text-emerald-400 font-medium">{resendFeedback}</p>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                {!createdResult.isSuperAdminCreation && createdResult.pendingConfirmation && (
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={isResendingEmail}
                    className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition border disabled:opacity-50 ${
                      isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700' : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    {isResendingEmail ? 'Reenviando...' : 'Reenviar E-mail de Confirmação'}
                  </button>
                )}
                <button
                  onClick={handleClose}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition"
                >
                  Concluir
                </button>
              </div>
            </div>

          </div>
        ) : (
          /* FORMULÁRIO DE CADASTRO */
          <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
            <InvisibleHumanCheck
              fieldId="register_website_hp"
              honeypotValue={honeypot}
              onHoneypotChange={setHoneypot}
              onTokenChange={setTurnstileToken}
            />
            
            {/* Mensagem de Erro Real do Servidor */}
            {errorMessage && (
              <div
                ref={errorBannerRef}
                tabIndex={-1}
                role="alert"
                aria-live="assertive"
                data-testid="top-error-message"
                className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs flex items-start gap-2.5 outline-none focus:ring-2 focus:ring-red-500/50"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-semibold block mb-0.5">Não foi possível prosseguir:</span>
                  <span>{errorMessage}</span>
                </div>
              </div>
            )}

            {/* Passo 1: Segmento do Negócio */}
            <div className="space-y-3">
              <label className={`block text-xs font-semibold uppercase tracking-wider ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}>
                1. Selecione o Tipo de Loja que Deseja Criar
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {modelOptions.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = selectedType === opt.type;
                  return (
                    <div
                      key={opt.type}
                      onClick={() => setSelectedType(opt.type)}
                      className={`p-3.5 rounded-2xl border-2 cursor-pointer transition relative flex flex-col justify-between ${
                        isSelected
                          ? isDark
                            ? 'border-blue-500 bg-blue-600/10 shadow-lg shadow-blue-500/10'
                            : 'border-blue-600 bg-blue-50/80 shadow-md ring-1 ring-blue-500/20'
                          : isDark
                            ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-800/40'
                            : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className={`p-2.5 rounded-xl bg-gradient-to-br ${opt.color} text-white shadow-md`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isDark ? 'bg-slate-800 text-slate-300' : 'bg-white border border-slate-200 text-slate-700'
                        }`}>
                          {opt.badge}
                        </span>
                      </div>
                      <div>
                        <h4 className={`text-sm font-semibold mb-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>{opt.title}</h4>
                        <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{opt.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Passo 2: Dados da Empresa & Cliente */}
            <div className={`space-y-3 pt-3 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
              <label className={`block text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                2. Informações Cadastrais da Loja
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Nome da Loja / Empresa *</label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    placeholder="Ex: Elite Motors, Casa Nobre"
                    value={name}
                    onChange={(e) => handleStoreNameChange(e.target.value)}
                    className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                    }`}
                  />
                  <p className={`text-[11px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Prefira um nome curto (até 30 caracteres). Ele define o endereço da sua loja.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className={`block text-xs mb-1 font-medium flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    <Globe className="h-3.5 w-3.5 text-blue-500" />
                    <span>Endereço da Loja na Internet (sem espaços, curto) *</span>
                  </label>
                  <div className={`flex items-center rounded-xl border overflow-hidden focus-within:border-blue-500 ${
                    slugStatus.available === false
                      ? 'border-red-500/70'
                      : slugStatus.available === true
                        ? 'border-emerald-500/60'
                        : isDark
                          ? 'border-slate-800'
                          : 'border-slate-300'
                  } ${isDark ? 'bg-slate-950' : 'bg-slate-50'}`}>
                    <span className={`px-3 py-2.5 text-xs sm:text-sm font-mono border-r select-none shrink-0 ${
                      isDark ? 'bg-slate-900 text-slate-400 border-slate-800' : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}>
                      3facil.com/
                    </span>
                    <input
                      type="text"
                      maxLength={30}
                      placeholder="nome_da_loja"
                      value={slug}
                      onChange={(e) => handleSlugChange(e.target.value)}
                      className={`w-full text-xs sm:text-sm px-3 py-2.5 font-mono focus:outline-none bg-transparent ${
                        isDark ? 'text-blue-300' : 'text-blue-700'
                      }`}
                    />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                      Regras: sem espaços, letras minúsculas, números, _ ou - (3 a 30 caracteres).
                    </span>
                    {slugStatus.checking && (
                      <span className="text-slate-400">Verificando...</span>
                    )}
                    {!slugStatus.checking && slugStatus.available === true && sanitizeStoreSlug(slug, 30).length >= 3 && (
                      <span className="text-emerald-500 font-semibold">
                        Disponível: 3facil.com/{sanitizeStoreSlug(slug, 30)}
                      </span>
                    )}
                    {!slugStatus.checking && slugStatus.available === false && (
                      <span className="text-red-500 font-semibold">
                        {slugStatus.reason || 'Endereço indisponível.'}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Nome do Cliente / Responsável</label>
                  <input
                    type="text"
                    placeholder="Ex: Carlos Eduardo Silva"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                    }`}
                  />
                </div>

                <div>
                  <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Tipo de Loja / Segmento</label>
                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value as StoreType)}
                    className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                    }`}
                  >
                    <option value="veiculo">🚗 Loja de Veículos & Autos</option>
                    <option value="imovel">🏠 Imobiliária & Corretores</option>
                    <option value="produto">🛍️ Loja de Produtos Físicos</option>
                    <option value="servico">💼 Prestador de Serviços</option>
                  </select>
                </div>

                <div>
                  <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Slogan ou Subtítulo</label>
                  <input
                    type="text"
                    placeholder="Ex: Qualidade e procedência garantida"
                    value={slogan}
                    onChange={(e) => setSlogan(e.target.value)}
                    className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                    }`}
                  />
                </div>

                <div>
                  <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>WhatsApp para Vendas (com DDD) *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 11987654321"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                    }`}
                  />
                </div>

                <div>
                  <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>E-mail para Receber Propostas e Boas-Vindas *</label>
                  <input
                    type="email"
                    required
                    placeholder="Ex: contato@minhaloja.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                    }`}
                  />
                </div>

                {/* Senha: Apenas exigida para cadastro público do visitante */}
                {!isSuperAdmin && (
                  <div>
                    <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Senha de Acesso do Lojista * <span className="text-[10px] text-slate-400 font-normal">(mínimo 8 caracteres)</span>
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="Mínimo 8 caracteres"
                      value={password}
                      minLength={8}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                        isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                      }`}
                    />
                  </div>
                )}

                <div>
                  <label className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Endereço</label>
                  <input
                    type="text"
                    maxLength={255}
                    autoComplete="off"
                    list="store-creator-address-suggestions"
                    placeholder={getMetroStreetPlaceholder(city ? `${city}/${stateUf}` : '')}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                      isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                    }`}
                  />
                  <datalist id="store-creator-address-suggestions">
                    {getAddressSuggestions(city, stateUf).map((suggestion) => (
                      <option key={suggestion} value={suggestion} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label htmlFor="store-creator-city" className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Cidade
                    </label>
                    <input
                      id="store-creator-city"
                      type="text"
                      maxLength={100}
                      autoComplete="address-level2"
                      placeholder="Ex: São Paulo"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                        isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                      }`}
                    />
                  </div>
                  <div>
                    <label htmlFor="store-creator-state" className={`block text-xs mb-1 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Estado (UF)
                    </label>
                    <select
                      id="store-creator-state"
                      aria-label="Estado (UF)"
                      value={stateUf}
                      onChange={(e) => setStateUf(e.target.value)}
                      className={`w-full text-xs sm:text-sm px-2.5 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 ${
                        isDark ? 'bg-slate-950 text-slate-200 border-slate-800' : 'bg-slate-50 text-slate-900 border-slate-300'
                      }`}
                    >
                      <option value="">UF</option>
                      {BR_STATES.map((uf) => (
                        <option key={uf} value={uf}>{uf}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Aviso de Confirmação por E-mail */}
            <div className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2.5 ${
              isDark ? 'bg-sky-500/10 border-sky-500/20 text-sky-300' : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}>
              <Sparkles className="h-4 w-4 shrink-0 text-sky-500" />
              <span>
                {isSuperAdmin ? (
                  <>Um <strong>convite seguro por e-mail</strong> será enviado para o lojista definir sua senha e acessar o painel.</>
                ) : (
                  <>Ao concluir, um <strong>e-mail de confirmação</strong> será enviado. Sua loja só será criada e publicada após clicar no link de confirmação.</>
                )}
              </span>
            </div>

            {/* Mensagem de Erro Exibida Logo Acima do Botão Criar Loja */}
            {errorMessage && (
              <div
                data-testid="bottom-error-message"
                role="alert"
                aria-live="assertive"
                className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs flex items-center gap-2.5"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="flex-1 font-medium">{errorMessage}</span>
              </div>
            )}

            <div className={`pt-3 border-t flex items-center justify-end space-x-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
              <button
                type="button"
                onClick={handleClose}
                disabled={isSubmitting}
                className={`px-4 py-2.5 rounded-xl text-xs font-medium transition ${
                  isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md transition disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Criando loja...</span>
                  </>
                ) : (
                  <>
                    <span>Criar Loja</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>

          </form>
        )}

      </div>

    </div>
  );
};
