import React, { useEffect, useRef } from 'react';

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';
const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          size?: 'normal' | 'compact' | 'invisible' | 'flexible';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      remove?: (widgetId: string) => void;
      reset?: (widgetId: string) => void;
    };
  }
}

export interface AntiBotFieldsState {
  website_hp: string;
  turnstileToken?: string;
  form_started_at: number;
}

interface InvisibleHumanCheckProps {
  /** Valor atual do campo armadilha (honeypot) */
  honeypotValue: string;
  /** Atualiza o campo armadilha caso um robô o preencha */
  onHoneypotChange: (value: string) => void;
  /** Recebe o token invisível de verificação humana quando a chave pública estiver configurada */
  onTokenChange?: (token: string) => void;
  /** Identificador único opcional para evitar conflito de ID no DOM */
  fieldId?: string;
}

function getTurnstileSiteKey(): string {
  try {
    const key = (import.meta as any)?.env?.VITE_TURNSTILE_SITE_KEY;
    return typeof key === 'string' ? key.trim() : '';
  } catch {
    return '';
  }
}

/**
 * Proteção invisível contra robôs para formulários públicos:
 * - Campo armadilha (honeypot) fora da tela e invisível para leitores de tela.
 * - Verificação invisível Cloudflare Turnstile quando VITE_TURNSTILE_SITE_KEY está definida.
 */
export const InvisibleHumanCheck: React.FC<InvisibleHumanCheckProps> = ({
  honeypotValue,
  onHoneypotChange,
  onTokenChange,
  fieldId = 'website_hp',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const siteKey = getTurnstileSiteKey();

  useEffect(() => {
    if (!siteKey || typeof window === 'undefined' || !containerRef.current) {
      return;
    }

    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile || widgetIdRef.current) {
        return;
      }
      try {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          size: 'invisible',
          callback: (token: string) => {
            onTokenChange?.(token);
          },
          'expired-callback': () => {
            onTokenChange?.('');
          },
          'error-callback': () => {
            onTokenChange?.('');
          },
        });
      } catch {
        // Silencioso: nunca quebra o formulário no cliente
      }
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', mountWidget);
      return () => {
        cancelled = true;
        script?.removeEventListener('load', mountWidget);
        if (widgetIdRef.current && window.turnstile?.remove) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // noop
          }
          widgetIdRef.current = null;
        }
      };
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // noop
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, onTokenChange]);

  return (
    <>
      <div
        aria-hidden="true"
        className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden opacity-0 pointer-events-none"
      >
        <label htmlFor={fieldId}>Não preencha este campo</label>
        <input
          id={fieldId}
          name="website_hp"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypotValue}
          onChange={(e) => onHoneypotChange(e.target.value)}
        />
      </div>
      {siteKey && <div ref={containerRef} className="hidden" aria-hidden="true" />}
    </>
  );
};
