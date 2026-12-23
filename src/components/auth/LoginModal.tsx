import React, { useState, useEffect } from 'react';
import { 
  X, 
  LogIn, 
  Store, 
  ShieldCheck, 
  Car, 
  Home, 
  ShoppingBag, 
  Briefcase,
  KeyRound,
  Eye,
  EyeOff,
  User,
  Shield,
  CheckCircle2,
  AlertTriangle,
  Mail
} from 'lucide-react';
import { useStoreContext } from '../../context/StoreContext';
import { StoreType } from '../../types/store';
import { apiService } from '../../services/apiService';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectStoreAndGoToAdmin: (storeId: string) => void;
  onGoToMasterAdmin: () => void;
  onOpenRegister: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onSelectStoreAndGoToAdmin,
  onGoToMasterAdmin,
  onOpenRegister,
}) => {
  const { stores, platformSettings, theme, loginAsSuperAdmin, loginAsStoreOwner, refreshDatabaseStatus } = useStoreContext();
  const isDark = theme === 'dark';

  const [loginRole, setLoginRole] = useState<'lojista' | 'admin'>('lojista');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fluxo de "Esqueci minha senha" (apenas para o Administrador Master)
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSendingReset, setIsSendingReset] = useState(false);

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setIsSendingReset(true);
    setForgotStatus(null);
    try {
      const res = await apiService.requestPasswordReset(forgotEmail.trim());
      if (!res.success) {
        const waitText =
          res.status === 429 && res.retryAfterSeconds && !/minuto/i.test(res.message || '')
            ? ` Tente de novo em ${Math.max(1, Math.ceil(res.retryAfterSeconds / 60))} ${Math.ceil(res.retryAfterSeconds / 60) === 1 ? 'minuto' : 'minutos'}.`
            : '';
        setForgotStatus({
          type: 'error',
          message: `${res.message || 'Não foi possível enviar o link agora.'}${waitText}`
        });
      } else {
        setForgotStatus({
          type: 'success',
          message: res.message || 'Se este e-mail estiver cadastrado em nossa plataforma, as instruções para redefinição foram enviadas.'
        });
      }
    } catch (err: any) {
      setForgotStatus({ type: 'error', message: 'Erro de conexão ao solicitar redefinição. Tente novamente.' });
    } finally {
      setIsSendingReset(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setShowForgotPassword(false);
      setForgotEmail('');
      setForgotStatus(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanEmail = emailInput.toLowerCase().trim();
    const cleanPass = passwordInput.trim();

    if (!cleanEmail || !cleanPass) {
      setErrorMessage('Por favor, informe seu e-mail e senha de acesso.');
      return;
    }

    setIsSubmitting(true);

    try {
      // Autenticação Real no Backend com bcryptjs, verificação constante de tempo e bloqueio de tentativas
      const authRes = await apiService.login(cleanEmail, cleanPass);

      if (!authRes.success || !authRes.user) {
        if (authRes.status === 429) {
          const mins = authRes.retryAfterSeconds ? Math.max(1, Math.ceil(authRes.retryAfterSeconds / 60)) : null;
          const fallbackMsg = mins
            ? `Muitas tentativas de login. Tente de novo em ${mins} ${mins === 1 ? 'minuto' : 'minutos'}.`
            : 'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.';
          setErrorMessage(authRes.error || fallbackMsg);
        } else {
          setErrorMessage(authRes.error || 'Credenciais inválidas.');
        }
        setIsSubmitting(false);
        return;
      }

      setIsSuccess(true);
      await refreshDatabaseStatus();

      if (authRes.user.role === 'superadmin') {
        loginAsSuperAdmin(platformSettings?.superAdminName || 'Administrador Master', authRes.user.email);
        setTimeout(() => {
          onGoToMasterAdmin();
          onClose();
          setIsSuccess(false);
          setIsSubmitting(false);
          setPasswordInput('');
        }, 150);
      } else {
        const storeId = authRes.user.storeId || stores.find(s => s.email?.toLowerCase().trim() === cleanEmail)?.id || '';
        const matchedStore = stores.find(s => s.id === storeId);
        loginAsStoreOwner(storeId, matchedStore?.ownerName || matchedStore?.name || 'Lojista', authRes.user.email);
        setTimeout(() => {
          if (storeId) {
            onSelectStoreAndGoToAdmin(storeId);
          }
          onClose();
          setIsSuccess(false);
          setIsSubmitting(false);
          setPasswordInput('');
        }, 150);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Erro ao conectar ao servidor de autenticação.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden transition-colors ${
        isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
      }`}>
        
        {/* Cabeçalho */}
        <div className={`px-6 py-5 border-b flex items-center justify-between ${
          isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50/70'
        }`}>
          <div className="flex items-center space-x-3">
            <div className={`p-2.5 rounded-2xl border ${
              loginRole === 'admin'
                ? 'bg-purple-600/10 text-purple-400 border-purple-500/20'
                : 'bg-blue-600/10 text-blue-500 border border-blue-500/20'
            }`}>
              {loginRole === 'admin' ? <Shield className="h-5 w-5" /> : <LogIn className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold">
                {loginRole === 'admin' ? 'Acesso Administrador Master' : 'Acesso do Lojista'}
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {loginRole === 'admin' ? 'Painel de controle SaaS 3facil.com' : 'Gerencie seu catálogo e atenda seus clientes'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className={`p-2 rounded-xl transition ${
              isDark ? 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700' : 'bg-slate-100 text-slate-500 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Abas de Seleção de Perfil: Lojista vs Super Admin */}
        <div className="p-6 pb-0">
          <div className={`grid grid-cols-2 p-1 rounded-2xl border ${
            isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}>
            <button
              type="button"
              onClick={() => {
                setLoginRole('lojista');
                setErrorMessage('');
              }}
              className={`flex items-center justify-center space-x-2 py-2.5 rounded-xl text-xs font-bold transition ${
                loginRole === 'lojista'
                  ? 'bg-blue-600 text-white shadow-md'
                  : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Store className="h-4 w-4" />
              <span>Sou Lojista</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLoginRole('admin');
                setErrorMessage('');
              }}
              className={`flex items-center justify-center space-x-2 py-2.5 rounded-xl text-xs font-bold transition ${
                loginRole === 'admin'
                  ? 'bg-purple-600 text-white shadow-md'
                  : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Administrador</span>
            </button>
          </div>
        </div>

        <div className="p-6">
          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isSuccess && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              <span>Autenticado com sucesso! Redirecionando...</span>
            </div>
          )}

          {showForgotPassword ? (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {loginRole === 'admin'
                  ? 'Informe o e-mail cadastrado como Administrador Master. Se ele estiver correto, enviaremos um link para você criar uma nova senha.'
                  : 'Informe o e-mail cadastrado da sua loja. Se ele estiver correto, enviaremos um link para você criar uma nova senha.'}
              </p>

              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {loginRole === 'admin' ? 'E-mail do Administrador Master' : 'E-mail Cadastrado da Loja'}
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    placeholder={loginRole === 'admin' ? 'E-mail cadastrado como administrador' : 'seu-email@loja.com.br'}
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    className={`w-full text-xs sm:text-sm pl-3.5 pr-10 py-2.5 rounded-xl border focus:outline-none focus:border-purple-500 transition ${
                      isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  />
                  <div className={`absolute right-3 top-3 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    <Mail className="h-4 w-4" />
                  </div>
                </div>
              </div>

              {forgotStatus && (
                <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  forgotStatus.type === 'success'
                    ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                    : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'
                }`}>
                  {forgotStatus.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{forgotStatus.message}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSendingReset}
                className="w-full py-3 rounded-xl font-bold text-sm text-white flex items-center justify-center space-x-2 shadow-lg transition disabled:opacity-60 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-purple-600/30"
              >
                <Mail className="h-4 w-4" />
                <span>{isSendingReset ? 'Enviando...' : 'Enviar Link de Redefinição'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowForgotPassword(false);
                  setForgotStatus(null);
                }}
                className={`w-full text-xs font-semibold text-center ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}`}
              >
                ← Voltar para o login
              </button>
            </form>
          ) : (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {loginRole === 'admin' ? 'E-mail do Administrador Master' : 'E-mail ou WhatsApp da Loja'}
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder={loginRole === 'admin' ? 'E-mail cadastrado como administrador' : 'ex: seu-email@loja.com.br ou WhatsApp'}
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    setErrorMessage('');
                  }}
                  className={`w-full text-xs sm:text-sm pl-3.5 pr-10 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 transition ${
                    isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
                <div className={`absolute right-3 top-3 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  {loginRole === 'admin' ? <Shield className="h-4 w-4" /> : <User className="h-4 w-4" />}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={`block text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  Senha de Acesso
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(emailInput);
                    setForgotStatus(null);
                    setShowForgotPassword(true);
                  }}
                  className="text-[11px] font-semibold text-purple-500 hover:underline"
                >
                  Esqueceu sua senha?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setErrorMessage('');
                  }}
                  className={`w-full text-xs sm:text-sm pl-3.5 pr-10 py-2.5 rounded-xl border focus:outline-none focus:border-blue-500 transition ${
                    isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute right-3 top-3 transition ${isDark ? 'text-slate-500 hover:text-slate-300' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSuccess || isSubmitting}
                className={`w-full py-3 px-4 rounded-xl text-white text-xs sm:text-sm font-bold shadow-lg transition flex items-center justify-center space-x-2 active:scale-[0.98] disabled:opacity-60 ${
                  loginRole === 'admin'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-purple-600/30'
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-600/30'
                }`}
              >
                <KeyRound className="h-4 w-4" />
                <span>{isSubmitting ? 'Verificando credenciais...' : 'Entrar no Painel'}</span>
              </button>
            </div>

            <div className={`pt-3 border-t flex flex-col gap-2 text-xs ${
              isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
            }`}>
              <div className="flex items-center justify-between pt-1">
                <span>Não possui conta?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRegister();
                  }}
                  className="text-blue-500 hover:underline font-bold"
                >
                  Cadastrar Minha Loja (R$ 30/mês)
                </button>
              </div>
            </div>
          </form>
          )}
        </div>

      </div>
    </div>
  );
};
