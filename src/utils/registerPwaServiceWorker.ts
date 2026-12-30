/// <reference types="vite/client" />

export function registerPwaServiceWorker(): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  // Registra somente em build de produção para não interferir em dev/testes.
  if (!import.meta.env.PROD) return;

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        // Verifica atualização silenciosamente ao voltar para o app (ex.: reabrir no iPhone)
        const checkUpdate = () => {
          registration.update().catch(() => undefined);
        };
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkUpdate();
          }
        });
      })
      .catch(() => {
        // Falha silenciosa para nunca bloquear o site nem exibir avisos
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
