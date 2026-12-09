/* Matias Sports service worker.
 * - Shell (HTML/JS/CSS/ícones): stale-while-revalidate, para abrir offline.
 * - Dados de eventos: NÃO são cacheados aqui. A app guarda o último sync em
 *   localStorage e mostra sempre a data da última actualização, por isso nunca
 *   apresenta calendários antigos como se fossem actuais.
 * - Mosaicos do mapa: cache limitado, para o mapa ter fundo offline.
 * - Emblemas dos clubes (zerozero via /api/crest?img=, TheSportsDB): cache-first, para aparecerem offline.
 */
const VERSION = 'ms-v12';
const SHELL = `${VERSION}-shell`;
const TILES = `${VERSION}-tiles`;
const MAX_TILES = 400;
const CRESTS = 'ms-crests'; // emblemas: cache própria, sobrevive às versões
const CREST_HOSTS = ['www.zerozero.pt', 'r2.thesportsdb.com', 'www.thesportsdb.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/manifest.webmanifest?v=2', '/icons/icon-192.png?v=2'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION) && k !== CRESTS).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function trimTiles() {
  const c = await caches.open(TILES);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Mapas (OpenFreeMap): cache-first, limitado.
  if (url.hostname.endsWith('openfreemap.org')) {
    e.respondWith(
      caches.open(TILES).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) { c.put(req, res.clone()); trimTiles(); }
        return res;
      }),
    );
    return;
  }

  // Emblemas: cache-first (respostas opacas de <img> também servem).
  const crestImg =
    (CREST_HOSTS.includes(url.hostname) && /\.(png|jpe?g|svg|webp)(\/(small|tiny|medium))?$/i.test(url.pathname)) ||
    (url.origin === self.location.origin && url.pathname === '/api/crest' && url.searchParams.has('img'));
  if (crestImg) {
    e.respondWith(
      caches.open(CRESTS).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') c.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return; // APIs externas: rede directa
  if (url.pathname.startsWith('/api/')) return; // dados: sempre rede

  // Navegações: rede primeiro, fallback ao shell em cache (SPA).
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put('/', copy)); return res; })
        .catch(() => caches.match('/').then((r) => r || Response.error())),
    );
    return;
  }

  // Estáticos: stale-while-revalidate.
  e.respondWith(
    caches.open(SHELL).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }),
  );
});
