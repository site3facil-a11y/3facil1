// Service Worker mínimo, seguro e silencioso da 3facil.com
// Regras:
// - Nunca guarda dados de lojas, leads, propostas, autenticação ou rotas /api/* em cache.
// - Navegações HTML são sempre network-first para não prender o lojista em versão antiga.
// - Recursos estáticos da casca (ícones e assets versionados) usam cache para abertura rápida.
// - Atualização automática imediata (skipWaiting + clients.claim) sem popup nem convite de instalação.

const CACHE_PREFIX = '3facil-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;

const SHELL_ASSETS = [
  '/icons/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/assets/aistudio/icone-3facil-toldo-branco-original-512_37e3ccd7.png',
  '/assets/aistudio/atendente-virtual-3facil_e397c24b.png',
];

const NEVER_CACHE_PREFIXES = [
  '/api/',
  '/api',
  '/uploads/',
  '/uploads_imoveis/',
  '/database_storage',
  '/sitemap.xml',
  '/robots.txt',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function shouldBypass(request, url) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  if (url.pathname === '/sw.js' || url.pathname === '/manifest.webmanifest') return true;
  for (const prefix of NEVER_CACHE_PREFIXES) {
    if (url.pathname === prefix || url.pathname.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`)) {
      return true;
    }
  }
  return false;
}

function isStaticShellAsset(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/icons/') ||
    pathname === '/favicon.ico'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypass(request, url)) {
    return;
  }

  // Navegação HTML: sempre busca versão mais nova na rede primeiro.
  // Não serve dados antigos de loja/lead/proposta.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' }).catch(
        () =>
          new Response(
            '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>3facil.com</title></head><body style="font-family:system-ui,sans-serif;text-align:center;padding:48px 24px;color:#0f172a;background:#f8fafc"><img src="/icons/icon-192.png" alt="3facil.com" width="64" height="64" style="border-radius:14px;margin-bottom:16px"/><h1 style="font-size:20px;margin:0 0 8px">Sem conexão no momento</h1><p style="font-size:14px;color:#475569;margin:0 0 20px">Verifique sua internet para abrir os dados atualizados da sua loja no 3facil.com.</p><button onclick="location.reload()" style="background:#0f46ea;color:#fff;border:0;border-radius:10px;padding:10px 20px;font-size:14px;font-weight:600;cursor:pointer">Tentar novamente</button></body></html>',
            {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          )
      )
    );
    return;
  }

  // Assets estáticos (JS/CSS com hash do Vite, ícones e imagens da marca):
  // responde rápido do cache e atualiza em segundo plano quando necessário.
  if (isStaticShellAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkFetch = fetch(request)
            .then((response) => {
              if (response && response.status === 200 && response.type === 'basic') {
                cache.put(request, response.clone()).catch(() => undefined);
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
  }
});
